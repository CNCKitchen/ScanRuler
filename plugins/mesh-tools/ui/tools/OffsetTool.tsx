// SPDX-License-Identifier: AGPL-3.0-only
// Offset: the surface moved along its normals, the whole part or a marked
// region, by a distance either way.

import { useShallow } from 'zustand/react/shallow'
import { useLength } from '../../../../src/app/useUnits'
import { useMark } from '../../../../src/state/markStore'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { MarkTools } from '../../../../src/ui/MarkTools'
import { NumberField } from '../../../../src/ui/NumberField'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'
import { typedLen } from '../meshFormat'

export function OffsetTool({
  ready,
  busy,
  onOffset,
  onClear,
}: {
  ready: boolean
  busy: boolean
  onOffset: () => void
  onClear: () => void
}) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      offsetDirection: s.offsetDirection,
      offsetDistance: s.offsetDistance,
      offsetScope: s.offsetScope,
      setOffsetDirection: s.setOffsetDirection,
      setOffsetDistance: s.setOffsetDistance,
      setOffsetScope: s.setOffsetScope,
    })),
  )
  const t = useT()
  const marked = useMark((s) => s.count)
  const regional = m.offsetScope === 'marked'
  const expand = m.offsetDirection === 'expand'
  const len = useLength()
  // The example in the info, in round figures of the unit shown.
  const ex = len.units === 'in' ? { ball: 1, by: 0.02, across: 1.04, bore: 0.04 } : { ball: 20, by: 0.5, across: 21, bore: 1 }

  return (
    <div className="group" data-test="offset-tool">
      <div className="sec-head">
        {t('mesh.offset.title')}
        <InfoDot title={t('mesh.offset.info.title')}>
          <p>{t.rich('mesh.offset.info.what', { ...ex, unit: len.word() })}</p>
          <p>{t('mesh.offset.info.even')}</p>
          <p>{t.rich('mesh.offset.info.marked')}</p>
        </InfoDot>
      </div>

      <div className="field">
        <span>{t('mesh.offset.scope')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.offset.scope.label')}>
          {(['all', 'marked'] as const).map((scope) => (
            <button
              key={scope}
              role="radio"
              aria-checked={m.offsetScope === scope}
              className={m.offsetScope === scope ? 'on' : undefined}
              data-test={`offset-scope-${scope}`}
              disabled={busy}
              onClick={() => m.setOffsetScope(scope)}
              title={t(`mesh.offset.scope.${scope}.title`)}
            >
              {t(`mesh.offset.scope.${scope}`)}
            </button>
          ))}
        </div>
      </div>
      {regional && <MarkTools escapeNote={t('mesh.offset.escape')} onClear={onClear} />}

      <div className="field">
        <span>{t('mesh.offset.direction')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.offset.direction.label')}>
          {(['expand', 'shrink'] as const).map((direction) => (
            <button
              key={direction}
              role="radio"
              aria-checked={m.offsetDirection === direction}
              className={m.offsetDirection === direction ? 'on' : undefined}
              data-test={`offset-${direction}`}
              disabled={busy}
              onClick={() => m.setOffsetDirection(direction)}
              title={t(`mesh.offset.${direction}.title`)}
            >
              {t(`mesh.offset.${direction}`)}
            </button>
          ))}
        </div>
      </div>

      <NumberField
        label={t('mesh.offset.distance')}
        testId="offset-distance"
        value={m.offsetDistance}
        step={0.01}
        min={0.0001}
        kind="length"
        disabled={busy}
        onCommit={m.setOffsetDistance}
        hint={t('mesh.offset.distance.hint')}
      />

      <button
        className="primary block"
        data-test="offset-run"
        data-confirm={1}
        disabled={!ready || busy || (regional && marked === 0)}
        onClick={onOffset}
      >
        {m.editing ? (
          <>
            <span className="spinner" />
            {t(expand ? 'mesh.offset.expanding' : 'mesh.offset.shrinking')}
          </>
        ) : (
          t(`mesh.offset.run.${expand ? 'expand' : 'shrink'}${regional ? '.marked' : ''}`, { distance: typedLen(m.offsetDistance, len.units) })
        )}
      </button>
      {regional && marked === 0 && (
        <p className="hint">{t('mesh.offset.needMark')}</p>
      )}
    </div>
  )
}
