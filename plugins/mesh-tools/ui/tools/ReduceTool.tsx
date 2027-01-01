// SPDX-License-Identifier: AGPL-3.0-only
// Reduce mesh: a light copy of the scan to model over in CAD, held within a
// tolerance, its sharp edges kept — a preview until it is applied.

import { useShallow } from 'zustand/react/shallow'
import { usePulse } from '../../../../src/app/useHints'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { useLength } from '../../../../src/app/useUnits'
import { ExportMeshButton } from '../../../../src/ui/ExportMeshButton'
import type { MeshFormat } from '../../../../src/core/exportMesh'
import { reductionStale, useMeshTools } from '../../state/meshStore'
import { SHARE, typedLen } from '../meshFormat'
import { useT } from '../../useT'

export function ReduceTool({
  ready,
  busy,
  onReduce,
  onApply,
  onDiscard,
  onExport,
}: {
  ready: boolean
  busy: boolean
  onReduce: () => void
  onApply: () => void
  onDiscard: () => void
  onExport: (format: MeshFormat) => void
}) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      maxTriangles: s.maxTriangles,
      message: s.message,
      report: s.report,
      setMaxTriangles: s.setMaxTriangles,
      setTolerance: s.setTolerance,
      status: s.status,
      tolerance: s.tolerance,
    })),
  )
  const t = useT()
  const count = (n: number) => t('number.count', { n })
  const stale = useMeshTools(reductionStale)
  const pulse = usePulse('reduce-mesh')
  const r = m.report
  const len = useLength()
  const mm = (v: number) => len.fmt(v, 3)
  const tol = r ? typedLen(r.settings.tolerance, len.units) : ''

  return (
    <>
      <div className="group">
        <div className="sec-head">
          {t('mesh.reduce.title')}
          <InfoDot title={t('mesh.reduce.info.title')}>
            <p>{t('mesh.reduce.info.what')}</p>
            <p>{t.rich('mesh.reduce.info.preview')}</p>
            <p>{t.rich('mesh.reduce.info.tolerance', { share: SHARE })}</p>
          </InfoDot>
        </div>

        <NumberField
          label={t('mesh.reduce.tolerance')}
          testId="reduce-tolerance"
          value={m.tolerance}
          step={0.01}
          min={0.0001}
          kind="length"
          disabled={busy}
          onCommit={m.setTolerance}
          hint={
            <>
              <p>{t('mesh.reduce.tolerance.hint.what')}</p>
              <p>{t('mesh.reduce.tolerance.hint.scatter')}</p>
            </>
          }
        />

        <NumberField
          label={t('mesh.reduce.limit')}
          testId="reduce-max-triangles"
          value={m.maxTriangles}
          step={1000}
          min={4}
          unit="△"
          disabled={busy}
          onCommit={m.setMaxTriangles}
          hint={
            <>
              <p>{t.rich('mesh.reduce.limit.hint.cad')}</p>
              <p>{t('mesh.reduce.limit.hint.first')}</p>
            </>
          }
        />

        <button
          className={pulse ? 'primary block pulse' : 'primary block'}
          data-test="reduce-mesh"
          data-confirm={r && !stale ? undefined : 1}
          disabled={!ready || busy}
          onClick={onReduce}
        >
          {m.status === 'running' ? (
            <>
              <span className="spinner" />
              {t('mesh.reduce.running')}
            </>
          ) : r ? (
            t('mesh.reduce.run.again')
          ) : (
            t('mesh.reduce.run')
          )}
        </button>
        <p className="hint">{t('mesh.reduce.both')}</p>
        {m.message && <p className="alarmtext">{t.words(m.message)}</p>}
      </div>

      {r && (
        <div className="group" data-test="reduce-result">
          <div className="dro hero">
            <div className="dro-label">
              <span>{t('mesh.reduce.result')}</span>
              <span>{r.held ? t('mesh.reduce.result.within', { tolerance: tol }) : t('mesh.reduce.result.past')}</span>
            </div>
            <div className="dro-window" data-test="reduce-triangles">
              <b>{count(r.triangles)}</b>
              <span>{t('mesh.reduce.result.triangles')}</span>
            </div>
            <div className="dro-note">
              {t('mesh.reduce.result.from', {
                from: count(r.inputTriangles),
                percent: ((r.triangles / r.inputTriangles) * 100).toFixed(r.triangles / r.inputTriangles < 0.01 ? 2 : 1),
                vertices: count(r.vertices),
              })}
            </div>
          </div>

          <div className="kv" data-test="reduce-within">
            <span className="name">{t('mesh.reduce.within', { tolerance: tol })}</span>
            <b>{((r.within / r.measured) * 100).toFixed(2)} %</b>
          </div>
          <div className="kv" data-test="reduce-p999">
            <span className="name">{t('mesh.reduce.p999', { share: SHARE })}</span>
            <b>{mm(r.p999)}</b>
          </div>
          <div className="kv">
            <span className="name">{t('mesh.reduce.max')}</span>
            <b>{mm(r.max)}</b>
          </div>
          <div className="kv">
            <span className="name">
              {t('mesh.reduce.back', { share: SHARE })}
              <InfoDot title={t('mesh.reduce.back.info.title')}>
                <p>{t('mesh.reduce.back.info.what')}</p>
                <p>{t('mesh.reduce.back.info.furthest', { distance: mm(r.backMax) })}</p>
              </InfoDot>
            </span>
            <b>{mm(r.backP999)}</b>
          </div>
          <div className="kv">
            <span className="name">{t('mesh.reduce.rms')}</span>
            <b>{mm(r.rms)}</b>
          </div>

          {r.capped && !r.held && (
            <p className="warnnote" data-test="reduce-capped">
              {t('mesh.reduce.capped.past', { triangles: count(r.settings.maxTriangles), tolerance: tol, share: SHARE, distance: mm(r.p999) })}
            </p>
          )}
          {r.capped && r.held && (
            <p className="hint" data-test="reduce-capped">
              {t('mesh.reduce.capped.held', { triangles: count(r.settings.maxTriangles), tolerance: tol })}
            </p>
          )}
          {!r.capped && !r.held && (
            <p className="warnnote" data-test="reduce-not-held">
              {t('mesh.reduce.notHeld', { tolerance: tol, share: SHARE, distance: mm(r.p999) })}
            </p>
          )}
          {stale && (
            <p className="hint" data-test="reduce-stale">
              {t('mesh.reduce.stale')}
            </p>
          )}

          <div className="divider" />
          <p className="hint" data-test="reduce-preview">
            {t('mesh.reduce.preview')}
          </p>
          <div className="toolrow">
            <button data-test="reduce-discard" disabled={busy} onClick={onDiscard} title={t('mesh.reduce.discard.title')}>
              {t('mesh.reduce.discard')}
            </button>
            <ExportMeshButton
              testId="export-reduced-mesh"
              disabled={busy}
              onExport={onExport}
              title={t('mesh.reduce.export.title')}
            />
            <button
              className="primary"
              data-test="reduce-apply"
              disabled={busy}
              onClick={onApply}
              title={t('mesh.reduce.apply.title')}
            >
              {t('common.apply')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
