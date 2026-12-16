// SPDX-License-Identifier: AGPL-3.0-only
// The left faceplate: everything the operator sets, and every number the tool
// reports. Controls at the top, readouts below, in the order the work happens.

import { useEffect } from 'react'
import { draftHolds, useStore, type SelectMode } from '../state/store'
import { dimHolds } from '../state/historyStore'
import { sectionElementsOf, useFlat } from '../state/flatStore'
import { usePulse } from '../app/useHints'
import { ELEMENT_KINDS } from '../core/elements/kinds'
import { describeCut, sectionRefName, tiltOf } from '../core/section/frame'
import { describeShadow } from '../core/section/shadow'
import { isExtruded } from '../state/sectionModel'
import { cutSummary } from '../core/section/slice'
import { formatPrimary } from '../core/summary'
import { describeConstruction, scanFreeMethods } from '../core/elements/construct'
import { basePlaneOf } from '../core/basePlanes'
import { unlinkedSource, type Element } from '../state/elementModel'
import { originPickOf } from '../state/originPick'
import type { CloudFormat } from '../core/exportPointCloud'
import type { ScaleReference } from '../core/scanScale'
import type { Rigid } from '../core/deviation/rigid'
import type { StepStyle } from '../core/exportStep'
import type { ElementKind, SigmaPreset } from '../core/types'
import { AlignmentSection } from './AlignmentSection'
import { CopyButton } from './CopyButton'
import { DimensionSection } from './DimensionSection'
import { ToleranceSection } from './ToleranceSection'
import { DraftEditor } from './DraftEditor'
import { ShowAllButton } from './ShowAllButton'
import { ElementRow } from './ElementRow'
import { OriginGroup } from './OriginGroup'
import { Icon, type IconName } from './icons'
import { InfoDot } from './InfoDot'
import { ModelSlot } from './ModelSlot'
import { SectionEditor } from './SectionEditor'
import { CLOUD_REFUSAL } from '../core/capabilities'
import { CombControls } from './CombControls'
import { ExportMeshButton } from './ExportMeshButton'
import { MeshCloudOffer } from './MeshCloudOffer'
import type { MeshFormat } from '../core/exportMesh'
import { useUnits } from '../app/useUnits'
import type { Words } from '../i18n'
import { useT } from '../i18n/react'
import { useCloudRefusal } from './cloudGate'

/** The picture on each element type's key. */
const KIND_ICON: Record<(typeof ELEMENT_KINDS)[number]['id'], IconName> = {
  point: 'elPoint',
  line: 'elLine',
  plane: 'elPlane',
  sphere: 'elSphere',
  cylinder: 'elCylinder',
  cone: 'elCone',
  circle: 'elCircle',
  torus: 'elTorus',
}

export function Panel({
  onOpenScan,
  onStartDraft,
  onSelectMode,
  onDraftSigma,
  onDraftKnownDiameter,
  onClearPaint,
  onUndoPick,
  onCancelDraft,
  onRestoreDraft,
  onConfirmDraft,
  onPickPoint,
  onDelete,
  onEditElement,
  onStartSection,
  onEditSection,
  onDeleteSection,
  onCancelSection,
  onConfirmSection,
  onCopy,
  onAutoAlign,
  onAlignSymmetry,
  onStartAlignment,
  onApplyAlignment,
  onApplyManual,
  onResetAlignment,
  scaleRefusal,
  onApplyScale,
  onExportStep,
  onExportMesh,
  onExportCloud,
  onFindSymmetry,
}: {
  onOpenScan: (file: File) => void
  onStartDraft: (kind: ElementKind) => void
  /** Switch between clicking a point and marking the surface by hand. */
  onSelectMode: (mode: SelectMode) => void
  /** The open draft's outlier cut-off changed: it re-fits on what it has. */
  onDraftSigma: (k: SigmaPreset) => void
  /** The open sphere's known diameter was typed in or cleared: it re-fits. */
  onDraftKnownDiameter: (mm: number | undefined) => void
  /** Rub out the whole hand-marked surface. */
  onClearPaint: () => void
  onUndoPick: () => void
  onCancelDraft: () => void
  /** Bring back the draft that was discarded with a marked surface on it,
   *  marking and all — see store.discarded. */
  onRestoreDraft: () => void
  onConfirmDraft: () => void
  /** Fill dimension slot n by picking a new point on the scan. */
  onPickPoint: (slot: number) => void
  onDelete: (id: number) => void
  /** Re-open an element: the same box it was created in, with its seeds or its
   *  marked surface back on the scan. */
  onEditElement: (id: number) => void
  /** Cut the scan with a plane, to measure the cut in the 2D workspace. */
  onStartSection: () => void
  onEditSection: (id: number) => void
  onDeleteSection: (id: number) => void
  onCancelSection: () => void
  onConfirmSection: () => void
  onCopy: () => void
  onAutoAlign: () => void
  onAlignSymmetry: () => void
  onStartAlignment: () => void
  /** Bake the computed datum alignment into the part. */
  onApplyAlignment: (m: Rigid) => void
  /** Bake a typed-in move / rotate into the part. */
  onApplyManual: (m: Rigid) => void
  onResetAlignment: () => void
  scaleRefusal: () => Words | null
  onApplyScale: (factor: number, references: ScaleReference[]) => void
  onExportStep: () => void
  /** Save the scan as an STL in the pose it is currently shown in. */
  onExportMesh: (format: MeshFormat) => void
  /** Save the scan as a point cloud, in the chosen format, in the same pose. */
  onExportCloud: () => void
  /** Search the scan for its mirror plane, for the open symmetry-plane draft. */
  onFindSymmetry: () => void
}) {
  const fileName = useStore((s) => s.fileName)
  const noSection = useCloudRefusal('section')
  const busy = useStore((s) => s.busy)
  // Every reading in the lists is written in the units shown.
  const units = useUnits()
  const t = useT()
  /** What a constructed row says on hover: what it is built from, and that it
   *  follows them (issue 46). */
  const linkedTitle = (el: Element): string | undefined => {
    if (el.source.type !== 'constructed' || !unlinkedSource(el)) return undefined
    const names = el.source.refs.map((id) => {
      const base = basePlaneOf(id)
      return base ? t(base.key) : elements.find((e) => e.id === id)?.name ?? '?'
    })
    return t('panel.elements.linked', { name: el.name, what: describeConstruction(el.source.method, names, el.source.params, units) })
  }
  const triangleCount = useStore((s) => s.triangleCount)
  const vertexCount = useStore((s) => s.vertexCount)
  const scanIsCloud = useStore((s) => s.scanIsCloud)
  const elements = useStore((s) => s.elements)
  const draft = useStore((s) => s.draft)
  const discarded = useStore((s) => s.discarded)
  const forgetDiscarded = useStore((s) => s.forgetDiscarded)
  const dimDraft = useStore((s) => s.dimDraft)
  const alignDraft = useStore((s) => s.alignDraft)
  const sections = useStore((s) => s.sections)
  const sectionDraft = useStore((s) => s.sectionDraft)
  // What has been measured on each section's sheet, in the 2D workspace: it
  // is drawn with the section here and goes into the STEP file under its
  // name, so the row says how much there is and the export key knows.
  const flatSubject = useFlat((s) => s.subject)
  const flatElements = useFlat((s) => s.elements)
  const flatSheets = useFlat((s) => s.sheets)
  const measuredOn = (id: number) =>
    sectionElementsOf({ subject: flatSubject, elements: flatElements, sheets: flatSheets }, id).filter(
      (el) => el.fit,
    ).length
  const anyMeasuredOnSections = sections.some((sec) => measuredOn(sec.id) > 0)
  const stepStyle = useStore((s) => s.stepStyle)
  // An extruded shadow is a solid of its own, in the solids form.
  const anyBlock = stepStyle === 'solids' && sections.some((sec) => isExtruded(sec) && sec.cut?.shadow)
  const setStepStyle = useStore((s) => s.setStepStyle)
  const cloudFormat = useStore((s) => s.cloudFormat)
  const setCloudFormat = useStore((s) => s.setCloudFormat)
  const toggleElementVisible = useStore((s) => s.toggleElementVisible)
  // A row the pointer is over is drawn and lit on the part while it is,
  // hidden or not; leaving it lets go only of its own.
  const peekRow = (on: boolean, kind: 'element' | 'section', id: number) => {
    const s = useStore.getState()
    if (on) s.setPeek({ kind, id })
    else if (s.peek?.kind === kind && s.peek.id === id) s.setPeek(null)
  }
  // The list put away under the pointer lets go of the row it was over.
  useEffect(() => () => useStore.getState().setPeek(null), [])
  const setAllElementsVisible = useStore((s) => s.setAllElementsVisible)
  const toggleSectionVisible = useStore((s) => s.toggleSectionVisible)
  const setAllSectionsVisible = useStore((s) => s.setAllSectionsVisible)
  // Which shape to fit is the user's to decide, so the ring goes round the row
  // rather than singling one of them out.
  const pulseKind = usePulse('kindrow')

  // While anything is being assembled the row keys stand down: re-opening a
  // second element or dimension would throw away what is already in the box.
  // A kind merely in hand, its box still empty, is not in the way.
  // Nor is an empty dimension box, as Add dimension or Add tolerance leaves
  // for the next: editing a row, or starting the other kind, goes over it.
  const editorOpen =
    draftHolds(draft) || dimHolds(dimDraft) || alignDraft !== null || sectionDraft !== null

  // Elements currently referenced by the dimension, construction, alignment
  // or section being built — marked in the list to mirror their glow in the
  // viewport.
  const selectedIds = new Set(
    [
      ...(dimDraft?.refs ?? []),
      ...(draft?.refs ?? []),
      ...(alignDraft ? [alignDraft.primary, alignDraft.secondary, alignDraft.origin] : []),
      sectionDraft?.ref ?? null,
    ].filter((r): r is number => typeof r === 'number'),
  )

  // A click on a coordinate plane's row fills the plane a construction or a
  // section being set up asks for.
  const setDraftRef = useStore((s) => s.setDraftRef)
  const setSectionDraftRef = useStore((s) => s.setSectionDraftRef)
  const originPick = originPickOf({ draft, sectionDraft }, { setDraftRef, setSectionDraftRef })

  return (
    <aside className="panel">
      <div className="group">
        <div className="sec-head">
          {t('panel.model')}
          <InfoDot title={t('panel.model.info.title')}>
            <p>{t.rich('panel.model.info.formats')}</p>
            <p>{t('panel.model.info.local')}</p>
          </InfoDot>
        </div>
        <ModelSlotBlock
          fileName={fileName}
          detail={scanIsCloud ? t('count.points', { n: vertexCount }) : t('count.triangles', { n: triangleCount })}
          busy={busy}
          onOpenScan={onOpenScan}
        />
        <MeshCloudOffer busy={busy} />
      </div>

      <AlignmentSection
        onAutoAlign={onAutoAlign}
        onAlignSymmetry={onAlignSymmetry}
        onStartAlignment={onStartAlignment}
        onApplyAlignment={onApplyAlignment}
        onApplyManual={onApplyManual}
        onResetAlignment={onResetAlignment}
        scaleRefusal={scaleRefusal}
        onApplyScale={onApplyScale}
      />

      {sectionDraft === null && (
        <div className="group">
          <div className="sec-head">
            {t('panel.create')}
            <InfoDot title={t('panel.create.info.title')}>
              <p>{t('panel.create.info.what')}</p>
              <p>{t.rich('panel.create.info.how')}</p>
              <p>{t.rich('panel.create.info.created')}</p>
              <p>{t.rich('panel.create.info.inHand')}</p>
              <p>{t.rich('panel.create.info.section')}</p>
            </InfoDot>
          </div>
          <div className={pulseKind && !busy ? 'kindrow featurekeys three pulse' : 'kindrow featurekeys three'}>
            {ELEMENT_KINDS.map((k) => (
              // The kind in hand is shown pressed, as the sketch's tools are;
              // while an element is being edited, or a dimension or tolerance
              // assembled, that box is the one thing open and the row stands
              // down.
              <button
                key={k.id}
                data-test={`fit-${k.id}`}
                className={draft?.kind === k.id && draft.editId === undefined ? 'on' : undefined}
                aria-pressed={draft?.kind === k.id && draft.editId === undefined}
                // With no scan, the kinds that can be constructed — off the
                // coordinate planes and typed numbers — can be made all the
                // same; the ones only a fit makes wait for a scan.
                disabled={(!fileName && scanFreeMethods(k.id).length === 0) || busy || draft?.editId !== undefined || dimDraft !== null}
                title={!fileName && scanFreeMethods(k.id).length === 0 ? t('panel.create.needsScan', { kind: k.id, noun: t(`kind.${k.id}.noun`) }) : undefined}
                onClick={() => onStartDraft(k.id)}
              >
                <Icon name={KIND_ICON[k.id]} />
                <span>{t(`kind.${k.id}`)}</span>
              </button>
            ))}
            <button
              data-test="fit-section"
              disabled={!fileName || busy || dimDraft !== null || noSection !== null}
              title={noSection ?? t('panel.section.title')}
              onClick={onStartSection}
            >
              <Icon name="section" />
              <span>{t('panel.section')}</span>
            </button>
          </div>
        </div>
      )}

      {/* A draft discarded with a marked surface on it — a second Esc, a slip
          onto Cancel, another editor taking the panel — is not gone: the
          marking is minutes of work, so it waits here, where the draft was,
          until the next element is started. Out of the way while an
          alignment or a section has the panel; back when they close. */}
      {discarded?.selection && !draft && !alignDraft && !sectionDraft && (
        <div className="group" data-test="discarded-draft">
          <div className="g-label">
            <span>
              {discarded.editId !== undefined
                ? t('panel.discarded.edit', { name: elements.find((e) => e.id === discarded.editId)?.name ?? t('kind.element.noun') })
                : t('panel.discarded.new', { kind: discarded.kind, noun: t(`kind.${discarded.kind}.noun`) })}
            </span>
            <b>{t('count.points', { n: discarded.selection.length })}</b>
          </div>
          <p className="hint">{t('panel.discarded.hint')}</p>
          <div className="toolrow">
            <button data-test="restore-draft" onClick={onRestoreDraft}>
              {t('common.restore')}
            </button>
            <button data-test="forget-draft" onClick={forgetDiscarded}>
              {t('common.forget')}
            </button>
          </div>
        </div>
      )}

      <DraftEditor
        onSelectMode={onSelectMode}
        onDraftSigma={onDraftSigma}
        onDraftKnownDiameter={onDraftKnownDiameter}
        onClearPaint={onClearPaint}
        onUndoPick={onUndoPick}
        onCancelDraft={onCancelDraft}
        onConfirmDraft={onConfirmDraft}
        onFindSymmetry={onFindSymmetry}
      />

      <SectionEditor onCancel={onCancelSection} onConfirm={onConfirmSection} />

      {/* The origin heads the elements, as a CAD browser has its origin
          planes over what is built: shown and hidden here, and clicked to
          fill a plane a construction or a section asks for. */}
      <div className="group">
        <div className="g-label">
          <span>{t('panel.elements')}</span>
          {elements.length > 0 && (
            <>
              <ShowAllButton
                anyVisible={elements.some((e) => e.visible)}
                titles={{ hide: t('panel.elements.hideAll'), show: t('panel.elements.showAll') }}
                testId="elements-show-all"
                onSet={setAllElementsVisible}
              />
              <b>{elements.length}</b>
            </>
          )}
        </div>
        <OriginGroup pick={originPick} planeTitle={(name) => t('origin.plane.offered', { name })} />
          {elements.map((el) => (
            <ElementRow
              key={el.id}
              name={el.name}
              color={el.color}
              visible={el.visible}
              title={linkedTitle(el)}
              reading={
                el.status === 'fitting' ? (
                  <b className="working">
                    <span className="spinner" />
                    {t('panel.elements.fitting')}
                  </b>
                ) : el.fit ? (
                  <b>{formatPrimary(el.fit, units)}</b>
                ) : (
                  <b className="warn" title={el.message && t.words(el.message)}>
                    ⚠
                  </b>
                )
              }
              selected={selectedIds.has(el.id) || draft?.editId === el.id}
              editorOpen={editorOpen}
              editDisabled={el.status === 'fitting'}
              onEdit={() => onEditElement(el.id)}
              onToggleVisible={() => toggleElementVisible(el.id)}
              onHover={(on) => peekRow(on, 'element', el.id)}
              onDelete={() => onDelete(el.id)}
            />
          ))}
      </div>

      {sections.length > 0 && (
        <div className="group">
          <div className="g-label">
            <span>{t('panel.sections')}</span>
            <ShowAllButton
              anyVisible={sections.some((sec) => sec.visible)}
              titles={{ hide: t('panel.sections.hideAll'), show: t('panel.sections.showAll') }}
              testId="sections-show-all"
              onSet={setAllSectionsVisible}
            />
            <b>{sections.length}</b>
          </div>
          {sections.map((sec) => {
            const where = describeCut(
              sectionRefName(sec.ref, elements),
              sec.offset,
              tiltOf(sec.refDir, sec.frame.normal),
              sec.kind,
              units,
            )
            const chains = sec.cut ? cutSummary(sec.cut).chains : 0
            const shadow = sec.cut?.shadow ? describeShadow(sec.cut.shadow, units) : null
            const measured = measuredOn(sec.id)
            return (
              <ElementRow
                key={sec.id}
                testId="section-row"
                name={sec.name}
                color={sec.color}
                visible={sec.visible}
                reading={
                  sec.cut ? (
                    <b title={t.words(where)}>
                      {shadow ? `${t.words(shadow.loops)} · ${t.words(shadow.area)}` : t('panel.sections.edges', { n: chains })}
                      {measured > 0 && ` · ${t('panel.sections.measured', { n: measured })}`}
                    </b>
                  ) : sec.message ? (
                    <b className="warn" title={t.words(sec.message)}>
                      ⚠
                    </b>
                  ) : (
                    <b className="working">
                      <span className="spinner" />
                      {t(sec.kind === 'shadow' ? 'panel.sections.projecting' : 'panel.sections.cutting')}
                    </b>
                  )
                }
                selected={sectionDraft?.editId === sec.id}
                editorOpen={editorOpen}
                onEdit={() => onEditSection(sec.id)}
                onToggleVisible={() => toggleSectionVisible(sec.id)}
                onHover={(on) => peekRow(on, 'section', sec.id)}
                onDelete={() => onDeleteSection(sec.id)}
              />
            )
          })}
          <p className="hint">{t.rich('panel.sections.hint')}</p>
          <CombControls where="part" />
        </div>
      )}

      <DimensionSection editorOpen={editorOpen} onPickPoint={onPickPoint} />
      <ToleranceSection editorOpen={editorOpen} />

      {fileName && (
        <>
          <div className="divider" />
          <label className="field">
            <span>
              {t('panel.step')}
              <InfoDot title={t('panel.step.info.title')}>
                <p>{t.rich('panel.step.info.solids')}</p>
                <p>{t.rich('panel.step.info.surfaces')}</p>
                <p>{t('panel.step.info.points')}</p>
                <p>{t('panel.step.info.sections')}</p>
              </InfoDot>
            </span>
            <select
              data-test="step-style"
              value={stepStyle}
              onChange={(e) => setStepStyle(e.target.value as StepStyle)}
            >
              <option value="solids">{t('panel.step.solids')}</option>
              <option value="surfaces">{t('panel.step.surfaces')}</option>
            </select>
          </label>
          <label className="field">
            <span>
              {t('panel.cloud')}
              <InfoDot title={t('panel.cloud.info.title')}>
                <p>{t('panel.cloud.info.what')}</p>
                <p>{t.rich('panel.cloud.info.ply')}</p>
                <p>{t.rich('panel.cloud.info.xyz')}</p>
              </InfoDot>
            </span>
            <select
              data-test="cloud-format"
              value={cloudFormat}
              onChange={(e) => setCloudFormat(e.target.value as CloudFormat)}
            >
              <option value="ply">{t('panel.cloud.ply')}</option>
              <option value="xyz">{t('panel.cloud.xyz')}</option>
            </select>
          </label>
          <div className="toolrow">
            <CopyButton
              label={t('panel.copySummary')}
              disabled={elements.every((e) => !e.fit)}
              onCopy={onCopy}
            />
            <button
              data-test="export-step"
              disabled={elements.every((e) => !e.fit) && !anyMeasuredOnSections && !anyBlock}
              onClick={onExportStep}
              title={t('panel.exportStep.title')}
            >
              {t('panel.exportStep')}
            </button>
            <ExportMeshButton
              testId="export-mesh"
              disabled={busy || scanIsCloud}
              onExport={onExportMesh}
              title={scanIsCloud ? CLOUD_REFUSAL : t('panel.exportMesh.title')}
            />
            <button
              data-test="export-cloud"
              disabled={busy}
              onClick={onExportCloud}
              title={t('panel.exportCloud.title')}
            >
              {t('panel.exportCloud')}
            </button>
          </div>
        </>
      )}
    </aside>
  )
}

// Kept out of the main component so the file-slot block reads as one unit.
function ModelSlotBlock({
  fileName,
  detail,
  busy,
  onOpenScan,
}: {
  fileName: string | null
  detail: string
  busy: boolean
  onOpenScan: (file: File) => void
}) {
  const t = useT()
  return (
    <>
      <ModelSlot
        role="Scan"
        name={fileName}
        detail={detail}
        dotColor="#8b9099"
        busy={busy}
        onOpen={onOpenScan}
      />
      {!fileName && <p className="hint">{t('model.dropHint')}</p>}
    </>
  )
}
