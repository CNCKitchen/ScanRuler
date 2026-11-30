// SPDX-License-Identifier: AGPL-3.0-only
// Magic extend as the panel stands: the directions searched, the repeat the
// survey found along the one the store names, and the edit the cut and the
// count make of it (core/pattern) — the one reading the preview, the edit
// and the commands share.

import type { Vec3 } from '../../../src/core/types'
import type { PluginGrip } from '../../../src/viewer/SceneManager'
import { refAxisOf } from '../core/cutPlane'
import { cutValid, type PatternAxis, type PatternFound, type PatternSettings } from '../core/pattern'
import type { useMeshTools } from '../state/meshStore'

type MeshState = ReturnType<typeof useMeshTools.getState>

/** The arrows on the cut, as the viewport names them when dragged — each
 *  slides the cut — in Stretch's magenta. */
export const PATTERN_CUT_BACK = 'pattern-cut-back'
export const PATTERN_CUT_ON = 'pattern-cut-on'
export { STRETCH_GRIP_COLOR as PATTERN_GRIP_COLOR } from './stretchSetup'

/** The two arrows on the cut, at `centre`, along `n`. */
export function patternGrips(centre: Vec3, n: Vec3): PluginGrip[] {
  return [
    { side: PATTERN_CUT_BACK, shape: 'arrow', position: centre, dir: [-n[0], -n[1], -n[2]], size: 48, pixels: true, standoff: 10 },
    { side: PATTERN_CUT_ON, shape: 'arrow', position: centre, dir: n, size: 48, pixels: true, standoff: 10 },
  ]
}

/** The directions searched: the coordinate axes of the frame the part
 *  stands in — after a datum alignment, the datum's — as Stretch takes
 *  them. The worker adds the part's own axes off them. */
export function patternAxes(): PatternAxis[] {
  return (['x', 'y', 'z'] as const).map((ref) => {
    const axis = refAxisOf(ref, [])!
    return { name: axis.name, origin: axis.origin, dir: axis.dir }
  })
}

/** The repeat along the direction the panel names — the first found while
 *  it names none, or one no longer found. Null with none found. */
export function patternFoundOf(m: Pick<MeshState, 'patternSurvey' | 'patternAlong'>): PatternFound | null {
  const found = m.patternSurvey?.found ?? []
  return found.find((f) => f.name === m.patternAlong) ?? found[0] ?? null
}

/** The count a unit on (`by` 1) or back (−1), kept to what can be put in or
 *  taken out — what the panel's buttons, the keys and the buttons on the
 *  stage step it to. Null with no repeat found. */
export function patternStepped(m: Pick<MeshState, 'patternSurvey' | 'patternAlong' | 'patternCount'>, by: 1 | -1): number | null {
  const found = patternFoundOf(m)
  if (!found) return null
  return Math.min(found.maxAdd, Math.max(-found.maxRemove, m.patternCount + by))
}

/** Where the cut is: the one placed by the survey while it is left there,
 *  else the one moved to. */
export function patternCutOf(m: Pick<MeshState, 'patternAt' | 'patternAtAuto'>, found: PatternFound): number {
  return m.patternAtAuto ? found.cut : m.patternAt
}

/** The edit the panel asks for — null with nothing found, or no units to
 *  put in or take out; or why it cannot be made. */
export function patternSetupOf(
  m: Pick<MeshState, 'patternSurvey' | 'patternAlong' | 'patternAt' | 'patternAtAuto' | 'patternCount'>,
): { settings: PatternSettings; found: PatternFound } | { error: string } | null {
  const found = patternFoundOf(m)
  if (!found) return null
  const cut = patternCutOf(m, found)
  const count = m.patternCount
  if (!cutValid(found, cut, 1e-6)) return { error: `The cut has to be where the part repeats — the unit from it to a pitch on must meet the same section at both ends.` }
  if (count > found.maxAdd) return { error: `At most ${found.maxAdd} units can be put in.` }
  if (count < -found.maxRemove) return { error: found.maxRemove === 1 ? 'Only one unit can be taken out.' : `At most ${found.maxRemove} units can be taken out.` }
  return { found, settings: { name: found.name, origin: found.origin, dir: found.dir, pitch: found.pitch, cut, count } }
}

/** Where a point at `s` along the direction, on the part with `count` units
 *  put in at `cut`, was before: a unit put in was a copy of the one at the
 *  cut, the far end moved out. */
export function unextend(s: number, cut: number, pitch: number, count: number): number {
  if (count > 0) {
    if (s <= cut + pitch) return s
    if (s >= cut + (count + 1) * pitch) return s - count * pitch
    return cut + ((((s - cut) % pitch) + pitch) % pitch)
  }
  if (count < 0) return s <= cut ? s : s - count * pitch
  return s
}
