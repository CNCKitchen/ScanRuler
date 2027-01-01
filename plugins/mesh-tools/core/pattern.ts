// SPDX-License-Identifier: AGPL-3.0-only
// Magic extend: a part made of a repeating unit — a row of pen holders, a
// rack of fins — given units more or fewer, the ends kept as they are. The
// repeat is found here: the direction, the pitch and the stretch of the part
// that repeats; then the part is cut where a unit starts and ends, the unit
// copied on, and the far end moved out by the units put in (or in, by those
// taken out).
//
// The search reads the part as exact cross-sections (Manifold's slice): a
// direction is turned onto Z, the part sliced at a fine step along it, and
// each section's area, span (its width and height) and loops make a
// signature along the direction. A shift that matches the signature over a long run is a
// candidate pitch. It is then proved section by section: at a place t, the
// section there and the one a pitch further on are compared exactly, by the
// area of their symmetric difference. Where that is nothing, a cut at t and
// one at t + pitch meet sections that are the same, and the unit between them
// can be copied on without a seam. A direction is offered only where such
// places make a band, not where single planes happen to match — that is a
// pattern only in part, and is left out.
//
// The cut goes in the middle of the widest stretch where the part is a plain
// extrusion — the wall between two bores, the base between two holders, the
// gap between two fins — so the joint lies in flat walls running along the
// direction and every copy is a whole bore or holder. With no such stretch,
// where the section is shortest round.
//
// Making it is Manifold's too: each piece trimmed by planes, a hundredth of a
// millimetre into its neighbour so the union welds sections that are the same
// rather than meeting face to face, the copies moved along, all unioned.
//
// The part must be one closed solid. Files from CAD often are not: two
// overlapping shells, separate bodies touching a base, a pocket as a shell
// turned inside out. So the mesh is made one first: every piece that encloses
// volume unioned, every one turned inside out turned back and taken away.

import type { CrossSection, Manifold, ManifoldToplevel, Mat4, Mesh } from 'manifold-3d'
import type { Vec3 } from '../../../src/core/types'
import { symmetricEigen3 } from '../../../src/core/fit/linalg'
import { MessageError, type Words } from '../../../src/i18n'
import { msg } from '../words'
import { compactEdit, type EditedMesh } from './edit'
import { cutOutline } from './stretch'

/** Why there is no solid to search: the mesh is not closed. */
export const PATTERN_NOT_CLOSED = msg('mesh.extend.error.notClosed')

/** A direction's name as the panel and the status line say it. The name
 *  itself — "X", "axis 30° to X" — is how the store, a project file and an
 *  agent's commands tell the directions apart, and stays as it is made. */
export function patternAxisWords(name: string): Words {
  const off = /^axis (\d+)° to (.+)$/.exec(name)
  if (off) return msg('mesh.extend.axis.off', { angle: off[1], axis: off[2] })
  const nth = /^axis (\d+)$/.exec(name)
  return nth ? msg('mesh.extend.axis.n', { no: nth[1] }) : name
}

/** A direction to search along: positions along it are measured from
 *  `origin`. `dir` need not be of unit length. */
export interface PatternAxis {
  name: string
  origin: Vec3
  dir: Vec3
}

/** A repeat found along a direction — what the panel shows, and what an
 *  edit along it needs. Lengths are mm along `dir` from `origin`. */
export interface PatternFound {
  name: string
  origin: Vec3
  /** Of unit length. */
  dir: Vec3
  pitch: number
  /** How far the part reaches along the direction. */
  extent: { min: number; max: number }
  /** The stretch of the part that repeats, and about how many units it
   *  holds — about, because the end units may differ. */
  repeat: { from: number; to: number }
  units: number
  /** Where a cut may go: the unit from there to a pitch on meets sections
   *  the same at both ends. Intervals, in order. */
  valid: [number, number][]
  /** Of those, where the part is a plain extrusion — the cut's best places. */
  plain: [number, number][]
  /** Where the cut goes to start: the unit copied is [cut, cut + pitch]. */
  cut: number
  /** The most units that can be taken out, and put in. */
  maxRemove: number
  maxAdd: number
}

export interface PatternSurvey {
  /** The directions looked along, by name. */
  searched: string[]
  /** Those a repeat was found along, the longest repeating stretch first. */
  found: PatternFound[]
  /** The solid's volume, mm³. */
  volume: number
}

export type PatternProgress = (text: Words, fraction: number) => void

/** An edit along a found direction: `count` units put in at the cut —
 *  negative, taken out. */
export interface PatternSettings {
  name: string
  origin: Vec3
  dir: Vec3
  pitch: number
  cut: number
  count: number
}

export interface PatternReport {
  name: string
  pitch: number
  cut: number
  count: number
  /** How far the part reaches along the direction, before and after. */
  extent: { min: number; max: number }
  newExtent: { min: number; max: number }
  /** Enclosed volume before and after, mm³. */
  volumeBefore: number
  volumeAfter: number
  /** Pieces the result falls into — one for a part that was one. */
  pieces: number
  /** Where along the direction the units put in lie — from the cut on, the
   *  unit they copy after them; empty for a removal. */
  added: { from: number; to: number } | null
}

export interface PatternResult extends EditedMesh {
  report: PatternReport
  /** The outline of each joint, as segments, six floats each, in the
   *  mesh's frame. */
  rim: Float32Array
}

/** The overlap each piece reaches into the next, mm. */
const EPS = 0.01
/** A section with a symmetric difference under this share of its area is
 *  the same as the other: where a cut may go, and the repeating stretch. */
const VALID_REL = 0.01
const REPEAT_REL = 0.005
/** Two neighbouring sections this alike are a plain extrusion. */
const PLAIN_REL = 0.001
/** At most this many units put in at once, and no longer a part than this,
 *  mm. */
const MAX_UNITS = 50
const MAX_LENGTH = 2000

// ---- One solid ------------------------------------------------------------------

const HALF = 65536
const PROPS = 5

/** Positions with each vertex's number carried along as two properties —
 *  see core/boolean, which does the same. */
function numbered(positions: ArrayLike<number>, count: number, number: (v: number) => number): Float32Array {
  const out = new Float32Array(count * PROPS)
  for (let v = 0; v < count; v++) {
    const id = number(v)
    out[v * PROPS] = positions[id * 3]
    out[v * PROPS + 1] = positions[id * 3 + 1]
    out[v * PROPS + 2] = positions[id * 3 + 2]
    out[v * PROPS + 3] = id % HALF
    out[v * PROPS + 4] = Math.floor(id / HALF)
  }
  return out
}

function tryManifold(wasm: ManifoldToplevel, vertProperties: Float32Array, triVerts: Uint32Array): Manifold | null {
  const mesh = new wasm.Mesh({ numProp: PROPS, vertProperties, triVerts })
  let m: Manifold
  try {
    m = new wasm.Manifold(mesh)
  } catch {
    return null
  }
  if (m.status() !== 'NoError' || m.isEmpty()) {
    m.delete()
    return null
  }
  return m
}

/**
 * A closed mesh whose shells share edges — two overlapping copies of a part
 * welded where their points coincide, bodies touching face to face — with
 * the shells told apart: at every edge more than two triangles have, the
 * triangles are sorted round it, and each paired with the next one round
 * that closes the material between them, so each shell is closed on its
 * own; then every point is split into one per fan of triangles round it.
 * Faces lying on one another pair either way, which makes the same shapes.
 * What comes back: each new vertex's old number, and the triangles on the
 * new ones. Null where an edge is had by more triangles one way than the
 * other — the mesh is not closed.
 */
function shellsOf(positions: Float32Array, indices: Uint32Array, vertexCount: number): { corner: Uint32Array; triVerts: Uint32Array } | null {
  // Each edge's half-edges, by the edge's two ends.
  const byEdge = new Map<number, number[]>()
  for (let h = 0; h < indices.length; h++) {
    const a = indices[h]
    const b = indices[h - (h % 3) + ((h % 3) + 1) % 3]
    const key = a < b ? a * vertexCount + b : b * vertexCount + a
    const list = byEdge.get(key)
    if (list) list.push(h)
    else byEdge.set(key, [h])
  }
  const partner = new Int32Array(indices.length).fill(-1)
  const at = (v: number, k: number) => positions[v * 3 + k]
  for (const list of byEdge.values()) {
    const h0 = list[0]
    const a0 = indices[h0]
    const b0 = indices[h0 - (h0 % 3) + ((h0 % 3) + 1) % 3]
    const lo = Math.min(a0, b0), hi = Math.max(a0, b0)
    // +1 for a half-edge running from the lower-numbered end.
    const sense = (h: number) => (indices[h] === lo ? 1 : -1)
    let balance = 0
    for (const h of list) balance += sense(h)
    if (balance !== 0) return null
    if (list.length === 2) {
      partner[list[0]] = list[1]
      partner[list[1]] = list[0]
      continue
    }
    // Round the edge: the angle of each triangle's third corner about it.
    const e = [at(hi, 0) - at(lo, 0), at(hi, 1) - at(lo, 1), at(hi, 2) - at(lo, 2)]
    const el = Math.hypot(e[0], e[1], e[2]) || 1
    e[0] /= el
    e[1] /= el
    e[2] /= el
    const helper = Math.abs(e[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    const hd = helper[0] * e[0] + helper[1] * e[1] + helper[2] * e[2]
    const x = [helper[0] - hd * e[0], helper[1] - hd * e[1], helper[2] - hd * e[2]]
    const xl = Math.hypot(x[0], x[1], x[2])
    x[0] /= xl
    x[1] /= xl
    x[2] /= xl
    const y = [e[1] * x[2] - e[2] * x[1], e[2] * x[0] - e[0] * x[2], e[0] * x[1] - e[1] * x[0]]
    const round = list.map((h) => {
      const c = indices[h - (h % 3) + ((h % 3) + 2) % 3]
      const w = [at(c, 0) - at(lo, 0), at(c, 1) - at(lo, 1), at(c, 2) - at(lo, 2)]
      return { h, sense: sense(h), angle: Math.atan2(w[0] * y[0] + w[1] * y[1] + w[2] * y[2], w[0] * x[0] + w[1] * x[1] + w[2] * x[2]) }
    })
    // Round from the widest gap, so no run of faces at one angle is split
    // where the angle wraps.
    round.sort((p, q) => p.angle - q.angle)
    let gapAt = 0
    let widest = round[0].angle + 2 * Math.PI - round[round.length - 1].angle
    for (let i = 1; i < round.length; i++) {
      if (round[i].angle - round[i - 1].angle > widest) {
        widest = round[i].angle - round[i - 1].angle
        gapAt = i
      }
    }
    const ordered = [...round.slice(gapAt), ...round.slice(0, gapAt)]
    // Faces at one angle — lying on one another, to the float — make one
    // group of each sense, the faces whose material is behind them first:
    // two bodies touching face to face stay two, with nothing between.
    const groups: { sense: number; hs: number[] }[] = []
    for (let i = 0; i < ordered.length; ) {
      let j = i + 1
      while (j < ordered.length && ordered[j].angle - ordered[j - 1].angle < 1e-5) j++
      for (const sense of [1, -1]) {
        const hs = ordered.slice(i, j).filter((r) => r.sense === sense).map((r) => r.h)
        if (hs.length > 0) groups.push({ sense, hs: hs.sort((a, b) => a - b) })
      }
      i = j
    }
    // A triangle running from the lower end has its material clockwise of
    // it, one running back anticlockwise: each of the second is paired with
    // a first further round, innermost first — brackets, opened by the
    // second and closed by the first, read from where none is left open.
    // Of faces at one angle, each takes the one nearest it in the file's
    // order: a shell's triangles come together, so the two copies of a face
    // two shells share stay one with each shell.
    let depth = 0
    let lowest = 0
    let startAt = 0
    for (let i = 0; i < groups.length; i++) {
      depth += groups[i].sense === -1 ? groups[i].hs.length : -groups[i].hs.length
      if (depth < lowest) {
        lowest = depth
        startAt = i + 1
      }
    }
    const open: number[] = []
    for (let j = 0; j < groups.length; j++) {
      const g = groups[(startAt + j) % groups.length]
      if (g.sense === -1) {
        open.push(...g.hs)
        continue
      }
      if (open.length < g.hs.length) return null
      const taken = open.splice(open.length - g.hs.length, g.hs.length).sort((a, b) => a - b)
      for (let k = 0; k < taken.length; k++) {
        partner[taken[k]] = g.hs[k]
        partner[g.hs[k]] = taken[k]
      }
    }
  }
  // Corners round a point that a paired edge joins are one fan: a vertex
  // each.
  const parent = new Int32Array(indices.length)
  for (let c = 0; c < parent.length; c++) parent[c] = c
  const find = (c: number): number => {
    while (parent[c] !== c) {
      parent[c] = parent[parent[c]]
      c = parent[c]
    }
    return c
  }
  const join = (p: number, q: number) => {
    const rp = find(p), rq = find(q)
    if (rp !== rq) parent[rp] = rq
  }
  const next = (h: number) => h - (h % 3) + ((h % 3) + 1) % 3
  for (let h = 0; h < indices.length; h++) {
    const g = partner[h]
    if (g < 0) return null
    // h runs a → b in its triangle, g runs b → a in its own.
    join(h, next(g))
    join(next(h), g)
  }
  const id = new Int32Array(indices.length).fill(-1)
  const corner: number[] = []
  const triVerts = new Uint32Array(indices.length)
  for (let c = 0; c < indices.length; c++) {
    const r = find(c)
    if (id[r] < 0) {
      id[r] = corner.length
      corner.push(indices[c])
    }
    triVerts[c] = id[r]
  }
  return { corner: Uint32Array.from(corner), triVerts }
}

/** A piece the right way out: its triangles' winding turned. */
function turned(wasm: ManifoldToplevel, piece: Manifold): Manifold {
  const mesh = piece.getMesh()
  const tri = Uint32Array.from(mesh.triVerts)
  for (let t = 0; t < tri.length; t += 3) {
    const b = tri[t + 1]
    tri[t + 1] = tri[t + 2]
    tri[t + 2] = b
  }
  return new wasm.Manifold(
    new wasm.Mesh({ numProp: mesh.numProp, vertProperties: mesh.vertProperties, triVerts: tri, mergeFromVert: mesh.mergeFromVert, mergeToVert: mesh.mergeToVert }),
  )
}

/**
 * The mesh as one closed solid: every piece of it that encloses volume
 * unioned, every one turned inside out — a pocket — turned back and taken
 * away. Each vertex carries its number as properties, so an edit can tell
 * the mesh's own vertices in what it makes. Throws PATTERN_NOT_CLOSED for a
 * mesh that is not closed. The caller deletes the solid.
 */
export function solidOf(wasm: ManifoldToplevel, positions: Float32Array, indices: Uint32Array, vertexCount: number): Manifold {
  const made: Manifold[] = []
  const keep = (m: Manifold): Manifold => {
    made.push(m)
    return m
  }
  try {
    // With its shells told apart where they share edges (see shellsOf):
    // two shells welded where they touch read as one surface with edges had
    // by four triangles, which Manifold would stitch its own way.
    const shells = shellsOf(positions, indices, vertexCount)
    const whole = shells ? tryManifold(wasm, numbered(positions, shells.corner.length, (c) => shells.corner[c]), shells.triVerts) : null
    if (!whole) throw new MessageError(PATTERN_NOT_CLOSED)
    keep(whole)
    const pieces = whole.decompose().map(keep)
    let bodies: Manifold[] = []
    let pockets: Manifold[] = []
    for (const piece of pieces) {
      const v = piece.volume()
      if (v > 0) bodies.push(piece)
      else if (v < 0) pockets.push(keep(turned(wasm, piece)))
    }
    // Every piece inside out: the whole part was.
    if (bodies.length === 0) {
      bodies = pockets
      pockets = []
    }
    if (bodies.length === 0) throw new MessageError(PATTERN_NOT_CLOSED)
    let solid = bodies.length === 1 ? bodies[0] : keep(wasm.Manifold.union(bodies))
    if (pockets.length > 0) solid = keep(solid.subtract(pockets.length === 1 ? pockets[0] : keep(wasm.Manifold.union(pockets))))
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new MessageError(PATTERN_NOT_CLOSED)
    made.splice(made.indexOf(solid), 1)
    return solid
  } finally {
    for (const m of made) m.delete()
  }
}

// ---- Directions -----------------------------------------------------------------------

const DEG = Math.PI / 180

function unit(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Two directions within this of each other are one. */
const SAME_DIR = 2 * DEG
/** A principal axis this far off every coordinate axis is searched too. */
const OFF_AXIS = 3 * DEG

/**
 * The solid's principal axes of inertia that lie more than 3° off every one
 * of `axes` — a row lying at an angle on the plate — named by their angle
 * to the nearest. An axis the solid is round about, or nearly (two moments
 * within 5 %), has no direction of its own, and is not given.
 */
export function principalAxes(mesh: Mesh, axes: readonly PatternAxis[]): PatternAxis[] {
  const p = mesh.vertProperties
  const np = mesh.numProp
  const tri = mesh.triVerts
  // About the bounding box's middle, for figures that stay small.
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < p.length / np; v++) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[v * np + k])
      hi[k] = Math.max(hi[k], p[v * np + k])
    }
  }
  const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  let six = 0
  const first = [0, 0, 0]
  const second = new Float64Array(9)
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], s = [0, 0, 0]
  for (let t = 0; t < tri.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      a[k] = p[tri[t] * np + k] - mid[k]
      b[k] = p[tri[t + 1] * np + k] - mid[k]
      c[k] = p[tri[t + 2] * np + k] - mid[k]
      s[k] = a[k] + b[k] + c[k]
    }
    const d = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    six += d
    for (let i = 0; i < 3; i++) {
      first[i] += (d / 24) * s[i]
      for (let j = 0; j < 3; j++) second[i * 3 + j] += (d / 120) * (a[i] * a[j] + b[i] * b[j] + c[i] * c[j] + s[i] * s[j])
    }
  }
  const volume = six / 6
  if (!(volume > 0)) return []
  const cov = new Float64Array(9)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i * 3 + j] = second[i * 3 + j] / volume - (first[i] / volume) * (first[j] / volume)
  const { values, vectors } = symmetricEigen3(cov)
  const out: PatternAxis[] = []
  for (let i = 0; i < 3; i++) {
    const spread = Math.max(Math.abs(values[i]), 1e-12)
    const alone = values.every((w, j) => j === i || Math.abs(w - values[i]) > 0.05 * spread)
    if (!alone) continue
    let e = unit(vectors[i])
    let nearest = 0
    let nearestCos = -1
    for (let j = 0; j < axes.length; j++) {
      const cosine = Math.abs(dot3(e, unit(axes[j].dir)))
      if (cosine > nearestCos) {
        nearestCos = cosine
        nearest = j
      }
    }
    if (nearestCos > Math.cos(OFF_AXIS)) continue
    if (out.some((o) => Math.abs(dot3(o.dir, e)) > Math.cos(SAME_DIR))) continue
    // Pointing the way the nearest axis does.
    if (axes.length > 0 && dot3(e, axes[nearest].dir) < 0) e = [-e[0], -e[1], -e[2]]
    const angle = Math.round(Math.acos(Math.min(1, nearestCos)) / DEG)
    // i18n-ok: the direction's id, which the store, a project and an agent name it by — patternAxisWords says it on screen
    out.push({ name: axes.length > 0 ? `axis ${angle}° to ${axes[nearest].name}` : `axis ${i + 1}`, origin: [0, 0, 0], dir: e })
  }
  return out
}

/** A frame with `dir` as its third axis, and the transform that takes a
 *  point into it measured from `origin` — so a slice at height z is the
 *  section z along the direction. */
function frameOf(origin: Vec3, dir: Vec3): { u: Vec3; v: Vec3; d: Vec3; matrix: Mat4 } {
  const d = unit(dir)
  const helper: Vec3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const k = dot3(helper, d)
  const u = unit([helper[0] - k * d[0], helper[1] - k * d[1], helper[2] - k * d[2]])
  const v: Vec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
  const t: Vec3 = [-dot3(u, origin), -dot3(v, origin), -dot3(d, origin)]
  // Column-major: each column the image of a basis vector.
  const matrix: Mat4 = [u[0], v[0], d[0], 0, u[1], v[1], d[1], 0, u[2], v[2], d[2], 0, t[0], t[1], t[2], 1]
  return { u, v, d, matrix }
}

// ---- The search ---------------------------------------------------------------------------

/** The part read along one direction: its sections at a fine step. */
interface Sampled {
  axis: PatternAxis
  rotated: Manifold
  min: number
  max: number
  step: number
  t: Float64Array
  sections: CrossSection[]
  area: Float64Array
  /** The section's width and height together, in the frame turned onto
   *  the direction: a second figure beside its area, as quick to read. */
  span: Float64Array
  loops: Int32Array
}

/** How far a section is offset to read its outline's length, mm. */
const OUTLINE_STEP = 0.01

/**
 * The length of a section's outline, and how many loops it has: the length
 * read off the area it gains grown by a hair and loses shrunk by one — exact
 * along straight edges, the corners' share cancelling between the two.
 * Not off its polygons: CrossSection.toPolygons leaks WebAssembly memory on
 * every call (manifold-3d 3.2). Two offsets cost more than a slice on a
 * curved section, so it is read only where it is wanted — the signature
 * makes do with the section's span.
 */
function outlineOf(section: CrossSection, area: number): number {
  if (!(area > 0)) return 0
  const grown = section.offset(OUTLINE_STEP, 'Miter')
  const shrunk = section.offset(-OUTLINE_STEP, 'Miter')
  const length = (grown.area() - shrunk.area()) / (2 * OUTLINE_STEP)
  grown.delete()
  shrunk.delete()
  return length
}

/** How unlike two sections are: the area of their symmetric difference over
 *  their mean area — 0 the same, 2 nothing in common. Two empty ones are the
 *  same. */
function unlike(a: CrossSection, b: CrossSection, areaA: number, areaB: number, empty: number): number {
  const mean = (areaA + areaB) / 2
  if (mean <= empty) return 0
  if (areaA <= empty || areaB <= empty) return 2
  const ab = a.subtract(b)
  const ba = b.subtract(a)
  const x = (ab.area() + ba.area()) / mean
  ab.delete()
  ba.delete()
  return x
}

/** Runs of `ok` indices, as [first, last] pairs. */
function runsOf(n: number, ok: (i: number) => boolean): [number, number][] {
  const out: [number, number][] = []
  let start = -1
  for (let i = 0; i <= n; i++) {
    if (i < n && ok(i)) {
      if (start < 0) start = i
    } else if (start >= 0) {
      out.push([start, i - 1])
      start = -1
    }
  }
  return out
}

/**
 * The candidate shifts, in steps of the sampling: each shift's longest run
 * of places where the signature there matches the one that far on — area,
 * span and loops, each within a hair of the range the three samples about
 * the far place cover (widened by half of it, for a peak between samples),
 * so a feature's edge between two samples does not break the run. Local
 * bests, the longest run first.
 */
function candidateShifts(S: Sampled): { k: number; run: [number, number] }[] {
  const n = S.t.length
  const s = S.step
  const L = S.max - S.min
  const kMin = Math.max(1, Math.ceil(Math.max(2, 2 * s) / s))
  const kMax = Math.floor((0.6 * L) / s)
  if (kMax < kMin) return []
  const { area, span, loops } = S
  let am = 0, lm = 0
  for (let i = 0; i < n; i++) {
    am += area[i]
    lm += span[i]
  }
  am /= n
  lm /= n
  const tolA = 0.002 * am + 1e-12
  const tolL = 0.002 * lm + 1e-12
  const lo = (x: ArrayLike<number>, j: number) => Math.min(x[j], x[Math.max(0, j - 1)], x[Math.min(n - 1, j + 1)])
  const hi = (x: ArrayLike<number>, j: number) => Math.max(x[j], x[Math.max(0, j - 1)], x[Math.min(n - 1, j + 1)])
  const aLo = new Float64Array(n), aHi = new Float64Array(n), lLo = new Float64Array(n), lHi = new Float64Array(n), cLo = new Int32Array(n), cHi = new Int32Array(n)
  // Widened by half the range itself, too: a peak between two samples
  // stands above both of the samples about the far place.
  for (let j = 0; j < n; j++) {
    const aw = (hi(area, j) - lo(area, j)) / 2
    const lw = (hi(span, j) - lo(span, j)) / 2
    aLo[j] = lo(area, j) - tolA - aw
    aHi[j] = hi(area, j) + tolA + aw
    lLo[j] = lo(span, j) - tolL - lw
    lHi[j] = hi(span, j) + tolL + lw
    cLo[j] = lo(loops, j)
    cHi[j] = hi(loops, j)
  }
  const score = new Int32Array(kMax + 2)
  const start = new Int32Array(kMax + 2)
  for (let k = kMin; k <= kMax; k++) {
    let run = 0
    let best = 0
    let bestEnd = -1
    for (let i = 0; i + k < n; i++) {
      const j = i + k
      const match = area[i] >= aLo[j] && area[i] <= aHi[j] && span[i] >= lLo[j] && span[i] <= lHi[j] && loops[i] >= cLo[j] && loops[i] <= cHi[j]
      run = match ? run + 1 : 0
      if (run > best) {
        best = run
        bestEnd = i
      }
    }
    score[k] = best
    start[k] = bestEnd - best + 1
  }
  const out: { k: number; run: [number, number] }[] = []
  for (let k = kMin; k <= kMax; k++) {
    const sc = score[k]
    if (sc < 3) continue
    // A local best — of a plateau, its first.
    if (score[k - 1] > sc || (k > kMin && score[k - 1] === sc) || score[k + 1] > sc) continue
    // Long enough to hold a band of cuts.
    if ((sc - 1) * s < Math.max(1, 0.05 * k * s)) continue
    out.push({ k, run: [start[k], start[k] + sc - 1] })
  }
  out.sort((x, y) => score[y.k] - score[x.k] || x.k - y.k)
  return out.slice(0, 3)
}

/** Up to `count` places of a run where the section changes between one
 *  sample and the next — each the most changing in its share of the run —
 *  by the first of the two. */
function changingPlaces(S: Sampled, from: number, to: number, count: number, limit: number): number[] {
  const n = S.t.length
  const am = S.area.reduce((x, y) => x + y, 0) / n || 1
  const lm = S.span.reduce((x, y) => x + y, 0) / n || 1
  const change = (i: number) => Math.abs(S.area[i + 1] - S.area[i]) / am + Math.abs(S.span[i + 1] - S.span[i]) / lm + (S.loops[i + 1] !== S.loops[i] ? 1 : 0)
  const out: number[] = []
  const width = (to - from + 1) / count
  for (let bin = 0; bin < count; bin++) {
    let best = -1
    let bestChange = 1e-6
    for (let i = Math.floor(from + bin * width); i < Math.floor(from + (bin + 1) * width) && i <= to && i + 1 < n; i++) {
      if (S.t[i + 1] > limit) continue
      const c = change(i)
      if (c > bestChange) {
        bestChange = c
        best = i
      }
    }
    if (best >= 0) out.push(best)
  }
  return out
}

/**
 * Where, between `lo` and `hi` along the direction, the part's section
 * stops being more like `a` and starts being more like `b` — by halving, to
 * a hundredth of a micrometre. A face across the direction is found where
 * it is; a section changing smoothly, where it is as like one as the other.
 * Null where the ends are not like `a` and `b` as they should be.
 */
function switchPoint(S: Sampled, lo: number, hi: number, a: CrossSection, b: CrossSection, areaA: number, areaB: number, empty: number): number | null {
  const likeA = (m: number): boolean => {
    const cs = S.rotated.slice(m)
    const area = cs.area()
    const da = unlike(cs, a, area, areaA, empty)
    const db = unlike(cs, b, area, areaB, empty)
    cs.delete()
    return da <= db
  }
  if (!likeA(lo) || likeA(hi)) return null
  while (hi - lo > 1e-5) {
    const m = (lo + hi) / 2
    if (likeA(m)) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/**
 * The pitch a candidate shift stands for, read to a micrometre: at a few
 * places in its run where the section changes, the change found exactly,
 * and the same change near a shift on — the pitch is how far apart the two
 * are, the middle one of those read. Where the nearest hundredth matches as
 * well, that: it is what the part was drawn with. Null where it does not
 * prove out.
 */
function refinePitch(S: Sampled, k: number, run: [number, number], empty: number): { pitch: number; mismatch: number } | null {
  const s = S.step
  const span = 2 * s
  const places = changingPlaces(S, run[0], run[1], 6, S.max - (k * s + span + s) - 1e-6)
  const reads: number[] = []
  for (const i of places) {
    const a = S.sections[i], b = S.sections[i + 1]
    const here = switchPoint(S, S.t[i], S.t[i + 1], a, b, S.area[i], S.area[i + 1], empty)
    if (here === null) continue
    const there = switchPoint(S, S.t[i] + k * s - span, S.t[i + 1] + k * s + span, a, b, S.area[i], S.area[i + 1], empty)
    if (there !== null) reads.push(there - here)
  }
  if (reads.length === 0) return null
  reads.sort((x, y) => x - y)
  const read = reads[Math.floor(reads.length / 2)]
  // Proved at the places either side of each change, and at the run's
  // samples between.
  const checks = new Set<number>()
  for (const i of places) {
    checks.add(i)
    checks.add(i + 1)
  }
  for (let j = 0; j < 6; j++) checks.add(Math.round(run[0] + ((run[1] - run[0]) * (j + 0.5)) / 6))
  const mismatch = (p: number): number => {
    let sum = 0
    let count = 0
    for (const i of checks) {
      if (S.t[i] + p >= S.max) continue
      const b = S.rotated.slice(S.t[i] + p)
      sum += unlike(S.sections[i], b, S.area[i], b.area(), empty)
      b.delete()
      count++
    }
    return count > 0 ? sum / count : Infinity
  }
  const f = mismatch(read)
  if (!(f < VALID_REL)) return null
  const round = Math.round(read * 100) / 100
  if (Math.abs(round - read) <= 2e-3) {
    const fr = mismatch(round)
    if (fr <= Math.max(2 * f, 1e-6)) return { pitch: round, mismatch: fr }
  }
  return { pitch: read, mismatch: f }
}

/** The repeat along one direction at one pitch, proved section by section —
 *  null where it is not a clean one. */
function proveRepeat(S: Sampled, pitch: number, empty: number): (Omit<PatternFound, 'cut' | 'maxRemove' | 'maxAdd'> & { validIdx: number[] }) | null {
  const n = S.t.length
  const s = S.step
  // For every place with a pitch on still on the part: how unlike the
  // section a pitch further on is.
  const rel = new Float64Array(n).fill(Infinity)
  for (let i = 0; i < n; i++) {
    const tp = S.t[i] + pitch
    if (tp >= S.max) break
    const b = S.rotated.slice(tp)
    rel[i] = unlike(S.sections[i], b, S.area[i], b.area(), empty)
    b.delete()
  }
  // A place where a cut may go: alike there and at the places either side.
  const valid = (i: number) => rel[i] < VALID_REL && (i === 0 || rel[i - 1] < VALID_REL) && (i === n - 1 || rel[i + 1] < VALID_REL)
  const bands = runsOf(n, valid)
  const minBand = Math.max(1, 0.05 * pitch)
  if (!bands.some(([a, b]) => (b - a) * s >= minBand - 1e-9)) return null
  // The repeating stretch: the longest run of places a pitch from a section
  // like them, and the pitch past its end.
  const repeats = runsOf(n, (i) => rel[i] < REPEAT_REL)
  if (repeats.length === 0) return null
  let longest = repeats[0]
  for (const r of repeats) if (r[1] - r[0] > longest[1] - longest[0]) longest = r
  const from = Math.max(S.min, S.t[longest[0]] - s / 2)
  const to = Math.min(S.max, S.t[longest[1]] + s / 2 + pitch)
  if (to - from < 1.5 * pitch) return null
  // A section the same all along is no pattern — a plain bar is Stretch's.
  let aLo = Infinity, aHi = -Infinity, lLo = Infinity, lHi = -Infinity, cLo = Infinity, cHi = -Infinity
  for (let i = longest[0]; i <= Math.min(n - 1, longest[1] + Math.round(pitch / s)); i++) {
    aLo = Math.min(aLo, S.area[i])
    aHi = Math.max(aHi, S.area[i])
    lLo = Math.min(lLo, S.span[i])
    lHi = Math.max(lHi, S.span[i])
    cLo = Math.min(cLo, S.loops[i])
    cHi = Math.max(cHi, S.loops[i])
  }
  const varies = aHi - aLo > 1e-3 * Math.max(aHi, empty) || lHi - lLo > 1e-3 * Math.max(lHi, 1e-9) || cHi !== cLo
  if (!varies) return null
  const validIdx: number[] = []
  for (let i = 0; i < n; i++) if (valid(i)) validIdx.push(i)
  const toInterval = ([a, b]: [number, number]): [number, number] => [S.t[a], S.t[b]]
  return {
    name: S.axis.name,
    origin: S.axis.origin,
    dir: unit(S.axis.dir),
    pitch,
    extent: { min: S.min, max: S.max },
    repeat: { from, to },
    units: Math.max(2, Math.round((to - from) / pitch)),
    valid: bands.map(toInterval),
    plain: [],
    validIdx,
  }
}

/** Where a cut goes along a found direction, given anywhere: the nearest
 *  place a cut may go — and, within `pull` of a plain stretch's middle,
 *  that middle. */
export function snapCut(found: Pick<PatternFound, 'valid' | 'plain'>, at: number, pull = 0): number {
  let best = at
  let bestD = Infinity
  for (const [a, b] of found.valid) {
    const x = Math.min(b, Math.max(a, at))
    const d = Math.abs(x - at)
    if (d < bestD) {
      bestD = d
      best = x
    }
  }
  for (const [a, b] of found.plain) {
    const mid = (a + b) / 2
    if (Math.abs(mid - best) <= pull) return mid
  }
  return best
}

/** Whether a cut may go at `at`: on one of the places found. */
export function cutValid(found: Pick<PatternFound, 'valid'>, at: number, tolerance = 1e-6): boolean {
  return found.valid.some(([a, b]) => at >= a - tolerance && at <= b + tolerance)
}

/**
 * Look for a repeat along each of `axes` and the solid's principal axes off
 * them (see principalAxes): what is found, the longest repeating stretch
 * first. `progress` hears a fraction that only rises, ending at 1.
 */
export function surveyPattern(solid: Manifold, axes: readonly PatternAxis[], progress: PatternProgress = () => {}): PatternSurvey {
  const made: Manifold[] = []
  const sections: CrossSection[] = []
  let done = 0.1
  const say = (text: Words, fraction: number) => {
    done = Math.max(done, Math.min(1, fraction))
    progress(text, done)
  }
  try {
    const all = [...axes, ...principalAxes(solid.getMesh(), axes)].filter(
      (a, i, list) => list.findIndex((b) => Math.abs(dot3(unit(a.dir), unit(b.dir))) > Math.cos(SAME_DIR)) === i,
    )
    // Each direction turned onto Z, and how far the part reaches along it.
    const turnedAll = all.map((axis) => {
      const f = frameOf(axis.origin, axis.dir)
      const rotated = solid.transform(f.matrix)
      made.push(rotated)
      const box = rotated.boundingBox()
      return { axis, rotated, min: box.min[2], max: box.max[2] }
    })
    const counts = turnedAll.map(({ min, max }) => {
      const L = max - min
      const step = Math.min(0.5, Math.max(0.1, L / 1500))
      return L > 0 ? Math.max(8, Math.round(L / step)) : 0
    })
    const totalSlices = counts.reduce((x, y) => x + y, 0) || 1
    const box = solid.boundingBox()
    const diag = Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2])
    const empty = 1e-9 * diag * diag
    const found: PatternFound[] = []
    // Each direction's share of the bar, one after the other: its slices'
    // share of 70 %, and of the rest, proving the pitch and placing the cut.
    let base = 0.1
    const share = 0.15 / Math.max(1, turnedAll.length)
    const cutShare = 0.05 / Math.max(1, turnedAll.length)
    for (let di = 0; di < turnedAll.length; di++) {
      const { axis, rotated, min, max } = turnedAll[di]
      const n = counts[di]
      const sliceShare = (0.7 * n) / totalSlices
      if (n === 0) {
        base += sliceShare + share + cutShare
        continue
      }
      // Read along: the sections at a fine step, a little off the grid so no
      // slice lies in a face drawn at a round figure.
      const step = (max - min) / n
      const t = new Float64Array(n)
      const S: Sampled = { axis, rotated, min, max, step, t, sections: [], area: new Float64Array(n), span: new Float64Array(n), loops: new Int32Array(n) }
      const first = sections.length
      for (let i = 0; i < n; i++) {
        t[i] = min + (i + 0.5 + 0.0371) * step
        const cs = rotated.slice(t[i])
        sections.push(cs)
        S.area[i] = cs.area()
        const box = cs.bounds()
        S.span[i] = S.area[i] > 0 ? box.max[0] - box.min[0] + (box.max[1] - box.min[1]) : 0
        S.loops[i] = cs.numContour()
        if (i % 32 === 31) say(msg('mesh.extend.progress.reading', { axis: patternAxisWords(axis.name) }), base + (sliceShare * (i + 1)) / n)
      }
      S.sections = sections.slice(first)
      base += sliceShare

      // The pitch: of the candidates that prove out, the one whose run is
      // longest — so a multiple, which runs shorter, does not take the
      // place of the pitch itself.
      say(msg('mesh.extend.progress.pitch', { axis: patternAxisWords(axis.name) }), base)
      const candidates = candidateShifts(S)
      let chosen: { pitch: number; runLength: number } | null = null
      for (const c of candidates) {
        const refined = refinePitch(S, c.k, c.run, empty)
        if (!refined) continue
        const runLength = c.run[1] - c.run[0]
        if (!chosen || runLength > chosen.runLength * 1.1 || (runLength >= chosen.runLength * 0.9 && refined.pitch < chosen.pitch)) chosen = { pitch: refined.pitch, runLength }
      }
      const proved = chosen ? proveRepeat(S, chosen.pitch, empty) : null
      base += share
      say(msg('mesh.extend.progress.cut', { axis: patternAxisWords(axis.name) }), base)
      if (proved) found.push(placeCut(S, proved, empty))
      base += cutShare
      say(msg('mesh.extend.progress.cut', { axis: patternAxisWords(axis.name) }), base)
      for (const cs of S.sections) cs.delete()
      sections.length = first
    }
    found.sort((a, b) => b.repeat.to - b.repeat.from - (a.repeat.to - a.repeat.from))
    say(msg('mesh.extend.progress.cut.done'), 1)
    return { searched: all.map((a) => a.name), found, volume: solid.volume() }
  } finally {
    for (const cs of sections) cs.delete()
    for (const m of made) m.delete()
  }
}

/** The proved repeat with its cut placed, its plain stretches and how many
 *  units can go. */
function placeCut(S: Sampled, proved: NonNullable<ReturnType<typeof proveRepeat>>, empty: number): PatternFound {
  const n = S.t.length
  const { validIdx, ...rest } = proved
  const { pitch } = rest
  const isValid = new Uint8Array(n)
  for (const i of validIdx) isValid[i] = 1
  // Plain: two neighbouring sections alike, both where a cut may go.
  const plainEdge = new Uint8Array(Math.max(0, n - 1))
  for (let i = 0; i + 1 < n; i++) {
    if (!isValid[i] || !isValid[i + 1] || S.area[i] <= empty) continue
    plainEdge[i] = unlike(S.sections[i], S.sections[i + 1], S.area[i], S.area[i + 1], empty) < PLAIN_REL ? 1 : 0
  }
  const plainRuns = runsOf(n - 1, (i) => plainEdge[i] === 1)
  const plain: [number, number][] = plainRuns.map(([a, b]) => [S.t[a], S.t[b + 1]])
  const middle = (rest.repeat.from + rest.repeat.to) / 2
  let cut: number
  if (plain.length > 0) {
    let best = plain[0]
    let bestScore = -Infinity
    for (const p of plain) {
      const c = (p[0] + p[1]) / 2
      const score = p[1] - p[0] - 0.15 * Math.abs(c + pitch / 2 - middle)
      if (score > bestScore) {
        bestScore = score
        best = p
      }
    }
    cut = (best[0] + best[1]) / 2
  } else {
    // No plain stretch: where the section is shortest round, pulled toward
    // the middle — read at no more than a few hundred of the places.
    const tries = validIdx.length <= 240 ? validIdx : Array.from({ length: 240 }, (_, j) => validIdx[Math.floor((j * validIdx.length) / 240)])
    const outline = new Map(tries.map((i) => [i, outlineOf(S.sections[i], S.area[i])]))
    let minPerim = Infinity
    for (const length of outline.values()) minPerim = Math.min(minPerim, length)
    let bestI = tries[0]
    let bestScore = Infinity
    for (const i of tries) {
      const score = outline.get(i)! / Math.max(minPerim, 1e-9) + (0.15 * Math.abs(S.t[i] + pitch / 2 - middle)) / pitch
      if (score < bestScore) {
        bestScore = score
        bestI = i
      }
    }
    cut = S.t[bestI]
  }
  // How many can go: n units, where some place a cut may go has a section
  // like the one n pitches on.
  const tries = validIdx.length <= 24 ? validIdx : Array.from({ length: 24 }, (_, j) => validIdx[Math.floor((j * validIdx.length) / 24)])
  let maxRemove = 1
  for (let k = 2; ; k++) {
    let ok = false
    for (const i of tries) {
      const tp = S.t[i] + k * pitch
      if (tp >= S.max) continue
      const b = S.rotated.slice(tp)
      const r = unlike(S.sections[i], b, S.area[i], b.area(), empty)
      b.delete()
      if (r < VALID_REL) {
        ok = true
        break
      }
    }
    if (!ok) break
    maxRemove = k
  }
  // One unit is left at the least: with none, it is no longer the part.
  maxRemove = Math.min(maxRemove, rest.units - 1)
  const length = S.max - S.min
  const maxAdd = Math.max(0, Math.min(MAX_UNITS, Math.floor((MAX_LENGTH - length) / pitch)))
  return { ...rest, plain, cut, maxRemove, maxAdd }
}

// ---- Making it --------------------------------------------------------------------------

/**
 * The part with `count` units put in at the cut — negative, taken out — made
 * of the solid (see solidOf) of the mesh `subject`: the mesh as the edit
 * leaves it, every vertex of the subject that is still there under its own
 * number (moved with the far end, where it went with it), the others −1.
 */
export function extendPattern(
  wasm: ManifoldToplevel,
  solid: Manifold,
  subject: { positions: Float32Array; vertexCount: number },
  settings: PatternSettings,
): PatternResult {
  const { pitch: p, cut: c, count } = settings
  if (!Number.isInteger(count) || count === 0) throw new MessageError(msg('mesh.extend.error.count'))
  if (!(p > 0)) throw new Error('The pitch has to be more than zero.')
  const d = unit(settings.dir)
  const o = settings.origin
  const level = (a: number) => a + dot3(o, d)
  const neg: Vec3 = [-d[0], -d[1], -d[2]]
  const along = (k: number): Vec3 => [d[0] * k, d[1] * k, d[2] * k]
  const made: Manifold[] = []
  const keep = (m: Manifold): Manifold => {
    made.push(m)
    return m
  }
  try {
    const f = frameOf(o, d)
    const rotated = keep(solid.transform(f.matrix))
    const box = rotated.boundingBox()
    const extent = { min: box.min[2], max: box.max[2] }
    const n = Math.abs(count)
    if (!(c > extent.min && c + (count > 0 ? p : n * p) < extent.max)) throw new MessageError(msg('mesh.extend.error.cutOff'))
    const below = (a: number) => keep(solid.trimByPlane(neg, -level(a)))
    const above = (a: number) => keep(solid.trimByPlane(d, level(a)))
    const pieces: Manifold[] = []
    let joints: number[]
    if (count > 0) {
      pieces.push(below(c + p + EPS))
      const unitPiece = keep(keep(solid.trimByPlane(d, level(c - EPS))).trimByPlane(neg, -level(c + p + EPS)))
      for (let k = 1; k <= n; k++) pieces.push(keep(unitPiece.translate(along(k * p))))
      pieces.push(keep(above(c + p - EPS).translate(along(n * p))))
      // The copies are alike, so the units put in are counted from the cut
      // itself: they and their joints start where the cut is drawn, the
      // unit they copy following them.
      joints = Array.from({ length: n + 1 }, (_, j) => c + j * p)
    } else {
      pieces.push(below(c + EPS))
      pieces.push(keep(above(c + n * p - EPS).translate(along(-n * p))))
      joints = [c]
    }
    const result = keep(wasm.Manifold.union(pieces))
    if (result.status() !== 'NoError' || result.isEmpty()) throw new MessageError(msg('mesh.extend.error.rejoin', { why: result.status() }))
    const parts = result.decompose()
    const pieceCount = parts.length
    for (const part of parts) part.delete()

    const mesh = result.getMesh()
    const edited = renumber(mesh, subject, o, d, count > 0 ? c + p : c, count > 0 ? n * p : -n * p)
    // The outline at each joint, where the plane there meets the part made.
    const outlines = joints.map((z) => cutOutline(edited.positions, edited.indices, o, d, z).segments)
    const rim = new Float32Array(outlines.reduce((sum, x) => sum + x.length, 0))
    let at = 0
    for (const x of outlines) {
      rim.set(x, at)
      at += x.length
    }
    let newMin = Infinity, newMax = -Infinity
    const ep = edited.positions
    for (let v = 0; v < ep.length / 3; v++) {
      const s = (ep[v * 3] - o[0]) * d[0] + (ep[v * 3 + 1] - o[1]) * d[1] + (ep[v * 3 + 2] - o[2]) * d[2]
      if (s < newMin) newMin = s
      if (s > newMax) newMax = s
    }
    return {
      ...edited,
      rim,
      report: {
        name: settings.name,
        pitch: p,
        cut: c,
        count,
        extent,
        newExtent: { min: newMin, max: newMax },
        volumeBefore: solid.volume(),
        volumeAfter: result.volume(),
        pieces: pieceCount,
        added: count > 0 ? { from: c, to: c + n * p } : null,
      },
    }
  } finally {
    for (const m of made) m.delete()
  }
}

/**
 * The result's vertices as the subject's where they were its own — read off
 * the numbers carried as properties, and believed only where the vertex is
 * where that one was, or past `split` where it was moved by `shift` with the
 * far end — the rest numbered on after them. A copy of a unit carries the
 * numbers of the unit it was copied from, at another place: new.
 */
function renumber(mesh: Mesh, subject: { positions: Float32Array; vertexCount: number }, o: Vec3, d: Vec3, split: number, shift: number): EditedMesh {
  const props = mesh.vertProperties
  const np = mesh.numProp
  const outCount = props.length / np
  const rep = new Int32Array(outCount)
  for (let v = 0; v < outCount; v++) rep[v] = v
  for (let i = 0; i < mesh.mergeFromVert.length; i++) rep[mesh.mergeFromVert[i]] = mesh.mergeToVert[i]
  for (let v = 0; v < outCount; v++) {
    let r = rep[v]
    while (rep[r] !== r) r = rep[r]
    rep[v] = r
  }
  const { vertexCount } = subject
  const sp = subject.positions
  const all = new Float32Array(sp.length)
  all.set(sp)
  const index = new Int32Array(outCount).fill(-1)
  const taken = new Uint8Array(vertexCount)
  const fresh: number[] = []
  const tol = 1e-4
  for (let v = 0; v < outCount; v++) {
    if (rep[v] !== v) continue
    const x = props[v * np], y = props[v * np + 1], z = props[v * np + 2]
    const lo = props[v * np + 3], hi = props[v * np + 4]
    const id = lo + hi * HALF
    const s = (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2]
    // Past the split, moved with the far end; short of it, where it was. A
    // copy lies between, and is no vertex of the subject's.
    const moved = shift > 0 ? s > split + shift - tol : s > split - tol
    const back = moved ? shift : 0
    const inCopy = shift > 0 && s > split + tol && s < split + shift - tol
    if (!inCopy && Number.isInteger(lo) && Number.isInteger(hi) && lo >= 0 && hi >= 0 && id < vertexCount && !taken[id]) {
      const ex = sp[id * 3] + back * d[0], ey = sp[id * 3 + 1] + back * d[1], ez = sp[id * 3 + 2] + back * d[2]
      if (Math.abs(ex - x) <= tol && Math.abs(ey - y) <= tol && Math.abs(ez - z) <= tol) {
        taken[id] = 1
        index[v] = id
        if (back !== 0) {
          all[id * 3] = x
          all[id * 3 + 1] = y
          all[id * 3 + 2] = z
        }
        continue
      }
    }
    index[v] = vertexCount + fresh.length / 3
    fresh.push(x, y, z)
  }
  const positions = new Float32Array(all.length + fresh.length)
  positions.set(all)
  positions.set(fresh, all.length)
  const tri = mesh.triVerts
  const indices = new Uint32Array(tri.length)
  for (let t = 0; t < tri.length; t++) indices[t] = index[rep[tri[t]]]
  return compactEdit(positions, indices, vertexCount)
}
