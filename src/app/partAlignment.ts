// SPDX-License-Identifier: AGPL-3.0-only
// Moving the part into a coordinate system of its own: the 3-2-1 alignment
// applied, the pose the scan suggests for itself (Auto-align), that pose
// settled on the part's mirror plane (Use symmetry), and the way back to scan
// coordinates. The Alignment group of the 3D Measure panel and the align.*
// commands both work through these.

import type { RefObject } from 'react'
import { describeRigid } from '../core/alignment'
import { ALIGN_SYMMETRY_MAX_RMS_MM, poseOfRigid, poseOnSymmetry } from '../core/alignSymmetry'
import { autoAlignLevel, autoAlignPicks, autoAlignTilts, type AutoAlignLevel, type AutoAlignTilts } from '../core/autoAlign'
import { rigidApply, rigidInvert, type Rigid } from '../core/deviation/rigid'
import { SYMMETRY_MAX_RMS_MM, SYMMETRY_MIN_MATCHED } from '../core/symmetry'
import type { Vec3 } from '../core/types'
import type { MeshWorkerClient } from '../core/workerClient'
import { useDeviation } from '../state/deviationStore'
import { historyAsync } from '../state/historyStore'
import { alignCenterOf, alignmentPreview, useStore } from '../state/store'
import { useThickness } from '../state/thicknessStore'
import type { ScanMaps } from '../plugins/api'
import type { SceneManager } from '../viewer/SceneManager'
import type { ImportQueue } from './importQueue'
import { surfacesMoved } from './surfaces'
import { usePrefs } from '../state/prefsStore'
import { boundLength, type BoundLength } from './useUnits'
import { msg, wordsOf, type Message } from '../i18n'

/** The lengths of a note written now, in the units shown when it is. */
const shownLength = (): BoundLength => boundLength(usePrefs.getState().units)

export interface PartAlignmentDeps {
  clientRef: RefObject<MeshWorkerClient | null>
  sceneRef: RefObject<SceneManager | null>
  imports: ImportQueue
  maps: ScanMaps
  clearPreview: () => void
}

/** How square an auto-aligned pose came out, as the proposal's note says
 *  it: the largest face's tilt off its axis, and each axis's faces by area. */
function squareNote(t: AutoAlignTilts, level: AutoAlignLevel, len: BoundLength): Message | null {
  if (!t.largest) return null
  const deg = (v: number) => `${v < 0.01 ? v.toFixed(3) : v.toFixed(2)}°`
  // i18n-ok: a number and its unit, no words
  const area = len.units === 'in' ? len.area(t.largest.area, 0) : `${Math.round(t.largest.area)} ${len.word(2)}`
  // i18n-ok: axis letters and angles, no words
  const each = t.axes.map((a) => `${a.axis.toUpperCase()} ${deg(a.tiltDeg)}`).join(', ')
  return msg(level === 'largest' ? 'align.auto.square.largest' : 'align.auto.square.settled', {
    axis: t.largest.axis.toUpperCase(),
    area,
    tilt: deg(t.largest.tiltDeg),
    each,
  })
}

export function partAlignment({ clientRef, sceneRef, imports, maps, clearPreview }: PartAlignmentDeps) {
  /** Bake a datum alignment (or its inverse, on reset) into everything that
   *  carries scan coordinates: the worker's copy of the mesh, the displayed
   *  mesh and its BVH, and every element in the store. Vertex order never
   *  changes, so painted regions and fit seeds stay valid. A scan→reference
   *  best fit was measured in the old frame and is invalidated along with the
   *  deviation map on it. True when it went through. */
  // i18n-ok: the step's name in the undo history, which is kept in English
  const applyRigidToPart = (m: Rigid, reset = false) => imports.run(() => historyAsync('Align part', async () => {
    useStore.setState({ busy: true })
    try {
      clearPreview()
      useStore.getState().setStatus(msg('align.status.aligning'))
      // Let the status paint before the part moves.
      await new Promise((r) => setTimeout(r, 30))
      await clientRef.current!.transform(m)
      // The real transform goes on and the preview of it comes off together.
      sceneRef.current?.applyTransform(m)
      sceneRef.current?.setAlignPreview(null)
      useStore.getState().applyAlignment(m)
      if (reset) useStore.getState().clearAppliedAlignment()
      // Thickness is invariant under a rigid move; its pins move with the scan.
      const moved = new Float64Array(3)
      useThickness.setState((s) => ({ probes: s.probes.map((probe) => {
        rigidApply(m, ...probe.point, moved)
        return { ...probe, point: [moved[0], moved[1], moved[2]] as Vec3 }
      }) }))
      surfacesMoved()
      maps.deviation.current = null
      maps.deviationRgb.current = null
      maps.referenceMap.current = null
      maps.referenceRgb.current = null
      useDeviation.getState().clearReferenceMap()
      sceneRef.current?.setFieldColors(null)
      useDeviation.getState().clearAlign()
    } finally { useStore.setState({ busy: false }) }
  })).then(() => true).catch((error) => {
    useStore.getState().setError(wordsOf(error))
    return false
  })

  /** Confirm alignment: the pose the editor holds, applied. */
  const applyAlignment = async (m: Rigid): Promise<boolean> => {
    const { rotationDeg, translation } = describeRigid(m)
    if (!await applyRigidToPart(m)) return false
    useStore
      .getState()
      .setStatus(msg('align.status.aligned', { deg: rotationDeg.toFixed(2), moved: shownLength().fmt(translation, 3) }))
    return true
  }

  /** Move part: six typed-in numbers, applied. */
  const applyManual = async (m: Rigid): Promise<boolean> => {
    const { rotationDeg, translation } = describeRigid(m)
    if (!await applyRigidToPart(m)) return false
    useStore
      .getState()
      .setStatus(msg('align.status.moved', { deg: rotationDeg.toFixed(2), moved: shownLength().fmt(translation, 3) }))
    return true
  }

  /** Back to the frame the scanner delivered the part in. */
  const resetAlignment = async (): Promise<boolean> => {
    const total = useStore.getState().appliedAlignment
    if (!total) return false
    if (!await applyRigidToPart(rigidInvert(total), true)) return false
    useStore.getState().setStatus(msg('align.status.reset'))
    return true
  }

  /** Ask the worker what coordinate system the scan suggests and open the
   *  alignment editor on it: the slots filled, the pose previewed on the part,
   *  nothing applied. What the proposal rests on is said in the editor, so a
   *  guess reads as a guess, and how square it came out on its faces. With
   *  `level: 'largest'` the pose is squared to the largest face exactly
   *  (autoAlignLevel). The faces' tilts when a proposal is open, else null. */
  const proposeAutoAlign = async ({ level = 'settled' }: { level?: AutoAlignLevel } = {}): Promise<AutoAlignTilts | null> => {
    clearPreview()
    const s = useStore.getState()
    s.setError(null)
    s.setStatus(msg('align.auto.reading'))
    s.setWorking('READING…')
    try {
      const read0 = await clientRef.current!.autoAlign()
      const r = level === 'largest' ? autoAlignLevel(read0) : read0
      const tilts = autoAlignTilts(r)
      const pct = (share: number) => `${Math.round(share * 100)} %`
      const shares = { walls: pct(r.wallShare), faces: pct(r.planeShare) }
      const read =
        r.method === 'principal'
          ? msg('align.auto.read.principal')
          : r.method === 'axis'
            ? msg(r.onAxis ? 'align.auto.read.axisZero' : 'align.auto.read.axis', shares)
            : r.wallShare >= 0.05
              ? msg('align.auto.read.facesWalls', shares)
              : msg('align.auto.read.faces', { faces: shares.faces })
      // The note is these sentences in a row, each whole in its language.
      const stands = msg('align.auto.stands', { base: r.base })
      const change = msg('align.auto.change')
      const square = squareNote(tilts, level, shownLength())
      const note = square ? msg('align.auto.note.square', { read, square, stands, change }) : msg('align.auto.note', { read, stands, change })
      useStore.getState().proposeAlignment(autoAlignPicks(r, 0.2 * useStore.getState().modelSize), note)
      useStore.getState().setStatus(msg('align.auto.check'))
      return tilts
    } catch (e) {
      useStore.getState().setStatus('')
      useStore.getState().setError(e instanceof Error ? wordsOf(e) : msg('align.auto.failed'))
      return null
    } finally {
      useStore.getState().setWorking(null)
    }
  }

  /** The pose being set up, settled on the part's symmetry plane: the plane
   *  a Measure symmetry plane gives, or the scan searched for its own; the
   *  pose the editor previews, or Auto-align's when it has none yet. It
   *  comes back as a proposal — picks, like Auto-align's — so every choice
   *  in it can still be changed and nothing moves until it is applied. True
   *  when a proposal is open. */
  const proposeSymmetry = async (): Promise<boolean> => {
    clearPreview()
    const s = useStore.getState()
    const client = clientRef.current
    if (!client || !s.fileName) return false
    s.setError(null)
    // Seconds of searching on a big scan, with nothing to show on the part
    // until the pose lands: the viewport says so meanwhile, as the symmetry
    // plane's own box does.
    s.setWorking('SEARCHING…')
    try {
      const ad = s.alignDraft
      const standing = ad ? alignmentPreview(ad, s.elements, s.modelSize, alignCenterOf(s)).preview : null
      let pose: { axes: [Vec3, Vec3, Vec3]; origin: Vec3 }
      if (standing) pose = poseOfRigid(standing.rigid)
      else {
        s.setStatus(msg('align.symmetry.noPose'))
        pose = await client.autoAlign()
      }
      const measured = [...s.elements].reverse().find((e) => e.fit?.kind === 'plane' && e.source.type === 'constructed' && e.source.method === 'plane-symmetry')
      let plane: { normal: Vec3; point: Vec3 }
      // What the pose was settled on: a measured plane by its name, or the
      // scan's own mirror plane with how well it mirrors.
      let from: { name: string } | { sigma: string; loose: boolean }
      if (measured?.fit?.kind === 'plane') {
        plane = { normal: measured.fit.normal, point: measured.fit.center }
        from = { name: measured.name }
      } else {
        s.setStatus(msg('align.symmetry.searching'))
        const r = await client.symmetry(null)
        if (!Number.isFinite(r.rms) || r.rms > ALIGN_SYMMETRY_MAX_RMS_MM || r.sampled === 0 || r.matched / r.sampled < SYMMETRY_MIN_MATCHED) {
          useStore.getState().setStatus('')
          useStore.getState().setError(Number.isFinite(r.rms) ? msg('align.symmetry.none', { off: shownLength().fmt(r.rms, 2) }) : msg('align.symmetry.noneFar'))
          return false
        }
        plane = { normal: r.normal, point: r.point }
        from = { sigma: shownLength().fmt(r.rms, 3), loose: r.rms > SYMMETRY_MAX_RMS_MM }
      }
      const settled = poseOnSymmetry(pose.axes, pose.origin, plane)
      if (!settled) {
        useStore.getState().setError(msg('align.symmetry.noDirection'))
        return false
      }
      const now = {
        plane: msg((['plane.x', 'plane.y', 'plane.z'] as const)[settled.axis]),
        axis: 'XYZ'[settled.axis],
        tilt: settled.tiltDeg.toFixed(2),
        shift: shownLength().fmt(settled.shiftMm, 2),
      }
      const note = 'name' in from
        ? msg('align.symmetry.note.element', { name: from.name, ...now })
        : msg(from.loose ? 'align.symmetry.note.scanLoose' : 'align.symmetry.note.scan', { sigma: from.sigma, ...now })
      useStore.getState().proposeAlignment(autoAlignPicks(settled, 0.2 * useStore.getState().modelSize), note)
      useStore.getState().setStatus(msg('align.symmetry.check'))
      return true
    } catch (e) {
      useStore.getState().setStatus('')
      useStore.getState().setError(e instanceof Error ? wordsOf(e) : msg('align.symmetry.failed'))
      return false
    } finally {
      useStore.getState().setWorking(null)
    }
  }

  return { applyRigidToPart, applyAlignment, applyManual, resetAlignment, proposeAutoAlign, proposeSymmetry }
}
