// SPDX-License-Identifier: AGPL-3.0-only
// Wrap: one closed skin round the part, everything inside it dropped and
// every opening narrower than the gap bridged — a preview until it is
// applied.

import { useShallow } from 'zustand/react/shallow'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { useLength } from '../../../../src/app/useUnits'
import type { WrapEdges } from '../../core/wrap'
import { useMeshTools, wrapStale } from '../../state/meshStore'
import { typedLen } from '../meshFormat'
import { useT } from '../../useT'

const EDGES: WrapEdges[] = ['sharp', 'smooth']

export function WrapTool({
  ready,
  busy,
  onWrap,
  onCancel,
  onApply,
  onDiscard,
}: {
  ready: boolean
  busy: boolean
  onWrap: () => void
  onCancel: () => void
  onApply: () => void
  onDiscard: () => void
}) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it.
  const m = useMeshTools(
    useShallow((s) => ({
      setWrapEdges: s.setWrapEdges,
      setWrapGap: s.setWrapGap,
      setWrapGrow: s.setWrapGrow,
      wrapEdges: s.wrapEdges,
      wrapGap: s.wrapGap,
      wrapGrow: s.wrapGrow,
      wrapMade: s.wrapMade,
      wrapMessage: s.wrapMessage,
      wrapOpen: s.wrapOpen,
      wrapStage: s.wrapStage,
      wrapStatus: s.wrapStatus,
    })),
  )
  const t = useT()
  const count = (n: number) => t('number.count', { n })
  const stale = useMeshTools(wrapStale)
  const len = useLength()
  const made = m.wrapMade
  const r = made?.report
  const running = m.wrapStatus === 'running'
  const seconds = r ? r.stages.reduce((sum, s) => sum + s.ms, 0) / 1000 : 0

  return (
    <>
      <div className="group" data-test="wrap-tool">
        <div className="sec-head">
          {t('mesh.wrap.title')}
          <InfoDot title={t('mesh.wrap.info.title')}>
            <p>{t('mesh.wrap.info.what')}</p>
            <p>{t.rich('mesh.wrap.info.ball')}</p>
            <p>{t.rich('mesh.wrap.info.grow')}</p>
            <p>{t.rich('mesh.wrap.info.preview')}</p>
          </InfoDot>
        </div>

        <NumberField
          label={t('mesh.wrap.gap')}
          testId="wrap-gap"
          value={m.wrapGap}
          step={0.1}
          min={0.001}
          kind="length"
          disabled={busy}
          onCommit={m.setWrapGap}
          hint={
            <>
              <p>{t('mesh.wrap.gap.hint.what')}</p>
              <p>{t('mesh.wrap.gap.hint.cost')}</p>
            </>
          }
        />

        <NumberField
          label={t('mesh.wrap.grow')}
          testId="wrap-grow"
          value={m.wrapGrow}
          step={0.1}
          min={0}
          kind="length"
          disabled={busy}
          onCommit={m.setWrapGrow}
          hint={t('mesh.wrap.grow.hint')}
        />
        {m.wrapOpen !== null && m.wrapOpen > 0 && m.wrapGrow === 0 && (
          <p className="hint" data-test="wrap-open">
            {t('mesh.wrap.open', { n: m.wrapOpen })}
          </p>
        )}

        <div className="moderow" role="radiogroup" aria-label={t('mesh.wrap.edges.label')}>
          {EDGES.map((edges) => (
            <button
              key={edges}
              role="radio"
              aria-checked={m.wrapEdges === edges}
              className={m.wrapEdges === edges ? 'on' : undefined}
              data-test={`wrap-edges-${edges}`}
              disabled={busy}
              onClick={() => m.setWrapEdges(edges)}
              title={t(`mesh.wrap.edges.${edges}.title`)}
            >
              {t(`mesh.wrap.edges.${edges}`)}
            </button>
          ))}
        </div>

        {running ? (
          <div className="toolrow">
            <button className="primary" disabled data-test="wrap-run">
              <span className="spinner" />
              {t('mesh.wrap.running')}
            </button>
            <button data-test="wrap-cancel" onClick={onCancel} title={t('mesh.wrap.cancel.title')}>
              {t('common.cancel')}
            </button>
          </div>
        ) : (
          <button className="primary block" data-test="wrap-run" data-confirm={made && !stale ? undefined : 1} disabled={!ready || busy} onClick={onWrap}>
            {t(made ? 'mesh.wrap.run.again' : 'mesh.wrap.run')}
          </button>
        )}
        {running && m.wrapStage && (
          <p className="hint" data-test="wrap-stage">
            {t.words(m.wrapStage)}
          </p>
        )}
        {m.wrapMessage && <p className="alarmtext">{t.words(m.wrapMessage)}</p>}
      </div>

      {r && made && (
        <div className="group" data-test="wrap-result">
          <div className="dro hero">
            <div className="dro-label">
              <span>{t('mesh.wrap.result')}</span>
              <span>{t('mesh.wrap.result.shells', { n: r.shells })}</span>
            </div>
            <div className="dro-window" data-test="wrap-triangles">
              <b>{count(r.triangles)}</b>
              <span>{t('mesh.wrap.result.triangles')}</span>
            </div>
            <div className="dro-note">
              {r.settings.grow > 0
                ? t('mesh.wrap.result.from.grown', { from: count(r.inputTriangles), gap: typedLen(r.settings.gap, len.units), grow: typedLen(r.settings.grow, len.units) })
                : t('mesh.wrap.result.from', { from: count(r.inputTriangles), gap: typedLen(r.settings.gap, len.units) })}
            </div>
          </div>

          <div className="kv" data-test="wrap-dropped">
            <span className="name">{t('mesh.wrap.dropped')}</span>
            <b>{count(r.dropped)}</b>
          </div>
          {r.settings.edges === 'sharp' && r.settings.grow === 0 && (
            <div className="kv" data-test="wrap-sharp">
              <span className="name">{t('mesh.wrap.sharp')}</span>
              <b>
                {t('mesh.wrap.sharp.points', { n: r.sharpEdges })}
                {r.sharpCorners > 0 ? ` · ${t('mesh.wrap.sharp.corners', { n: r.sharpCorners })}` : ''}
              </b>
            </div>
          )}
          <div className="kv" data-test="wrap-bridged">
            <span className="name">{t('mesh.wrap.bridged')}</span>
            <b>{len.area(r.bridgedArea, 1)}</b>
          </div>
          <div className="kv">
            <span className="name">{t('mesh.wrap.volume')}</span>
            <b>
              {made.volumeBefore !== null ? `${len.vol(made.volumeBefore, 1)} → ` : ''}
              {len.vol(r.volume, 1)}
            </b>
          </div>
          <div className="kv">
            <span className="name">
              {t('mesh.wrap.grid')}
              <InfoDot title={t('mesh.wrap.grid.info.title')}>
                <p>{t('mesh.wrap.grid.info.what')}</p>
                <p>
                  {r.stages.map((s) => t('mesh.wrap.grid.info.stage', { stage: s.name, seconds: (s.ms / 1000).toFixed(2) })).join(' · ')}
                </p>
              </InfoDot>
            </span>
            <b>
              {len.fmt(r.cell, 3)} · {seconds.toFixed(1)} s
            </b>
          </div>
          {r.warning && (
            <p className="warnnote" data-test="wrap-warning">
              ⚠ {t.words(r.warning)}
            </p>
          )}
          {r.coarsened && r.fullGap !== null && (
            <p className="warnnote" data-test="wrap-coarsened">
              {t('mesh.wrap.coarsened', { gap: typedLen(r.settings.gap, len.units), fullGap: typedLen(r.fullGap, len.units) })}
            </p>
          )}
          {stale && (
            <p className="hint" data-test="wrap-stale">
              {t('mesh.wrap.stale')}
            </p>
          )}

          <div className="divider" />
          <p className="hint" data-test="wrap-preview">
            {t('mesh.wrap.preview')}
          </p>
          <div className="toolrow">
            <button data-test="wrap-discard" disabled={busy} onClick={onDiscard} title={t('mesh.wrap.discard.title')}>
              {t('mesh.wrap.discard')}
            </button>
            <button
              className="primary"
              data-test="wrap-apply"
              disabled={busy}
              onClick={onApply}
              title={t('mesh.wrap.apply.title')}
            >
              {t('common.apply')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
