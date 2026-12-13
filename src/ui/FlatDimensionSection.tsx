// SPDX-License-Identifier: AGPL-3.0-only
// The 2D dimension group — the twin of DimensionSection: the editor a
// dimension is assembled or re-opened in, and the DRO rows the finished
// dimensions are read from.

import { msg } from '../i18n'
import { useT } from '../i18n/react'
import { useMemo } from 'react'
import {
  FLAT_DIMENSION_TYPES,
  evaluateFlatDimension,
  evaluateFlatDimensions,
  flatDimensionTypeInfo,
  type FlatDimensionValue,
} from '../core/flat/dimensions'
import { FLAT_ROLE_PROVIDERS } from '../core/flat/refs'
import type { FlatFit } from '../core/flat/types'
import { flatDraftHolds, useFlat } from '../state/flatStore'
import { DimensionRow, WarningNote } from './DimensionRow'
import { ShowAllButton } from './ShowAllButton'
import { ValueWindow } from './DroValue'
import { InfoDot } from './InfoDot'
import { RefSelect } from './RefSelect'
import { DimDraftHead } from './DimensionSection'
import { sheetUnits } from '../core/flat/summary'
import { useUnits } from '../app/useUnits'
import { sheetFrame } from '../app/flatSheet'

export function FlatDimensionSection({
  editorOpen,
}: {
  /** True while any editor is open — element or dimension. */
  editorOpen: boolean
}) {
  const elements = useFlat((s) => s.elements)
  const dimensions = useFlat((s) => s.dimensions)
  const dimDraft = useFlat((s) => s.dimDraft)
  // An element box with work in it stands the key down, as it does the row
  // keys: a dimension started closes that box. A kind merely in hand does not.
  const draftBusy = useFlat((s) => flatDraftHolds(s.draft))
  const startDimDraft = useFlat((s) => s.startDimDraft)
  const editDimension = useFlat((s) => s.editDimension)
  const setDimName = useFlat((s) => s.setDimName)
  const dimCounts = useFlat((s) => s.dimCounts)
  const setDimType = useFlat((s) => s.setDimType)
  const setDimRef = useFlat((s) => s.setDimRef)
  const cancelDimDraft = useFlat((s) => s.cancelDimDraft)
  const commitDim = useFlat((s) => s.commitDim)
  const deleteDimension = useFlat((s) => s.deleteDimension)
  const toggleDimensionVisible = useFlat((s) => s.toggleDimensionVisible)
  const setAllDimensionsVisible = useFlat((s) => s.setAllDimensionsVisible)
  const t = useT()

  // Written in the units shown on a sheet in millimetres, in pixels on one
  // with no scale.
  const units = useUnits()
  const scaled = useFlat((s) => s.pxPerMm !== null)
  const su = sheetUnits(scaled ? 'mm' : 'px', units) // units-ok: the sheet's document unit, an id
  // ΔX and ΔY read along the alignment, as the coordinates do.
  const pxPerMm = useFlat((s) => s.pxPerMm)
  const datum = useFlat((s) => s.datum)
  const mirror = useFlat((s) => s.mirror)
  const frame = useMemo(() => sheetFrame({ pxPerMm, datum, mirror }), [pxPerMm, datum, mirror])
  const evaluated = useMemo(() => evaluateFlatDimensions(dimensions, elements, su, frame), [dimensions, elements, su, frame])

  // Live preview of the dimension being built, once both slots hold something.
  const dimInfo = dimDraft ? flatDimensionTypeInfo(dimDraft.type) : null
  let dimPreview: FlatDimensionValue | null = null
  if (dimDraft && dimInfo && dimDraft.refs.every((r) => r !== null)) {
    const fits = dimDraft.refs.map((id) => elements.find((e) => e.id === id)?.fit)
    dimPreview = fits.every((f): f is FlatFit => f !== undefined && f !== null)
      ? evaluateFlatDimension(dimDraft.type, fits, su, frame)
      : { label: dimInfo.label, invalid: msg('dim.invalid.unavailable') }
  }
  const measurable = elements.filter((e) => e.fit).length

  return (
    <div className="group">
      <div className="sec-head">
        {t('dim.section')}
        <InfoDot title={t('dim.list')}>
          <p>{t('flat.dim.info.what')}</p>
          <p>{t('flat.dim.info.alignment')}</p>
          <p>{t('flat.dim.info.fill')}</p>
          <p>{t.rich('dim.info.add')}</p>
        </InfoDot>
        {dimensions.length > 0 && <b>{dimensions.length}</b>}
      </div>

      {dimDraft === null ? (
        <button
          className="block"
          data-test="flat-new-dimension"
          disabled={measurable < 2 || draftBusy}
          onClick={startDimDraft}
        >
          {t('dim.new')}
        </button>
      ) : (
        dimInfo && (
          <div className="draftbox dimbox">
            <DimDraftHead editId={dimDraft.editId} name={dimDraft.name} nextName={`${t(dimInfo.group === 'distance' ? 'dim.stem.distance' : 'dim.stem.angle')} ${(dimCounts[dimInfo.group] ?? 0) + 1}`} dimensions={dimensions} nameTestId="flat-dim-name" onName={setDimName} />
            <label className="field">
              <span>{t('dim.field.type')}</span>
              <select
                data-test="flat-dim-type"
                value={dimDraft.type}
                onChange={(e) => setDimType(e.target.value)}
              >
                <optgroup label={t('dim.group.distance')}>
                  {FLAT_DIMENSION_TYPES.filter((type) => type.group === 'distance').map((type) => (
                    <option key={type.id} value={type.id}>
                      {t.words(type.label)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('dim.group.angle')}>
                  {FLAT_DIMENSION_TYPES.filter((type) => type.group === 'angle').map((type) => (
                    <option key={type.id} value={type.id}>
                      {t.words(type.label)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <p className="hint">{t.words(dimInfo.hint)}</p>
            {dimInfo.slots.map((slot, i) => (
              <RefSelect
                key={i}
                label={slot.label}
                options={elements.filter(
                  (el) =>
                    el.fit &&
                    FLAT_ROLE_PROVIDERS[slot.role].includes(el.kind) &&
                    !dimDraft.refs.some((r, j) => j !== i && r === el.id),
                )}
                value={dimDraft.refs[i] ?? null}
                testId={`flat-dim-slot-${i}`}
                onChange={(id) => setDimRef(i, id)}
              />
            ))}

            {dimPreview && (
              <div className="dro">
                <div className="dro-label">
                  <span>{t.words(dimPreview.label)}</span>
                </div>
                <ValueWindow value={dimPreview} testId="flat-dim-preview" />
                {(dimPreview.warning ?? dimPreview.invalid) && (
                  <WarningNote text={(dimPreview.warning ?? dimPreview.invalid)!} />
                )}
              </div>
            )}

            <button
              className="primary block"
              data-test="flat-add-dimension"
              disabled={!dimPreview || Boolean(dimPreview.invalid)}
              onClick={commitDim}
            >
              {t(dimDraft.editId !== undefined ? 'common.saveChanges' : 'dim.add')}
            </button>
            <div className="toolrow">
              <button data-test="flat-dim-cancel" onClick={cancelDimDraft}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )
      )}

      {dimensions.length > 0 && (
        <div className="g-label">
          <span>{t('dim.list')}</span>
          <ShowAllButton
            anyVisible={dimensions.some((d) => d.visible)}
            titles={{ hide: t('dim.hideAll'), show: t('dim.showAll') }}
            testId="flat-dimensions-show-all"
            onSet={setAllDimensionsVisible}
          />
        </div>
      )}
      {evaluated.map(({ dim, title, value }) => (
        <DimensionRow
          key={dim.id}
          name={dim.name}
          visible={dim.visible}
          title={title}
          value={value}
          editorOpen={editorOpen}
          onEdit={() => editDimension(dim.id)}
          onToggleVisible={() => toggleDimensionVisible(dim.id)}
          onDelete={() => deleteDimension(dim.id)}
        />
      ))}
    </div>
  )
}
