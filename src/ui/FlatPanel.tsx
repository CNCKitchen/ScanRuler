// SPDX-License-Identifier: AGPL-3.0-only
// The 2D Measure faceplate: the scanned image, the scale everything else
// rests on, then elements and dimensions in the exact shape of the 3D panel —
// kind buttons, the draft box, the element list with its edit / hide / delete
// keys, the dimension editor and its DRO rows — so an operator who knows one
// workspace is at home in the other. One group per concern, top to bottom in
// the order the work happens.

import { useState } from 'react'
import { toDpi } from '../core/flat/calibration'
import { flatDefaultMethod } from '../core/flat/construct'
import { datumFrame, fitInFrame, shownState } from '../core/flat/datum'
import { FLAT_KIND_LABELS } from '../core/flat/elements'
import { FLAT_DETAIL_JOIN, flatDetailWords, flatPrimaryWords } from '../core/flat/summary'
import type { FlatElementKind } from '../core/flat/types'
import { IMAGE_ACCEPT } from '../core/formats'
import { describeCut, sectionRefName, tiltOf } from '../core/section/frame'
import type { Words } from '../i18n'
import { useT } from '../i18n/react'
import {
  flatCountColor,
  flatEditorOpen,
  sheetKeyOf,
  subjectFromKey,
  toolOf,
  useFlat,
} from '../state/flatStore'
import { useStore } from '../state/store'
import { CombControls } from './CombControls'
import { CopyButton } from './CopyButton'
import { ElementRow } from './ElementRow'
import { ShowAllButton } from './ShowAllButton'
import { FlatDimensionSection } from './FlatDimensionSection'
import { FlatDraftEditor } from './FlatDraftEditor'
import { Icon, type IconName } from './icons'
import { InfoDot } from './InfoDot'
import { ModelSlot } from './ModelSlot'
import { NumberField } from './NumberField'
import { useLength } from '../app/useUnits'
import { tintStyle } from './tint'

const FLAT_KINDS: FlatElementKind[] = ['point', 'line', 'circle', 'arc', 'spline']

/** The picture on each kind's key — line, circle and arc are the sketch's. */
const FLAT_KIND_ICON: Record<FlatElementKind, IconName> = { point: 'elPoint', line: 'line', circle: 'circle', arc: 'arc', spline: 'spline' }

export function FlatPanel({
  onOpenImage,
  onCopy,
  onExportCsv,
  onExportSvg,
  onExportDxf,
}: {
  onOpenImage: (file: File) => void
  onCopy: () => void
  onExportCsv: () => void
  onExportSvg: () => void
  onExportDxf: () => void
}) {
  const t = useT()
  const imageName = useFlat((s) => s.imageName)
  const imageWidth = useFlat((s) => s.imageWidth)
  const imageHeight = useFlat((s) => s.imageHeight)
  const imageBusy = useFlat((s) => s.imageBusy)
  const meta = useFlat((s) => s.metaPxPerMm)
  const pxPerMm = useFlat((s) => s.pxPerMm)
  const calSource = useFlat((s) => s.calSource)
  const splitAxes = useFlat((s) => s.splitAxes)
  const tool = useFlat((s) => s.tool)
  const calibrating = toolOf({ tool }, 'calibrate')
  const profiles = useFlat((s) => s.profiles)
  const edgeStatus = useFlat((s) => s.edgeStatus)
  const edgeCount = useFlat((s) => s.edgeCount)
  const edgeSensitivity = useFlat((s) => s.edgeSensitivity)
  const showEdges = useFlat((s) => s.showEdges)
  const elements = useFlat((s) => s.elements)
  const draft = useFlat((s) => s.draft)
  const unit = useFlat((s) => (s.pxPerMm ? 'mm' : 'px')) // units-ok: the sheet's document unit, an id
  // A sheet in millimetres is read in the units shown.
  const len = useLength()
  const inches = len.units === 'in'
  const datum = useFlat((s) => s.datum)
  const datumPicking = toolOf({ tool }, 'datum')
  const showGrid = useFlat((s) => s.showGrid)
  const turns = useFlat((s) => s.turns)
  const mirror = useFlat((s) => s.mirror)
  const dimensions = useFlat((s) => s.dimensions)
  const dimDraft = useFlat((s) => s.dimDraft)
  const counts = useFlat((s) => s.counts)
  const counting = toolOf({ tool }, 'count')
  const snapToEdge = useFlat((s) => s.snapToEdge)
  const nextCountId = useFlat((s) => s.nextCountId)
  const notes = useFlat((s) => s.notes)
  const noteTool = toolOf({ tool }, 'note')
  const placingNote = noteTool !== null && noteTool.editId === null
  const editingNoteId = noteTool?.editId ?? null
  const editedNote = editingNoteId === null ? undefined : notes.find((n) => n.id === editingNoteId)
  const flat = useFlat
  const frame = datum ? datumFrame(datum, pxPerMm, mirror) : null
  // How the sheet is shown while it is turned or mirrored; null as it lies.
  const shown = shownState(turns, mirror)
  // What is on the sheet: the image, or one of the sections cut in the 3D
  // workspace — which live in that workspace's store, named after the
  // elements they were cut along.
  const subject = useFlat((s) => s.subject)
  const sections = useStore((s) => s.sections)
  const scanElements = useStore((s) => s.elements)
  const scanName = useStore((s) => s.fileName)
  const onSection = subject.kind === 'section'
  const activeSection = onSection ? sections.find((x) => x.id === subject.id) : undefined
  const cutOf = (sec: (typeof sections)[number]) =>
    describeCut(sectionRefName(sec.ref, scanElements), sec.offset, tiltOf(sec.refDir, sec.frame.normal), sec.kind, len.units)
  const hasSheet = onSection || imageName !== null
  // Anything the report and the CSV would have to say.
  const hasMeasurements =
    elements.length > 0 || dimensions.length > 0 || counts.length > 0 || notes.length > 0
  // Anything a drawing of the sheet would show: the edges while they are
  // shown, or an element that is.
  const drawable = (showEdges && edgeStatus === 'ready') || elements.some((e) => e.visible && e.fit !== null)

  // While anything is being assembled the row keys stand down: re-opening a
  // second element or dimension would throw away what is already in the box.
  const editorOpen = flatEditorOpen({ tool, draft, dimDraft })
  const editedCount =
    counting?.editId === undefined ? undefined : counts.find((c) => c.id === counting.editId)
  const countColor = flatCountColor(counting?.editId ?? nextCountId)
  // Elements referenced by the construction or dimension being built —
  // marked in the list the way the 3D panel marks them.
  const selectedIds = new Set(
    [...(dimDraft?.refs ?? []), ...(draft?.refs ?? [])].filter((r): r is number => r !== null),
  )

  // The reference's true size, and what applying against it last said. Local:
  // they belong to the tool being open, not to the workspace.
  const [trueSize, setTrueSize] = useState(100)
  const [calError, setCalError] = useState<Words | null>(null)
  const [profileName, setProfileName] = useState('')
  const [chosenProfile, setChosenProfile] = useState('')

  const picks = calibrating?.picks.length ?? 0
  const enough = calibrating
    ? calibrating.mode === 'distance'
      ? picks === 2
      : picks >= 3
    : false

  const apply = () => {
    const error = flat.getState().applyCalibration(trueSize)
    setCalError(error)
  }

  return (
    <aside className="panel">
      <div className="group">
        <div className="sec-head">
          {t(sections.length > 0 ? 'flat.source' : 'flat.image')}
          <InfoDot title={t('flat.source.info.title')}>
            <p>{t.rich('flat.source.info.image')}</p>
            <p>{t('flat.source.info.drop')}</p>
            <p>{t.rich('flat.source.info.section')}</p>
          </InfoDot>
        </div>
        {sections.length > 0 && (
          <label className="field">
            <span>{t('flat.source.measure')}</span>
            <select
              data-test="flat-source"
              value={sheetKeyOf(subject)}
              onChange={(e) => flat.getState().setSubject(subjectFromKey(e.target.value))}
            >
              <option value="image">{imageName ? t('flat.source.option.image', { name: imageName }) : t('flat.source.option.noImage')}</option>
              {sections.map((sec) => (
                <option key={sec.id} value={`section:${sec.id}`}>
                  {t('flat.source.option.section', { name: sec.name, cut: cutOf(sec) })}
                </option>
              ))}
            </select>
          </label>
        )}
        {!onSection && (
          <ModelSlot
            role="Image"
            name={imageName}
            detail={t('flat.image.size', { width: t('number.count', { n: imageWidth }), height: t('number.count', { n: imageHeight }) })}
            dotColor="#8b9099"
            busy={imageBusy}
            accept={IMAGE_ACCEPT}
            formats={t('flat.image.formats')}
            onOpen={onOpenImage}
          />
        )}
        {!onSection && !imageName && <p className="hint">{t('model.dropHint')}</p>}
        {activeSection && (
          <p className="hint" data-test="flat-section-status">
            {scanName
              ? t.rich('flat.section.status', { kind: activeSection.kind ?? 'cut', name: activeSection.name, scan: scanName, cut: cutOf(activeSection) })
              : t.rich('flat.section.status.unnamed', { kind: activeSection.kind ?? 'cut', name: activeSection.name, cut: cutOf(activeSection) })}
          </p>
        )}
      </div>

      {imageName && !onSection && (
        <div className="group">
          <div className="sec-head">
            {t('flat.cal.title')}
            <InfoDot title={t('flat.cal.title')}>
              <p>{t.rich('flat.cal.info.scale')}</p>
              <p>{t.rich('flat.cal.info.modes')}</p>
              <p>{t('flat.cal.info.axes')}</p>
            </InfoDot>
          </div>

          <p className="hint" data-test="flat-cal-status">
            {calSource === 'measured' && pxPerMm
              ? pxPerMm.x === pxPerMm.y
                ? inches
                  ? t('flat.cal.status.calibrated', { scale: toDpi(pxPerMm.x).toFixed(2), unit: len.word() })
                  : t('flat.cal.status.calibrated.dpi', { scale: pxPerMm.x.toFixed(4), unit: len.word(), dpi: toDpi(pxPerMm.x).toFixed(1) })
                : inches
                  ? t('flat.cal.status.calibrated.xy', { x: toDpi(pxPerMm.x).toFixed(2), y: toDpi(pxPerMm.y).toFixed(2), unit: len.word() })
                  : t('flat.cal.status.calibrated.xy', { x: pxPerMm.x.toFixed(4), y: pxPerMm.y.toFixed(4), unit: len.word() })
              : calSource === 'metadata' && meta
                ? t('flat.cal.status.nominal', {
                    dpi: (meta.x * 25.4).toFixed(0),
                    width: len.fmt(imageWidth / meta.x, 1, { bare: true }),
                    height: len.fmt(imageHeight / meta.y, 1),
                  })
                : t('flat.cal.status.none')}
          </p>

          {!calibrating && (
            <>
              <button
                className="block"
                data-test="flat-cal-distance"
                onClick={() => {
                  setCalError(null)
                  flat.getState().startCalibration('distance')
                }}
              >
                {t('flat.cal.distance')}
              </button>
              <button
                className="block"
                data-test="flat-cal-diameter"
                onClick={() => {
                  setCalError(null)
                  flat.getState().startCalibration('diameter')
                }}
              >
                {t('flat.cal.diameter')}
              </button>
              <label className="checkrow">
                <input
                  type="checkbox"
                  data-test="flat-cal-split"
                  checked={splitAxes}
                  onChange={(e) => flat.getState().setSplitAxes(e.target.checked)}
                />
                <span>{t('flat.cal.split')}</span>
              </label>
            </>
          )}

          {calibrating && (
            <>
              <p className="hint" data-test="flat-cal-collecting">
                {calibrating.mode === 'distance'
                  ? picks < 2
                    ? t('flat.cal.collect.distance', { have: picks })
                    : t('flat.cal.collect.distance.ready')
                  : picks < 3
                    ? t('flat.cal.collect.diameter', { have: picks })
                    : t('flat.cal.collect.diameter.ready', { n: picks })}
              </p>
              <NumberField
                label={t(calibrating.mode === 'distance' ? 'flat.cal.trueDistance' : 'flat.cal.trueDiameter')}
                testId="flat-cal-true"
                value={trueSize}
                step={1}
                min={0.001}
                kind="length"
                onCommit={setTrueSize}
              />
              <button
                className="primary block"
                data-test="flat-cal-apply"
                data-confirm={1}
                disabled={!enough}
                onClick={apply}
              >
                {t('flat.cal.apply')}
              </button>
              <div className="toolrow">
                <button
                  data-test="flat-cal-undo"
                  disabled={picks === 0}
                  onClick={() => flat.getState().undoCalPick()}
                >
                  {t('flat.cal.undoPick')}
                </button>
                <button data-test="flat-cal-cancel" onClick={() => flat.getState().cancelCalibration()}>
                  {t('common.cancel')}
                </button>
              </div>
            </>
          )}
          {calError && <p className="alarmtext">{t.words(calError)}</p>}

          <div className="sec-head">{t('flat.profiles')}</div>
          <p className="hint">{t('flat.profiles.hint')}</p>
          {profiles.length > 0 && (
            <div className="toolrow">
              <select
                data-test="flat-profile-select"
                value={chosenProfile}
                onChange={(e) => setChosenProfile(e.target.value)}
              >
                <option value="">{t('flat.profiles.choose')}</option>
                {profiles.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                data-test="flat-profile-apply"
                disabled={!chosenProfile}
                onClick={() => flat.getState().applyProfile(chosenProfile)}
              >
                {t('common.apply')}
              </button>
              <button
                data-test="flat-profile-delete"
                disabled={!chosenProfile}
                onClick={() => {
                  flat.getState().deleteProfile(chosenProfile)
                  setChosenProfile('')
                }}
              >
                {t('common.delete')}
              </button>
            </div>
          )}
          {calSource === 'measured' && (
            <div className="toolrow">
              <input
                type="text"
                data-test="flat-profile-name"
                placeholder={t('flat.profiles.placeholder')}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
              />
              <button
                data-test="flat-profile-save"
                disabled={!profileName.trim()}
                onClick={() => {
                  flat.getState().saveProfile(profileName)
                  setProfileName('')
                }}
              >
                {t('flat.profiles.save')}
              </button>
            </div>
          )}
        </div>
      )}

      {hasSheet && counting === null && !placingNote && !editedNote && (
        <div className="group">
          <div className="sec-head">
            {t('flat.create')}
            <InfoDot title={t('panel.create.info.title')}>
              <p>{t('flat.create.info.start')}</p>
              <p>{t.rich('flat.create.info.how')}</p>
              <p>{t.rich('flat.create.info.created')}</p>
              <p>{t.rich('flat.create.info.inHand')}</p>
              <p>{t.rich('flat.create.info.spline')}</p>
              <p>{t.rich('flat.create.info.count')}</p>
              <p>{t.rich('flat.create.info.text')}</p>
              <p>{t.rich('flat.create.info.keys')}</p>
            </InfoDot>
          </div>
          <div className="kindrow featurekeys">
            {FLAT_KINDS.map((k) => (
              // The kind in hand is shown pressed, as the sketch's tools are,
              // and pressed again starts its box over; while an element is
              // being edited the row stands down.
              <button
                key={k}
                data-test={`flat-fit-${k}`}
                className={draft?.kind === k && draft.editId === undefined ? 'on' : undefined}
                aria-pressed={draft?.kind === k && draft.editId === undefined}
                disabled={calibrating !== null || draft?.editId !== undefined}
                onClick={() => flat.getState().startDraft(k, flatDefaultMethod(k, onSection))}
              >
                <Icon name={FLAT_KIND_ICON[k]} />
                <span>{t.words(FLAT_KIND_LABELS[k])}</span>
              </button>
            ))}
            {/* A tally or a text takes the stage from the kind in hand: the
                kind is put down first, so a click has one taker. */}
            <button
              data-test="flat-fit-count"
              disabled={calibrating !== null || draft?.editId !== undefined}
              onClick={() => {
                if (draft) flat.getState().cancelDraft()
                flat.getState().startCount()
              }}
            >
              <Icon name="count" />
              <span>{t('flat.kind.count')}</span>
            </button>
            <button
              data-test="flat-fit-text"
              disabled={calibrating !== null || draft?.editId !== undefined}
              onClick={() => {
                if (draft) flat.getState().cancelDraft()
                flat.getState().startNote()
              }}
            >
              <Icon name="note" />
              <span>{t('flat.kind.text')}</span>
            </button>
          </div>
        </div>
      )}

      {placingNote && (
        <div className="draftbox" data-test="flat-note-placing">
          <div className="sec-head">{t('flat.note.new')}</div>
          <p className="hint">{t('flat.note.place')}</p>
          <div className="toolrow">
            <button data-test="flat-note-cancel" onClick={() => flat.getState().cancelNote()}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {editedNote && (
        <div className="draftbox" data-test="flat-note-editor">
          <div className="sec-head">{t('flat.kind.text')}</div>
          <label className="field">
            <span>{t('flat.note.says')}</span>
            <input
              type="text"
              autoFocus
              data-test="flat-note-text"
              value={editedNote.text}
              placeholder={t('flat.note.placeholder')}
              onChange={(e) => flat.getState().setNoteText(editedNote.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') flat.getState().finishNote()
                if (e.key === 'Escape') {
                  // The note's own: it finishes the note and goes no further.
                  e.preventDefault()
                  flat.getState().finishNote()
                }
              }}
            />
          </label>
          <p className="hint">{t('flat.note.drag')}</p>
          <button
            className="primary block"
            data-test="flat-note-done"
            onClick={() => flat.getState().finishNote()}
          >
            {t('flat.note.done')}
          </button>
          <div className="toolrow">
            <button data-test="flat-note-delete" onClick={() => flat.getState().deleteNote(editedNote.id)}>
              {t('common.delete')}
            </button>
          </div>
        </div>
      )}

      <FlatDraftEditor />

      {counting && (
        <div className="draftbox" style={{ borderLeftColor: countColor }}>
          <div className="sec-head">
            <span className="dot" style={{ background: countColor }} />
            {editedCount ? t('draft.title.edit', { name: editedCount.name }) : t('flat.count.new')}
          </div>
          <p className="hint" data-test="flat-count-status">
            {counting.picks.length === 0
              ? t('flat.count.first')
              : t(editedCount ? 'flat.count.next.save' : 'flat.count.next.create', { n: counting.picks.length })}
          </p>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="flat-count-snap"
              checked={snapToEdge}
              onChange={(e) => flat.getState().setSnapToEdge(e.target.checked)}
            />
            <span>{t('flat.snap')}</span>
          </label>
          <div className="dro">
            <div className="dro-label">
              <span>{t('flat.count.tally')}</span>
            </div>
            <div
              className={'dro-window ' + (counting.picks.length > 0 ? 'ready' : 'empty')}
              data-test="flat-count-tally"
            >
              <b className="tinted" style={tintStyle(countColor, { fontSize: 13 })}>
                {counting.picks.length}
              </b>
            </div>
          </div>
          <button
            className="primary block"
            data-test="flat-count-finish"
            disabled={counting.picks.length === 0}
            onClick={() => flat.getState().finishCount()}
          >
            {t(editedCount ? 'common.saveChanges' : 'flat.count.create')}
          </button>
          <div className="toolrow">
            <button
              data-test="flat-count-undo"
              disabled={counting.picks.length === 0}
              onClick={() => flat.getState().undoCountPick()}
            >
              {t('draft.undoPoint')}
            </button>
            <button data-test="flat-count-cancel" onClick={() => flat.getState().cancelCount()}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {elements.length + counts.length + notes.length > 0 && (
        <div className="group">
          <div className="g-label">
            <span>{t('panel.elements')}</span>
            <ShowAllButton
              anyVisible={
                elements.some((e) => e.visible) ||
                counts.some((c) => c.visible) ||
                notes.some((n) => n.visible)
              }
              titles={{ hide: t('panel.elements.hideAll'), show: t('panel.elements.showAll') }}
              testId="flat-elements-show-all"
              onSet={(v) => flat.getState().setAllElementsVisible(v)}
            />
            <b>{elements.length + counts.length + notes.length}</b>
          </div>
          {elements.map((el) => (
            <ElementRow
              key={el.id}
              name={el.name}
              color={el.color}
              visible={el.visible}
              reading={
                el.fit ? (
                  <b title={flatDetailWords(el.fit, unit, len.units).map(t.words).join(FLAT_DETAIL_JOIN)}>
                    {t.words(flatPrimaryWords(fitInFrame(el.fit, frame), unit, len.units))}
                  </b>
                ) : (
                  <b className="warn" title={el.error ? t.words(el.error) : undefined}>
                    ⚠
                  </b>
                )
              }
              selected={selectedIds.has(el.id) || draft?.editId === el.id}
              editorOpen={editorOpen}
              onEdit={() => flat.getState().editElement(el.id)}
              onToggleVisible={() => flat.getState().toggleElementVisible(el.id)}
              onDelete={() => flat.getState().deleteElement(el.id)}
            />
          ))}
          {counts.map((c) => (
            <ElementRow
              key={`count-${c.id}`}
              name={c.name}
              color={c.color}
              visible={c.visible}
              reading={<b data-test={`flat-count-value-${c.id}`}>{c.picks.length}</b>}
              selected={counting?.editId === c.id}
              editorOpen={editorOpen}
              onEdit={() => flat.getState().editCount(c.id)}
              onToggleVisible={() => flat.getState().toggleCountVisible(c.id)}
              onDelete={() => flat.getState().deleteCount(c.id)}
            />
          ))}
          {notes.map((n) => (
            <ElementRow
              key={`note-${n.id}`}
              name={n.text.trim() === '' ? t('flat.kind.text') : n.text}
              color="var(--dim)"
              visible={n.visible}
              reading={<span className="note-row-kind">{t('flat.note.row')}</span>}
              selected={editingNoteId === n.id}
              editorOpen={editorOpen && editingNoteId !== n.id}
              onEdit={() => flat.getState().editNote(n.id)}
              onToggleVisible={() => flat.getState().toggleNoteVisible(n.id)}
              onDelete={() => flat.getState().deleteNote(n.id)}
            />
          ))}
        </div>
      )}

      {hasSheet && <FlatDimensionSection editorOpen={editorOpen} />}

      {hasSheet && (hasMeasurements || edgeStatus === 'ready') && (
        <>
          <div className="divider" />
          <div className="toolrow">
            <CopyButton label={t('flat.export.copy')} disabled={!hasMeasurements} onCopy={onCopy} />
            <button data-test="flat-export-csv" disabled={!hasMeasurements} onClick={onExportCsv}>
              {t('flat.export.csv')}
            </button>
          </div>
          <div className="toolrow">
            <button
              data-test="flat-export-svg"
              disabled={!drawable}
              onClick={onExportSvg}
              title={t('flat.export.svg.title')}
            >
              {t('flat.export.svg')}
            </button>
            <button
              data-test="flat-export-dxf"
              disabled={!drawable}
              onClick={onExportDxf}
              title={t('flat.export.dxf.title', { units: len.units })}
            >
              {t('flat.export.dxf')}
            </button>
          </div>
          <p className="hint">{t('flat.export.hint')}</p>
        </>
      )}

      {hasSheet && (
        <div className="group">
          <div className="sec-head">
            {t('flat.align.title')}
            <InfoDot title={t('flat.align.title')}>
              <p>{t.rich('flat.align.info.what')}</p>
              <p>{t('flat.align.info.snap')}</p>
              <p>{t.rich('flat.align.info.rotate')}</p>
              <p>{t.rich('flat.align.info.mirror')}</p>
            </InfoDot>
          </div>
          <p className="hint" data-test="flat-datum-status">
            {t(
              datumPicking
                ? datumPicking.picks.length === 0
                  ? 'flat.align.status.origin'
                  : 'flat.align.status.x'
                : datum
                  ? 'flat.align.status.aligned'
                  : onSection
                    ? 'flat.align.status.section'
                    : 'flat.align.status.image',
            )}
          </p>
          {!datumPicking ? (
            <div className="toolrow">
              <button
                data-test="flat-datum-set"
                disabled={calibrating !== null}
                onClick={() => flat.getState().startDatum()}
              >
                {t(datum ? 'flat.align.reset' : 'flat.align.set')}
              </button>
              <button
                data-test="flat-datum-clear"
                disabled={!datum}
                onClick={() => flat.getState().clearDatum()}
              >
                {t('common.clear')}
              </button>
            </div>
          ) : (
            <button className="block" data-test="flat-datum-cancel" onClick={() => flat.getState().cancelDatum()}>
              {t('common.cancel')}
            </button>
          )}
          {datum && (
            <label className="checkrow">
              <input
                type="checkbox"
                data-test="flat-datum-grid"
                checked={showGrid}
                onChange={(e) => flat.getState().setShowGrid(e.target.checked)}
              />
              <span>{t('flat.align.grid')}</span>
            </label>
          )}
          <div className="toolrow">
            <button
              className="withicon"
              data-test="flat-turn-ccw"
              title={t('flat.turn.ccw.title')}
              onClick={() => flat.getState().turnSheet(1)}
            >
              <Icon name="rotateCcw" size={18} />
              {t('flat.turn')}
            </button>
            <button
              className="withicon"
              data-test="flat-turn-cw"
              title={t('flat.turn.cw.title')}
              onClick={() => flat.getState().turnSheet(-1)}
            >
              <Icon name="rotateCw" size={18} />
              {t('flat.turn')}
            </button>
          </div>
          <div className="toolrow">
            <button
              className="withicon"
              data-test="flat-mirror-lr"
              title={t('flat.mirror.lr.title')}
              onClick={() => flat.getState().mirrorSheet('left-right')}
            >
              <Icon name="mirror" size={18} />
              {t('flat.mirror')}
            </button>
            <button
              className="withicon"
              data-test="flat-mirror-tb"
              title={t('flat.mirror.tb.title')}
              onClick={() => flat.getState().mirrorSheet('top-bottom')}
            >
              <Icon name="mirrorTB" size={18} />
              {t('flat.mirror')}
            </button>
          </div>
          {shown && (
            <p className="hint" data-test="flat-turn-status">
              {t(`flat.shown.${shown}`)}
            </p>
          )}
        </div>
      )}

      {onSection && (
        <div className="group">
          <div className="sec-head">
            {t('flat.edges.section')}
            <InfoDot title={t('flat.edges.section')}>
              <p>{t('flat.edges.section.info.what')}</p>
              <p>{t('flat.edges.section.info.fine', { units: len.units })}</p>
            </InfoDot>
          </div>
          <p className="hint" data-test="flat-edge-status">
            {edgeStatus === 'ready' ? t('flat.edges.section.count', { n: edgeCount }) : t('flat.edges.cutting')}
          </p>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="flat-edge-show"
              checked={showEdges}
              onChange={(e) => flat.getState().setShowEdges(e.target.checked)}
            />
            <span>{t('flat.edges.section.show')}</span>
          </label>
          <CombControls where="sheet" />
        </div>
      )}

      {imageName && !onSection && (
        <div className="group">
          <div className="sec-head">
            {t('flat.edges.detect')}
            <InfoDot title={t('flat.edges.detect')}>
              <p>{t('flat.edges.detect.info.what')}</p>
              <p>{t('flat.edges.detect.info.sensitivity')}</p>
            </InfoDot>
          </div>
          <p className="hint" data-test="flat-edge-status">
            {edgeStatus === 'running'
              ? t('flat.edges.detecting')
              : edgeStatus === 'ready'
                ? t('flat.edges.found', { n: edgeCount })
                : t('flat.edges.none')}
          </p>
          <label className="field">
            <span>{t('flat.edges.sensitivity')}</span>
            <input
              type="range"
              data-test="flat-edge-sensitivity"
              min={0}
              max={1}
              step={0.05}
              value={edgeSensitivity}
              disabled={edgeStatus === 'running'}
              onChange={(e) => flat.getState().setEdgeSensitivity(Number(e.target.value))}
            />
          </label>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="flat-edge-show"
              checked={showEdges}
              onChange={(e) => flat.getState().setShowEdges(e.target.checked)}
            />
            <span>{t('flat.edges.show')}</span>
          </label>
          <CombControls where="sheet" />
        </div>
      )}
    </aside>
  )
}
