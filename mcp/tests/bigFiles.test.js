// SPDX-License-Identifier: AGPL-3.0-only
// A big file between two copies of the server on one computer goes by its
// path, not its bytes: the relaying copy names the file and the copy that
// holds the page reads it, once — and a big file the page hands back is
// written by the holding copy and moved into place by the relaying one. A
// 500 MB project sent the old way held about three copies of itself in the
// relay and two in the holder. A copy that cannot see the other's disk (one
// in a container) still gets the bytes, as before.

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { FileRef, setByPathBytes } from '../src/files.js'
import { PageLink } from '../src/link.js'
import { PeerLink } from '../src/relay.js'
import { httpServer } from '../src/serve.js'
import { inputFor, saveFileResult } from '../src/tools.js'
import { fakePage } from './fakePage.js'

const TOKEN = 'a-token-for-the-big-file-tests'
const SIZE = 300_000
const obj = (properties = {}) => ({ type: 'object', properties, additionalProperties: false })
const COMMANDS = [
  { name: 'project.load', title: 'Open a project', description: 'Opens.', input: obj({ bytes: { type: 'string', format: 'binary' }, name: { type: 'string' } }), readOnly: false, returnsFile: false, returnsImage: false },
  { name: 'project.save', title: 'Save the project', description: 'Saves.', input: obj({ path: { type: 'string' } }), readOnly: true, returnsFile: true, returnsImage: false },
]

/** What a byte of the test file is: not all one value, so a slip shows. */
const byteAt = (i) => (i * 7 + (i >> 9)) & 0xff
const pattern = (n) => Uint8Array.from({ length: n }, (_, i) => byteAt(i))

let dir
let file
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'srmcp-big-'))
  file = join(dir, 'part.scanruler')
  await writeFile(file, pattern(SIZE))
  // The tests' files count as big from 1 KB, so they stay small.
  setByPathBytes(1024)
})
after(async () => {
  setByPathBytes()
  await rm(dir, { recursive: true, force: true })
})

/** A holding copy with the fake page, and a relaying copy connected to it.
 *  `received()` counts what the holder read off the relay's socket, and
 *  `sent()` what it wrote to it. */
async function pair({ answer, probe } = {}) {
  const holder = new PageLink({ token: TOKEN })
  const http = httpServer({})
  holder.attach(http)
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve))
  const port = http.address().port
  const runs = []
  const { page } = await fakePage(port, {
    token: TOKEN,
    commands: COMMANDS,
    answer: async (name, input, progress, message) => {
      runs.push(message)
      return answer(name, input)
    },
  })
  const relay = new PeerLink({ port, token: TOKEN, ...(probe ? { makeProbe: probe } : {}) })
  const outcome = await relay.connect()
  assert.deepEqual(outcome, { ok: true })
  let received = 0
  let sent = 0
  for (const ws of holder.peers) {
    ws.on('message', (data) => (received += data.length))
    const send = ws.send.bind(ws)
    ws.send = (data, ...rest) => {
      sent += typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength
      return send(data, ...rest)
    }
  }
  return {
    relay,
    runs,
    received: () => received,
    sent: () => sent,
    close: () => {
      relay.close()
      page.close()
      holder.close()
      http.close()
    },
  }
}

test('a big file to open is read off the disk, not into the call', async () => {
  const command = COMMANDS[0]
  const big = await inputFor(command, { path: file }, { cwd: dir })
  assert.ok(big.input.bytes instanceof FileRef, 'a big file is named, not read')
  assert.equal(big.input.bytes.size, SIZE)
  assert.equal(big.input.name, 'part.scanruler')
  setByPathBytes(SIZE + 1)
  try {
    const small = await inputFor(command, { path: file }, { cwd: dir })
    assert.ok(small.input.bytes instanceof Uint8Array, 'a small one is read as before')
  } finally {
    setByPathBytes(1024)
  }
  await assert.rejects(inputFor(command, { path: join(dir, 'nope.scanruler') }, { cwd: dir }), (e) => e.code === 'invalid_input' && /no such file/.test(e.message))
})

test('a relay on the same disk hands the holder the path; the page gets every byte', async () => {
  let got = null
  const p = await pair({ answer: (_name, input) => ((got = input.bytes), { opened: input.bytes.byteLength }) })
  try {
    assert.equal(p.relay.sharedDisk, true, 'the holder read the relay’s probe')
    const result = await p.relay.run('project.load', { bytes: new FileRef(file, SIZE), name: 'part.scanruler' }, 'bytes')
    assert.deepEqual(result, { opened: SIZE })
    assert.ok(got instanceof Uint8Array)
    assert.deepEqual(got, pattern(SIZE))
    assert.ok(p.received() < 4096, `the relay sent ${p.received()} bytes for a ${SIZE}-byte file`)
  } finally {
    p.close()
  }
})

test('a relay the holder cannot see the disk of sends the bytes, as before', async () => {
  // A probe the holder finds nothing at: a copy in a container, say.
  const probe = () => ({ path: join(tmpdir(), 'scanruler-mcp-probe-0000000000000000'), nonce: 'not-there', done: () => {} })
  let got = null
  const p = await pair({ probe, answer: (_name, input) => ((got = input.bytes), { opened: input.bytes.byteLength }) })
  try {
    assert.equal(p.relay.sharedDisk, false)
    const result = await p.relay.run('project.load', { bytes: new FileRef(file, SIZE) }, 'bytes')
    assert.deepEqual(result, { opened: SIZE })
    assert.deepEqual(got, pattern(SIZE))
    assert.ok(p.received() >= SIZE, 'the bytes came over the socket')
  } finally {
    p.close()
  }
})

test('a file changed since it was named is refused, not sent short', async () => {
  const p = await pair({ answer: () => ({ opened: true }) })
  try {
    await assert.rejects(p.relay.run('project.load', { bytes: new FileRef(file, SIZE + 5) }, 'bytes'), (e) => /changed/.test(e.message))
  } finally {
    p.close()
  }
})

test('a big file the page hands back reaches the relay as a file the holder wrote, and is moved into place', async () => {
  const p = await pair({ answer: () => ({ file: { name: 'part.scanruler', mimeType: 'application/zip', bytes: pattern(SIZE) }, holds: { features: 3 } }) })
  try {
    const result = await p.relay.run('project.save', {}, undefined)
    assert.ok(result.file.bytes instanceof FileRef, 'the bytes were left on the disk')
    assert.equal(result.file.bytes.size, SIZE)
    assert.ok(p.sent() < 4096, `the holder sent ${p.sent()} bytes for a ${SIZE}-byte file`)
    const kept = result.file.bytes.path
    const target = join(dir, 'saved.scanruler')
    const saved = await saveFileResult(result, { path: target }, { cwd: dir, outDir: dir })
    assert.equal(saved.file.path, target)
    assert.equal(saved.file.size, SIZE)
    assert.deepEqual(new Uint8Array(await readFile(target)), pattern(SIZE))
    await assert.rejects(stat(kept), (e) => e.code === 'ENOENT', 'the holder’s copy was moved, not left behind')
  } finally {
    p.close()
  }
})

test('a small file the page hands back still comes as bytes', async () => {
  const p = await pair({ answer: () => ({ file: { name: 'tiny.step', mimeType: 'model/step', bytes: pattern(100) } }) })
  try {
    const result = await p.relay.run('project.save', {}, undefined)
    assert.ok(result.file.bytes instanceof Uint8Array)
    assert.equal(result.file.bytes.byteLength, 100)
  } finally {
    p.close()
  }
})

test('a file of many fragments goes whole, and a call asked meanwhile waits its turn', async () => {
  const many = join(dir, 'many.scanruler')
  const MANY = 9 * 1024 ** 2 + 123
  await writeFile(many, pattern(MANY))
  const seen = []
  const holder = new PageLink({ token: TOKEN })
  const http = httpServer({})
  holder.attach(http)
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve))
  const { page } = await fakePage(http.address().port, {
    token: TOKEN,
    commands: COMMANDS,
    answer: (name, input) => {
      seen.push(name)
      return name === 'project.load' ? { same: Buffer.compare(Buffer.from(input.bytes), Buffer.from(pattern(MANY))) === 0 } : { file: { name: 'x.step', mimeType: 'model/step', bytes: pattern(10) } }
    },
  })
  try {
    const [loaded, saved] = await Promise.all([holder.run('project.load', { bytes: new FileRef(many, MANY) }, 'bytes'), holder.run('project.save', {}, undefined)])
    assert.deepEqual(loaded, { same: true })
    assert.equal(saved.file.bytes.byteLength, 10)
    assert.deepEqual(seen, ['project.load', 'project.save'], 'the second call went after the whole file')
  } finally {
    page.close()
    holder.close()
    http.close()
  }
})

/** A page that says it fetches files, as the app's bridge does: a file
 *  offered by URL is fetched from the server's port, and fetched again to
 *  show the offer stood once. */
async function fetchingPage(port, seen) {
  return fakePage(port, {
    token: TOKEN,
    commands: COMMANDS,
    hello: { fetchesFiles: true },
    answer: async (name, input, _progress, message) => {
      if (!message.binaryUrl) return { fetched: false, bytes: input.bytes?.byteLength ?? null }
      const url = `http://127.0.0.1:${port}${message.binaryUrl.url}`
      const first = await fetch(url)
      const bytes = new Uint8Array(await first.arrayBuffer())
      const again = await fetch(url)
      seen.push({ at: message.binaryUrl.at, size: message.binaryUrl.size, status: first.status, again: again.status, same: Buffer.compare(Buffer.from(bytes), Buffer.from(pattern(SIZE))) === 0, framed: input.bytes })
      return { fetched: true }
    },
  })
}

test('a page that fetches files is offered the file at a URL it can fetch once', async () => {
  const holder = new PageLink({ token: TOKEN })
  const http = httpServer({})
  holder.attach(http)
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve))
  const seen = []
  const { page } = await fetchingPage(http.address().port, seen)
  try {
    assert.deepEqual(await holder.run('project.load', { bytes: new FileRef(file, SIZE) }, 'bytes'), { fetched: true })
    assert.deepEqual(seen, [{ at: 'input.bytes', size: SIZE, status: 200, again: 404, same: true, framed: { size: SIZE } }])
    // Small files still come as a frame.
    assert.deepEqual(await holder.run('project.load', { bytes: pattern(10) }, 'bytes'), { fetched: false, bytes: 10 })
  } finally {
    page.close()
    holder.close()
    http.close()
  }
})

test('through a relay on the same disk the holder offers the file the relay named', async () => {
  const holder = new PageLink({ token: TOKEN })
  const http = httpServer({})
  holder.attach(http)
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve))
  const port = http.address().port
  const seen = []
  const { page } = await fetchingPage(port, seen)
  const relay = new PeerLink({ port, token: TOKEN })
  assert.deepEqual(await relay.connect(), { ok: true })
  try {
    assert.equal(relay.page.fetchesFiles, true)
    assert.deepEqual(await relay.run('project.load', { bytes: new FileRef(file, SIZE) }, 'bytes'), { fetched: true })
    assert.equal(seen.length, 1)
    assert.equal(seen[0].same, true)
  } finally {
    relay.close()
    page.close()
    holder.close()
    http.close()
  }
})
