// SPDX-License-Identifier: AGPL-3.0-only
// Cut: the scan cut by a plane, one side taken off and the cut capped flat
// where the part was closed.

import { useShallow } from 'zustand/react/shallow'
import { isWorldAxis, SECTION_REF_KINDS, type SectionRef } from '../../../../src/core/section/frame'
import { useStore } from '../../../../src/state/store'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { providersFor } from '../../../../src/ui/RefSelect'
import { PlaneRefOptions } from '../../../../src/ui/SectionEditor'
import { cutPlaneOf } from '../../core/cutPlane'
import { type CutOutcome, useMeshTools } from '../../state/meshStore'
import { msg } from '../../words'
import { useT } from '../../useT'

export function CutTool({ ready, busy, onCut }: { ready: boolean; busy: boolean; onCut: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      cutCap: s.cutCap,
      cutKeep: s.cutKeep,
      cutOffset: s.cutOffset,
      cutOffsetAuto: s.cutOffsetAuto,
      cutPreview: s.cutPreview,
      cutRef: s.cutRef,
      editing: s.editing,
      setCutCap: s.setCutCap,
      setCutKeep: s.setCutKeep,
      setCutOffset: s.setCutOffset,
      setCutRef: s.setCutRef,
    })),
  )
  const elements = useStore((s) => s.elements)
  const modelCenter = useStore((s) => s.modelCenter)
  const modelSize = useStore((s) => s.modelSize)
  const options = providersFor(['plane', 'axis'], elements, undefined, SECTION_REF_KINDS)
  const plane = cutPlaneOf(m.cutRef, m.cutOffset, m.cutOffsetAuto, m.cutKeep, elements, modelCenter, undefined, 2 * modelSize)
  const axisName = isWorldAxis(m.cutRef) ? m.cutRef.toUpperCase() : null
  const parseRef = (v: string): SectionRef => (isWorldAxis(v) ? v : Number(v))
  const t = useT()

  return (
    <div className="group" data-test="cut-tool">
      <div className="sec-head">
        {t('mesh.cut.name')}
        <InfoDot title={t('mesh.cut.info.title')}>
          <p>{t('mesh.cut.info.what')}</p>
          <p>{t.rich('mesh.cut.info.plane')}</p>
          <p>{t.rich('mesh.cut.info.cap')}</p>
        </InfoDot>
      </div>

      <label className="field">
        <span>{t('mesh.cut.across')}</span>
        <select
          data-test="cut-ref"
          value={String(m.cutRef)}
          disabled={busy}
          onChange={(e) => m.setCutRef(parseRef(e.target.value))}
        >
          <PlaneRefOptions options={options} />
          {!axisName && !options.some((el) => el.id === m.cutRef) && (
            <option value={String(m.cutRef)}>{t('section.ref.deleted')}</option>
          )}
        </select>
      </label>

      <NumberField
        label={axisName ?? t('mesh.cut.offset')}
        testId="cut-offset"
        value={plane?.offset ?? m.cutOffset}
        step={0.1}
        min={-1e6}
        kind="length"
        disabled={busy || !plane}
        onCommit={m.setCutOffset}
        hint={axisName ? t('mesh.cut.offset.hint.axis', { axis: axisName }) : t('mesh.cut.offset.hint.element')}
      />

      <div className="field">
        <span>{t('mesh.cut.keep')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.cut.keep.label')}>
          {(['plus', 'minus'] as const).map((k) => (
            <button
              key={k}
              role="radio"
              aria-checked={m.cutKeep === k}
              className={m.cutKeep === k ? 'on' : undefined}
              data-test={`cut-keep-${k}`}
              disabled={busy}
              onClick={() => m.setCutKeep(k)}
              title={t(`mesh.cut.keep.${k}.title`)}
            >
              {sideWords(t, k, axisName)}
            </button>
          ))}
        </div>
      </div>

      <label className="checkrow">
        <input
          type="checkbox"
          data-test="cut-cap"
          disabled={busy}
          checked={m.cutCap}
          onChange={(e) => m.setCutCap(e.target.checked)}
        />
        <span>{t('mesh.cut.cap')}</span>
        <InfoDot title={t('mesh.cut.cap')}>
          <p>{t('mesh.cut.cap.info')}</p>
        </InfoDot>
      </label>

      <button
        className="primary block"
        data-test="cut-scan"
        data-confirm={1}
        disabled={!ready || busy || !plane || m.cutPreview?.cuts === false}
        onClick={onCut}
      >
        {m.editing ? (
          <>
            <span className="spinner" />
            {t('mesh.cut.cutting')}
          </>
        ) : (
          t('mesh.cut.name')
        )}
      </button>
      {!plane && <p className="hint">{t('mesh.cut.choose')}</p>}
      {plane && ready && <CutOutcomeLine outcome={m.cutPreview} cap={m.cutCap} />}
    </div>
  )
}

/** What the cut shown on the part will do, said under the button. */
function CutOutcomeLine({ outcome, cap }: { outcome: CutOutcome | null; cap: boolean }) {
  const t = useT()
  if (!outcome) {
    return (
      <p className="hint">
        <span className="spinner" /> {t('mesh.cut.outcome.working')}
      </p>
    )
  }
  if (!outcome.cuts) {
    return (
      <p className="hint" data-test="cut-misses">
        {t('mesh.cut.outcome.misses')}
      </p>
    )
  }
  if (!cap) return <p className="hint">{t('mesh.cut.outcome.open')}</p>
  const holes = outcome.bridged > 0 ? msg('mesh.cut.holes', { n: outcome.bridged }) : null
  if (outcome.open === 0) {
    return (
      <p className="hint" data-test="cut-closes">
        {holes ? t('mesh.cut.outcome.closed.bridged', { holes }) : t('mesh.cut.outcome.closed')}
      </p>
    )
  }
  return (
    <p className="hint" data-test="cut-open">
      {outcome.capped === 0
        ? t('mesh.cut.outcome.partly', { n: outcome.open })
        : holes
          ? t('mesh.cut.outcome.partly.bridged', { n: outcome.open, holes })
          : t('mesh.cut.outcome.partly.capped', { n: outcome.open })}
    </p>
  )
}

/** A side of the plane as its key names it: "+Z side", "− side". */
export function sideWords(t: ReturnType<typeof useT>, side: 'plus' | 'minus', axisName: string | null): string {
  const sign = side === 'plus' ? '+' : '−'
  return axisName ? t('mesh.cut.side.axis', { sign, axis: axisName }) : t('mesh.cut.side', { sign })
}
