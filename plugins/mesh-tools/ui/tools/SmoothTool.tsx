// SPDX-License-Identifier: AGPL-3.0-only
// Smooth: the scan's noise taken out, over the whole part or a marked
// region, its edges kept or let soften.

import { useShallow } from 'zustand/react/shallow'
import { useMark } from '../../../../src/state/markStore'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { MarkTools } from '../../../../src/ui/MarkTools'
import { NumberField } from '../../../../src/ui/NumberField'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

export function SmoothTool({
  ready,
  busy,
  onSmooth,
  onClear,
}: {
  ready: boolean
  busy: boolean
  onSmooth: () => void
  onClear: () => void
}) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      setSmoothEdges: s.setSmoothEdges,
      setSmoothLimit: s.setSmoothLimit,
      setSmoothScope: s.setSmoothScope,
      setSmoothSize: s.setSmoothSize,
      smoothEdges: s.smoothEdges,
      smoothLimit: s.smoothLimit,
      smoothScope: s.smoothScope,
      smoothSize: s.smoothSize,
    })),
  )
  const t = useT()
  const marked = useMark((s) => s.count)
  const regional = m.smoothScope === 'marked'

  return (
    <div className="group" data-test="smooth-tool">
      <div className="sec-head">
        {t('mesh.smooth.title')}
        <InfoDot title={t('mesh.smooth.info.title')}>
          <p>{t.rich('mesh.smooth.info.what')}</p>
          <p>{t.rich('mesh.smooth.info.limit')}</p>
          <p>{t.rich('mesh.smooth.info.edges')}</p>
          <p>{t.rich('mesh.smooth.info.marked')}</p>
        </InfoDot>
      </div>

      <div className="field">
        <span>{t('mesh.smooth.scope')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.smooth.scope.label')}>
          {(['all', 'marked'] as const).map((scope) => (
            <button
              key={scope}
              role="radio"
              aria-checked={m.smoothScope === scope}
              className={m.smoothScope === scope ? 'on' : undefined}
              data-test={`smooth-scope-${scope}`}
              disabled={busy}
              onClick={() => m.setSmoothScope(scope)}
              title={t(`mesh.smooth.scope.${scope}.title`)}
            >
              {t(`mesh.smooth.scope.${scope}`)}
            </button>
          ))}
        </div>
      </div>
      {regional && (
        <MarkTools escapeNote={t('mesh.smooth.escape')} onClear={onClear} />
      )}

      <NumberField
        label={t('mesh.smooth.size')}
        testId="smooth-size"
        value={m.smoothSize}
        step={0.1}
        min={0.001}
        kind="length"
        disabled={busy}
        onCommit={m.setSmoothSize}
        hint={t('mesh.smooth.size.hint')}
      />
      <NumberField
        label={t('mesh.smooth.limit')}
        testId="smooth-limit"
        value={m.smoothLimit}
        step={0.01}
        min={0.0001}
        kind="length"
        disabled={busy}
        onCommit={m.setSmoothLimit}
        hint={t('mesh.smooth.limit.hint')}
      />
      <label className="checkrow">
        <input
          type="checkbox"
          data-test="smooth-edges"
          disabled={busy}
          checked={m.smoothEdges}
          onChange={(e) => m.setSmoothEdges(e.target.checked)}
        />
        <span>{t('mesh.smooth.edges')}</span>
      </label>

      <button
        className="primary block"
        data-test="smooth-scan"
        data-confirm={1}
        disabled={!ready || busy || (regional && marked === 0)}
        onClick={onSmooth}
      >
        {m.editing ? (
          <>
            <span className="spinner" />
            {t('mesh.smooth.running')}
          </>
        ) : regional ? (
          t('mesh.smooth.run.marked')
        ) : (
          t('mesh.smooth.run')
        )}
      </button>
      {regional && marked === 0 && (
        <p className="hint">{t('mesh.smooth.needMark')}</p>
      )}
    </div>
  )
}
