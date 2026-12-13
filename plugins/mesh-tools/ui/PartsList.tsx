// SPDX-License-Identifier: AGPL-3.0-only
// The parts of the scan as a list: each piece with its size and an eye, the
// small ones that a removal would take marked.

import { offeredSolids, useSolids } from '../../../src/app/solids'
import { useLength } from '../../../src/app/useUnits'
import { useStore } from '../../../src/state/store'
import { Icon } from '../../../src/ui/icons'
import { ExportMeshButton } from '../../../src/ui/ExportMeshButton'
import type { MeshFormat } from '../../../src/core/exportMesh'
import { TRIM_MARK_COLOR, useMeshTools } from '../state/meshStore'
import { typedLen } from './meshFormat'
import { useT } from '../useT'

/**
 * What is in the viewport with no tool in hand, as CAD's browser lists it:
 * the scan — or the edited copy shown in its place — what the tools made
 * beside it, the reduced mesh and the piece Trim to scan cut, and the bodies
 * other workspaces lend. Each is shown or hidden by its eye; a tool in hand
 * shows what it works on instead, and putting it away brings back what the
 * list shows.
 */
export function PartsList({ busy, onExportReduced, onExportTrimmed }: { busy: boolean; onExportReduced: (format: MeshFormat) => void; onExportTrimmed: (format: MeshFormat) => void }) {
  const scanName = useStore((s) => s.fileName)
  const scanTriangles = useStore((s) => s.triangleCount)
  const copyTriangles = useMeshTools((s) => s.copyTriangles)
  const report = useMeshTools((s) => s.report)
  const made = useMeshTools((s) => s.trimMade)
  const shownScan = useMeshTools((s) => s.shownScan)
  const shownReduced = useMeshTools((s) => s.shownReduced)
  const shownPiece = useMeshTools((s) => s.shownPiece)
  const shownBodies = useMeshTools((s) => s.shownBodies)
  const setPartShown = useMeshTools((s) => s.setPartShown)
  const toggleBodyShown = useMeshTools((s) => s.toggleBodyShown)
  const bodies = offeredSolids(useSolids((s) => s.bySource))
  const len = useLength()
  const t = useT()
  if (!scanName) return null
  return (
    <div className="group" data-test="mesh-parts">
      <div className="g-label">
        <span>{t('mesh.parts.title')}</span>
        <b>{1 + (report ? 1 : 0) + (made ? 1 : 0) + bodies.length}</b>
      </div>
      <PartRow
        part="scan"
        name={scanName}
        dot="#8b9099"
        reading={t(copyTriangles !== null ? 'mesh.panel.model.triangles.edited' : 'mesh.panel.model.triangles', { n: copyTriangles ?? scanTriangles })}
        title={t(copyTriangles !== null ? 'mesh.parts.scan.title.copy' : 'mesh.parts.scan.title')}
        shown={shownScan}
        eye={t(shownScan ? 'mesh.parts.hide.scan' : 'mesh.parts.show.scan')}
        onToggle={() => setPartShown('scan', !shownScan)}
      />
      {report && (
        <PartRow
          part="reduced"
          name={t('mesh.parts.reduced')}
          dot="#7f8ba0"
          reading={t('mesh.panel.model.triangles', { n: report.triangles })}
          title={t('mesh.parts.reduced.title')}
          shown={shownReduced}
          eye={t(shownReduced ? 'mesh.parts.hide.reduced' : 'mesh.parts.show.reduced')}
          onToggle={() => setPartShown('reduced', !shownReduced)}
        />
      )}
      {made && (
        <PartRow
          part="piece"
          name={t('mesh.parts.piece', { name: made.name })}
          dot={TRIM_MARK_COLOR}
          reading={len.vol(made.report.volume, 1)}
          title={
            made.report.offset > 0
              ? t('mesh.parts.piece.title.off', { name: made.name, offset: typedLen(made.report.offset, len.units) })
              : t('mesh.parts.piece.title.on', { name: made.name })
          }
          shown={shownPiece}
          eye={t(shownPiece ? 'mesh.parts.hide.piece' : 'mesh.parts.show.piece')}
          onToggle={() => setPartShown('piece', !shownPiece)}
        />
      )}
      {bodies.map((b) => {
        const shown = shownBodies.includes(b.key)
        return (
          <PartRow
            key={b.key}
            part="body"
            name={b.name}
            dot="#8b95a3"
            reading={b.source}
            title={t('mesh.parts.body.title', { name: b.name, source: b.source })}
            shown={shown}
            eye={t(shown ? 'mesh.parts.hide.body' : 'mesh.parts.show.body', { name: b.name })}
            onToggle={() => toggleBodyShown(b.key)}
          />
        )
      })}
      <p className="hint">{t('mesh.parts.hint')}</p>
      {(report || made) && (
        <div className="toolrow">
          {report && (
            <ExportMeshButton
              label={t('mesh.parts.export.reduced')}
              testId="parts-export-reduced"
              disabled={busy}
              onExport={onExportReduced}
              title={t('mesh.parts.export.reduced.title')}
            />
          )}
          {made && (
            <ExportMeshButton
              label={t('mesh.parts.export.piece')}
              testId="parts-export-trimmed"
              disabled={busy}
              onExport={onExportTrimmed}
              title={t('mesh.parts.export.piece.title')}
            />
          )}
        </div>
      )}
    </div>
  )
}

/** A row of the parts list — a dot of the colour it is drawn in, its name, a
 *  figure, and its eye — as a body's row in Reverse engineer is. */
function PartRow({
  part,
  name,
  dot,
  reading,
  title,
  shown,
  eye,
  onToggle,
}: {
  part: string
  name: string
  dot: string
  reading: string
  title: string
  shown: boolean
  /** The eye's tooltip: what a click on it shows or hides. */
  eye: string
  onToggle: () => void
}) {
  return (
    <div className={'kv' + (shown ? '' : ' ghost')} data-test={`part-${part}`} title={title}>
      <span className="dot" style={{ background: dot }} />
      <span className="name">{name}</span>
      <b>{reading}</b>
      <button className={'x eye' + (shown ? '' : ' off')} data-test={`part-${part}-visible`} title={eye} onClick={onToggle}>
        <Icon name={shown ? 'eye' : 'eyeOff'} size={14} />
      </button>
    </div>
  )
}
