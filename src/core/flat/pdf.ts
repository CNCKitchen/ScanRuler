// SPDX-License-Identifier: AGPL-3.0-only
// A flatbed scan saved as PDF (issue 152). The page is a sheet of known size
// with the scan drawn on it, so the PDF says outright how large each pixel is
// on paper: the image's width in pixels against the width it is drawn at, in
// points of 1/72 inch. That is the scale a PNG's pHYs or a JPEG's JFIF header
// carries, and it is taken the same way — as the file's own, nominal claim.
//
// Only what a scanner writes is read: the first page, and on it the largest
// image drawn — its own pixels, not a rendering of the page, so the edges are
// found on exactly what the scanner saw. A JPEG (DCTDecode) is handed to the
// browser as it is; Flate-compressed samples are unpacked here. A drawing made
// of lines and text holds no image and is refused, as are the black-and-white
// codecs (CCITT fax, JBIG2) and JPEG 2000, which a browser does not decode.
//
// Parsing by hand, like the PNG and JPEG headers in ./image: a PDF library
// would render the page, which is more than is asked and less exact. Objects
// are found by scanning the file for them rather than through its
// cross-reference table — which survives a table that is out of date — and
// object streams are opened to find those packed into them.

import { inflateSync, unzlibSync } from 'fflate'
import { MAX_IMAGE_PIXELS, type PixelsPerMm } from './image'
import { MessageError, msg, type Message } from '../../i18n'

/** A stream this cannot unpack: why, said once the file's name is known. */
class Unread extends Error {
  constructor(readonly why: (name: string) => Message) {
    super('The stream is packed in a way this app does not read.') // i18n-ok: never shown — `why` is
  }
}

/** The scan a PDF holds, ready to be decoded and laid on the sheet. */
export interface PdfScan {
  /** The image's samples as stored: a JPEG for the browser to decode, or
   *  RGBA unpacked here. */
  pixels: { kind: 'jpeg'; bytes: Uint8Array } | { kind: 'rgba'; data: Uint8ClampedArray }
  /** The image as stored, in pixels. */
  width: number
  height: number
  /** How to draw the stored image so it stands as it does on the page — a
   *  canvas transform from stored pixels (y down) to shown ones — and the
   *  size it comes out at; null when it is stored that way already, or is
   *  drawn at an angle that is no quarter turn. */
  turn: { matrix: Matrix; width: number; height: number } | null
  /** Pixels per millimetre on paper, along the shown image's x and y. */
  pxPerMm: PixelsPerMm
  /** How many pages the file has; the first is read. */
  pages: number
}

/** A PDF transform [a b c d e f], and a canvas's in the same order. */
export type Matrix = [number, number, number, number, number, number]

const MM_PER_PT = 25.4 / 72

/** True when the bytes are a PDF: `%PDF-` within the first kilobyte, where a
 *  reader is required to look for it. */
export function isPdf(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 1024)
  for (let i = 0; i + 5 <= head.length; i++) {
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) return true
  }
  return false
}

/** The scan on the first page of a PDF, with the scale the page gives it.
 *  Throws, naming the file, when there is none this can read. */
export function pdfScan(name: string, bytes: Uint8Array): PdfScan {
  const doc = new PdfDocument(bytes)
  if (doc.encrypted) throw new MessageError(msg('flat.open.pdf.encrypted', { name }))
  const { page, pages } = doc.firstPage(name)
  const found = findImages(doc, page)
  if (found.length === 0) {
    throw new MessageError(msg('flat.open.pdf.noImage', { name }))
  }
  // The scan is the largest image; a scanner's layers or a logo come smaller.
  const size = (s: PdfStream) => intOf(doc.get(s.dict, 'Width')) * intOf(doc.get(s.dict, 'Height'))
  const { image, ctm } = found.reduce((a, b) => (size(b.image) > size(a.image) ? b : a))
  const width = intOf(doc.get(image.dict, 'Width'))
  const height = intOf(doc.get(image.dict, 'Height'))
  if (width <= 0 || height <= 0) throw new MessageError(msg('flat.open.pdf.noSize', { name }))
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new MessageError(msg('flat.open.tooLarge', { name, width, height, million: Math.round(MAX_IMAGE_PIXELS / 1e6) }))
  }

  // The image fills the unit square of the space it is drawn in, so the
  // transform's first two columns are its edges on the page, in points (or
  // in UserUnits of them).
  const unit = numOr(doc.get(page.dict, 'UserUnit'), 1)
  const u: [number, number] = [ctm[0] * unit, ctm[1] * unit]
  const v: [number, number] = [ctm[2] * unit, ctm[3] * unit]
  const uMm = Math.hypot(u[0], u[1]) * MM_PER_PT
  const vMm = Math.hypot(v[0], v[1]) * MM_PER_PT
  if (!(uMm > 0) || !(vMm > 0)) throw new MessageError(msg('flat.open.pdf.drawnNoSize', { name }))
  const along = { u: width / uMm, v: height / vMm }

  const turn = quarterTurn(u, v, page.rotate, width, height)
  const across = turn ? Math.abs(turn.matrix[0]) < 0.5 : false
  return {
    pixels: decodeImage(doc, image, page.resources, name, width, height),
    width,
    height,
    turn: turn && !isIdentity(turn.matrix) ? turn : null,
    pxPerMm: across ? { x: along.v, y: along.u } : { x: along.u, y: along.v },
    pages,
  }
}

// ---------------------------------------------------------------------------
// Objects

class Name {
  constructor(readonly name: string) {}
}
class Ref {
  constructor(
    readonly num: number,
    readonly gen: number,
  ) {}
}
class Str {
  constructor(readonly bytes: Uint8Array) {}
}
class Op {
  constructor(readonly op: string) {}
}
type Dict = Map<string, Value>
class PdfStream {
  constructor(
    readonly dict: Dict,
    /** The stream's bytes, found by its Length when that was given directly,
     *  else up to `endstream`. */
    public raw: Uint8Array,
    /** Where they start in the file, for a Length given by reference. */
    readonly start: number,
  ) {}
}
type Value = number | boolean | null | Name | Ref | Str | Value[] | Dict | PdfStream

const isDict = (v: Value | Op | undefined): v is Dict => v instanceof Map
const nameOf = (v: Value | undefined): string | null => (v instanceof Name ? v.name : null)
const intOf = (v: Value | undefined): number => (typeof v === 'number' ? Math.trunc(v) : 0)
const numOr = (v: Value | undefined, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

const WHITE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20])
const DELIM = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25])
const isRegular = (c: number) => !WHITE.has(c) && !DELIM.has(c)
const isDigit = (c: number) => c >= 0x30 && c <= 0x39

/** Reads PDF syntax from a run of bytes: objects in the file, or operands
 *  and operators in a content stream. */
class Lexer {
  pos: number
  constructor(
    readonly b: Uint8Array,
    pos = 0,
  ) {
    this.pos = pos
  }

  skipSpace(): void {
    const b = this.b
    while (this.pos < b.length) {
      const c = b[this.pos]
      if (WHITE.has(c)) this.pos++
      else if (c === 0x25) {
        while (this.pos < b.length && b[this.pos] !== 0x0a && b[this.pos] !== 0x0d) this.pos++
      } else break
    }
  }

  /** The next run of regular characters, without moving past it. */
  peekWord(): string {
    this.skipSpace()
    let end = this.pos
    while (end < this.b.length && isRegular(this.b[end])) end++
    return latin1(this.b, this.pos, end)
  }

  /** A value, or an operator (a bare word that is none of the keywords). */
  read(): Value | Op | undefined {
    this.skipSpace()
    const b = this.b
    if (this.pos >= b.length) return undefined
    const c = b[this.pos]
    if (c === 0x2f) return this.readName()
    if (c === 0x28) return this.readString()
    if (c === 0x3c) {
      if (b[this.pos + 1] === 0x3c) return this.readDict()
      return this.readHex()
    }
    if (c === 0x5b) {
      this.pos++
      const out: Value[] = []
      for (;;) {
        this.skipSpace()
        if (this.pos >= b.length) return out
        if (b[this.pos] === 0x5d) {
          this.pos++
          return out
        }
        const v = this.read()
        if (v === undefined) return out
        if (!(v instanceof Op)) out.push(v)
      }
    }
    if (c === 0x5d || c === 0x3e || c === 0x29 || c === 0x7b || c === 0x7d) {
      // Stray closer or a PostScript brace: step over it.
      this.pos++
      return this.read()
    }
    let end = this.pos
    while (end < b.length && isRegular(b[end])) end++
    const word = latin1(b, this.pos, end)
    this.pos = end
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      const n = Number(word)
      // `num gen R` is a reference.
      if (/^\d+$/.test(word)) {
        const save = this.pos
        this.skipSpace()
        let e2 = this.pos
        while (e2 < b.length && isDigit(b[e2])) e2++
        if (e2 > this.pos && (e2 >= b.length || !isRegular(b[e2]))) {
          const gen = Number(latin1(b, this.pos, e2))
          this.pos = e2
          this.skipSpace()
          if (b[this.pos] === 0x52 && (this.pos + 1 >= b.length || !isRegular(b[this.pos + 1]))) {
            this.pos++
            return new Ref(n, gen)
          }
        }
        this.pos = save
      }
      return n
    }
    if (word === 'true') return true
    if (word === 'false') return false
    if (word === 'null') return null
    if (word === '') {
      this.pos++
      return this.read()
    }
    return new Op(word)
  }

  private readName(): Name {
    const b = this.b
    this.pos++
    let s = ''
    while (this.pos < b.length && isRegular(b[this.pos])) {
      const c = b[this.pos]
      if (c === 0x23 && this.pos + 2 < b.length) {
        const hex = parseInt(latin1(b, this.pos + 1, this.pos + 3), 16)
        if (!Number.isNaN(hex)) {
          s += String.fromCharCode(hex)
          this.pos += 3
          continue
        }
      }
      s += String.fromCharCode(c)
      this.pos++
    }
    return new Name(s)
  }

  private readString(): Str {
    const b = this.b
    this.pos++
    const out: number[] = []
    let depth = 1
    while (this.pos < b.length) {
      const c = b[this.pos++]
      if (c === 0x5c) {
        const e = b[this.pos++]
        const simple: Record<number, number> = { 0x6e: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12 }
        if (e in simple) out.push(simple[e])
        else if (e >= 0x30 && e <= 0x37) {
          let v = e - 0x30
          for (let k = 0; k < 2 && b[this.pos] >= 0x30 && b[this.pos] <= 0x37; k++) v = v * 8 + (b[this.pos++] - 0x30)
          out.push(v & 0xff)
        } else if (e === 0x0d) {
          if (b[this.pos] === 0x0a) this.pos++
        } else if (e !== 0x0a) out.push(e)
      } else if (c === 0x28) {
        depth++
        out.push(c)
      } else if (c === 0x29) {
        if (--depth === 0) break
        out.push(c)
      } else out.push(c)
    }
    return new Str(Uint8Array.from(out))
  }

  private readHex(): Str {
    const b = this.b
    this.pos++
    const digits: number[] = []
    while (this.pos < b.length && b[this.pos] !== 0x3e) {
      const v = parseInt(String.fromCharCode(b[this.pos++]), 16)
      if (!Number.isNaN(v)) digits.push(v)
    }
    this.pos++
    if (digits.length % 2) digits.push(0)
    const out = new Uint8Array(digits.length / 2)
    for (let i = 0; i < out.length; i++) out[i] = (digits[2 * i] << 4) | digits[2 * i + 1]
    return new Str(out)
  }

  private readDict(): Dict {
    const b = this.b
    this.pos += 2
    const out: Dict = new Map()
    for (;;) {
      this.skipSpace()
      if (this.pos >= b.length) return out
      if (b[this.pos] === 0x3e && b[this.pos + 1] === 0x3e) {
        this.pos += 2
        return out
      }
      const key = this.read()
      if (key === undefined) return out
      if (!(key instanceof Name)) continue
      this.skipSpace()
      if (b[this.pos] === 0x3e && b[this.pos + 1] === 0x3e) continue
      const v = this.read()
      if (v === undefined) return out
      if (!(v instanceof Op)) out.set(key.name, v)
    }
  }
}

function latin1(b: Uint8Array, from: number, to: number): string {
  let s = ''
  for (let i = from; i < to; i++) s += String.fromCharCode(b[i])
  return s
}

/** Where `word` next occurs in `b` from `from` on, or -1. */
function indexOf(b: Uint8Array, word: string, from: number): number {
  const first = word.charCodeAt(0)
  outer: for (let i = b.indexOf(first, from); i >= 0 && i + word.length <= b.length; i = b.indexOf(first, i + 1)) {
    for (let k = 1; k < word.length; k++) if (b[i + k] !== word.charCodeAt(k)) continue outer
    return i
  }
  return -1
}

interface PageInfo {
  dict: Dict
  resources: Dict
  rotate: number
}

class PdfDocument {
  /** Each object by number, the latest definition in the file winning: an
   *  incremental update appends its new versions after the old. */
  private readonly objects = new Map<number, { at: number; value: Value }>()
  private readonly trailers: Dict[] = []

  constructor(readonly bytes: Uint8Array) {
    this.scan()
    this.openObjectStreams()
    this.readTrailers()
  }

  get encrypted(): boolean {
    return this.trailers.some((t) => t.has('Encrypt'))
  }

  /** Follows a reference to what it names; anything else is itself. */
  resolve(v: Value | undefined, depth = 0): Value | undefined {
    if (v instanceof Ref && depth < 16) return this.resolve(this.objects.get(v.num)?.value ?? null, depth + 1)
    return v
  }

  get(d: Dict, key: string): Value | undefined {
    return this.resolve(d.get(key))
  }

  dict(d: Dict, key: string): Dict | null {
    const v = this.get(d, key)
    return isDict(v) ? v : v instanceof PdfStream ? v.dict : null
  }

  /** The stream's bytes with its filters undone, up to the image codecs —
   *  DCT, JPX, CCITT and JBIG2 — which are left in place and named. */
  data(s: PdfStream): { bytes: Uint8Array; codec: string | null } {
    // A Length given by reference is known only once every object is.
    const length = this.get(s.dict, 'Length')
    if (s.dict.get('Length') instanceof Ref && typeof length === 'number' && length >= 0 && s.start + length <= this.bytes.length) {
      s.raw = this.bytes.subarray(s.start, s.start + length)
    }
    const filters = this.listOf(s.dict, 'Filter').map(nameOf)
    const parms = this.listOf(s.dict, 'DecodeParms')
    let bytes = s.raw
    for (let i = 0; i < filters.length; i++) {
      const f = filters[i]
      const p = this.resolve(parms[i])
      if (f === 'FlateDecode' || f === 'Fl') bytes = unpredict(inflate(bytes), isDict(p) ? (k) => numOr(this.get(p, k), NaN) : () => NaN)
      else if (f === 'DCTDecode' || f === 'DCT' || f === 'JPXDecode' || f === 'CCITTFaxDecode' || f === 'CCF' || f === 'JBIG2Decode') {
        return { bytes, codec: f }
      } else throw new Unread(f ? (name) => msg('flat.open.pdf.filter', { name, filter: f }) : (name) => msg('flat.open.pdf.filter.unknown', { name }))
    }
    return { bytes, codec: null }
  }

  /** A key's value as a list: an array as it is, one value as a list of it. */
  listOf(d: Dict, key: string): Value[] {
    const v = this.get(d, key)
    if (v === undefined || v === null) return []
    return Array.isArray(v) ? v.map((x) => this.resolve(x) ?? null) : [v]
  }

  firstPage(name: string): { page: PageInfo; pages: number } {
    const root = this.catalog()
    const tree = root && this.dict(root, 'Pages')
    if (!tree) throw new MessageError(msg('flat.open.pdf.noPages', { name }))
    const pages = Math.max(1, intOf(this.get(tree, 'Count')))
    // Down the tree to the first leaf, taking what a page inherits.
    let node: Dict = tree
    let resources = this.dict(node, 'Resources')
    let rotate = numOr(this.get(node, 'Rotate'), 0)
    const seen = new Set<Dict>()
    while (nameOf(this.get(node, 'Type')) !== 'Page' && this.get(node, 'Kids') !== undefined) {
      if (seen.has(node) || seen.size > 64) throw new MessageError(msg('flat.open.pdf.loop', { name }))
      seen.add(node)
      const kids = this.listOf(node, 'Kids').filter(isDict)
      if (kids.length === 0) throw new MessageError(msg('flat.open.pdf.noPages', { name }))
      node = kids[0]
      resources = this.dict(node, 'Resources') ?? resources
      rotate = numOr(this.get(node, 'Rotate'), rotate)
    }
    return { page: { dict: node, resources: resources ?? new Map(), rotate: (((Math.round(rotate / 90) * 90) % 360) + 360) % 360 }, pages }
  }

  /** The document catalog: named by the last trailer that names one, or
   *  else the last object that says it is one. */
  private catalog(): Dict | null {
    for (let i = this.trailers.length - 1; i >= 0; i--) {
      const root = this.get(this.trailers[i], 'Root')
      if (isDict(root)) return root
    }
    let best: { at: number; value: Dict } | null = null
    for (const o of this.objects.values()) {
      if (isDict(o.value) && nameOf(o.value.get('Type')) === 'Catalog' && (!best || o.at > best.at)) best = { at: o.at, value: o.value }
    }
    return best?.value ?? null
  }

  /** Every `num gen obj` in the file, stepping over stream contents so
   *  nothing inside a scan's bytes is taken for an object. */
  private scan(): void {
    const b = this.bytes
    let at = 0
    for (;;) {
      const hit = indexOf(b, 'obj', at)
      if (hit < 0) break
      at = hit + 3
      if (at < b.length && isRegular(b[at])) continue
      // Back over `gen` and `num`.
      let p = hit - 1
      if (p < 0 || !WHITE.has(b[p])) continue
      while (p >= 0 && WHITE.has(b[p])) p--
      const genEnd = p + 1
      while (p >= 0 && isDigit(b[p])) p--
      const genStart = p + 1
      if (genStart === genEnd || p < 0 || !WHITE.has(b[p])) continue
      while (p >= 0 && WHITE.has(b[p])) p--
      const numEnd = p + 1
      while (p >= 0 && isDigit(b[p])) p--
      const numStart = p + 1
      if (numStart === numEnd || (p >= 0 && isRegular(b[p]))) continue
      const num = Number(latin1(b, numStart, numEnd))
      const lex = new Lexer(b, at)
      const value = lex.read()
      if (value === undefined || value instanceof Op) continue
      let stored: Value = value
      if (isDict(value) && lex.peekWord() === 'stream') {
        const stream = this.streamAt(value, lex.pos + 6)
        stored = stream
        at = stream.start + stream.raw.length
      } else at = lex.pos
      this.objects.set(num, { at: numStart, value: stored })
    }
  }

  private streamAt(dict: Dict, afterKeyword: number): PdfStream {
    const b = this.bytes
    let start = afterKeyword
    if (b[start] === 0x0d) start++
    if (b[start] === 0x0a) start++
    const length = dict.get('Length')
    if (typeof length === 'number' && length >= 0 && start + length <= b.length) {
      const tail = new Lexer(b, start + length)
      if (tail.peekWord().startsWith('endstream')) return new PdfStream(dict, b.subarray(start, start + length), start)
    }
    let end = indexOf(b, 'endstream', start)
    if (end < 0) end = b.length
    let stop = end
    if (stop > start && b[stop - 1] === 0x0a) stop--
    if (stop > start && b[stop - 1] === 0x0d) stop--
    return new PdfStream(dict, b.subarray(start, stop), start)
  }

  /** The objects packed into object streams (PDF 1.5 on), each counted as
   *  defined where its stream is. */
  private openObjectStreams(): void {
    const containers = [...this.objects.values()].filter(
      (o): o is { at: number; value: PdfStream } => o.value instanceof PdfStream && nameOf(o.value.dict.get('Type')) === 'ObjStm',
    )
    for (const { at, value } of containers.sort((a, b) => a.at - b.at)) {
      let bytes: Uint8Array
      try {
        const d = this.data(value)
        if (d.codec) continue
        bytes = d.bytes
      } catch {
        continue
      }
      const n = intOf(this.get(value.dict, 'N'))
      const first = intOf(this.get(value.dict, 'First'))
      const head = new Lexer(bytes)
      for (let i = 0; i < n; i++) {
        const num = head.read()
        const offset = head.read()
        if (typeof num !== 'number' || typeof offset !== 'number') break
        const known = this.objects.get(num)
        if (known && known.at > at) continue
        const v = new Lexer(bytes, first + offset).read()
        if (v !== undefined && !(v instanceof Op)) this.objects.set(num, { at, value: v })
      }
    }
  }

  /** The `trailer` dictionaries, and the cross-reference streams that stand
   *  in for them, in file order. */
  private readTrailers(): void {
    const found: { at: number; dict: Dict }[] = []
    const b = this.bytes
    for (let at = indexOf(b, 'trailer', 0); at >= 0; at = indexOf(b, 'trailer', at + 7)) {
      const v = new Lexer(b, at + 7).read()
      if (isDict(v)) found.push({ at, dict: v })
    }
    for (const o of this.objects.values()) {
      if (o.value instanceof PdfStream && nameOf(o.value.dict.get('Type')) === 'XRef') found.push({ at: o.at, dict: o.value.dict })
    }
    // A file cut short of its trailer still names its catalog by type: see
    // catalog().
    this.trailers.push(...found.sort((x, y) => x.at - y.at).map((f) => f.dict))
  }
}

function inflate(bytes: Uint8Array): Uint8Array {
  try {
    return unzlibSync(bytes)
  } catch {
    // A stream whose checksum or header is off still inflates as raw deflate.
    return inflateSync(bytes.subarray(2))
  }
}

/** Undoes a Flate predictor: PNG's per-row filters (10 and up) or TIFF's
 *  horizontal differencing (2). */
function unpredict(bytes: Uint8Array, parm: (key: string) => number): Uint8Array {
  const predictor = Number.isNaN(parm('Predictor')) ? 1 : parm('Predictor')
  if (predictor <= 1) return bytes
  const colors = Number.isNaN(parm('Colors')) ? 1 : parm('Colors')
  const bpc = Number.isNaN(parm('BitsPerComponent')) ? 8 : parm('BitsPerComponent')
  const columns = Number.isNaN(parm('Columns')) ? 1 : parm('Columns')
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8))
  const row = Math.ceil((colors * bpc * columns) / 8)
  if (predictor === 2) {
    if (bpc !== 8) throw new Unread((name) => msg('flat.open.pdf.predictor', { name }))
    const out = bytes.slice()
    for (let r = 0; r + row <= out.length; r += row) for (let i = colors; i < row; i++) out[r + i] = (out[r + i] + out[r + i - colors]) & 0xff
    return out
  }
  const rows = Math.floor(bytes.length / (row + 1))
  const out = new Uint8Array(rows * row)
  for (let r = 0; r < rows; r++) {
    const filter = bytes[r * (row + 1)]
    const src = r * (row + 1) + 1
    const dst = r * row
    for (let i = 0; i < row; i++) {
      const x = bytes[src + i]
      const a = i >= bpp ? out[dst + i - bpp] : 0
      const up = r > 0 ? out[dst - row + i] : 0
      const ul = r > 0 && i >= bpp ? out[dst - row + i - bpp] : 0
      let v: number
      switch (filter) {
        case 1: v = x + a; break
        case 2: v = x + up; break
        case 3: v = x + ((a + up) >> 1); break
        case 4: {
          const pa = Math.abs(up - ul)
          const pb = Math.abs(a - ul)
          const pc = Math.abs(a + up - 2 * ul)
          v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : ul)
          break
        }
        default: v = x
      }
      out[dst + i] = v & 0xff
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// The page's content: where each image is drawn

/** m × n, in PDF's row-vector convention: m applied first, then n. */
function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ]
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function matrixOf(v: Value | undefined): Matrix | null {
  if (!Array.isArray(v) || v.length !== 6 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) return null
  return v as Matrix
}

/** Every image the page draws, with the transform it is drawn under —
 *  through form XObjects too, which some writers wrap a page's content in. */
function findImages(doc: PdfDocument, page: PageInfo): { image: PdfStream; ctm: Matrix }[] {
  const out: { image: PdfStream; ctm: Matrix }[] = []
  const contents = doc.listOf(page.dict, 'Contents').filter((c): c is PdfStream => c instanceof PdfStream)
  const parts: Uint8Array[] = []
  for (const c of contents) {
    try {
      const d = doc.data(c)
      if (!d.codec) parts.push(d.bytes, Uint8Array.of(0x0a))
    } catch {
      // A content stream that cannot be read draws nothing found here.
    }
  }
  const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    joined.set(p, o)
    o += p.length
  }
  walk(doc, joined, page.resources, IDENTITY, out, new Set())
  return out
}

function walk(
  doc: PdfDocument,
  content: Uint8Array,
  resources: Dict,
  base: Matrix,
  out: { image: PdfStream; ctm: Matrix }[],
  open: Set<PdfStream>,
): void {
  const lex = new Lexer(content)
  const stack: Matrix[] = []
  let ctm = base
  let operands: Value[] = []
  for (;;) {
    const t = lex.read()
    if (t === undefined) break
    if (!(t instanceof Op)) {
      operands.push(t)
      continue
    }
    switch (t.op) {
      case 'q':
        stack.push(ctm)
        break
      case 'Q':
        ctm = stack.pop() ?? base
        break
      case 'cm': {
        const m = matrixOf(operands.slice(-6))
        if (m) ctm = multiply(m, ctm)
        break
      }
      case 'Do': {
        const key = nameOf(operands[operands.length - 1])
        const xobjects = key ? doc.dict(resources, 'XObject') : null
        const x = xobjects && key ? doc.get(xobjects, key) : undefined
        if (!(x instanceof PdfStream)) break
        const subtype = nameOf(doc.get(x.dict, 'Subtype'))
        if (subtype === 'Image') {
          if (doc.get(x.dict, 'ImageMask') !== true) out.push({ image: x, ctm })
        } else if (subtype === 'Form' && !open.has(x) && open.size < 8) {
          try {
            const d = doc.data(x)
            if (d.codec) break
            open.add(x)
            walk(doc, d.bytes, doc.dict(x.dict, 'Resources') ?? resources, multiply(matrixOf(doc.get(x.dict, 'Matrix')) ?? IDENTITY, ctm), out, open)
            open.delete(x)
          } catch {
            // A form that cannot be read draws nothing found here.
          }
        }
        break
      }
      case 'BI':
        skipInlineImage(lex)
        break
    }
    operands = []
  }
}

/** Past an inline image: its dictionary, `ID`, its bytes, `EI`. */
function skipInlineImage(lex: Lexer): void {
  const b = lex.b
  const id = indexOf(b, 'ID', lex.pos)
  if (id < 0) {
    lex.pos = b.length
    return
  }
  for (let at = indexOf(b, 'EI', id + 3); at >= 0; at = indexOf(b, 'EI', at + 2)) {
    if (WHITE.has(b[at - 1]) && (at + 2 >= b.length || !isRegular(b[at + 2]))) {
      lex.pos = at + 2
      return
    }
  }
  lex.pos = b.length
}

// ---------------------------------------------------------------------------
// Orientation

/** The canvas transform that stands the stored image up as the page shows
 *  it, when its edges lie along the page's within a degree; else null. `u`
 *  and `v` are the image's edges on the page (y up), and the page turns
 *  `rotate` degrees clockwise to be shown. */
function quarterTurn(u: [number, number], v: [number, number], rotate: number, width: number, height: number): PdfScan['turn'] {
  const r = (rotate * Math.PI) / 180
  // A clockwise turn of the shown page, as a vector in it.
  const turned = (p: [number, number]): [number, number] => [p[0] * Math.cos(r) + p[1] * Math.sin(r), -p[0] * Math.sin(r) + p[1] * Math.cos(r)]
  const axis = (p: [number, number]): [number, number] | null => {
    const tol = Math.tan(Math.PI / 180)
    if (Math.abs(p[1]) <= Math.abs(p[0]) * tol) return [Math.sign(p[0]), 0]
    if (Math.abs(p[0]) <= Math.abs(p[1]) * tol) return [0, Math.sign(p[1])]
    return null
  }
  const ux = axis(turned(u))
  const vx = axis(turned(v))
  if (!ux || !vx || ux[0] * vx[0] + ux[1] * vx[1] !== 0) return null
  // Stored pixel (x, y), y counted down from the top row, lies on the shown
  // page (y up) at ux·x + vx·(height − y); shown on a canvas, y runs down.
  const corners = [
    [vx[0] * height, vx[1] * height],
    [ux[0] * width + vx[0] * height, ux[1] * width + vx[1] * height],
    [0, 0],
    [ux[0] * width, ux[1] * width],
  ]
  const minX = Math.min(...corners.map((c) => c[0]))
  const maxY = Math.max(...corners.map((c) => c[1]))
  const across = ux[0] === 0
  // `+ 0` makes a negative zero a plain one.
  const matrix = [ux[0], -ux[1], -vx[0], vx[1], vx[0] * height - minX, maxY - vx[1] * height].map((x) => x + 0) as Matrix
  return {
    matrix,
    width: across ? height : width,
    height: across ? width : height,
  }
}

function isIdentity(m: readonly number[]): boolean {
  return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0
}

// ---------------------------------------------------------------------------
// Samples

function decodeImage(doc: PdfDocument, image: PdfStream, resources: Dict, name: string, width: number, height: number): PdfScan['pixels'] {
  let data: { bytes: Uint8Array; codec: string | null }
  try {
    data = doc.data(image)
  } catch (e) {
    if (e instanceof Unread) throw new MessageError(e.why(name))
    throw new MessageError(msg('flat.open.pdf.unreadable', { name, why: e instanceof Error ? e.message : String(e) }))
  }
  if (data.codec === 'DCTDecode' || data.codec === 'DCT') return { kind: 'jpeg', bytes: data.bytes }
  if (data.codec === 'CCITTFaxDecode' || data.codec === 'CCF' || data.codec === 'JBIG2Decode') {
    throw new MessageError(msg('flat.open.pdf.bilevel', { name, codec: data.codec.replace('Decode', '') }))
  }
  if (data.codec === 'JPXDecode') throw new MessageError(msg('flat.open.pdf.jpeg2000', { name }))

  const space = colorSpace(doc, doc.get(image.dict, 'ColorSpace') ?? doc.get(image.dict, 'CS'), resources)
  if (!space) throw new MessageError(msg('flat.open.pdf.colourSpace', { name }))
  const bpc = intOf(doc.get(image.dict, 'BitsPerComponent')) || 8
  if (![1, 2, 4, 8, 16].includes(bpc)) throw new MessageError(msg('flat.open.pdf.bits', { name, bits: bpc }))
  const decodeArr = doc.get(image.dict, 'Decode')
  const decode = Array.isArray(decodeArr) && decodeArr.every((x) => typeof x === 'number') ? (decodeArr as number[]) : null
  return { kind: 'rgba', data: toRgba(data.bytes, width, height, bpc, space, decode) }
}

/** A colour space as what each sample turns into: so many components, and
 *  how a pixel's components (0..1 each, or a palette index) become RGB. */
type Space =
  | { kind: 'gray' | 'rgb' | 'cmyk'; n: number }
  | { kind: 'indexed'; n: 1; base: 'gray' | 'rgb' | 'cmyk'; hival: number; lookup: Uint8Array }

function colorSpace(doc: PdfDocument, v: Value | undefined, resources: Dict, depth = 0): Space | null {
  if (depth > 4) return null
  const device = (n: string | null): Space | null => {
    if (n === 'DeviceGray' || n === 'G' || n === 'CalGray') return { kind: 'gray', n: 1 }
    if (n === 'DeviceRGB' || n === 'RGB' || n === 'CalRGB') return { kind: 'rgb', n: 3 }
    if (n === 'DeviceCMYK' || n === 'CMYK') return { kind: 'cmyk', n: 4 }
    return null
  }
  if (v instanceof Name) {
    const d = device(v.name)
    if (d) return d
    // A name of the page's own, in its ColorSpace resources.
    const named = doc.dict(resources, 'ColorSpace')
    return named ? colorSpace(doc, doc.get(named, v.name), resources, depth + 1) : null
  }
  if (!Array.isArray(v) || v.length === 0) return null
  const family = nameOf(doc.resolve(v[0]))
  if (family === 'CalGray' || family === 'CalRGB') return device(family)
  if (family === 'ICCBased') {
    const profile = doc.resolve(v[1])
    const n = profile instanceof PdfStream ? intOf(doc.get(profile.dict, 'N')) : 0
    return n === 1 ? { kind: 'gray', n: 1 } : n === 3 ? { kind: 'rgb', n: 3 } : n === 4 ? { kind: 'cmyk', n: 4 } : null
  }
  if (family === 'Indexed' || family === 'I') {
    const base = colorSpace(doc, doc.resolve(v[1]), resources, depth + 1)
    if (!base || base.kind === 'indexed') return null
    const hival = intOf(doc.resolve(v[2]))
    const raw = doc.resolve(v[3])
    let lookup: Uint8Array | null = null
    if (raw instanceof Str) lookup = raw.bytes
    else if (raw instanceof PdfStream) {
      const d = doc.data(raw)
      if (!d.codec) lookup = d.bytes
    }
    return lookup ? { kind: 'indexed', n: 1, base: base.kind, hival, lookup } : null
  }
  return null
}

/** Unpacks samples, row by byte-aligned row, into RGBA. */
function toRgba(bytes: Uint8Array, width: number, height: number, bpc: number, space: Space, decode: number[] | null): Uint8ClampedArray {
  const n = space.n
  const rowBytes = Math.ceil((width * n * bpc) / 8)
  const out = new Uint8ClampedArray(width * height * 4)
  // What a scanner writes, 8-bit grey or RGB as it is, goes straight across.
  if (bpc === 8 && !decode && (space.kind === 'gray' || space.kind === 'rgb')) {
    for (let y = 0; y < height; y++) {
      let i = y * rowBytes
      let o = y * width * 4
      for (let x = 0; x < width; x++, o += 4) {
        if (n === 1) {
          const g = bytes[i++] ?? 0
          out[o] = out[o + 1] = out[o + 2] = g
        } else {
          out[o] = bytes[i++] ?? 0
          out[o + 1] = bytes[i++] ?? 0
          out[o + 2] = bytes[i++] ?? 0
        }
        out[o + 3] = 255
      }
    }
    return out
  }
  const max = 2 ** bpc - 1
  // Each component's sample mapped through Decode: 0..1, or a palette's index.
  const range = (c: number): [number, number] => (decode ? [decode[2 * c], decode[2 * c + 1]] : space.kind === 'indexed' ? [0, max] : [0, 1])
  const ranges = Array.from({ length: n }, (_, c) => range(c))
  const sample = (row: number, i: number): number => {
    if (bpc === 8) return bytes[row + i] ?? 0
    if (bpc === 16) return ((bytes[row + 2 * i] ?? 0) << 8) | (bytes[row + 2 * i + 1] ?? 0)
    const bit = i * bpc
    return ((bytes[row + (bit >> 3)] ?? 0) >> (8 - bpc - (bit & 7))) & max
  }
  const comps = new Float64Array(n)
  for (let y = 0; y < height; y++) {
    const row = y * rowBytes
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < n; c++) {
        const [lo, hi] = ranges[c]
        comps[c] = lo + (sample(row, x * n + c) * (hi - lo)) / max
      }
      let rgb: [number, number, number]
      if (space.kind === 'indexed') {
        const bn = space.base === 'gray' ? 1 : space.base === 'rgb' ? 3 : 4
        const at = Math.max(0, Math.min(space.hival, Math.round(comps[0]))) * bn
        rgb = rgbOf(space.base, Array.from({ length: bn }, (_, k) => (space.lookup[at + k] ?? 0) / 255))
      } else rgb = rgbOf(space.kind, comps)
      const o = (y * width + x) * 4
      out[o] = rgb[0] * 255
      out[o + 1] = rgb[1] * 255
      out[o + 2] = rgb[2] * 255
      out[o + 3] = 255
    }
  }
  return out
}

function rgbOf(kind: 'gray' | 'rgb' | 'cmyk', c: ArrayLike<number>): [number, number, number] {
  if (kind === 'gray') return [c[0], c[0], c[0]]
  if (kind === 'rgb') return [c[0], c[1], c[2]]
  const k = 1 - c[3]
  return [(1 - c[0]) * k, (1 - c[1]) * k, (1 - c[2]) * k]
}
