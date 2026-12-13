// SPDX-License-Identifier: AGPL-3.0-only
// The edited copy of the scan: the edits it carries, the copy put to use or
// discarded, and its deviation from the scan it was made from.

import { useStore } from '../../../src/state/store'
import { useUnits } from '../../../src/app/useUnits'
import { InfoDot } from '../../../src/ui/InfoDot'
import { ExportMeshButton } from '../../../src/ui/ExportMeshButton'
import type { MeshFormat } from '../../../src/core/exportMesh'
import { scanEditFigure, scanEditText, useMeshTools } from '../state/meshStore'
import { count } from './meshFormat'
import { useT } from '../useT'

/** The copy of the scan the tools have edited, and what to do with it: the
 *  edits made on it, how large it is, and the buttons that take it into use
 *  or throw it away. */
export function EditedCopy({ busy, onUse, onDiscard, onExport }: { busy: boolean; onUse: () => void; onDiscard: () => void; onExport: (format: MeshFormat) => void }) {
  const pending = useMeshTools((s) => s.pending)
  const triangles = useMeshTools((s) => s.copyTriangles)
  const scanTriangles = useStore((s) => s.triangleCount)
  const units = useUnits()
  const t = useT()
  if (triangles === null) return null

  return (
    <div className="group" data-test="edited-copy">
      <div className="sec-head">
        {t('mesh.copy.title')}
        <InfoDot title={t('mesh.copy.info.title')}>
          <p>{t('mesh.copy.info.what')}</p>
          <p>{t.rich('mesh.copy.info.use')}</p>
          <p>{t.rich('mesh.copy.info.deviation')}</p>
        </InfoDot>
      </div>
      <div className="kv" data-test="edited-triangles">
        <span className="name">{t('mesh.copy.triangles')}</span>
        <b>
          {count(triangles)}
          <span className="dim">{t('mesh.copy.triangles.scan', { n: scanTriangles })}</span>
        </b>
      </div>
      {pending.map((e, i) => (
        <div key={i} className="kv" data-test="pending-edit">
          <span className="name">{t.words(scanEditText(e, units))}</span>
          <b>{scanEditFigure(e, units)}</b>
        </div>
      ))}
      <p className="hint">{t.rich('mesh.copy.hint')}</p>
      <div className="toolrow">
        <button data-test="discard-edited" disabled={busy} onClick={onDiscard} title={t('mesh.copy.discard.title')}>
          {t('mesh.copy.discard')}
        </button>
        <ExportMeshButton
          testId="export-edited"
          disabled={busy}
          onExport={onExport}
          title={t('mesh.copy.export.title')}
        />
        <button
          className="primary"
          data-test="use-edited"
          disabled={busy}
          onClick={onUse}
          title={t('mesh.copy.use.title')}
        >
          {t('mesh.copy.use')}
        </button>
      </div>
    </div>
  )
}
