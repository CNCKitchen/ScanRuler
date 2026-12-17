// SPDX-License-Identifier: AGPL-3.0-only
// The alignment group: the 3-2-1 datum editor, the manual move / rotate box,
// the Scale part box (ScaleBox), and the buttons that open them.

import { useMemo, useState } from 'react'
import {
  ALIGN_PICK_COUNT,
  axisIndex,
  manualRigid,
  type AxisDir,
} from '../core/alignment'
import type { Rigid } from '../core/deviation/rigid'
import { noTrueSize, type ScaleReference } from '../core/scanScale'
import type { RefRole } from '../core/elements/refs'
import {
  alignCenterOf,
  alignmentPreview,
  alignSlotPicks,
  useStore,
  type Element,
} from '../state/store'
import { InfoDot } from './InfoDot'
import { providersFor } from './RefSelect'
import { useLength } from '../app/useUnits'
import type { Words } from '../i18n'
import { useT } from '../i18n/react'
import { ScaleBox } from './ScaleBox'
import { useCloudRefusal } from './cloudGate'

/** What the levelled direction becomes, said the way a person holds a part:
 *  which side of it the picked face is. The face's outward direction maps onto
 *  the signed axis — a bottom face faces down, so it lands on the floor plane.
 *  Ordered by how often each is what the user means. */
const FACE_CHOICES: AxisDir[] = ['z-', 'z+', 'y-', 'y+', 'x+', 'x-']

/** Which way the step-2 edge runs, in the same on-screen words. The stage's
 *  origin arrows show the same directions in the viewport. */
const EDGE_CHOICES: AxisDir[] = ['x+', 'x-', 'y+', 'y-', 'z+', 'z-']

/** Numbered heading of one alignment step. */
function StepHead({ n, text, optional }: { n: number; text: string; optional?: boolean }) {
  const t = useT()
  return (
    <div className="stephead">
      <span className="stepno">{n}</span>
      {text}
      {optional && <span className="step-opt">{t('align.step.optional')}</span>}
    </div>
  )
}

/** The six inputs of the manual move / rotate box, in the order the values
 *  are stored. A move is a length, typed in the units shown. */
const MANUAL_FIELDS = [
  { key: 'mx', unit: 'length' },
  { key: 'my', unit: 'length' },
  { key: 'mz', unit: 'length' },
  { key: 'rx', unit: '°' },
  { key: 'ry', unit: '°' },
  { key: 'rz', unit: '°' },
] as const

/** One alignment slot: an existing element, or the option to fill the slot by
 *  clicking points straight on the scan. */
function AlignSelect({
  label,
  roles,
  value,
  picks,
  need,
  picking,
  elements,
  testId,
  onChange,
  onPick,
}: {
  label: string
  roles: readonly RefRole[]
  value: number | null
  /** Points already picked for this slot. */
  picks: number
  /** Points a pick-fill needs. */
  need: number
  picking: boolean
  elements: Element[]
  testId: string
  onChange: (id: number | null) => void
  onPick: () => void
}) {
  const t = useT()
  const options = providersFor(roles, elements)
  const selectValue = picking
    ? '__pick__'
    : value !== null
      ? String(value)
      : picks >= need
        ? '__picked__'
        : ''
  return (
    <label className="field">
      <span>{label}</span>
      <select
        data-test={testId}
        value={selectValue}
        onChange={(e) => {
          if (e.target.value === '__pick__') onPick()
          else if (e.target.value !== '__picked__')
            onChange(e.target.value === '' ? null : Number(e.target.value))
        }}
      >
        <option value="">{t('align.select')}</option>
        {picks >= need && !picking && (
          <option value="__picked__">{t('align.select.picked', { n: need })}</option>
        )}
        {options.map((el) => (
          <option key={el.id} value={el.id}>
            {el.name}
          </option>
        ))}
        <option value="__pick__">
          {picking
            ? t('align.select.picking', { have: picks, need })
            : t('align.select.pick', { n: need })}
        </option>
      </select>
    </label>
  )
}

export function AlignmentSection({
  onAutoAlign,
  onAlignSymmetry,
  onStartAlignment,
  onApplyAlignment,
  onApplyManual,
  onResetAlignment,
  scaleRefusal,
  onApplyScale,
}: {
  /** Ask the scan for a proposal and open the editor on it. */
  onAutoAlign: () => void
  /** Settle the pose being set up on the scan's own symmetry plane. */
  onAlignSymmetry: () => void
  onStartAlignment: () => void
  /** Bake the computed datum alignment into the part. */
  onApplyAlignment: (m: Rigid) => void
  /** Bake a typed-in move / rotate into the part. */
  onApplyManual: (m: Rigid) => void
  onResetAlignment: () => void
  /** Why the scan cannot be scaled now, or null. */
  scaleRefusal: () => Words | null
  /** Scale the scan to its true size. */
  onApplyScale: (factor: number, references: ScaleReference[]) => void
}) {
  const t = useT()
  const fileName = useStore((s) => s.fileName)
  const noAuto = useCloudRefusal('auto-align')
  const noSymmetry = useCloudRefusal('symmetry')
  const busy = useStore((s) => s.busy)
  const elements = useStore((s) => s.elements)
  const modelSize = useStore((s) => s.modelSize)
  const alignDraft = useStore((s) => s.alignDraft)
  const appliedAlignment = useStore((s) => s.appliedAlignment)
  const cancelAlignment = useStore((s) => s.cancelAlignment)
  const setAlignmentRef = useStore((s) => s.setAlignmentRef)
  const setAlignmentAxis = useStore((s) => s.setAlignmentAxis)
  const beginAlignmentPick = useStore((s) => s.beginAlignmentPick)
  const undoAlignmentPick = useStore((s) => s.undoAlignmentPick)
  const scaleDraft = useStore((s) => s.scaleDraft)
  const scanScale = useStore((s) => s.scanScale)
  const startScale = useStore((s) => s.startScale)
  // Read on every draw: what refuses a scale lives in several stores.
  const refusal = scaleDraft ? scaleRefusal() : null
  const noSize = fileName ? noTrueSize(fileName, 2 * modelSize, scanScale !== null) : null

  // The manual move / rotate box: six typed-in numbers, NaN while a field is
  // empty. Purely local — it needs no viewport interaction.
  // Held as typed — the moves in the units shown — and turned into
  // millimetres when applied.
  const [manual, setManual] = useState<number[] | null>(null)
  const len = useLength()
  const manualNums = manual?.map((v) => (Number.isFinite(v) ? v : 0)) ?? null
  const manualIdentity = manualNums === null || manualNums.every((v) => v === 0)

  // The transform the alignment being set up would apply, or why it cannot be
  // computed yet — the same reading the viewport is previewing the part with.
  // Memoised for the same reason as the dimensions: it is a whole datum
  // alignment, recomputed only when one of its inputs actually moves.
  const centerOf = useStore(alignCenterOf)
  const { preview: alignReady, error: alignError } = useMemo(
    () =>
      alignDraft
        ? alignmentPreview(alignDraft, elements, modelSize, centerOf)
        : { preview: null, error: null },
    [alignDraft, elements, modelSize, centerOf],
  )

  return (
    <div className="group">
      <div className="sec-head">
        {t('align.title')}
        <InfoDot title={t('align.title')}>
          <p>{t('align.info.what')}</p>
          <p>{t.rich('align.info.auto')}</p>
          <p>{t.rich('align.info.steps')}</p>
          <p>{t.rich('align.info.symmetry')}</p>
          <p>{t.rich('align.info.manual')}</p>
          <p>{t.rich('align.info.scale')}</p>
        </InfoDot>
      </div>
      {alignDraft === null && scaleDraft !== null ? (
        <ScaleBox refusal={refusal} onApply={onApplyScale} />
      ) : alignDraft === null && manual !== null ? (
        <div className="draftbox">
          <div className="sec-head">
            {t('align.manual.title')}
            <InfoDot title={t('align.manual.title')}>
              <p>{t('align.manual.info.what', { unit: len.word() })}</p>
              <p>{t('align.manual.info.order')}</p>
            </InfoDot>
          </div>
          {MANUAL_FIELDS.map((f, i) => (
            <label className="field" key={f.key}>
              <span>{t(`align.manual.${f.key}`, { unit: f.unit === 'length' ? len.word() : f.unit })}</span>
              <input
                type="number" lang="en"
                step="any"
                data-test={`manual-${f.key}`}
                value={Number.isFinite(manual[i]) ? manual[i] : ''}
                onChange={(e) =>
                  setManual(
                    manual.map((v, j) =>
                      j === i ? (e.target.value === '' ? NaN : Number(e.target.value)) : v,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button
            className="primary block"
            data-test="apply-manual"
            disabled={manualIdentity || busy}
            onClick={() => {
              if (!manualNums) return
              onApplyManual(
                manualRigid(
                  [len.fromDisplay(manualNums[0]), len.fromDisplay(manualNums[1]), len.fromDisplay(manualNums[2])],
                  [manualNums[3], manualNums[4], manualNums[5]],
                ),
              )
              setManual(null)
            }}
          >
            {t('align.manual.apply')}
          </button>
          <div className="toolrow">
            <button data-test="cancel-manual" onClick={() => setManual(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : alignDraft === null ? (
        <>
          <button
            className="block"
            data-test="auto-align"
            disabled={!fileName || busy || noAuto !== null}
            title={noAuto ?? undefined}
            onClick={onAutoAlign}
          >
            {t('align.auto')}
          </button>
          <button
            className="block"
            data-test="start-alignment"
            disabled={!fileName || busy}
            onClick={onStartAlignment}
          >
            {t('align.start')}
          </button>
          <button
            className="block"
            data-test="start-manual"
            disabled={!fileName || busy}
            onClick={() => setManual([NaN, NaN, NaN, NaN, NaN, NaN])}
          >
            {t('align.manual.start')}
          </button>
          <button
            className="block"
            data-test="start-scale"
            disabled={!fileName || busy}
            onClick={() => {
              setManual(null)
              startScale()
            }}
          >
            {t('scale.part')}
          </button>
          {noSize && (
            <p className="hint" data-test="scale-size-note">
              {noSize.why === 'meshroom'
                ? t('scale.noSize.meshroom')
                : t(`scale.noSize.${noSize.why}`, { size: len.fmt(2 * modelSize, 3) })}
            </p>
          )}
          {scanScale && (
            <p className="hint" data-test="scale-record">
              {scanScale.references.length > 0
                ? t('scale.record.from', {
                    factor: +scanScale.factor.toPrecision(6),
                    refs: scanScale.references.map((r) => r.label).join(', '),
                  })
                : t('scale.record', { factor: +scanScale.factor.toPrecision(6) })}
            </p>
          )}
          {appliedAlignment !== null && (
            <button
              className="block"
              data-test="reset-alignment"
              disabled={busy}
              onClick={onResetAlignment}
            >
              {t('align.reset')}
            </button>
          )}
        </>
      ) : (
        <div className="draftbox">
          <div className="sec-head">
            {t('align.start')}
            <InfoDot title={t('align.start')}>
              <p>{t.rich('align.box.info.steps')}</p>
              <p>{t.rich('align.box.info.plane')}</p>
              <p>{t.rich('align.box.info.axis')}</p>
              <p>{t.rich('align.box.info.zero')}</p>
              <p>{t('align.box.info.zeroes')}</p>
            </InfoDot>
          </div>
          {alignDraft.proposal && (
            <p className="hint" data-test="align-proposal">
              {t.words(alignDraft.proposal)}
            </p>
          )}
          <StepHead n={1} text={t('align.step.plane')} />
          <AlignSelect
            label={t('align.slot.face')}
            roles={['plane', 'axis']}
            value={alignDraft.primary}
            picks={alignDraft.primaryPicks.length}
            need={ALIGN_PICK_COUNT.primary}
            picking={alignDraft.pickSlot === 'primary'}
            elements={elements}
            testId="align-primary"
            onChange={(id) => setAlignmentRef('primary', id)}
            onPick={() => beginAlignmentPick('primary')}
          />
          <label className="field">
            <span>{t('align.slot.face.is')}</span>
            <select
              data-test="align-primary-axis"
              value={alignDraft.primaryAxis}
              onChange={(e) => setAlignmentAxis('primary', e.target.value as AxisDir)}
            >
              {FACE_CHOICES.map((axis) => (
                <option key={axis} value={axis}>
                  {t(`align.face.${axis}`)}
                </option>
              ))}
            </select>
          </label>
          <StepHead n={2} text={t('align.step.axis')} optional />
          <AlignSelect
            label={t('align.slot.direction')}
            roles={['plane', 'axis']}
            value={alignDraft.secondary}
            picks={alignDraft.secondaryPicks.length}
            need={ALIGN_PICK_COUNT.secondary}
            picking={alignDraft.pickSlot === 'secondary'}
            elements={elements.filter((e) => e.id !== alignDraft.primary)}
            testId="align-secondary"
            onChange={(id) => setAlignmentRef('secondary', id)}
            onPick={() => beginAlignmentPick('secondary')}
          />
          {(alignDraft.secondary !== null || alignDraft.secondaryPicks.length > 0) && (
            <label className="field">
              <span>{t('align.slot.direction.runs')}</span>
              <select
                data-test="align-secondary-axis"
                value={alignDraft.secondaryAxis}
                onChange={(e) => setAlignmentAxis('secondary', e.target.value as AxisDir)}
              >
                {EDGE_CHOICES.filter(
                  (axis) => axisIndex(axis) !== axisIndex(alignDraft.primaryAxis),
                ).map((axis) => (
                  <option key={axis} value={axis}>
                    {t(`align.edge.${axis}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <StepHead n={3} text={t('align.step.zero')} optional />
          <AlignSelect
            label={t('align.slot.zero')}
            roles={['point']}
            value={alignDraft.origin}
            picks={alignDraft.originPicks.length}
            need={ALIGN_PICK_COUNT.origin}
            picking={alignDraft.pickSlot === 'origin'}
            elements={elements}
            testId="align-origin"
            onChange={(id) => setAlignmentRef('origin', id)}
            onPick={() => beginAlignmentPick('origin')}
          />

          {/* The pose itself is previewed on the part, against the coordinate
              planes — the panel only has to speak up when the chosen datums
              cannot make an alignment at all. */}
          {alignError && (
            <p className="alarmtext" data-test="align-error">
              {t.words(alignError)}
            </p>
          )}

          <button
            className="block"
            data-test="align-symmetry"
            disabled={busy || alignDraft.pickSlot !== null || noSymmetry !== null}
            title={noSymmetry ?? t('align.symmetry.title')}
            onClick={onAlignSymmetry}
          >
            {t('align.symmetry')}
          </button>
          <button
            className="primary block"
            data-test="apply-alignment"
            data-confirm={1}
            disabled={!alignReady || busy}
            onClick={() => alignReady && onApplyAlignment(alignReady.rigid)}
          >
            {t('align.confirm')}
          </button>
          <div className="toolrow">
            {alignDraft.pickSlot !== null && (
              <button
                data-test="align-undo-pick"
                disabled={alignSlotPicks(alignDraft, alignDraft.pickSlot).length === 0}
                onClick={undoAlignmentPick}
              >
                {t('align.undoPoint')}
              </button>
            )}
            <button data-test="cancel-alignment" onClick={cancelAlignment}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
