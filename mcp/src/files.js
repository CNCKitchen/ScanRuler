// SPDX-License-Identifier: AGPL-3.0-only
// A big file between two copies of this server on one computer goes by its
// path. A scan or a project runs to hundreds of megabytes: read into the
// relaying copy, sent over the loopback socket and read again into the copy
// that holds the page, a 500 MB project held about three copies of itself in
// the one and two in the other — gigabytes beside the browser holding it
// too. Named instead, it is read once, by the copy that sends it to the page.
//
// That takes the two copies seeing one disk, which a copy in a container
// (SCANRULER_MCP_HOST) does not: the relaying copy leaves a probe file with
// a random word in it, the holding copy reads it back when they meet, and
// only then do paths go between them (relay.js, link.js).

import { randomBytes } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

/** A file named in place of its bytes: where it is and how big it was when
 *  it was named. `temp`: a file this server wrote to hand over, moved away
 *  by whoever takes it. */
export class FileRef {
  /** @param {string} path @param {number} size @param {{ temp?: boolean }} [options] */
  constructor(path, size, { temp = false } = {}) {
    this.path = path
    this.size = size
    this.temp = temp
  }
}

const BY_PATH_DEFAULT = 16 * 1024 ** 2
/** From how many bytes a file goes by its path: a picture or a small part
 *  stays bytes, as it always was. */
export let byPathBytes = BY_PATH_DEFAULT

/** Set byPathBytes — for the tests, which keep their files small; with no
 *  argument, back to the default. */
export function setByPathBytes(bytes = BY_PATH_DEFAULT) {
  byPathBytes = bytes
}

/** The bytes a file named holds — refused when it is no longer as big as
 *  it was named, rather than sent short or long. A Uint8Array is its own
 *  bytes. */
export async function bytesOf(value) {
  if (!(value instanceof FileRef)) return value
  let bytes
  try {
    bytes = new Uint8Array(await readFile(value.path))
  } catch (e) {
    throw { code: 'invalid_input', message: `Could not read ${value.path}: ${e?.code === 'ENOENT' ? 'there is no such file' : (e?.message ?? String(e))}.` }
  }
  if (bytes.byteLength !== value.size) {
    throw { code: 'invalid_input', message: `${value.path} changed while it was being sent: it was ${value.size} bytes and is ${bytes.byteLength} now. Send it again.` }
  }
  return bytes
}

/** The probe a relaying copy leaves for the holding one: a file in the temp
 *  folder with a random word in it. `done()` takes it away. */
export function makeProbe() {
  const nonce = randomBytes(16).toString('hex')
  const path = join(tmpdir(), `scanruler-mcp-probe-${randomBytes(8).toString('hex')}`)
  try {
    writeFileSync(path, nonce)
  } catch {
    return null
  }
  return { path, nonce, done: () => rmSync(path, { force: true }) }
}

const PROBE_NAME = /^scanruler-mcp-probe-[0-9a-f]{16}$/

/** Whether `probe`, as another copy sent it, reads back here as it said:
 *  then the two see one disk. Only a probe's own name is read. */
export function probeHolds(probe) {
  if (!probe || typeof probe.path !== 'string' || typeof probe.nonce !== 'string') return false
  if (!PROBE_NAME.test(basename(probe.path))) return false
  try {
    return readFileSync(probe.path, 'utf8') === probe.nonce
  } catch {
    return false
  }
}

/** Where a page fetches a file offered to it (serve.js). */
export const FILE_PATH = '/scanruler-mcp/file/'
/** How long an offer stands for the page to fetch. */
const OFFER_MS = 10 * 60 * 1000
const offers = new Map()

/** A file offered to the page at a URL of its own, fetched once: the page
 *  reads it as a download, a piece at a time, instead of one WebSocket
 *  message the browser holds whole — a 502 MB project sent so cost the
 *  browser's own process 1.4 GB more than the same file opened from disk.
 *  Returns the URL's path. */
export function offerFile(ref, now = Date.now()) {
  for (const [id, offer] of offers) if (offer.until <= now) offers.delete(id)
  const id = randomBytes(16).toString('hex')
  offers.set(id, { ref, until: now + OFFER_MS })
  return `${FILE_PATH}${id}`
}

/** The file offered under `id`, once; null for one unknown, taken or run out. */
export function takeOffer(id, now = Date.now()) {
  const offer = offers.get(id)
  offers.delete(id)
  return offer && offer.until > now ? offer.ref : null
}

/** Where the holding copy writes the files it hands over. */
const HANDOVER = join(tmpdir(), 'scanruler-mcp-handover')
/** A handed-over file nobody took this long after is let go. */
const HANDOVER_KEPT_MS = 24 * 3600 * 1000

/** `bytes` written to a new file for another copy to take, as a FileRef. */
export async function handOver(name, bytes) {
  await mkdir(HANDOVER, { recursive: true })
  const path = join(HANDOVER, `${randomBytes(8).toString('hex')}-${String(name ?? 'file').replace(/[^\w.-]/g, '_').slice(-80)}`)
  await writeFile(path, bytes, { flag: 'wx' })
  return new FileRef(path, bytes.byteLength, { temp: true })
}

/** Let go of handed-over files a copy that stopped never took. */
export async function sweepHandOver(now = Date.now()) {
  const names = await readdir(HANDOVER).catch(() => [])
  for (const name of names) {
    const path = join(HANDOVER, name)
    const info = await stat(path).catch(() => null)
    if (info && now - info.mtimeMs > HANDOVER_KEPT_MS) await rm(path, { force: true }).catch(() => {})
  }
}

/** A handed-over file moved to `target` — renamed where the disk allows,
 *  copied across disks — or a file named copied there; `exclusive` refuses
 *  one already at `target` (EEXIST). */
export async function placeFile(ref, target, { exclusive = false } = {}) {
  const info = await stat(ref.path)
  if (info.size !== ref.size) throw { code: 'failed', message: `${ref.path} is ${info.size} bytes, not the ${ref.size} handed over.` }
  if (exclusive && (await stat(target).catch(() => null))) throw Object.assign(new Error(`${target} is already there.`), { code: 'EEXIST' })
  if (ref.temp) {
    try {
      await rename(ref.path, target)
      return
    } catch (e) {
      if (e?.code !== 'EXDEV' && e?.code !== 'EPERM') throw e
    }
  }
  await copyFile(ref.path, target, exclusive ? 1 : 0)
  if (ref.temp) await rm(ref.path, { force: true }).catch(() => {})
}
