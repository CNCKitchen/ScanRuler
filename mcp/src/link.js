// SPDX-License-Identifier: AGPL-3.0-only
// The link to the ScanRuler page: a WebSocket server on 127.0.0.1 that the
// page connects to when its "Local agent connection" is on. A page is
// accepted from an allowed origin, with the pairing token, one at a time.
// Once in, the page says which commands it has; this side sends it commands
// to run and gets their results back — see framing.js for the frames.
//
// Other copies of this server are let in beside the page, with the same
// token: an agent may start more than one — Claude Desktop starts one for its
// chats and one for its other sessions — and only one can hold the port.
// The others send their calls through this one (relay.js); it passes them to
// the page and the answers back, and tells them when the page comes and goes.

import { EventEmitter } from 'node:events'
import { open, rm, stat } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { byPathBytes, FileRef, handOver, offerFile, probeHolds, sweepHandOver } from './files.js'
import { decoder, encode, getPath, replaced, setPath } from './framing.js'

/** The hosted app. Loopback pages — a dev server, `--serve` — are allowed
 *  on any port; anything else takes `--allow-origin`. */
const HOSTED_ORIGINS = ['https://scanruler.com', 'https://www.scanruler.com']

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])

/** The origin of a URL given to --allow-origin, as a browser sends it in
 *  its Origin header: a trailing slash, a path or an uppercase host would
 *  otherwise never match. Null for a value that is not a URL. */
export function originOf(url) {
  try {
    const { origin } = new URL(url)
    return origin === 'null' ? null : origin
  } catch {
    return null
  }
}

/** Whether a page from `origin` may connect. A connection without an Origin
 *  is not from a browser page; the token alone decides for it. */
export function originAllowed(origin, extra = []) {
  if (!origin) return true
  if (HOSTED_ORIGINS.includes(origin) || extra.some((url) => originOf(url) === origin)) return true
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK.has(url.hostname)
  } catch {
    return false
  }
}

/** Close codes the page reads, to say why it was turned away. */
export const CLOSE = { badToken: 4001, origin: 4003, taken: 4009, noHello: 4008 }

/** Scans run to hundreds of megabytes. */
export const MAX_PAYLOAD = 1024 ** 3
/** Before its hello is taken a connection is nobody in particular: what it
 *  may send is a hello — the page's command list, a few hundred KB — and
 *  only a few may be waiting to say it at once. */
export const HELLO_PAYLOAD = 16 * 1024 ** 2
const WAITING_MOST = 8
const HEARTBEAT_MS = 15_000
const HELLO_MS = 10_000

/** Where a result carries a file's bytes, if it does. */
const resultBinary = (result) => (result?.file?.bytes instanceof Uint8Array ? 'result.file.bytes' : undefined)

/** What a call dropped unanswered says after why. */
export const MAY_HAVE_LANDED =
  'If it was a change, it may still have been made on the page: read session_state (history.undo names the last step taken) before running it again, rather than retry it blindly.'

/** A socket's frame, as the decoder takes it. */
export const frameOf = (data, isBinary) => (isBinary ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data.toString('utf8'))

/**
 * Asking the far end of a socket something and hearing the answer, by id —
 * what the page link and a relay to another copy share. `socket` is the
 * socket asked; `page` what the page said about itself, null while there is
 * none.
 */
export class Asker extends EventEmitter {
  constructor() {
    super()
    this.socket = null
    this.page = null
    this.pending = new Map()
    this.nextId = 1
  }

  get connected() {
    return this.page !== null
  }

  /** Take an answer, or a progress line, for something asked. */
  answer(message) {
    if (message.event === 'progress') {
      this.pending.get(message.id)?.onProgress?.(String(message.text ?? ''))
      return
    }
    const entry = this.pending.get(message.id)
    if (!entry) return
    this.pending.delete(message.id)
    if (message.error) entry.reject(message.error)
    else entry.resolve(message.result)
  }

  /** Turn down everything still waiting for an answer — saying, besides
   *  why, that a change may have been made all the same: the page may have
   *  run it and gone before its answer came back. */
  dropPending(message) {
    for (const { reject } of this.pending.values()) reject({ code: 'unavailable', message: `${message} ${MAY_HAVE_LANDED}` })
    this.pending.clear()
  }

  /** Ask the page something; resolves with its result, rejects with its
   *  `{ code, message }`. `binaryPath` names bytes in the request that go as
   *  a binary frame; `onProgress` hears the page's progress lines. With
   *  `timeoutMs`, an answer not come by then is given up on — rejected with
   *  code timeout and no longer waited for: a frozen tab still answers the
   *  heartbeat, so its link stays up while nothing it is asked comes back. */
  request(message, binaryPath, onProgress, timeoutMs) {
    const ws = this.socket
    if (!ws || ws.readyState !== ws.OPEN) return Promise.reject({ code: 'unavailable', message: 'No ScanRuler page is connected.' })
    const id = this.nextId++
    const asked = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress })
      const fail = (e) => {
        if (this.pending.delete(id)) reject({ code: e?.code ?? 'internal', message: e?.message ?? String(e) })
      }
      // In turn: a file streamed in fragments is one message, which no
      // other may break into.
      this.#inTurn(async () => {
        if (!this.pending.has(id)) return
        if (ws.readyState !== ws.OPEN) throw { code: 'unavailable', message: 'No ScanRuler page is connected.' }
        const full = { id, ...message }
        const file = binaryPath ? getPath(full, binaryPath) : undefined
        if (!(file instanceof FileRef)) {
          for (const frame of encode(full, binaryPath)) ws.send(frame)
          return
        }
        // A file named: its path, to a copy that reads this one's disk, or
        // its bytes, read off the disk a piece at a time as they go.
        if (this.namesFiles) {
          ws.send(JSON.stringify({ ...replaced(full, binaryPath.split('.'), { size: file.size }), binaryFile: { at: binaryPath, path: file.path, size: file.size } }))
          return
        }
        // A page that fetches files takes it as a download from this
        // server's port, which the browser streams; others in fragments.
        if (this.page?.fetchesFiles === true) {
          const size = (await stat(file.path).catch(() => null))?.size
          if (size !== file.size) throw { code: 'invalid_input', message: `${file.path} changed while it was being sent: it was ${file.size} bytes and is ${size ?? 'gone'} now. Send it again.` }
          ws.send(JSON.stringify({ ...replaced(full, binaryPath.split('.'), { size: file.size }), binaryUrl: { at: binaryPath, url: offerFile(file), size: file.size } }))
          return
        }
        await streamFile(ws, full, binaryPath, file)
      }).catch(fail)
    })
    if (timeoutMs === undefined) return asked
    let timer
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => {
        this.pending.delete(id)
        reject({ code: 'timeout', message: `The ScanRuler page did not answer within ${Math.round(timeoutMs / 100) / 10} s; its tab may be frozen, or busy with something long.` })
      }, Math.max(0, timeoutMs))
    })
    return Promise.race([asked, late]).finally(() => clearTimeout(timer))
  }

  /** Whether the far end reads this computer's disk, so a file named goes
   *  as its path: a relay's holding copy that read its probe (relay.js). */
  get namesFiles() {
    return false
  }

  #queue = Promise.resolve()

  /** `job` run once every send before it has gone. */
  #inTurn(job) {
    const run = this.#queue.then(job)
    this.#queue = run.catch(() => {})
    return run
  }

  /** Run a command on the page. `binaryKey` is the input field holding a
   *  file's bytes, if one does; `job` the job the run is part of, which the
   *  page keeps its outcome under (session.recent); `deferred`, that more
   *  changes follow straight after it, which build once after the last;
   *  `timeoutMs`, how long its answer is waited for, as request takes it. */
  run(name, input, binaryKey, onProgress, job, deferred = false, timeoutMs) {
    return this.request({ method: 'run', name, input, ...(job ? { job } : {}), ...(deferred ? { deferred: true } : {}) }, binaryKey ? `input.${binaryKey}` : undefined, onProgress, timeoutMs)
  }

  /** Resolves true once a page is connected, false after `timeoutMs`. */
  waitForPage(timeoutMs) {
    return waitForPage(this, timeoutMs)
  }
}

/** How much of a file goes in one fragment. */
const FILE_FRAGMENT = 4 * 1024 ** 2

/** `message` with the file at `binaryPath` as its binary frame, the file
 *  read off the disk a fragment at a time — one WebSocket message all the
 *  same, so the page takes it as ever — and never held whole: a 500 MB
 *  project sent as one buffer cost the sender a copy of it. Refused before
 *  a byte goes when the file is no longer the size it was named at. */
async function streamFile(ws, message, binaryPath, file) {
  let handle
  try {
    handle = await open(file.path, 'r')
  } catch (e) {
    throw { code: 'invalid_input', message: `Could not read ${file.path}: ${e?.code === 'ENOENT' ? 'there is no such file' : (e?.message ?? String(e))}.` }
  }
  let started = false
  try {
    const { size } = await handle.stat()
    if (size !== file.size) throw { code: 'invalid_input', message: `${file.path} changed while it was being sent: it was ${file.size} bytes and is ${size} now. Send it again.` }
    ws.send(JSON.stringify({ ...replaced(message, binaryPath.split('.'), { size }), binary: binaryPath }))
    started = true
    const sent = (chunk, fin) => new Promise((resolve, reject) => ws.send(chunk, { binary: true, fin }, (e) => (e ? reject({ code: 'unavailable', message: `The file could not be sent: ${e.message}` }) : resolve())))
    if (size === 0) await sent(Buffer.alloc(0), true)
    for (let at = 0; at < size; at += FILE_FRAGMENT) {
      const n = Math.min(FILE_FRAGMENT, size - at)
      const chunk = Buffer.allocUnsafe(n)
      const { bytesRead } = await handle.read(chunk, 0, n, at)
      if (bytesRead !== n) throw { code: 'invalid_input', message: `${file.path} changed while it was being sent. Send it again.` }
      await sent(chunk, at + n >= size)
    }
  } catch (e) {
    // A message begun cannot be taken back or finished: the connection
    // goes, and the far end connects again.
    if (started && ws.readyState === ws.OPEN) ws.terminate()
    throw e
  } finally {
    await handle.close()
  }
}

/** Resolves true once `link` has a page, false after `timeoutMs`. */
export function waitForPage(link, timeoutMs) {
  if (link.connected) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = (value) => {
      clearTimeout(timer)
      link.off('connected', onConnected)
      resolve(value)
    }
    const onConnected = () => done(true)
    const timer = setTimeout(() => done(false), timeoutMs)
    link.on('connected', onConnected)
  })
}

export class PageLink extends Asker {
  /** @param {{ token: string, origins?: string[], log?: (line: string) => void, version?: string }} options */
  constructor({ token, origins = [], log = () => {}, version = '' }) {
    super()
    this.token = token
    /** This server's version, in the page's welcome — the page tells an out
     *  of date server by it (before 0.4.0 the welcome had none). */
    this.version = version
    this.origins = origins
    this.log = log
    /** The other copies relaying through this one. */
    this.peers = new Set()
    /** Connections that have not said hello yet. */
    this.waiting = new Set()
    this.wss = null
  }

  /** Take WebSocket upgrades on an HTTP server. */
  attach(server) {
    // Files handed to copies that stopped before they took them.
    void sweepHandOver()
    this.wss = new WebSocketServer({
      server,
      // Raised to MAX_PAYLOAD for a connection once its hello is taken.
      maxPayload: HELLO_PAYLOAD,
      verifyClient: ({ origin }, done) => {
        if (!originAllowed(origin, this.origins)) {
          this.log(`Refused a page from ${origin}: not an allowed origin (see --allow-origin).`)
          done(false, 403, 'Origin not allowed')
        } else if (this.waiting.size >= WAITING_MOST) done(false, 503, 'Too many connections waiting')
        else done(true)
      },
    })
    // ws hands the HTTP server's errors on to this one too — a port another
    // copy holds among them. The HTTP server's own listener deals with them;
    // unheard here, Node would end the process over it.
    this.wss.on('error', () => {})
    this.wss.on('connection', (ws, req) => this.#greet(ws, req.headers.origin))
    const beat = setInterval(() => {
      for (const ws of this.wss.clients) {
        if (ws.alive === false) {
          ws.terminate()
          continue
        }
        ws.alive = false
        ws.ping()
      }
    }, HEARTBEAT_MS)
    beat.unref()
    this.wss.on('close', () => clearInterval(beat))
  }

  #greet(ws, origin) {
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    // A frame past the limit, or a broken one: ws closes the connection and
    // says why here — unheard, Node would end the process over it.
    ws.on('error', (e) => this.log(`A connection was closed: ${e.message}`))
    const timer = setTimeout(() => ws.close(CLOSE.noHello, 'No hello'), HELLO_MS)
    this.waiting.add(ws)
    let accepted = false
    const read = decoder((message) => {
      if (!accepted) {
        clearTimeout(timer)
        this.waiting.delete(ws)
        accepted = this.#hello(ws, message, origin)
        // ws keeps the limit on its receiver only; the version is pinned.
        if (accepted) ws._receiver._maxPayload = MAX_PAYLOAD
        return
      }
      if (this.peers.has(ws)) this.#relay(ws, message)
      else this.#receive(message)
    })
    ws.on('message', (data, isBinary) => {
      try {
        read(frameOf(data, isBinary))
      } catch (e) {
        this.log(`A broken message ${this.peers.has(ws) ? 'from another scanruler-mcp' : 'from the page'}: ${e.message}`)
        ws.close(1003, 'Broken message')
      }
    })
    ws.on('close', () => {
      clearTimeout(timer)
      this.waiting.delete(ws)
      if (this.peers.delete(ws)) return
      if (this.socket !== ws) return
      this.socket = null
      this.page = null
      this.dropPending('The ScanRuler page closed the connection before it answered.')
      this.log('The ScanRuler page disconnected.')
      this.#tellPeers()
      this.emit('disconnected')
    })
  }

  /** The first message: the page's — who it is, its token, its commands — or
   *  another copy's. True when it is taken in. */
  #hello(ws, message, origin) {
    const refuse = (code, reason) => {
      ws.send(JSON.stringify({ refused: reason }))
      ws.close(code, reason.slice(0, 100))
      this.log(`Refused ${message.peer ? 'another scanruler-mcp' : 'a page'}: ${reason}`)
      return false
    }
    if (message.peer && typeof message.peer === 'object') {
      if (message.peer.token !== this.token) return refuse(CLOSE.badToken, 'Its pairing token is not this one’s.')
      this.peers.add(ws)
      // The two read one disk when this one reads back the probe the other
      // left: then big files go between them by path (files.js).
      ws.sharedDisk = probeHolds(message.peer.probe)
      ws.takesFiles = ws.sharedDisk && message.peer.files === true
      ws.send(JSON.stringify({ welcome: { server: 'scanruler-mcp', page: this.page, sharedDisk: ws.sharedDisk, ...(this.version ? { version: this.version } : {}) } }))
      this.log(`Another scanruler-mcp${message.peer.version ? ` ${message.peer.version}` : ''} sends its calls through this one.`)
      return true
    }
    const hello = message.hello
    if (!hello || typeof hello !== 'object') return refuse(CLOSE.noHello, 'The page did not say hello.')
    if (hello.token !== this.token) {
      return refuse(CLOSE.badToken, 'The pairing token does not match — copy it again from `npx -y scanruler-mcp@latest --pair` into ScanRuler’s Settings.')
    }
    if (this.socket && this.socket.readyState === this.socket.OPEN) {
      return refuse(CLOSE.taken, 'Another ScanRuler tab is connected to this agent already — close the connection there first.')
    }
    // A page still closing is replaced; its close comes after and is then
    // not this link's, so what it was asked is turned down here, or it would
    // wait for an answer that never comes.
    if (this.socket) this.dropPending('The ScanRuler page closed the connection before it answered.')
    this.socket = ws
    const { token: _token, ...page } = hello
    this.page = { ...page, origin: origin ?? null, commands: Array.isArray(hello.commands) ? hello.commands : [] }
    ws.send(JSON.stringify({ welcome: { server: 'scanruler-mcp', ...(this.version ? { version: this.version } : {}) } }))
    this.log(`ScanRuler ${page.version ?? ''} connected${origin ? ` from ${origin}` : ''}, with ${this.page.commands.length} commands.`)
    this.#tellPeers()
    this.emit('connected', this.page)
    return true
  }

  #receive(message) {
    // The tab hidden or shown again — in the background, its window
    // covered, the screen locked — for the status to say.
    if (message.event === 'visibility') {
      this.page = { ...this.page, hidden: message.hidden === true }
      this.#tellPeers()
      this.emit('visibility', this.page.hidden)
      return
    }
    if (message.event === 'commands' && Array.isArray(message.commands)) {
      this.page = { ...this.page, commands: message.commands }
      this.#tellPeers()
      this.emit('commands', message.commands)
      return
    }
    this.answer(message)
  }

  /** Tell the other copies what page there is now. */
  #tellPeers() {
    const frame = JSON.stringify({ event: 'page', page: this.page })
    for (const ws of this.peers) if (ws.readyState === ws.OPEN) ws.send(frame)
  }

  /** Pass another copy's request to the page, and the page's answer back. */
  #relay(ws, { id, ...message }) {
    const send = (reply, binaryPath) => {
      if (ws.readyState !== ws.OPEN) return false
      for (const frame of encode({ id, ...reply }, binaryPath)) ws.send(frame)
      return true
    }
    if (message.method !== 'run' && message.method !== 'list') {
      send({ error: { code: 'invalid_input', message: `No such request: ${message.method}.` } })
      return
    }
    let binaryPath
    if (message.binaryFile !== undefined) {
      // A file the other copy named: read here, once, as it goes to the page.
      const { at, path, size } = message.binaryFile ?? {}
      delete message.binaryFile
      if (!ws.sharedDisk) {
        send({ error: { code: 'invalid_input', message: 'This scanruler-mcp cannot read the disk of the copy that named the file; send its bytes.' } })
        return
      }
      if (typeof at !== 'string' || !/^input\.[A-Za-z_]\w*$/.test(at) || typeof path !== 'string' || !Number.isSafeInteger(size) || size < 0) {
        send({ error: { code: 'invalid_input', message: 'A file named without where it goes, its path or its size.' } })
        return
      }
      setPath(message, at, new FileRef(path, size))
      binaryPath = at
    } else {
      const key = Object.keys(message.input ?? {}).find((k) => message.input[k] instanceof Uint8Array)
      binaryPath = key ? `input.${key}` : undefined
    }
    this.request(message, binaryPath, (text) => send({ event: 'progress', text }))
      .then(async (result) => {
        const bytes = result?.file?.bytes
        if (ws.takesFiles && bytes instanceof Uint8Array && bytes.byteLength >= byPathBytes) {
          // A big file back: written here for the other copy to move into
          // place, its bytes kept off the socket.
          const ref = await handOver(result.file.name, bytes).catch(() => null)
          if (ref) {
            const { bytes: _bytes, ...file } = result.file
            if (!send({ result: { ...result, file: { ...file, bytesFile: { path: ref.path, size: ref.size } } } })) await rm(ref.path, { force: true }).catch(() => {})
            return
          }
        }
        send({ result }, resultBinary(result))
      })
      .catch((e) => send({ error: { code: e?.code ?? 'failed', message: e?.message ?? String(e) } }))
  }

  close() {
    for (const ws of this.wss?.clients ?? []) ws.terminate()
    this.wss?.close()
  }
}
