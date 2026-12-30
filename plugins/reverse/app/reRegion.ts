// SPDX-License-Identifier: AGPL-3.0-only
// A flat region of the scan, as scan.segment found it, taken up by the
// Reverse engineer: its fitted plane as a sketch plane ({ kind: "region" },
// resolved to a fitted plane at the region's plane) and its outline as a
// fit's chains (fit: { region }) — the region's own points laid on the
// sheet, the cells they fall in closed over the points' spacing, and the
// loops round them traced and evened out as a see-through fit traces its
// sheet (core/seeThrough.ts). A region's points are the scan's vertices,
// with or without triangles between them: a mesh and a cloud read alike.

import { invalid } from '../../../src/commands/core/common'
import { segmentedRegion } from '../../../src/commands/core/segment'
import { commandHost } from '../../../src/commands/host'
import type { Vec2 } from '../../../src/core/flat/types'
import { round4 } from '../../../src/core/round'
import type { SectionFrame } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { CommandError } from '../../../src/plugins/api'
import { type WithinBox, withinOnSheet } from '../core/chainOutline'
import { maskChains } from '../core/seeThrough'
import { THROUGH_CELLS } from './reThrough'

/** fit.region as handed in: a region's id, or the id with whether its
 *  holes are fitted too and how wide a gap is closed. */
export type RegionFitIn = number | { id: number; holes?: boolean; close?: number }

/** What a region fit read, as the answer gives it: the region, how many of
 *  its points were laid on the sheet, the cell they were traced on, how
 *  far its points stand off the sheet (a region on another plane is seen
 *  square onto this one), the loops traced and the holes among them —
 *  those left out where holes were not asked for. */
export interface RegionOut {
  id: number
  points: number
  cell: number
  off: [number, number]
  loops: number
  holes: number
  holesLeftOut?: number
  close: number
  note?: string
}

/** mm: a bite into the region's edge or a hole in it narrower than twice
 *  this is closed before the outline is traced, unless told — a scanning
 *  marker's hole is about 6 mm across, and a face's edge runs straight
 *  past it. */
export const REGION_CLOSE_MM = 4

/** The cells a point's spacing is traced on: half of it, so that a narrow
 *  neck of the region is not bridged; the gaps between points closed over
 *  CLOSE_SPACINGS of it; and the outline grown by GROW_SPACINGS of it. A
 *  face's last ring of vertices, on its edge, is shared with the face
 *  beside it and leans off both (scan.segment leaves it to neither): its
 *  region stops one spacing short of the edge, which the growth puts
 *  back. */
const CELL_SPACINGS = 0.5
const CLOSE_SPACINGS = 1.6
const GROW_SPACINGS = 1

const regionIdOf = (raw: RegionFitIn, where: string): { id: number; holes: boolean; close: number } => {
  const id = typeof raw === 'number' ? raw : raw?.id
  if (!Number.isInteger(id) || (id as number) < 1) invalid(`${where}: a region of the last scan.segment by its id, 1 the largest — or { id, holes, close }.`)
  const holes = typeof raw === 'object' && raw.holes === true
  const close = typeof raw === 'object' && raw.close !== undefined ? raw.close : REGION_CLOSE_MM
  if (!Number.isFinite(close) || close < 0) invalid(`${where}.close: mm, 0 or more — a bite or hole narrower than twice it is closed.`) // units-ok: a command's error — the commands take and answer mm
  return { id: id as number, holes, close }
}

/** A region's plane: through its centroid, square to its outward normal. */
export function regionPlane(id: number): { origin: Vec3; normal: Vec3; label: string } {
  const { region } = segmentedRegion(id)
  return { origin: region.point, normal: region.normal, label: `scan.segment region ${id}’s plane (σ ${round4(region.sigma)} mm, ${Math.round(region.area)} mm²)` } // units-ok: a label the agent reads, in mm always
}

/** Dilate (grow) or erode a mask by k cells, square-wise, on a grid padded
 *  so that the border reads as empty. */
function morph(mask: Uint8Array, cols: number, rows: number, k: number, grow: boolean): Uint8Array {
  if (k <= 0) return mask
  const pass = (src: Uint8Array, along: boolean): Uint8Array => {
    const out = new Uint8Array(src.length)
    const n = along ? cols : rows
    const m = along ? rows : cols
    const at = (line: number, i: number) => (along ? line * cols + i : i * cols + line)
    const pre = new Int32Array(n + 1)
    for (let line = 0; line < m; line++) {
      for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + src[at(line, i)]
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - k)
        const b = Math.min(n, i + k + 1)
        const sum = pre[b] - pre[a]
        out[at(line, i)] = grow ? (sum > 0 ? 1 : 0) : sum === 2 * k + 1 ? 1 : 0
      }
    }
    return out
  }
  return pass(pass(mask, true), false)
}

/**
 * A region's outline on `frame`'s sheet, as a fit's chains: its points laid
 * on the sheet, the cells holding one set, the set closed over the points'
 * spacing, and the loops round it traced (maskChains) — the region's edge,
 * and its holes where asked for. `within` keeps the points in a box.
 */
export async function regionChains(raw: RegionFitIn, frame: SectionFrame, opts: { tolerance?: number; within?: WithinBox; where?: string } = {}): Promise<{ chains: Vec2[][]; holes: boolean[]; region: RegionOut }> {
  const where = opts.where ?? 'fit.region'
  const { id, holes: withHoles, close } = regionIdOf(raw, where)
  const { region, vertices } = segmentedRegion(id)
  const worker = commandHost().session.clientRef.current
  if (!worker) throw new CommandError('unavailable', 'The mesh worker is not running.')
  const positions = await worker.vertexPositions(vertices)
  const { origin: o, basisU: u, basisV: v, normal: n } = frame
  const boxed = opts.within ? withinOnSheet(opts.within, frame) : {}
  const pts: Vec2[] = []
  let offLo = Infinity
  let offHi = -Infinity
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const d = [positions[i] - o[0], positions[i + 1] - o[1], positions[i + 2] - o[2]]
    const p: Vec2 = [d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * v[0] + d[1] * v[1] + d[2] * v[2]]
    if (boxed.box && (p[0] < boxed.box.min[0] || p[0] > boxed.box.max[0] || p[1] < boxed.box.min[1] || p[1] > boxed.box.max[1])) continue
    if (boxed.where && !boxed.where(p)) continue
    const h = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
    offLo = Math.min(offLo, h)
    offHi = Math.max(offHi, h)
    pts.push(p)
  }
  if (pts.length < 16) invalid(`${where}: region ${id} has ${pts.length} point${pts.length === 1 ? '' : 's'}${opts.within ? ' in the box (within)' : ''} — too few to trace its outline.`)
  let lo: Vec2 = [Infinity, Infinity]
  let hi: Vec2 = [-Infinity, -Infinity]
  for (const p of pts) {
    lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]
    hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]
  }
  // The points' spacing, from the region's area and how many it holds.
  const spacing = Math.sqrt(region.area / Math.max(1, region.count))
  let cell = Math.max(CELL_SPACINGS * spacing, (opts.tolerance ?? 0) / 2, 1e-3)
  let widened = false
  // The grid, padded round with the closing's reach and a border.
  const grid = (c: number) => {
    const k = Math.max(1, Math.ceil((CLOSE_SPACINGS * spacing) / c), Math.round(close / c))
    const pad = k + Math.round((GROW_SPACINGS * spacing) / c) + 2
    return { k, pad, cols: Math.ceil((hi[0] - lo[0]) / c) + 1 + 2 * pad, rows: Math.ceil((hi[1] - lo[1]) / c) + 1 + 2 * pad }
  }
  while (grid(cell).cols * grid(cell).rows > THROUGH_CELLS) {
    cell *= 1.1
    widened = true
  }
  const { k, pad, cols, rows } = grid(cell)
  const u0 = lo[0] - pad * cell
  const v0 = lo[1] - pad * cell
  let mask: Uint8Array = new Uint8Array(cols * rows)
  for (const p of pts) {
    const c = Math.floor((p[0] - u0) / cell)
    const r = Math.floor((p[1] - v0) / cell)
    mask[r * cols + c] = 1
  }
  // Closed over the spacing: the gaps between points filled, the edge
  // brought back where it was.
  mask = morph(morph(mask, cols, rows, k, true), cols, rows, k, false)
  // Out to the face's edge: the ring of vertices the region leaves to its
  // neighbour.
  mask = morph(mask, cols, rows, Math.round((GROW_SPACINGS * spacing) / cell), true)
  const seen = maskChains(mask, { cols, rows, cell, u0, v0 })
  const keep = seen.holes.map((h) => withHoles || !h)
  const chains = seen.chains.filter((_, i) => keep[i])
  const holes = seen.holes.filter((_, i) => keep[i])
  if (chains.length === 0) invalid(`${where}: region ${id}’s points trace no loop on this sheet — is the sketch’s plane square to the region? Its plane is { kind: "region", id: ${id} }.`)
  const allHoles = seen.holes.filter(Boolean).length
  const left = withHoles ? 0 : allHoles
  const tilt = Math.abs(n[0] * region.normal[0] + n[1] * region.normal[1] + n[2] * region.normal[2])
  const notes = [
    // units-ok: the answer's note, for the agent — in millimetres always.
    ...(widened ? [`cell widened to ${round4(cell)} mm to keep ${THROUGH_CELLS} cells at most`] : []),
    ...(tilt < 0.98 ? [`the region’s plane stands ${round4((Math.acos(Math.min(1, tilt)) * 180) / Math.PI)}° off this sheet: its outline is seen square onto the sheet — sketch on { kind: "region", id: ${id} } for its own`] : []),
  ]
  return {
    chains,
    holes,
    region: {
      id,
      points: pts.length,
      cell: round4(cell),
      close,
      off: [round4(offLo), round4(offHi)],
      loops: chains.length,
      holes: holes.filter(Boolean).length,
      ...(left > 0 ? { holesLeftOut: left } : {}),
      ...(notes.length ? { note: notes.join('; ') } : {}),
    },
  }
}
