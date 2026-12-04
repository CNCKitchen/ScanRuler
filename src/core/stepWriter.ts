// SPDX-License-Identifier: AGPL-3.0-only
// The Part 21 primitives both STEP writers are built from: number and string
// formatting to the letter of ISO 10303-21, an entity table that hands out its
// own instance names, and the placements every piece of geometry is hung on.
// All coordinates are millimetres, angles radians.
//
// A writer can be given a turn (`StepWriter.turn`): every point and direction
// goes through `StepWriter.xyz` on its way into the file, so one rotation
// there moves the whole of what is written — faces, edges, placements and
// their reference directions alike — and no geometry writer has to know.

import type { Vec3 } from './types'

/** A STEP real: always carries a decimal point, exponent uppercased. */
export function num(v: number): string {
  if (!Number.isFinite(v) || Object.is(v, -0)) v = 0
  let s = v.toPrecision(12)
  if (s.includes('e') || s.includes('E')) {
    const [mantRaw, expRaw] = s.toLowerCase().split('e')
    let mant = trimZeros(mantRaw)
    if (!mant.includes('.')) mant += '.'
    return `${mant}E${expRaw}`
  }
  s = trimZeros(s)
  if (!s.includes('.')) s += '.'
  return s
}

function trimZeros(s: string): string {
  if (!s.includes('.')) return s
  return s.replace(/0+$/, '')
}

export function vec(v: Vec3): string {
  return `${num(v[0])},${num(v[1])},${num(v[2])}`
}

/** STEP string literal payload: quotes doubled, non-ASCII replaced — element
 *  names are plain ASCII, this only guards pasted file names. */
export function esc(s: string): string {
  return s
    .replace(/'/g, "''")
    .replace(/\\/g, '\\\\')
    .replace(/[^\x20-\x7e]/g, '?')
}

export class StepWriter {
  lines: string[] = []
  private id = 0

  /** A rotation about the origin applied to every point and direction
   *  written through `xyz` — SolidWorks' Y up, for one. Lengths and angles
   *  are left as they are, which is why a rotation and nothing else will
   *  do. */
  constructor(readonly turn: ((v: Vec3) => Vec3) | null = null) {}

  /** A point's or a direction's coordinates, turned. */
  xyz(v: Vec3): string {
    return vec(this.turn ? this.turn(v) : v)
  }

  add(entity: string): number {
    const id = ++this.id
    this.lines.push(`#${id}=${entity};`)
    return id
  }
}

export function point(w: StepWriter, p: Vec3): number {
  return w.add(`CARTESIAN_POINT('',(${w.xyz(p)}))`)
}

export function direction(w: StepWriter, d: Vec3): number {
  return w.add(`DIRECTION('',(${w.xyz(d)}))`)
}

/** Location + z axis + x reference direction. */
export function placement(w: StepWriter, origin: Vec3, z: Vec3, x: Vec3): number {
  const o = point(w, origin)
  const az = direction(w, z)
  const ax = direction(w, x)
  return w.add(`AXIS2_PLACEMENT_3D('',#${o},#${az},#${ax})`)
}

/** The file's own axes at the origin, which a representation's items are
 *  read in. Never turned: the turn moves the geometry within this frame. */
export function worldPlacement(w: StepWriter): number {
  const o = w.add(`CARTESIAN_POINT('',(${vec([0, 0, 0])}))`)
  const az = w.add(`DIRECTION('',(${vec([0, 0, 1])}))`)
  const ax = w.add(`DIRECTION('',(${vec([1, 0, 0])}))`)
  return w.add(`AXIS2_PLACEMENT_3D('',#${o},#${az},#${ax})`)
}
