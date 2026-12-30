// SPDX-License-Identifier: AGPL-3.0-only
// Two viewports, two cameras, one list of corresponding points. Clicks
// alternate: a feature on the scan, then the same feature on the reference.
//
// The scan's half doubles as the place to say which surface the fit is measured
// on. Points fix the pose the fit starts from; the selection decides what it is
// allowed to settle onto, which is the other half of getting a scan with a
// fixture, a riser or a run of spray on it into the right place. Nothing
// selected means the whole scan, which is what nearly every part wants.

import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import * as THREE from 'three'
import { PickScene, type PickMarker } from '../viewer/PickScene'
import { schemeById } from '../viewer/navSchemes'
import { sceneTheme } from '../viewer/viewThemes'
import type { MarkingChannel, SceneManager } from '../viewer/SceneManager'
import { usePrefs } from '../state/prefsStore'
import { useStore } from '../state/store'
import { brushRange, useMark, type MarkGesture } from '../state/markStore'
import { Icon, type IconName } from './icons'
import { MARK_COLOR, pairColor, useDeviation } from '../state/deviationStore'
import { absoluteOrientation } from '../core/deviation/absoluteOrientation'
import { MIN_LOCAL_POINTS } from '../core/deviation/align'
import type { Vec3 } from '../core/types'
import { FitButton } from './FitButton'
import { BrushNumber, BrushSlider, FaceAngleNumber, FaceAngleSlider } from './MarkTools'
import { modLabel } from './platform'
import { useLength } from '../app/useUnits'
import { useT } from '../i18n/react'

/** Below this the picked points are effectively on one line. */
const MIN_CONDITIONING = 0.02

/** The six things the left button can be doing on the scan's half: placing a
 *  point, or taking surface with one of the five marking gestures. Same
 *  gestures, same words and same escape route as the marking tools in the
 *  panels — see MarkTools. Each is named by the keys of its label and its
 *  tooltip. */
const GESTURES = [
  { id: null, icon: 'pickPoints', label: 'split.points', title: 'split.points.title' },
  { id: 'window', icon: 'markWindow', label: 'mark.window', title: 'split.window.title' },
  { id: 'brush', icon: 'markBrush', label: 'mark.brush', title: 'mark.brush.title' },
  { id: 'lasso', icon: 'markLasso', label: 'mark.lasso', title: 'split.lasso.title' },
  { id: 'face', icon: 'markFace', label: 'mark.face', title: 'split.face.title' },
  { id: 'smart', icon: 'markSmart', label: 'mark.smart', title: 'split.smart.title' },
] as const satisfies readonly { id: MarkGesture | null; icon: IconName; label: string; title: string }[]

function Half({
  title,
  subtitle,
  geometry,
  markers,
  active,
  channel,
  tools,
  onPick,
  onPaintChange,
}: {
  title: string
  subtitle: string
  geometry: THREE.BufferGeometry
  markers: PickMarker[]
  active: boolean
  /** The scan's marking, for the half that is allowed to lay it down. */
  channel?: MarkingChannel
  tools?: ReactNode
  onPick: (p: Vec3) => void
  onPaintChange?: (count: number) => void
}) {
  const holder = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<PickScene | null>(null)
  const pickRef = useRef(onPick)
  pickRef.current = onPick
  const paintRef = useRef(onPaintChange)
  paintRef.current = onPaintChange

  // The same buttons as the main viewport: turning a part here to find a
  // feature is the same job as turning it there.
  const navScheme = useStore((s) => s.navScheme)
  const viewTheme = useStore((s) => s.viewTheme)

  // The marking tools, read here rather than in the row that draws them: the
  // scene has to be re-armed on every change of any of them, and re-arming
  // keeps whatever is already marked.
  const markGesture = useMark((s) => s.gesture)
  const markErase = useMark((s) => s.erase)
  const markBackfaces = useMark((s) => s.backfaces)
  const markStraight = useMark((s) => s.straight)
  const brushDiameter = useMark((s) => s.diameter)
  const faceAngle = useMark((s) => s.faceAngle)
  const faceFollow = useMark((s) => s.faceFollow)
  const marks = channel !== undefined

  useEffect(() => {
    const scene = new PickScene(
      holder.current!,
      geometry,
      sceneTheme(useStore.getState().viewTheme, usePrefs.getState().dark),
      channel,
    )
    scene.onPick = (p) => pickRef.current(p)
    scene.onPaintChange = (count) => paintRef.current?.(count)
    scene.setNavScheme(schemeById(useStore.getState().navScheme))
    sceneRef.current = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
    // The channel is the scan's for as long as the scan is loaded, and this
    // view only exists while one is.
  }, [geometry])

  useEffect(() => {
    sceneRef.current?.setNavScheme(schemeById(navScheme))
  }, [navScheme])

  const dark = usePrefs((s) => s.dark)
  useEffect(() => {
    sceneRef.current?.setViewTheme(sceneTheme(viewTheme, dark))
  }, [viewTheme, dark])

  useEffect(() => {
    sceneRef.current?.setMarkers(markers)
  }, [markers])

  // Armed from the moment the half opens, with no gesture live: the marking
  // keeps its tint and the camera keeps the plain left-drag until one of the three
  // is picked. Never disarmed from here — that would rub the selection out, and
  // the selection outlives the tool in the user's hand.
  useEffect(() => {
    if (!marks) return
    sceneRef.current?.setPaintBrush({
      color: MARK_COLOR,
      diameter: brushDiameter,
      erase: markErase,
      gesture: markGesture,
      backfaces: markBackfaces,
      straight: markStraight,
      faceAngle,
      faceFollow,
    })
  }, [marks, brushDiameter, markErase, markGesture, markBackfaces, markStraight, faceAngle, faceFollow])

  // Inverting the selection, and a row of triangles more or less of it, is
  // done through this half while the picker is open — the main viewport
  // stands aside, as it does for every gesture.
  useEffect(() => {
    if (!marks) return
    return useMark.subscribe((s, prev) => {
      if (s.inverts !== prev.inverts) sceneRef.current?.invertPaint()
      if (s.grows !== prev.grows) sceneRef.current?.growPaint(1)
      if (s.shrinks !== prev.shrinks) sceneRef.current?.growPaint(-1)
    })
  }, [marks])

  return (
    <div className={'splithalf' + (active ? ' active' : '')}>
      <div className="splithead">
        <b>{title}</b>
        <span>{subtitle}</span>
      </div>
      {tools}
      <div className="splitview" ref={holder}>
        <FitButton onFit={() => sceneRef.current?.fitToView()} />
      </div>
    </div>
  )
}

/** The scan half's second line: what the left button does on it, and what has
 *  been selected so far. */
function PickTools({ onClear }: { onClear: () => void }) {
  // The same slice MarkTools draws: the request counters are nothing this
  // strip shows.
  const m = useMark(
    useShallow((s) => ({
      backfaces: s.backfaces,
      count: s.count,
      diameter: s.diameter,
      erase: s.erase,
      faceAngle: s.faceAngle,
      faceFollow: s.faceFollow,
      gesture: s.gesture,
      grow: s.grow,
      invert: s.invert,
      setBackfaces: s.setBackfaces,
      setDiameter: s.setDiameter,
      setErase: s.setErase,
      setFaceAngle: s.setFaceAngle,
      setFaceFollow: s.setFaceFollow,
      shrink: s.shrink,
      setGesture: s.setGesture,
      setStraight: s.setStraight,
      straight: s.straight,
    })),
  )
  const modelSize = useStore((s) => s.modelSize)
  const brush = brushRange(modelSize)
  const short = m.count > 0 && m.count < MIN_LOCAL_POINTS
  const t = useT()

  return (
    <div className="picktools" data-test="pick-tools">
      <div className="moderow">
        {GESTURES.map((g) => (
          <button
            key={g.id ?? 'pick'}
            className={m.gesture === g.id ? 'withicon on' : 'withicon'}
            data-test={`pick-${g.id ?? 'points'}`}
            aria-pressed={m.gesture === g.id}
            title={t(g.title)}
            // Clicking the live gesture again hands the camera back and the
            // clicks back to picking — the same key disarms it.
            onClick={() => m.setGesture(m.gesture === g.id ? null : g.id)}
          >
            <Icon name={g.icon} size={16} />
            {t(g.label)}
          </button>
        ))}
      </div>
      {m.gesture === 'brush' && (
        <label className="picksize">
          <span>Ø</span>
          <BrushNumber diameter={m.diameter} setDiameter={m.setDiameter} testId="pick-brush-diameter" />
          <BrushSlider diameter={m.diameter} setDiameter={m.setDiameter} brush={brush} />
        </label>
      )}
      {m.gesture === 'brush' && (
        <button
          className={m.straight ? 'on' : ''}
          data-test="pick-straight"
          aria-pressed={m.straight}
          title={t('split.straight.title', { mod: modLabel })}
          onClick={() => m.setStraight(!m.straight)}
        >
          {t('split.straight')}
        </button>
      )}
      {m.gesture === 'face' && (
        <label className="picksize">
          <span>∠</span>
          <FaceAngleNumber angle={m.faceAngle} setAngle={m.setFaceAngle} testId="pick-face-angle" />
          <FaceAngleSlider angle={m.faceAngle} setAngle={m.setFaceAngle} />
        </label>
      )}
      {m.gesture === 'face' && (
        <button
          className={m.faceFollow ? 'on' : ''}
          data-test="pick-face-follow"
          aria-pressed={m.faceFollow}
          title={t('split.face.follow.title')}
          onClick={() => m.setFaceFollow(!m.faceFollow)}
        >
          {t('split.face.follow')}
        </button>
      )}
      {m.gesture !== null && (
        <>
          <button
            className={m.erase ? 'withicon on' : 'withicon'}
            data-test="pick-erase"
            aria-pressed={m.erase}
            title={t('split.erase.title')}
            onClick={() => m.setErase(!m.erase)}
          >
            <Icon name="erase" size={16} />
            {t(m.erase ? 'mark.erasing' : 'mark.erase')}
          </button>
          <button
            className={m.backfaces ? 'on' : ''}
            data-test="pick-backfaces"
            aria-pressed={m.backfaces}
            title={t('split.through.title')}
            onClick={() => m.setBackfaces(!m.backfaces)}
          >
            {t('split.through')}
          </button>
        </>
      )}
      <button
        className="withicon"
        data-test="pick-grow"
        disabled={m.count === 0}
        title={t('split.grow.title')}
        onClick={m.grow}
      >
        <Icon name="markGrow" size={16} />
        {t('mark.grow')}
      </button>
      <button
        className="withicon"
        data-test="pick-shrink"
        disabled={m.count === 0}
        title={t('split.shrink.title')}
        onClick={m.shrink}
      >
        <Icon name="markShrink" size={16} />
        {t('mark.shrink')}
      </button>
      <button
        data-test="pick-invert"
        disabled={m.count === 0}
        title={t('split.invert.title')}
        onClick={m.invert}
      >
        {t('split.invert')}
      </button>
      <button data-test="pick-clear" disabled={m.count === 0} onClick={onClear}>
        {t('split.clear')}
      </button>
      <span className={short ? 'pickcount short' : 'pickcount'} data-test="pick-count">
        {m.count === 0
          ? t('split.count.none')
          : t(short ? 'split.count.few' : 'split.count.selected', { n: m.count })}
      </span>
    </div>
  )
}

export function SplitPicker({
  scene,
  scanGeometry,
  nominalGeometry,
  scanName,
  nominalName,
  onAlign,
  onStop,
  onClearSelection,
  onCancel,
}: {
  /** The main viewport, borrowed for the one marking the scan has. */
  scene: SceneManager
  scanGeometry: THREE.BufferGeometry
  nominalGeometry: THREE.BufferGeometry
  scanName: string
  nominalName: string
  onAlign: () => void
  /** Stop the fit that is running, wherever it has got to. */
  onStop: () => void
  onClearSelection: () => void
  onCancel: () => void
}) {
  // The picker's own slice: the store is also written on every map repaint,
  // probe and band change, and none of those is drawn here.
  const {
    pairs,
    pendingScan,
    addPickPoint,
    undoPair,
    clearPairs,
    alignStatus,
    alignStopping,
    alignMessage,
  } = useDeviation(
    useShallow((s) => ({
      addPickPoint: s.addPickPoint,
      alignMessage: s.alignMessage,
      alignStatus: s.alignStatus,
      alignStopping: s.alignStopping,
      clearPairs: s.clearPairs,
      pairs: s.pairs,
      pendingScan: s.pendingScan,
      undoPair: s.undoPair,
    })),
  )
  const markCount = useMark((s) => s.count)
  const markGesture = useMark((s) => s.gesture)
  const len = useLength()
  const t = useT()
  // Borrowed once and kept: it is the scan's mask, and the scan outlives this
  // view.
  const channel = useMemo(() => scene.markingChannel(), [scene])

  const scanMarkers: PickMarker[] = pairs.map((p, i) => ({
    point: p.scan,
    label: String(i + 1),
    color: pairColor(i),
  }))
  if (pendingScan) {
    scanMarkers.push({ point: pendingScan, label: String(pairs.length + 1), color: pairColor(pairs.length) })
  }
  const nominalMarkers: PickMarker[] = pairs.map((p, i) => ({
    point: p.nominal,
    label: String(i + 1),
    color: pairColor(i),
  }))

  const waitingFor = pendingScan ? 'nominal' : 'scan'
  const running = alignStatus === 'running'
  const selecting = markGesture !== null

  // Three points fix a pose only if they are not on one line — the rotation
  // about that line would be free. Solving as they are placed says so while
  // there is still something to do about it, rather than refusing the
  // alignment after the fact.
  const solved =
    pairs.length >= 3
      ? absoluteOrientation(pairs.map((p) => p.scan), pairs.map((p) => p.nominal))
      : null
  const degenerate = solved !== null && solved.conditioning < MIN_CONDITIONING
  // A selection too small to fit on is refused by the fit itself; saying so
  // here keeps the button from being the place it is found out.
  const tooFew = markCount > 0 && markCount < MIN_LOCAL_POINTS
  const enough = pairs.length >= 3 && !degenerate && !tooFew

  return (
    <div className="splitpicker" data-test="split-picker">
      <div className="splitbody">
        <Half
          title={t('split.scan')}
          subtitle={scanName}
          geometry={scanGeometry}
          markers={scanMarkers}
          active={waitingFor === 'scan' && !selecting}
          channel={channel}
          tools={<PickTools onClear={onClearSelection} />}
          onPick={(p) => addPickPoint('scan', p)}
          onPaintChange={(count) => useMark.getState().setCount(count)}
        />
        <Half
          title={t('split.reference')}
          subtitle={nominalName}
          geometry={nominalGeometry}
          markers={nominalMarkers}
          active={waitingFor === 'nominal' && !selecting}
          onPick={(p) => addPickPoint('nominal', p)}
        />
      </div>

      <div className="splitbar">
        <div className="splitstep">
          <b>
            {selecting
              ? t('split.step.selecting')
              : waitingFor === 'scan'
                ? t('split.step.scan', { index: pairs.length + 1 })
                : t('split.step.reference')}
          </b>
          <span>
            {selecting
              ? t('split.sub.selecting')
              : t(degenerate ? 'split.sub.line' : enough ? 'split.sub.enough' : 'split.sub.more', { pairs: pairs.length })}
          </span>
        </div>
        <div className="splitpins">
          {pairs.map((_, i) => (
            <span key={i} className="pinchip" style={{ background: pairColor(i) }}>
              {i + 1}
            </span>
          ))}
          {pendingScan && (
            <span className="pinchip half" style={{ borderColor: pairColor(pairs.length) }}>
              {pairs.length + 1}
            </span>
          )}
        </div>
        <div className="grow" />
        {alignMessage && alignStatus === 'failed' && (
          <span className="splitwarn">{t.words(alignMessage)}</span>
        )}
        {solved && !degenerate && (
          <span className="splitfit">{t('split.spread', { value: len.fmt(solved.rms, 2) })}</span>
        )}
        <button disabled={running || (!pairs.length && !pendingScan)} onClick={undoPair}>
          {t('common.undo')}
        </button>
        <button disabled={running || (!pairs.length && !pendingScan)} onClick={clearPairs}>
          {t('common.clear')}
        </button>
        <button data-test="split-cancel" disabled={running} onClick={onCancel}>
          {t('common.cancel')}
        </button>
        {running ? (
          <button
            className="primary"
            data-test="split-stop"
            disabled={alignStopping}
            onClick={onStop}
          >
            <span className="spinner" />
            {t(alignStopping ? 'split.stopping' : 'split.stop')}
          </button>
        ) : (
          <button
            className="primary"
            data-test="split-align"
            disabled={!enough}
            onClick={onAlign}
          >
            {t('split.align')}
          </button>
        )}
      </div>
    </div>
  )
}
