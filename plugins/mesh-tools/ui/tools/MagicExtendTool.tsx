// SPDX-License-Identifier: AGPL-3.0-only
// Magic extend: the repeat a part is made of found — the direction, the
// pitch, the stretch that repeats — and whole units put in or taken out,
// the ends kept as they are.

import { useShallow } from 'zustand/react/shallow'
import { useStore } from '../../../../src/state/store'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import type { Words } from '../../../../src/i18n'
import { patternAxes, patternCutOf, patternFoundOf } from '../../app/patternSetup'
import { patternAxisWords } from '../../core/pattern'
import { useMeshTools } from '../../state/meshStore'
import { msg } from '../../words'
import { useT } from '../../useT'
import { ProgressBar } from '../ProgressBar'

/** "X, Y or Z" — the directions the search names when it finds nothing. */
function orList(names: readonly string[]): Words {
  return names.length <= 1 ? (names[0] ?? '') : msg('mesh.extend.or', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] })
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

export function MagicExtendTool({ ready, busy, onExtend }: { ready: boolean; busy: boolean; onExtend: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      patternSurvey: s.patternSurvey,
      patternStatus: s.patternStatus,
      patternAlong: s.patternAlong,
      patternAt: s.patternAt,
      patternAtAuto: s.patternAtAuto,
      patternCount: s.patternCount,
      patternPreview: s.patternPreview,
      patternError: s.patternError,
      patternPending: s.patternPending,
      setPatternAlong: s.setPatternAlong,
      setPatternCount: s.setPatternCount,
      resetPatternAt: s.resetPatternAt,
      retrySurvey: s.retrySurvey,
    })),
  )
  const progress = useStore((s) => s.progress)
  const t = useT()
  const statusText = t.words(useStore((s) => s.statusText))
  const len = useLength()
  const found = patternFoundOf(m)
  const others = (m.patternSurvey?.found ?? []).filter((f) => f !== found)
  const count = m.patternCount
  const cut = found ? patternCutOf(m, found) : null
  const length = found ? found.extent.max - found.extent.min : null
  const lowest = found ? -found.maxRemove : 0
  const highest = found ? found.maxAdd : 0
  const step = (by: number) => m.setPatternCount(Math.min(highest, Math.max(lowest, count + by)))

  return (
    <div className="group" data-test="pattern-tool">
      <div className="sec-head">
        {t('mesh.extend.name')}
        <InfoDot title={t('mesh.extend.name')}>
          <p>{t('mesh.extend.info.what')}</p>
          <p>{t.rich('mesh.extend.info.how')}</p>
          <p>{t.rich('mesh.extend.info.where')}</p>
        </InfoDot>
      </div>

      {m.patternStatus === 'running' && (
        <ProgressBar testId="pattern-progress" fraction={progress} text={statusText || t('mesh.extend.searching')} />
      )}
      {m.patternStatus === 'failed' && (
        <p className="warnnote" data-test="pattern-failed">
          {m.patternError === null ? null : t.words(m.patternError)}{' '}
          <button data-test="pattern-retry" onClick={m.retrySurvey}>
            {t('mesh.extend.retry')}
          </button>
        </p>
      )}
      {m.patternStatus === 'ready' && !found && (
        <p className="hint" data-test="pattern-none">
          {t('mesh.extend.none', { axes: orList(patternAxes().map((a) => a.name)) })}
        </p>
      )}

      {m.patternStatus === 'ready' && found && cut !== null && length !== null && (
        <>
          <p className="pattern-found" data-test="pattern-found">
            {t.rich('mesh.extend.found', { axis: patternAxisWords(found.name), pitch: len.fmt(found.pitch, 2), units: found.units })}
          </p>
          {others.length > 0 && (
            <div className="pattern-also" data-test="pattern-also">
              {others.map((f) => (
                <button key={f.name} data-test="pattern-also-dir" disabled={busy} onClick={() => m.setPatternAlong(f.name)}>
                  {t('mesh.extend.also', { axis: patternAxisWords(f.name), pitch: len.fmt(f.pitch, 2) })}
                </button>
              ))}
            </div>
          )}

          <div className="pattern-units" data-test="pattern-units">
            <span>{t('mesh.extend.units')}</span>
            {m.patternPending && <span className="spinner" />}
            <button data-test="pattern-less" disabled={busy || count <= lowest} title={t('mesh.extend.less.title')} onClick={() => step(-1)}>
              −
            </button>
            <output data-test="pattern-count">{signed(count)}</output>
            <button data-test="pattern-more" disabled={busy || count >= highest} title={t('mesh.extend.more.title')} onClick={() => step(1)}>
              +
            </button>
          </div>

          <div className="kv pattern-cut" data-test="pattern-cut">
            <span className="name">{t('mesh.extend.cut', { axis: patternAxisWords(found.name) })}</span>
            <b>{len.fmt(cut, 2)}</b>
            <button
              data-test="pattern-cut-reset"
              disabled={busy || m.patternAtAuto}
              title={t('mesh.extend.cut.reset.title')}
              onClick={m.resetPatternAt}
            >
              {t('common.reset')}
            </button>
          </div>
          <div className="kv" data-test="pattern-reach">
            <span className="name">{t('mesh.extend.reach', { axis: patternAxisWords(found.name) })}</span>
            <b>
              {len.fmt(length, 2)} → {len.fmt(length + count * found.pitch, 2)}
            </b>
          </div>
          {m.patternError && (
            <p className="warnnote" data-test="pattern-error">
              {t.words(m.patternError)}
            </p>
          )}

          <button
            className="primary block"
            data-test="pattern-extend"
            data-confirm={1}
            disabled={!ready || busy || count === 0 || m.patternError !== null}
            onClick={onExtend}
          >
            {m.editing ? (
              <>
                <span className="spinner" />
                {count > 0 ? t('mesh.extend.extending') : t('mesh.extend.removing')}
              </>
            ) : count < 0 ? (
              t('mesh.extend.remove')
            ) : (
              t('mesh.extend.run')
            )}
          </button>
          {ready && count === 0 && (
            <p className="hint" data-test="pattern-hint">
              {t('mesh.extend.hint')}
            </p>
          )}
        </>
      )}
    </div>
  )
}
