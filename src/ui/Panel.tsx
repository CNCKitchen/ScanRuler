// SPDX-License-Identifier: AGPL-3.0-only
// The left faceplate: everything the operator sets, and every number the tool
// reports. Controls at the top, readouts below, in the order the work happens.

import { useEffect } from 'react'
import { draftHolds, useStore, type SelectMode } from '../state/store'
import { dimHolds } from '../state/historyStore'
import { sectionElementsOf, useFlat } from '../state/flatStore'
import { usePulse } from '../app/useHints'
import { ELEMENT_KINDS, elementKindInfo } from '../core/elements/kinds'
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
import { CombControls } from './CombControls'
import { ExportMeshButton } from './ExportMeshButton'
import type { MeshFormat } from '../core/exportMesh'
import { useUnits } from '../app/useUnits'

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
  onExportSolidWorks,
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
  scaleRefusal: () => string | null
  onApplyScale: (factor: number, references: ScaleReference[]) => void
  onExportStep: () => void
  /** The elements as STEP and a datums macro, zipped, for SolidWorks. */
  onExportSolidWorks: () => void
  /** Save the scan as an STL in the pose it is currently shown in. */
  onExportMesh: (format: MeshFormat) => void
  /** Save the scan as a point cloud, in the chosen format, in the same pose. */
  onExportCloud: () => void
  /** Search the scan for its mirror plane, for the open symmetry-plane draft. */
  onFindSymmetry: () => void
}) {
  const fileName = useStore((s) => s.fileName)
  const busy = useStore((s) => s.busy)
  // Every reading in the lists is written in the units shown.
  const units = useUnits()
  /** What a constructed row says on hover: what it is built from, and that it
   *  follows them (issue 46). */
  const linkedTitle = (el: Element): string | undefined => {
    if (el.source.type !== 'constructed' || !unlinkedSource(el)) return undefined
    const names = el.source.refs.map((id) => basePlaneOf(id)?.name ?? elements.find((e) => e.id === id)?.name ?? '?')
    return `${el.name}: ${describeConstruction(el.source.method, names, el.source.params, units)} — linked, it follows its sources. Open it to unlink.`
  }
  const triangleCount = useStore((s) => s.triangleCount)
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
  const anySectionBlock = sections.some((sec) => isExtruded(sec) && sec.cut?.shadow)
  const anyBlock = stepStyle === 'solids' && anySectionBlock
  const setStepStyle = useStore((s) => s.setStepStyle)
  const solidWorksUpY = useStore((s) => s.solidWorksUpY)
  const setSolidWorksUpY = useStore((s) => s.setSolidWorksUpY)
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
          Model
          <InfoDot title="The scan">
            <p>
              The part as measured — an <b>STL</b>, <b>PLY</b> or <b>OBJ</b> from your scanner. Drop
              it anywhere in the window, or use the button.
            </p>
            <p>
              Units are assumed to be millimetres. Nothing is uploaded: the file is read and the
              whole measurement runs in this browser.
            </p>
          </InfoDot>
        </div>
        <ModelSlotBlock
          fileName={fileName}
          triangleCount={triangleCount}
          busy={busy}
          onOpenScan={onOpenScan}
        />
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
            Create element
            <InfoDot title="Elements">
              <p>
                Every measurement here starts with an element — a plane, a cylinder, a sphere, a
                circle, a point or a line. Dimensions are then measured between them, never between
                raw triangles.
              </p>
              <p>
                An element is either <b>fitted</b> to the scan, by clicking the feature and letting
                the tool find the surface; <b>picked</b> straight off the mesh, for a single point;
                or <b>constructed</b> from elements you already have — an axis through two circles,
                a midpoint between two points, a plane offset from another.
              </p>
              <p>
                Which of those a kind offers appears as <i>Created</i> once you choose it.
              </p>
              <p>
                The kind stays in hand after <b>Create</b>, ready for the next one, as a sketch
                tool does — <b>Cancel</b> or <b>Esc</b> puts it down; on a box with picks in it,
                <b> Esc</b> first empties the box.
              </p>
              <p>
                <b>Section</b> is not an element but a cut: the scan sliced with a plane taken
                across an element&apos;s direction, to be measured on the sheet of the 2D Measure
                workspace.
              </p>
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
                title={!fileName && scanFreeMethods(k.id).length === 0 ? `A ${k.label.toLowerCase()} is fitted to a scan — open one first` : undefined}
                onClick={() => onStartDraft(k.id)}
              >
                <Icon name={KIND_ICON[k.id]} />
                <span>{k.label}</span>
              </button>
            ))}
            <button
              data-test="fit-section"
              disabled={!fileName || busy || dimDraft !== null}
              title="Cut the scan with a plane, to measure the cut in the 2D Measure workspace"
              onClick={onStartSection}
            >
              <Icon name="section" />
              <span>Section</span>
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
              Discarded{' '}
              {discarded.editId !== undefined
                ? `edit of ${elements.find((e) => e.id === discarded.editId)?.name ?? 'element'}`
                : elementKindInfo(discarded.kind).noun}
            </span>
            <b>{discarded.selection.length.toLocaleString('en-US')} points</b>
          </div>
          <p className="hint">
            Its marked surface is kept until the next element is started — bring it back to carry
            on where you were, marking and all.
          </p>
          <div className="toolrow">
            <button data-test="restore-draft" onClick={onRestoreDraft}>
              Restore
            </button>
            <button data-test="forget-draft" onClick={forgetDiscarded}>
              Forget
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
          <span>Elements</span>
          {elements.length > 0 && (
            <>
              <ShowAllButton
                anyVisible={elements.some((e) => e.visible)}
                what="elements"
                testId="elements-show-all"
                onSet={setAllElementsVisible}
              />
              <b>{elements.length}</b>
            </>
          )}
        </div>
        <OriginGroup pick={originPick} planeTitle={(name) => `The ${name} through the origin — offered wherever a construction or a section asks for a plane`} />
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
                    fitting
                  </b>
                ) : el.fit ? (
                  <b>{formatPrimary(el.fit, units)}</b>
                ) : (
                  <b className="warn" title={el.message}>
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
            <span>Sections</span>
            <ShowAllButton
              anyVisible={sections.some((sec) => sec.visible)}
              what="sections"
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
                    <b title={where}>
                      {shadow ? `${shadow.loops} · ${shadow.area}` : `${chains} edge${chains === 1 ? '' : 's'}`}
                      {measured > 0 && ` · ${measured} element${measured === 1 ? '' : 's'}`}
                    </b>
                  ) : sec.message ? (
                    <b className="warn" title={sec.message}>
                      ⚠
                    </b>
                  ) : (
                    <b className="working">
                      <span className="spinner" />
                      {sec.kind === 'shadow' ? 'projecting' : 'cutting'}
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
          <p className="hint">
            Measure a section in the <b>2D Measure</b> workspace. What you fit on its sheet is drawn
            on the cut here and goes into the STEP file with the section.
          </p>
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
              STEP as
              <InfoDot title="What the STEP file contains">
                <p>
                  <b>Solids &amp; faces:</b> each element as geometry CAD can build on — a plane as a
                  bounded planar face with real edges, a cylinder and a sphere as closed solid
                  bodies, each its own named body in the tree. Sketch on them, offset them, cut with
                  them.
                </p>
                <p>
                  <b>Construction surfaces:</b> the same geometry as trimmed analytic surfaces and
                  curves in one set, with no topology — the form metrology packages hand measured
                  datums over in. Unmistakably reference geometry rather than a part, and the safer
                  choice for an importer that chokes on bodies.
                </p>
                <p>
                  Points and lines are points and lines either way. Whatever an element has been
                  extended to is what gets written, and a sphere, cylinder or circle given an
                  assumed Ø when it was created is written at that Ø — everything else as measured.
                </p>
                <p>
                  What was measured on a section's sheet in 2D Measure — its points, lines, circles
                  and arcs — comes too, as curves lying in the cutting plane, in a group named after
                  the section. Cut a section through a bore, fit its circle on the sheet, and CAD
                  gets a circle in space to sketch on.
                </p>
              </InfoDot>
            </span>
            <select
              data-test="step-style"
              value={stepStyle}
              onChange={(e) => setStepStyle(e.target.value as StepStyle)}
            >
              <option value="solids">Solids &amp; faces</option>
              <option value="surfaces">Construction surfaces</option>
            </select>
          </label>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="solidworks-up-y"
              checked={solidWorksUpY}
              onChange={(e) => setSolidWorksUpY(e.target.checked)}
            />
            <span>SolidWorks: Y up</span>
            <InfoDot title="Export for SolidWorks">
              <p>
                One ZIP with two files. The <b>STEP</b> file is the elements as solids and faces,
                as Export STEP writes them. The <b>macro</b> (<code>.swb</code>) makes each element
                reference geometry in the part, under its name: a plane a reference plane, a line
                and the axis of a cylinder, cone, circle or torus a reference axis, a point and the
                centre of a sphere, circle or torus a sketch point — something to sketch on, mate
                to and dimension from, which STEP cannot carry.
              </p>
              <p>
                Open the STEP file in SolidWorks, then run the macro on that part with Tools ›
                Macro › Run. Each datum stands on a small hidden 3D sketch; the macro ends by
                saying what it built and what it did not.
              </p>
              <p>
                <b>Y up</b> turns both files the same way, so the part stands on its base in
                SolidWorks as it does here and its front view is SolidWorks' front view. Off, they
                keep this frame, Z up. Either way the origin is the one the part is aligned to
                here.
              </p>
            </InfoDot>
          </label>
          <label className="field">
            <span>
              Point cloud as
              <InfoDot title="What the point cloud contains">
                <p>
                  Every vertex of the scan with its normal, where the part now stands — any
                  alignment or move you applied comes with it — for the reverse-engineering tools
                  that model over points rather than triangles. Millimetres, like everything here.
                </p>
                <p>
                  <b>PLY:</b> binary and compact, read by Geomagic, CloudCompare, MeshLab, ReCap and
                  most others. Points only, no faces — a reader that wants a cloud gets a cloud.
                </p>
                <p>
                  <b>XYZ text:</b> one point per line, x y z nx ny nz — the universal fallback, the
                  same file ASC readers take. Autodesk ReCap turns either into an RCP for AutoCAD
                  and Inventor.
                </p>
              </InfoDot>
            </span>
            <select
              data-test="cloud-format"
              value={cloudFormat}
              onChange={(e) => setCloudFormat(e.target.value as CloudFormat)}
            >
              <option value="ply">PLY (binary, with normals)</option>
              <option value="xyz">XYZ text (x y z nx ny nz)</option>
            </select>
          </label>
          <div className="toolrow">
            <CopyButton
              label="Copy summary"
              disabled={elements.every((e) => !e.fit)}
              onCopy={onCopy}
            />
            <button
              data-test="export-step"
              disabled={elements.every((e) => !e.fit) && !anyMeasuredOnSections && !anyBlock}
              onClick={onExportStep}
              title="Export the created elements — and what was measured on the sections, and the extruded shadows — as analytic geometry in a STEP file"
            >
              Export STEP
            </button>
            <ExportMeshButton
              testId="export-mesh"
              disabled={busy}
              onExport={onExportMesh}
              title="Save the scan as an STL or a 3MF where it now stands — any alignment or move you applied comes with it"
            />
            <button
              data-test="export-cloud"
              disabled={busy}
              onClick={onExportCloud}
              title="Save the scan as a point cloud where it now stands — every vertex with its normal, any alignment or move you applied included"
            >
              Export cloud
            </button>
            <button
              data-test="export-solidworks"
              disabled={elements.every((e) => !e.fit) && !anyMeasuredOnSections && !anySectionBlock}
              onClick={onExportSolidWorks}
              title="Export the created elements as a STEP file and a SolidWorks macro that makes each a reference plane, axis or point under its name, zipped together"
            >
              Export for SolidWorks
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
  triangleCount,
  busy,
  onOpenScan,
}: {
  fileName: string | null
  triangleCount: number
  busy: boolean
  onOpenScan: (file: File) => void
}) {
  return (
    <>
      <ModelSlot
        role="Scan"
        name={fileName}
        detail={`${triangleCount.toLocaleString('en-US')} triangles`}
        dotColor="#8b9099"
        busy={busy}
        onOpen={onOpenScan}
      />
      {!fileName && <p className="hint">Drop it anywhere in the window.</p>}
    </>
  )
}
