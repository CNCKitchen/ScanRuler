// SPDX-License-Identifier: AGPL-3.0-only
// PLY in all three encodings — ASCII, and binary of either byte order — read
// for vertex positions, per-vertex colours and face lists; the other
// properties a scanner writes are stepped over. A file with no faces is a
// point cloud and is read for its normals too, or refused when it has none.
// One header comment is honoured besides: a file that says its winding is
// settled (PLY_KEEP_WINDING) keeps it as written instead of having it guessed
// again.
// A body is read a run of vertices at a time from a ByteSource, so a cloud
// past the 2 GiB a browser reads in one piece opens too, and is thinned as
// it is read when asked (thin.ts).

import { MessageError, msg, type Words as Said } from '../../i18n'
import type { ParsedMesh } from '../types'
import { gatherIndices, TEXT_CHUNK, Words } from './textChunks'
import { READ_CHUNK, sourceOf, type ByteSource } from './byteSource'
import { Thinning, thinTarget, type CloudReadOptions } from './thin'

interface PlyProperty {
  name: string
  type: string
  list: boolean
  countType?: string
  itemType?: string
}

export interface PlyElement {
  name: string
  count: number
  props: PlyProperty[]
}

const TYPE_SIZE: Record<string, number> = {
  char: 1, int8: 1, uchar: 1, uint8: 1,
  short: 2, int16: 2, ushort: 2, uint16: 2,
  int: 4, int32: 4, uint: 4, uint32: 4,
  float: 4, float32: 4, double: 8, float64: 8,
}

/**
 * The header comment by which a PLY says its triangles already face the way
 * they are meant to — written by ScanRuler for a mesh it read once and had
 * the winding of settled then. Read back, the winding is kept as written
 * instead of judged again (see geometry/normals). Only a closed mesh is
 * judged now — an open piece keeps its winding anyway — so the header
 * settles the rarer case of a closed one its maker wound as it is.
 */
export const PLY_KEEP_WINDING = 'ScanRuler: keep winding' // i18n-ok: a comment written into the file

function checkType(type: string | undefined): void {
  if (type === undefined || !Object.hasOwn(TYPE_SIZE, type)) throw new MessageError(msg('parse.ply.type', { type: String(type) }))
}

/** Where an element's colour properties sit, under the names scanners and
 *  MeshLab write them; null when any of the three is missing. */
function colorProps(el: PlyElement): [number, number, number] | null {
  const find = (names: string[]) => el.props.findIndex((p) => !p.list && names.includes(p.name))
  const r = find(['red', 'r', 'diffuse_red'])
  const g = find(['green', 'g', 'diffuse_green'])
  const b = find(['blue', 'b', 'diffuse_blue'])
  return r < 0 || g < 0 || b < 0 ? null : [r, g, b]
}

/** Where an element's normal properties sit; null when any is missing. */
function normalProps(el: PlyElement): [number, number, number] | null {
  const find = (name: string) => el.props.findIndex((p) => !p.list && p.name === name)
  const x = find('nx')
  const y = find('ny')
  const z = find('nz')
  return x < 0 || y < 0 || z < 0 ? null : [x, y, z]
}

/** A colour channel as a byte: floats run 0…1, integer types 0…255. */
function channel(v: number, type: string): number {
  const byte = type.startsWith('float') || type === 'double' ? v * 255 : v
  return Math.max(0, Math.min(255, Math.round(byte)))
}

/** Puts the colours on the mesh when they say something: as for 3MF, a
 *  single colour on every vertex is an exporter's default, not the part's. */
function withColors(mesh: ParsedMesh, colors: Uint8Array | null): ParsedMesh {
  if (!colors) return mesh
  for (let i = 3; i < colors.length; i++) {
    if (colors[i] !== colors[i % 3]) {
      mesh.colors = colors
      break
    }
  }
  return mesh
}

/** The fewest bytes one item of the element can take: its fixed properties
 *  and the count of each list, with every list empty. */
function minStride(el: PlyElement): number {
  let stride = 0
  for (const p of el.props) stride += TYPE_SIZE[p.list ? p.countType! : p.type]
  return stride
}

/** Refuses an element the rest of the file cannot hold. Checked before the
 *  element is read, so a header count no file backs up allocates nothing,
 *  and an element with no properties cannot loop on without reading. */
function checkRoom(el: PlyElement, perItem: number, left: number): void {
  if (el.count > 0 && perItem === 0) throw new Error(`PLY element "${el.name}" has a count but no properties.`)
  if (el.count * perItem > left) throw new Error(`PLY element "${el.name}" counts more items than the file holds.`)
}

/** A list length; a negative one would step the reading backwards. */
function listLength(n: number): number {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Invalid PLY list length ${n}.`)
  return n
}

function readScalar(dv: DataView, off: number, type: string, little: boolean): number {
  switch (type) {
    case 'char': case 'int8': return dv.getInt8(off)
    case 'uchar': case 'uint8': return dv.getUint8(off)
    case 'short': case 'int16': return dv.getInt16(off, little)
    case 'ushort': case 'uint16': return dv.getUint16(off, little)
    case 'int': case 'int32': return dv.getInt32(off, little)
    case 'uint': case 'uint32': return dv.getUint32(off, little)
    case 'float': case 'float32': return dv.getFloat32(off, little)
    case 'double': case 'float64': return dv.getFloat64(off, little)
    default: throw new MessageError(msg('parse.ply.type', { type: String(type) }))
  }
}

/** What a PLY's header says: its encoding, its elements, where its body
 *  starts, and whether its winding is settled. */
export interface PlyHeader {
  format: string
  keepWinding: boolean
  elements: PlyElement[]
  bodyStart: number
}

/** How far into a file its header may reach. */
export const PLY_HEADER_LIMIT = 64 * 1024

/** The header, read off the file's first bytes (PLY_HEADER_LIMIT of them do). */
export function readPlyHeader(bytes: Uint8Array): PlyHeader {
  // Locate "end_header" plus its newline in the raw bytes. The body offset
  // must not come from decoded text: a multi-byte character in a comment
  // would put every character index off its byte.
  const headerLimit = Math.min(bytes.length, PLY_HEADER_LIMIT)
  const endTag = indexOfAscii(bytes, 'end_header', headerLimit)
  const isPly = bytes[0] === 0x70 && bytes[1] === 0x6c && bytes[2] === 0x79
  if (!isPly || endTag < 0) throw new MessageError(msg('parse.ply.invalid'))
  let bodyStart = endTag
  while (bodyStart < headerLimit && bytes[bodyStart] !== 0x0a) bodyStart++
  bodyStart++
  const header = new TextDecoder().decode(bytes.subarray(0, endTag))

  let format = ''
  let keepWinding = false
  const elements: PlyElement[] = []
  for (const rawLine of header.split('\n')) {
    const parts = rawLine.trim().split(/\s+/)
    if (parts[0] === 'format') format = parts[1]
    else if (parts[0] === 'comment') {
      if (parts.slice(1).join(' ') === PLY_KEEP_WINDING) keepWinding = true
    } else if (parts[0] === 'element') {
      // The counts drive every loop and allocation below, so a sign, a
      // fraction or a number past safe integers is refused here.
      const count = Number(parts[2])
      if (!/^\d+$/.test(parts[2] ?? '') || !Number.isSafeInteger(count)) {
        throw new Error(`PLY element "${parts[1]}" has an invalid count "${parts[2]}".`)
      }
      elements.push({ name: parts[1], count, props: [] })
    } else if (parts[0] === 'property') {
      const el = elements[elements.length - 1]
      if (!el) continue
      // Every type is checked against the table here: an unknown one would
      // give NaN strides and offsets, which DataView reads as offset 0, so
      // the file would turn into garbage geometry rather than an error.
      if (parts[1] === 'list') {
        checkType(parts[2])
        checkType(parts[3])
        if (/^(float|double)/.test(parts[2])) throw new Error(`PLY list count type "${parts[2]}" is not an integer type.`)
        el.props.push({ name: parts[4], type: 'list', list: true, countType: parts[2], itemType: parts[3] })
      } else {
        checkType(parts[1])
        el.props.push({ name: parts[2], type: parts[1], list: false })
      }
    }
  }
  return { format, keepWinding, elements, bodyStart }
}

/** The points a PLY's header counts when it is a point cloud — vertices and
 *  no faces — or null for a mesh. */
export function plyCloudPoints(header: PlyHeader): number | null {
  const vertexEl = header.elements.find((e) => e.name === 'vertex')
  const faceEl = header.elements.find((e) => e.name === 'face')
  if (!vertexEl || (faceEl && faceEl.count > 0)) return null
  return vertexEl.count
}

/** A PLY read from memory or a piece at a time (see byteSource). A point
 *  cloud of more than `maxPoints` is thinned evenly to that many as it is
 *  read (see thin.ts); a mesh is read whole whatever it says. */
export function parsePLY(input: ArrayBuffer | ByteSource, onProgress?: (text: Said) => void, options: CloudReadOptions = {}): ParsedMesh {
  const src = sourceOf(input)
  const { format, keepWinding, elements, bodyStart } = readPlyHeader(src.read(0, PLY_HEADER_LIMIT))

  const vertexEl = elements.find((e) => e.name === 'vertex')
  const faceEl = elements.find((e) => e.name === 'face')
  if (!vertexEl) throw new MessageError(msg('parse.ply.noVertexElement'))
  const cloud = !faceEl || faceEl.count === 0
  if (cloud && !normalProps(vertexEl)) {
    throw new MessageError(msg('parse.ply.cloudNoNormals'))
  }
  const target = cloud ? thinTarget(options.maxPoints) ?? 0 : 0

  const little = format === 'binary_little_endian'
  if (format !== 'ascii' && !little && format !== 'binary_big_endian') throw new MessageError(msg('parse.ply.format', { format: String(format) }))
  const mesh = format === 'ascii'
    ? parseAsciiBody(src, bodyStart, elements, cloud, target, options.chunk ?? TEXT_CHUNK, onProgress)
    : parseBinaryBody(src, bodyStart, elements, little, cloud, target, options.chunk ?? READ_CHUNK, onProgress)
  if (keepWinding) mesh.keepWinding = true
  return mesh
}

function indexOfAscii(bytes: Uint8Array, needle: string, limit: number): number {
  outer: for (let i = 0; i + needle.length <= limit; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (bytes[i + j] !== needle.charCodeAt(j)) continue outer
    }
    return i
  }
  return -1
}

const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

function parseBinaryBody(
  src: ByteSource,
  bodyStart: number,
  elements: PlyElement[],
  little: boolean,
  cloud: boolean,
  target: number,
  chunk: number,
  onProgress?: (text: Said) => void,
): ParsedMesh {
  let off = bodyStart
  let positions: Float32Array | null = null
  let colors: Uint8Array | null = null
  let normals: Float32Array | null = null
  let indices = new Uint32Array(0)

  for (const el of elements) {
    checkRoom(el, minStride(el), src.size - off)
    if (el.name === 'vertex') {
      const xi = el.props.findIndex((p) => p.name === 'x')
      const yi = el.props.findIndex((p) => p.name === 'y')
      const zi = el.props.findIndex((p) => p.name === 'z')
      if (xi < 0 || yi < 0 || zi < 0) throw new MessageError(msg('parse.ply.missingXyz'))
      const hasList = el.props.some((p) => p.list)
      // Only a cloud is thinned: a mesh's faces number its vertices.
      const thin = new Thinning(el.count, cloud ? target : 0)
      positions = new Float32Array(thin.kept * 3)
      const rgb = colorProps(el)
      if (rgb) colors = new Uint8Array(thin.kept * 3)
      const nrm = cloud ? normalProps(el) : null
      if (nrm) normals = new Float32Array(thin.kept * 3)
      let w = 0
      if (!hasList) {
        // Fixed stride: a run of whole vertices read at a time.
        let stride = 0
        const offsets: number[] = []
        for (const p of el.props) {
          offsets.push(stride)
          stride += TYPE_SIZE[p.type]
        }
        const per = Math.max(1, Math.floor(chunk / stride))
        for (let first = 0; first < el.count; first += per) {
          const n = Math.min(per, el.count - first)
          const dv = viewOf(src.read(off + first * stride, off + (first + n) * stride))
          for (let j = 0; j < n; j++) {
            if (!thin.keep()) continue
            const base = j * stride
            positions[w * 3] = readScalar(dv, base + offsets[xi], el.props[xi].type, little)
            positions[w * 3 + 1] = readScalar(dv, base + offsets[yi], el.props[yi].type, little)
            positions[w * 3 + 2] = readScalar(dv, base + offsets[zi], el.props[zi].type, little)
            if (rgb) {
              for (let c = 0; c < 3; c++) {
                const type = el.props[rgb[c]].type
                colors![w * 3 + c] = channel(readScalar(dv, base + offsets[rgb[c]], type, little), type)
              }
            }
            if (nrm) {
              for (let c = 0; c < 3; c++) {
                normals![w * 3 + c] = readScalar(dv, base + offsets[nrm[c]], el.props[nrm[c]].type, little)
              }
            }
            w++
          }
          if (onProgress && first + n < el.count) {
            onProgress(msg('parse.progress.ply.vertices', { percent: Math.round(((first + n) / el.count) * 100) }))
          }
        }
        off += el.count * stride
      } else {
        // Lists make every vertex its own length: the rest of the file at once.
        const dv = viewOf(src.read(off, src.size))
        let o = 0
        for (let i = 0; i < el.count; i++) {
          const kept = thin.keep()
          for (let p = 0; p < el.props.length; p++) {
            const prop = el.props[p]
            if (prop.list) {
              const n = listLength(readScalar(dv, o, prop.countType!, little))
              o += TYPE_SIZE[prop.countType!] + n * TYPE_SIZE[prop.itemType!]
            } else {
              if (kept) {
                const v = readScalar(dv, o, prop.type, little)
                if (p === xi) positions[w * 3] = v
                else if (p === yi) positions[w * 3 + 1] = v
                else if (p === zi) positions[w * 3 + 2] = v
                else if (rgb && rgb.includes(p)) colors![w * 3 + rgb.indexOf(p)] = channel(v, prop.type)
                else if (nrm && nrm.includes(p)) normals![w * 3 + nrm.indexOf(p)] = v
              }
              o += TYPE_SIZE[prop.type]
            }
          }
          if (kept) w++
        }
        off += o
      }
    } else if (el.name === 'face') {
      // Two passes: total the triangles first, then fill an exact-size index
      // buffer. A scan-sized file fans out to tens of millions of indices,
      // which a growing JS number array both crawls through and triples in
      // memory. The sizing pass only touches each face's list count.
      const region = src.read(off, src.size)
      const dv = viewOf(region)
      let o = 0
      let triTotal = 0
      for (let i = 0; i < el.count; i++) {
        for (const prop of el.props) {
          if (prop.list) {
            const n = listLength(readScalar(dv, o, prop.countType!, little))
            o += TYPE_SIZE[prop.countType!] + n * TYPE_SIZE[prop.itemType!]
            if (prop.name === 'vertex_indices' || prop.name === 'vertex_index') {
              if (n >= 3) triTotal += n - 2
            }
          } else {
            o += TYPE_SIZE[prop.type]
          }
        }
      }
      if (o > region.byteLength) throw new Error('PLY face lists run past the end of the file.')
      indices = new Uint32Array(triTotal * 3)
      o = 0
      let w = 0
      for (let i = 0; i < el.count; i++) {
        for (const prop of el.props) {
          if (prop.list) {
            const n = listLength(readScalar(dv, o, prop.countType!, little))
            o += TYPE_SIZE[prop.countType!]
            const itemSize = TYPE_SIZE[prop.itemType!]
            if (prop.name === 'vertex_indices' || prop.name === 'vertex_index') {
              const first = readScalar(dv, o, prop.itemType!, little)
              let prev = readScalar(dv, o + itemSize, prop.itemType!, little)
              for (let k = 2; k < n; k++) {
                const cur = readScalar(dv, o + k * itemSize, prop.itemType!, little)
                indices[w] = first
                indices[w + 1] = prev
                indices[w + 2] = cur
                w += 3
                prev = cur
              }
            }
            o += n * itemSize
          } else {
            o += TYPE_SIZE[prop.type]
          }
        }
        if (onProgress && (i & 0xfffff) === 0 && i > 0) {
          onProgress(msg('parse.progress.ply.faces', { percent: Math.round((i / el.count) * 100) }))
        }
      }
      off += o
    } else {
      // Skip unknown elements (only possible when fixed-size).
      let stride = 0
      for (const p of el.props) {
        if (p.list) throw new Error(`Cannot skip PLY element "${el.name}" with list properties.`)
        stride += TYPE_SIZE[p.type]
      }
      off += el.count * stride
    }
  }

  if (!positions) throw new MessageError(msg('parse.ply.noVertices'))
  if (cloud) return withColors({ kind: 'cloud', positions, normals: normals! }, colors)
  return withColors({ kind: 'indexed', positions, indices }, colors)
}

function parseAsciiBody(
  src: ByteSource,
  bodyStart: number,
  elements: PlyElement[],
  cloud: boolean,
  target: number,
  chunk: number,
  onProgress?: (text: Said) => void,
): ParsedMesh {
  onProgress?.(msg('parse.progress.ply'))
  // A word at a time, as a large file is too long to hold as text.
  const body: ByteSource = { size: src.size - bodyStart, read: (a, b) => src.read(bodyStart + a, bodyStart + b) }
  const words = new Words(body, (done) => onProgress?.(msg('parse.progress.ply.percent', { percent: Math.round(done * 100) })), chunk)
  // A word and the space after it take two bytes at least, so the body
  // holds no more words than this — what the header counts are checked
  // against before anything is allocated for them.
  const wordsAtMost = Math.ceil((src.size - bodyStart) / 2)
  let read = 0
  let reading = ''
  const next = () => {
    const word = words.next()
    if (word === undefined) throw new Error(`PLY element "${reading}" runs past the end of the file.`)
    read++
    return word
  }
  const skip = (n: number) => {
    for (let k = 0; k < n; k++) next()
  }
  let positions: Float32Array | null = null
  let colors: Uint8Array | null = null
  let normals: Float32Array | null = null
  const indices = gatherIndices()

  for (const el of elements) {
    reading = el.name
    // In text every property takes at least one word.
    checkRoom(el, el.props.length, wordsAtMost - read)
    if (el.name === 'vertex') {
      const xi = el.props.findIndex((p) => p.name === 'x')
      const yi = el.props.findIndex((p) => p.name === 'y')
      const zi = el.props.findIndex((p) => p.name === 'z')
      if (xi < 0 || yi < 0 || zi < 0) throw new MessageError(msg('parse.ply.missingXyz'))
      const thin = new Thinning(el.count, cloud ? target : 0)
      positions = new Float32Array(thin.kept * 3)
      const rgb = colorProps(el)
      if (rgb) colors = new Uint8Array(thin.kept * 3)
      const nrm = cloud ? normalProps(el) : null
      if (nrm) normals = new Float32Array(thin.kept * 3)
      let w = 0
      for (let i = 0; i < el.count; i++) {
        const kept = thin.keep()
        for (let p = 0; p < el.props.length; p++) {
          const prop = el.props[p]
          if (prop.list) {
            skip(listLength(parseInt(next(), 10)))
          } else if (!kept) {
            next()
          } else {
            const v = parseFloat(next())
            if (p === xi) positions[w * 3] = v
            else if (p === yi) positions[w * 3 + 1] = v
            else if (p === zi) positions[w * 3 + 2] = v
            else if (rgb && rgb.includes(p)) colors![w * 3 + rgb.indexOf(p)] = channel(v, prop.type)
            else if (nrm && nrm.includes(p)) normals![w * 3 + nrm.indexOf(p)] = v
          }
        }
        if (kept) w++
      }
    } else if (el.name === 'face') {
      for (let i = 0; i < el.count; i++) {
        for (const prop of el.props) {
          if (prop.list) {
            const n = listLength(parseInt(next(), 10))
            if ((prop.name === 'vertex_indices' || prop.name === 'vertex_index') && n >= 2) {
              const first = parseInt(next(), 10)
              let last = parseInt(next(), 10)
              for (let k = 2; k < n; k++) {
                const corner = parseInt(next(), 10)
                indices.push3(first, last, corner)
                last = corner
              }
            } else {
              skip(n)
            }
          } else {
            next()
          }
        }
      }
    } else {
      for (let i = 0; i < el.count; i++) {
        for (const prop of el.props) {
          if (prop.list) {
            skip(listLength(parseInt(next(), 10)))
          } else {
            next()
          }
        }
      }
    }
  }

  if (!positions) throw new MessageError(msg('parse.ply.noVertices'))
  if (cloud) return withColors({ kind: 'cloud', positions, normals: normals! }, colors)
  return withColors({ kind: 'indexed', positions, indices: indices.take() }, colors)
}
