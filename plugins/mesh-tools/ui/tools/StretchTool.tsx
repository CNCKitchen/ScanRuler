// SPDX-License-Identifier: AGPL-3.0-only
// Stretch: the part cut across a direction at one place, the side past the
// cut moved out and the cut's cross-section put in across the gap — or,
// negative, a slab taken out — the whole part, or the piece clicked.

import { useShallow } from 'zustand/react/shallow'
import { isWorldAxis, SECTION_REF_KINDS, WORLD_AXES, type SectionRef } from '../../../../src/core/section/frame'
import { useStore } from '../../../../src/state/store'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { providersFor } from '../../../../src/ui/RefSelect'
import { featuresCut, pickingPiece, stretchSetupOf } from '../../app/stretchSetup'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

export function StretchTool({ ready, busy, onStretch }: { ready: boolean; busy: boolean; onStretch: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      stretchRef: s.stretchRef,
      stretchAt: s.stretchAt,
      stretchAtAuto: s.stretchAtAuto,
      stretchAmount: s.stretchAmount,
      stretchScope: s.stretchScope,
      stretchPiece: s.stretchPiece,
      stretchPreview: s.stretchPreview,
      stretchError: s.stretchError,
      setStretchRef: s.setStretchRef,
      setStretchAt: s.setStretchAt,
      setStretchAmount: s.setStretchAmount,
      setStretchScope: s.setStretchScope,
    })),
  )
  const t = useT()
  const elements = useStore((s) => s.elements)
  const len = useLength()
  const options = providersFor(['plane', 'axis'], elements, undefined, SECTION_REF_KINDS)
  const setup = stretchSetupOf(m, elements)
  const axisName = setup?.axisName ?? null
  const parseRef = (v: string): SectionRef => (isWorldAxis(v) ? v : Number(v))
  const report = m.stretchPreview
  // The cut as it stands — following an arrow as it is dragged — or, while
  // it is left to go through the middle of the part, the preview's, which
  // has the middle worked out.
  const at = m.stretchAtAuto ? (report?.at ?? m.stretchAt) : m.stretchAt
  // Offered only where the part past the cut falls into more than one
  // piece — the legs of a U cut across — where picking one makes a
  // difference.
  const pieces = (report?.pieces ?? 0) > 1
  const piece = pieces && pickingPiece(m)
  const waiting = piece && !m.stretchPiece
  const outOfRound = setup && report ? featuresCut(elements, setup.settings.origin, setup.settings.dir, at, m.stretchAmount < 0 ? at - m.stretchAmount : at) : []
  const reachBefore = report ? report.extent.max - report.extent.min : null
  const reachAfter = report ? report.newExtent.max - report.newExtent.min : null

  return (
    <div className="group" data-test="stretch-tool">
      <div className="sec-head">
        {t('mesh.stretch.title')}
        <InfoDot title={t('mesh.stretch.info.title')}>
          <p>{t('mesh.stretch.info.what')}</p>
          <p>{t.rich('mesh.stretch.info.along')}</p>
          <p>{t.rich('mesh.stretch.info.piece')}</p>
        </InfoDot>
      </div>

      <label className="field">
        <span>{t('mesh.stretch.along')}</span>
        <select data-test="stretch-ref" value={String(m.stretchRef)} disabled={busy} onChange={(e) => m.setStretchRef(parseRef(e.target.value))}>
          <optgroup label={t('mesh.stretch.ref.axes')}>
            {WORLD_AXES.map((a) => (
              <option key={a} value={a}>
                {a.toUpperCase()}
              </option>
            ))}
          </optgroup>
          {options.length > 0 && (
            <optgroup label={t('section.ref.elements')}>
              {options.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.name}
                </option>
              ))}
            </optgroup>
          )}
          {!isWorldAxis(m.stretchRef) && !options.some((el) => el.id === m.stretchRef) && (
            <option value={String(m.stretchRef)}>{t('section.ref.deleted')}</option>
          )}
        </select>
      </label>

      <NumberField
        label={t('mesh.stretch.amount')}
        testId="stretch-amount"
        value={m.stretchAmount}
        step={0.1}
        min={-1e6}
        kind="length"
        disabled={busy}
        onCommit={m.setStretchAmount}
        hint={t('mesh.stretch.amount.hint')}
      />

      {pieces && (
        <label className="checkrow" data-test="stretch-piece">
          <input type="checkbox" checked={piece} disabled={busy} onChange={(e) => m.setStretchScope(e.target.checked ? 'piece' : 'all')} />
          <span>{t('mesh.stretch.piece')}</span>
        </label>
      )}
      {waiting && (
        <p className="hint" data-test="stretch-pick-hint">
          {t('mesh.stretch.piece.pick')}
        </p>
      )}

      {report && axisName && (
        <div className="kv" data-test="stretch-cut">
          <span className="name">{t('mesh.stretch.cutAt', { axis: axisName })}</span>
          <b>{len.fmt(at, 2)}</b>
        </div>
      )}
      {report && axisName && reachBefore !== null && reachAfter !== null && (
        <div className="kv" data-test="stretch-reach">
          <span className="name">{t('mesh.stretch.reach', { axis: axisName })}</span>
          <b>
            {len.fmt(reachBefore, 2)} → {len.fmt(reachAfter, 2)}
          </b>
        </div>
      )}
      {outOfRound.length > 0 && (
        <p className="warnnote" data-test="stretch-features">
          {t(m.stretchAmount < 0 ? 'mesh.stretch.features.slab' : 'mesh.stretch.features.cut', { n: outOfRound.length, names: outOfRound.join(', ') })}
        </p>
      )}
      {m.stretchError && (
        <p className="warnnote" data-test="stretch-error">
          {t.words(m.stretchError)}
        </p>
      )}

      <button
        className="primary block"
        data-test="stretch-scan"
        data-confirm={1}
        disabled={!ready || busy || !report || m.stretchAmount === 0 || waiting}
        onClick={onStretch}
      >
        {m.editing ? (
          <>
            <span className="spinner" />
            {t('mesh.stretch.running')}
          </>
        ) : (
          t('mesh.stretch.run')
        )}
      </button>
      {ready && report && m.stretchAmount === 0 && !waiting && (
        <p className="hint" data-test="stretch-hint">
          {t('mesh.stretch.hint')}
        </p>
      )}
    </div>
  )
}
