// SPDX-License-Identifier: AGPL-3.0-only
// The dimension group: the editor a dimension is assembled in, and the DRO
// rows the finished dimensions are read from.

import { useMemo } from 'react'
import {
  DIMENSION_TYPES,
  dimensionTypeInfo,
  evaluateDimension,
  evaluateDimensions,
  judgeLimit,
  type DimensionValue,
  type SphereAnchor,
  stemKey,
} from '../core/dimensions'
import type { FitData } from '../core/types'
import { useStore } from '../state/store'
import { dimHolds } from '../state/historyStore'
import { dimensionRefsOf } from '../state/sectionModel'
import { usePulse } from '../app/useHints'
import { surfaceSource, useSurfaces } from '../app/surfaces'
import { useUnits } from '../app/useUnits'
import { msg } from '../i18n'
import { useT } from '../i18n/react'
import { ValueWindow } from './DroValue'
import { InfoDot } from './InfoDot'
import { NameField, providersFor, RefSelect } from './RefSelect'
import { DimensionRow, VerdictNote, WarningNote } from './DimensionRow'
import { LimitFields } from './LimitFields'
import { ShowAllButton } from './ShowAllButton'

/** The head of a dimension's draft box: what the box is making or
 *  editing, and its name — a new one's greyed (`nextName`) until one is
 *  typed. */
export function DimDraftHead({
  editId,
  name,
  nextName,
  dimensions,
  nameTestId,
  onName,
}: {
  editId: number | undefined
  name: string | undefined
  /** The name a new dimension gets when none is typed. */
  nextName: string
  dimensions: readonly { id: number; name: string }[]
  nameTestId: string
  onName: (name: string) => void
}) {
  const t = useT()
  return (
    <>
      <div className="sec-head">
        {editId !== undefined
          ? t('dim.head.edit', { name: dimensions.find((d) => d.id === editId)?.name ?? t('dim.noun') })
          : t('dim.new')}
      </div>
      <NameField value={name ?? ''} testId={nameTestId} fallback={editId === undefined ? nextName : undefined} onChange={onName} />
    </>
  )
}

export function DimensionSection({
  editorOpen,
  onPickPoint,
}: {
  /** True while any editor is open — element, dimension or alignment. */
  editorOpen: boolean
  /** Fill dimension slot n by picking a new point on the scan. */
  onPickPoint: (slot: number) => void
}) {
  const t = useT()
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  // What a dimension can be taken from: the elements, and the sections as
  // the planes they were cut on.
  const refs = useMemo(() => dimensionRefsOf(elements, sections), [elements, sections])
  const dimensions = useStore((s) => s.dimensions)
  const dimDraft = useStore((s) => s.dimDraft)
  // An element box open — even an empty one, the kind merely in hand —
  // stands the key and the rows' edits down: one box at a time, put down
  // with Cancel or Esc before a dimension is opened.
  const draftOpen = useStore((s) => s.draft !== null)
  const startDimension = useStore((s) => s.startDimension)
  const editDimension = useStore((s) => s.editDimension)
  const setDimensionName = useStore((s) => s.setDimensionName)
  const nextOfDimGroup = useStore((s) => s.nextOfDimGroup)
  const setDimensionType = useStore((s) => s.setDimensionType)
  const setDimensionRef = useStore((s) => s.setDimensionRef)
  const setDimensionAnchor = useStore((s) => s.setDimensionAnchor)
  const setDimensionLimit = useStore((s) => s.setDimensionLimit)
  const cancelDimension = useStore((s) => s.cancelDimension)
  const commitDimension = useStore((s) => s.commitDimension)
  const removeDimension = useStore((s) => s.removeDimension)
  const toggleDimensionVisible = useStore((s) => s.toggleDimensionVisible)
  const setAllDimensionsVisible = useStore((s) => s.setAllDimensionsVisible)
  const pulseNew = usePulse('new-dimension')
  const pulseAdd = usePulse('add-dimension')

  // This group's own: the tolerances share the list in the store but are
  // read in their own group below.
  const own = useMemo(
    () => dimensions.filter((d) => dimensionTypeInfo(d.type).family === 'dimension'),
    [dimensions],
  )
  // Every dimension re-reads its elements, so this is real work — memoised so
  // an unrelated render (a checkbox, a hover) does not repeat it. A surface
  // arriving or moving is a change of what is read too.
  const surfaceVersion = useSurfaces((s) => s.version)
  // Values and verdicts are written in the units shown.
  const units = useUnits()
  const evaluated = useMemo(
    () => evaluateDimensions(own, refs, surfaceSource, units),
    // Runs on the listed dependencies only, not on everything it reads.
    [own, refs, surfaceVersion, units],
  )

  // Live preview of the dimension being built.
  const dimInfo = dimDraft ? dimensionTypeInfo(dimDraft.type) : null
  // A tolerance being assembled is this group's draft too as far as the store
  // knows, but it is read in the GD&T group; here it only holds the key down.
  const ownDraft = dimDraft !== null && dimInfo?.family === 'dimension'
  let dimPreview: DimensionValue | null = null
  if (dimDraft && dimInfo && dimDraft.refs.every((r) => r !== null)) {
    const fits = dimDraft.refs.map((id) => refs.find((e) => e.id === id)?.fit)
    dimPreview = fits.every((f): f is FitData => f !== undefined)
      ? evaluateDimension(dimDraft.type, fits, { anchor: dimDraft.anchor, units })
      : {
          label: dimInfo.label,
          invalid: msg('dim.invalid.unavailable'),
        }
  }
  // i18n-ok: the type's word and a number, no sentence — the name a new one gets
  const nextName = dimInfo ? `${t.words(dimInfo.stem)} ${nextOfDimGroup[stemKey(dimInfo)] ?? 1}` : ''
  const dimRefsAreSpheres =
    dimDraft?.type === 'dist-point-point' &&
    dimDraft.refs.every((id) => elements.find((e) => e.id === id)?.kind === 'sphere')
  const previewVerdict =
    dimPreview?.raw !== undefined && !dimPreview.invalid && dimDraft?.limit && dimInfo
      ? judgeLimit(dimPreview.raw, dimDraft.limit, dimInfo.unit, units)
      : undefined

  return (
    <div className="group">
      <div className="sec-head">
        {t('dim.section')}
        <InfoDot title={t('dim.list')}>
          <p>{t('dim.info.what')}</p>
          <p>{t('dim.info.fill')}</p>
          <p>{t('dim.info.spheres')}</p>
          <p>{t.rich('dim.info.add')}</p>
          <p>{t.rich('dim.info.oneBox')}</p>
        </InfoDot>
        {own.length > 0 && <b>{own.length}</b>}
      </div>

      {!ownDraft ? (
        <button
          className={pulseNew ? 'block pulse' : 'block'}
          data-test="new-dimension"
          // An empty tolerance box, as Add tolerance leaves for the next,
          // is no work to keep: a dimension starts over it.
          disabled={refs.every((e) => !e.fit) || dimHolds(dimDraft) || draftOpen}
          onClick={() => startDimension('dist-point-point')}
        >
          {t('dim.new')}
        </button>
      ) : (
        dimDraft &&
        dimInfo && (
          <div className="draftbox dimbox">
            <DimDraftHead editId={dimDraft.editId} name={dimDraft.name} nextName={nextName} dimensions={dimensions} nameTestId="dim-name" onName={(name) => setDimensionName(name)} />
            <label className="field">
              <span>{t('dim.field.type')}</span>
              <select
                data-test="dim-type"
                value={dimDraft.type}
                onChange={(e) => setDimensionType(e.target.value)}
              >
                {(['distance', 'angle', 'size'] as const).map((group) => (
                  <optgroup key={group} label={t(`dim.group.${group}`)}>
                    {DIMENSION_TYPES.filter((tp) => tp.group === group).map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {t.words(tp.label)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <p className="hint">{t.words(dimInfo.hint)}</p>
            {dimInfo.slots.map((slot, i) => (
              <RefSelect
                key={i}
                label={slot.label}
                options={providersFor(slot.roles, refs, undefined, slot.kinds)}
                value={dimDraft.refs[i]}
                testId={`dim-ref-${i}`}
                picking={dimDraft.pickSlot === i}
                onChange={(id) => setDimensionRef(i, id)}
                onPickNew={
                  slot.roles.includes('point') && !slot.kinds ? () => onPickPoint(i) : undefined
                }
              />
            ))}
            {dimRefsAreSpheres && (
              <label className="field">
                <span>{t('dim.anchor')}</span>
                <select
                  data-test="dim-anchor"
                  value={dimDraft.anchor}
                  onChange={(e) => setDimensionAnchor(e.target.value as SphereAnchor)}
                >
                  <option value="center">{t('dim.anchor.center')}</option>
                  <option value="gap">{t('dim.anchor.gap')}</option>
                  <option value="span">{t('dim.anchor.span')}</option>
                </select>
              </label>
            )}
            <LimitFields
              family="dimension"
              unit={dimInfo.unit}
              limit={dimDraft.limit}
              onChange={setDimensionLimit}
            />

            {dimPreview && (
              <div className="dro">
                <div className="dro-label">
                  <span>{t.words(dimPreview.label)}</span>
                </div>
                <ValueWindow
                  value={dimPreview}
                  testId="dim-preview"
                  over={previewVerdict ? !previewVerdict.pass : false}
                />
                {previewVerdict && <VerdictNote verdict={previewVerdict} />}
                {dimPreview.detail && !dimPreview.invalid && (
                  <div className="dro-note">{t.words(dimPreview.detail)}</div>
                )}
                {(dimPreview.warning ?? dimPreview.invalid) && (
                  <WarningNote text={(dimPreview.warning ?? dimPreview.invalid)!} />
                )}
              </div>
            )}

            <button
              className={pulseAdd ? 'primary block pulse' : 'primary block'}
              data-test="add-dimension"
              disabled={!dimPreview || Boolean(dimPreview.invalid)}
              onClick={commitDimension}
            >
              {dimDraft.editId !== undefined ? t('common.saveChanges') : t('dim.add')}
            </button>
            <div className="toolrow">
              <button data-test="cancel-dimension" onClick={cancelDimension}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )
      )}

      {own.length > 0 && (
        <div className="g-label">
          <span>{t('dim.list')}</span>
          <ShowAllButton
            anyVisible={own.some((d) => d.visible !== false)}
            titles={{ hide: t('dim.hideAll'), show: t('dim.showAll') }}
            testId="dimensions-show-all"
            onSet={(visible) => setAllDimensionsVisible(visible, 'dimension')}
          />
        </div>
      )}
      {evaluated.map(({ dim, title, value, verdict }) => (
        <DimensionRow
          key={dim.id}
          name={dim.name}
          visible={dim.visible !== false}
          title={title}
          value={value}
          verdict={verdict}
          editorOpen={editorOpen || draftOpen}
          onEdit={() => editDimension(dim.id)}
          onToggleVisible={() => toggleDimensionVisible(dim.id)}
          onDelete={() => removeDimension(dim.id)}
        />
      ))}
    </div>
  )
}
