// SPDX-License-Identifier: AGPL-3.0-only
// The GD&T group: a tolerance is assembled the way a dimension is — a type,
// the elements it is about, a limit to hold it to — and read the same way,
// in a DRO row with the verdict under it. It shares the dimension draft in
// the store, so a viewport click fills its slots and only one editor is
// ever open across the two groups.

import { useMemo } from 'react'
import {
  dimensionTypeInfo,
  evaluateDimension,
  evaluateDimensions,
  judgeLimit,
  type DimensionGroup,
  type DimensionValue,
  stemKey,
} from '../core/dimensions'
import { TOLERANCE_TYPES } from '../core/tolerances'
import type { FitData } from '../core/types'
import { useStore } from '../state/store'
import { dimHolds } from '../state/historyStore'
import { surfaceSource, useSurfaces } from '../app/surfaces'
import { useUnits } from '../app/useUnits'
import { msg } from '../i18n'
import { useT } from '../i18n/react'
import { ValueWindow } from './DroValue'
import { InfoDot } from './InfoDot'
import { NameField, providersFor, RefSelect } from './RefSelect'
import { DimensionRow, VerdictNote, WarningNote } from './DimensionRow'
import { LimitFields, OptionalNumber } from './LimitFields'
import { ShowAllButton } from './ShowAllButton'

/** The groups of the Type list, in its order. */
const GROUPS = ['form', 'orientation', 'location'] as const satisfies readonly DimensionGroup[]

export function ToleranceSection({
  editorOpen,
}: {
  /** True while any editor is open — element, dimension or alignment. */
  editorOpen: boolean
}) {
  const t = useT()
  const elements = useStore((s) => s.elements)
  const dimensions = useStore((s) => s.dimensions)
  const dimDraft = useStore((s) => s.dimDraft)
  // An element box open, even an empty one, stands the key and the rows'
  // edits down, as it does the dimensions'.
  const draftOpen = useStore((s) => s.draft !== null)
  const startDimension = useStore((s) => s.startDimension)
  const editDimension = useStore((s) => s.editDimension)
  const setDimensionName = useStore((s) => s.setDimensionName)
  const nextOfDimGroup = useStore((s) => s.nextOfDimGroup)
  const setDimensionType = useStore((s) => s.setDimensionType)
  const setDimensionRef = useStore((s) => s.setDimensionRef)
  const setDimensionLimit = useStore((s) => s.setDimensionLimit)
  const setDimensionBasic = useStore((s) => s.setDimensionBasic)
  const cancelDimension = useStore((s) => s.cancelDimension)
  const commitDimension = useStore((s) => s.commitDimension)
  const removeDimension = useStore((s) => s.removeDimension)
  const toggleDimensionVisible = useStore((s) => s.toggleDimensionVisible)
  const setAllDimensionsVisible = useStore((s) => s.setAllDimensionsVisible)

  const own = useMemo(
    () => dimensions.filter((d) => dimensionTypeInfo(d.type).family === 'tolerance'),
    [dimensions],
  )
  // A plane's tolerance reads the plane's surface, which can arrive or move
  // without the store changing — hence the version in the dependencies.
  const surfaceVersion = useSurfaces((s) => s.version)
  // Values and verdicts are written in the units shown.
  const units = useUnits()
  const evaluated = useMemo(
    () => evaluateDimensions(own, elements, surfaceSource, units),
    // Runs on the listed dependencies only, not on everything it reads.
    [own, elements, surfaceVersion, units],
  )

  const info = dimDraft ? dimensionTypeInfo(dimDraft.type) : null
  const ownDraft = dimDraft !== null && info?.family === 'tolerance'

  // Live preview of the tolerance being built.
  let preview: DimensionValue | null = null
  if (ownDraft && dimDraft && info && dimDraft.refs.every((r) => r !== null)) {
    const fits = dimDraft.refs.map((id) => elements.find((e) => e.id === id)?.fit)
    preview = fits.every((f): f is FitData => f !== undefined)
      ? evaluateDimension(dimDraft.type, fits, {
          basic: dimDraft.basic,
          surfaces: dimDraft.refs.map((id) => (id !== null ? surfaceSource(id) : null)),
          units,
        })
      : { label: info.label, invalid: msg('dim.invalid.unavailable') }
  }
  const verdict =
    preview?.raw !== undefined && !preview.invalid && dimDraft?.limit && info
      ? judgeLimit(preview.raw, dimDraft.limit, info.unit, units)
      : undefined
  const anyFitted = elements.some((e) => e.fit)
  // i18n-ok: the type's word and a number, no sentence — the name a new one gets
  const nextName = info ? `${t.words(info.stem)} ${nextOfDimGroup[stemKey(info)] ?? 1}` : ''

  return (
    <div className="group">
      <div className="sec-head">
        {t('tol.section')}
        <InfoDot title={t('tol.info.title')}>
          <p>{t('tol.info.what')}</p>
          <p>{t('tol.info.reads')}</p>
          <p>{t('tol.info.limit')}</p>
        </InfoDot>
        {own.length > 0 && <b>{own.length}</b>}
      </div>

      {!ownDraft ? (
        <button
          className="block"
          data-test="new-tolerance"
          // Likewise over an empty dimension box.
          disabled={!anyFitted || dimHolds(dimDraft) || draftOpen}
          onClick={() => startDimension('form-flatness')}
        >
          {t('tol.new')}
        </button>
      ) : (
        dimDraft &&
        info && (
          <div className="draftbox dimbox">
            <div className="sec-head">
              {dimDraft.editId !== undefined
                ? t('dim.head.edit', {
                    name: dimensions.find((d) => d.id === dimDraft.editId)?.name ?? t('tol.noun'),
                  })
                : t('tol.new')}
            </div>
            <NameField
              value={dimDraft.name ?? ''}
              testId="tol-name"
              fallback={dimDraft.editId === undefined ? nextName : undefined}
              onChange={(name) => setDimensionName(name)}
            />
            <label className="field">
              <span>{t('dim.field.type')}</span>
              <select
                data-test="tol-type"
                value={dimDraft.type}
                onChange={(e) => setDimensionType(e.target.value)}
              >
                {GROUPS.map((group) => (
                  <optgroup key={group} label={t(`dim.group.${group}`)}>
                    {TOLERANCE_TYPES.filter((tp) => tp.group === group).map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {t.words(tp.label)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <p className="hint">{t.words(info.hint)}</p>
            {info.slots.map((slot, i) => (
              <RefSelect
                key={i}
                label={slot.label}
                options={providersFor(slot.roles, elements, undefined, slot.kinds)}
                value={dimDraft.refs[i]}
                testId={`tol-ref-${i}`}
                picking={false}
                onChange={(id) => setDimensionRef(i, id)}
              />
            ))}
            {dimDraft.type === 'orient-angularity' && (
              <label className="field">
                <span>
                  {t('tol.basic')}
                  <InfoDot title={t('tol.basic')}>
                    <p>{t('tol.basic.info')}</p>
                  </InfoDot>
                </span>
                <OptionalNumber
                  value={dimDraft.basic}
                  placeholder={t('tol.basic.placeholder')}
                  step={0.01}
                  min={0}
                  unit="°"
                  testId="tol-basic"
                  onCommit={setDimensionBasic}
                />
              </label>
            )}
            <LimitFields
              family="tolerance"
              unit={info.unit}
              limit={dimDraft.limit}
              onChange={setDimensionLimit}
            />

            {preview && (
              <div className="dro">
                <div className="dro-label">
                  <span>{t.words(preview.label)}</span>
                </div>
                <ValueWindow value={preview} testId="tol-preview" over={verdict ? !verdict.pass : false} />
                {verdict && <VerdictNote verdict={verdict} />}
                {preview.detail && !preview.invalid && <div className="dro-note">{t.words(preview.detail)}</div>}
                {(preview.warning ?? preview.invalid) && (
                  <WarningNote text={(preview.warning ?? preview.invalid)!} />
                )}
              </div>
            )}

            <button
              className="primary block"
              data-test="add-tolerance"
              disabled={!preview || Boolean(preview.invalid)}
              onClick={commitDimension}
            >
              {dimDraft.editId !== undefined ? t('common.saveChanges') : t('tol.add')}
            </button>
            <div className="toolrow">
              <button data-test="cancel-tolerance" onClick={cancelDimension}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )
      )}

      {own.length > 0 && (
        <div className="g-label">
          <span>{t('tol.list')}</span>
          <ShowAllButton
            anyVisible={own.some((d) => d.visible !== false)}
            titles={{ hide: t('tol.hideAll'), show: t('tol.showAll') }}
            testId="tolerances-show-all"
            onSet={(visible) => setAllDimensionsVisible(visible, 'tolerance')}
          />
        </div>
      )}
      {evaluated.map(({ dim, title, value, verdict: v }) => (
        <DimensionRow
          key={dim.id}
          name={dim.name}
          visible={dim.visible !== false}
          title={title}
          value={value}
          verdict={v}
          testPrefix="tolerance"
          editorOpen={editorOpen || draftOpen}
          onEdit={() => editDimension(dim.id)}
          onToggleVisible={() => toggleDimensionVisible(dim.id)}
          onDelete={() => removeDimension(dim.id)}
        />
      ))}
    </div>
  )
}
