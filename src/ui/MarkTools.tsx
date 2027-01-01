// SPDX-License-Identifier: AGPL-3.0-only
// The surface marking controls — gesture row, brush width, face angle, back
// faces, erase, a row more or less, invert and clear — as one block, so both
// places that mark scan surface by
// hand offer the same tools and the same escape route: an element fitted to
// exactly the triangles the user chose, and the local fine fit in the
// deviation workspace.
//
// The reason this is shared rather than written twice: a marking gesture takes
// both plain mouse drags away from the camera while it is live, and a tool that
// quietly holds the mouse hostage in one workspace but not the other is worse
// than either behaviour on its own.

import { useShallow } from 'zustand/react/shallow'
import { brushRange, FACE_ANGLE_RANGE, useMark, type MarkGesture } from '../state/markStore'
import { useStore } from '../state/store'
import { Icon, type IconName } from './icons'
import { InfoDot } from './InfoDot'
import { modLabel } from './platform'
import { useLength } from '../app/useUnits'
import { msg, type Message, type Words } from '../i18n'
import { useT } from '../i18n/react'

/** The marking modes, with plain navigation as one of them. A gesture takes
 *  both plain mouse drags away from the camera for as long as it is on, so
 *  which of the six is live has to be as visible as any other mode switch —
 *  and getting the camera back has to be one click, not an escape hatch.
 *  Each is named by the keys of its label and its tooltip. */
const GESTURES = [
  { id: null, icon: 'navigate', label: 'mark.navigate', title: 'mark.navigate.title' },
  { id: 'window', icon: 'markWindow', label: 'mark.window', title: 'mark.window.title' },
  { id: 'brush', icon: 'markBrush', label: 'mark.brush', title: 'mark.brush.title' },
  { id: 'lasso', icon: 'markLasso', label: 'mark.lasso', title: 'mark.lasso.title' },
  { id: 'face', icon: 'markFace', label: 'mark.face', title: 'mark.face.title' },
  { id: 'smart', icon: 'markSmart', label: 'mark.smart', title: 'mark.smart.title' },
] as const satisfies readonly { id: MarkGesture | null; icon: IconName; label: string; title: string }[]

interface BrushDiameter {
  diameter: number
  setDiameter: (mm: number) => void
}

/** The brush's diameter to type: held in millimetres, typed in the units
 *  shown. */
export function BrushNumber({ diameter, setDiameter, testId }: BrushDiameter & { testId: string }) {
  const len = useLength()
  return (
    <input
      type="number" lang="en"
      step="any"
      min={0}
      data-test={testId}
      value={Number(len.toDisplay(diameter).toFixed(len.decimals(3)))}
      onChange={(e) => e.target.value !== '' && setDiameter(len.fromDisplay(Number(e.target.value)))}
    />
  )
}

/** The brush's diameter to drag, over the range the part's size gives. */
export function BrushSlider({ diameter, setDiameter, brush }: BrushDiameter & { brush: { min: number; max: number } }) {
  const t = useT()
  return (
    <input
      className="slider"
      type="range"
      min={brush.min}
      max={brush.max}
      step={(brush.max - brush.min) / 200}
      value={Math.min(Math.max(diameter, brush.min), brush.max)}
      aria-label={t('mark.brush.diameter')}
      onChange={(e) => setDiameter(Number(e.target.value))}
    />
  )
}

interface FaceAngle {
  angle: number
  setAngle: (deg: number) => void
}

/** The angle a face ends at, to type, in degrees. */
export function FaceAngleNumber({ angle, setAngle, testId }: FaceAngle & { testId: string }) {
  return (
    <input
      type="number" lang="en"
      step={1}
      min={FACE_ANGLE_RANGE.min}
      max={FACE_ANGLE_RANGE.max}
      data-test={testId}
      value={Number(angle.toFixed(1))}
      onChange={(e) => e.target.value !== '' && setAngle(Number(e.target.value))}
    />
  )
}

/** And to drag. */
export function FaceAngleSlider({ angle, setAngle }: FaceAngle) {
  const t = useT()
  return (
    <input
      className="slider"
      type="range"
      min={FACE_ANGLE_RANGE.min}
      max={FACE_ANGLE_RANGE.max}
      step={1}
      value={angle}
      aria-label={t('mark.face.angle.label')}
      onChange={(e) => setAngle(Number(e.target.value))}
    />
  )
}

export function MarkTools({
  escapeNote,
  showCount = true,
  onClear,
}: {
  /** What a second Escape does from here — the two sessions back out of
   *  different things, and that is the only part of the story that differs. */
  escapeNote: Words
  /** Show the running tally. Off where the panel already prints it elsewhere. */
  showCount?: boolean
  /** Rub out the whole marking. */
  onClear: () => void
}) {
  // Everything the controls draw, and not `inverts`, `grows` or `shrinks`: those are
  // request counters for the viewport that holds the marking, bumped on every Invert,
  // Expand and Contract and drawn by nobody here.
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
      setGesture: s.setGesture,
      setStraight: s.setStraight,
      shrink: s.shrink,
      straight: s.straight,
    })),
  )
  const modelSize = useStore((s) => s.modelSize)
  const brush = brushRange(modelSize)
  const len = useLength()
  const t = useT()

  return (
    <>
      <div className="moderow marks" data-test="mark-gestures">
        {GESTURES.map((g) => (
          <button
            key={g.id ?? 'navigate'}
            className={m.gesture === g.id ? 'withicon on' : 'withicon'}
            data-test={`mark-${g.id ?? 'navigate'}`}
            aria-pressed={m.gesture === g.id}
            title={t(g.title)}
            // Clicking the live gesture again hands the camera back — the same
            // key that armed it disarms it.
            onClick={() => m.setGesture(m.gesture === g.id ? null : g.id)}
          >
            <Icon name={g.icon} size={16} />
            {t(g.label)}
          </button>
        ))}
      </div>
      <p className="hint">
        {t(m.gesture === null ? 'mark.off' : m.gesture === 'face' ? 'mark.on.face' : m.gesture === 'smart' ? 'mark.on.smart' : 'mark.on')}
        <InfoDot title={t('mark.info.title')} testId="mark-help">
          <p>{t.rich('mark.info.tools')}</p>
          <p>{t.rich('mark.info.face')}</p>
          <p>{t.rich('mark.info.smart')}</p>
          <p>{t('mark.info.drags', { mod: modLabel })}</p>
          <p>{t.rich('mark.info.navigate', { escape: escapeNote })}</p>
        </InfoDot>
      </p>

      {m.gesture === 'brush' && (
        <>
          <label className="field">
            <span>{t('mark.brush.size', { unit: len.word() })}</span>
            <BrushNumber diameter={m.diameter} setDiameter={m.setDiameter} testId="mark-brush-diameter" />
          </label>
          <BrushSlider diameter={m.diameter} setDiameter={m.setDiameter} brush={brush} />
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="mark-straight"
              checked={m.straight}
              onChange={(e) => m.setStraight(e.target.checked)}
            />
            <span>{t('mark.straight')}</span>
            <InfoDot title={t('mark.straight')}>
              <p>{t('mark.straight.info.line')}</p>
              <p>{t('mark.straight.info.mod', { mod: modLabel })}</p>
            </InfoDot>
          </label>
        </>
      )}

      {m.gesture === 'face' && (
        <>
          <label className="field">
            <span>
              {t('mark.face.angle')}
              <InfoDot title={t('mark.face.angle.label')}>
                <p>{t('mark.face.angle.info.edge')}</p>
                <p>{t('mark.face.angle.info.set')}</p>
              </InfoDot>
            </span>
            <FaceAngleNumber angle={m.faceAngle} setAngle={m.setFaceAngle} testId="mark-face-angle" />
          </label>
          <FaceAngleSlider angle={m.faceAngle} setAngle={m.setFaceAngle} />
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="mark-face-follow"
              checked={m.faceFollow}
              onChange={(e) => m.setFaceFollow(e.target.checked)}
            />
            <span>{t('mark.face.follow')}</span>
            <InfoDot title={t('mark.face.follow')}>
              <p>{t('mark.face.follow.info.on')}</p>
              <p>{t('mark.face.follow.info.scan')}</p>
            </InfoDot>
          </label>
        </>
      )}

      <label className="checkrow">
        <input
          type="checkbox"
          data-test="mark-backfaces"
          checked={m.backfaces}
          onChange={(e) => m.setBackfaces(e.target.checked)}
        />
        <span>{t('mark.through')}</span>
        <InfoDot title={t('mark.through')}>
          <p>{t('mark.through.info.off')}</p>
          <p>{t('mark.through.info.on')}</p>
        </InfoDot>
      </label>

      <div className="toolrow">
        <button
          className="withicon"
          data-test="mark-grow"
          disabled={m.count === 0}
          onClick={m.grow}
          title={t('mark.grow.title')}
        >
          <Icon name="markGrow" size={16} />
          {t('mark.grow')}
        </button>
        <button
          className="withicon"
          data-test="mark-shrink"
          disabled={m.count === 0}
          onClick={m.shrink}
          title={t('mark.shrink.title')}
        >
          <Icon name="markShrink" size={16} />
          {t('mark.shrink')}
        </button>
      </div>

      <div className="toolrow">
        <button
          className={m.erase ? 'withicon on' : 'withicon'}
          data-test="mark-erase"
          aria-pressed={m.erase}
          onClick={() => m.setErase(!m.erase)}
          title={t('mark.erase.title')}
        >
          <Icon name="erase" size={16} />
          {t(m.erase ? 'mark.erasing' : 'mark.erase')}
        </button>
        <button
          className="withicon"
          data-test="mark-invert"
          disabled={m.count === 0}
          onClick={m.invert}
          title={t('mark.invert.title')}
        >
          <Icon name="markInvert" size={16} />
          {t('mark.invert')}
        </button>
        <button data-test="mark-clear" disabled={m.count === 0} onClick={onClear}>
          {t('mark.clear')}
        </button>
      </div>

      {showCount && (
        <div className="kv">
          <span className="name">{t('mark.marked')}</span>
          <b data-test="mark-count">{t('count.points', { n: m.count })}</b>
        </div>
      )}
    </>
  )
}

/**
 * The viewport line for a live marking session: which gesture is live, what the
 * buttons do while it is, and the way back to the camera. Shared for the same
 * reason the controls are — the answer to "why is my drag not orbiting" has to
 * read the same in both workspaces. Words for where they are shown: t.words
 * on screen, english() for an agent.
 */
export function markChipText(
  gesture: MarkGesture | null,
  count: number,
  /** What the gesture is being asked to take, as the object of the sentence
   *  with its article: "the surface to fit on". */
  target: Words,
  /** Where Escape leads from here, idle and with a gesture live. */
  escape: { idle: Words; live: Words },
  /** The brush's straight-line switch. */
  straight = false,
): Message {
  if (gesture === null) return msg('mark.chip.off', { n: count, escape: escape.idle })
  const verb =
    gesture === 'window'
      ? msg('mark.chip.window', { target })
      : gesture === 'lasso'
        ? msg('mark.chip.lasso', { target })
        : gesture === 'face'
          ? msg('mark.chip.face', { target })
          : gesture === 'smart'
          ? msg('mark.chip.smart', { target })
          : straight
          ? msg('mark.chip.straight', { target, mod: modLabel })
          : msg('mark.chip.brush', { target, mod: modLabel })
  return msg('mark.chip.live', { n: count, verb, escape: escape.live })
}
