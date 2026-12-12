// SPDX-License-Identifier: AGPL-3.0-only
// Magic extend: the repeat a part is made of found — the direction, the
// pitch, the stretch that repeats — and whole units put in or taken out,
// the ends kept as they are.

import { useShallow } from 'zustand/react/shallow'
import { useStore } from '../../../../src/state/store'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { english } from '../../../../src/i18n'
import { patternAxes, patternCutOf, patternFoundOf } from '../../app/patternSetup'
import { useMeshTools } from '../../state/meshStore'
import { ProgressBar } from '../ProgressBar'

/** "X, Y or Z" — the directions the search names when it finds nothing. */
function orList(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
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
  const statusText = english(useStore((s) => s.statusText))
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
        Magic extend
        <InfoDot title="Magic extend">
          <p>
            A part made of a repeating unit gets units added or taken out: a row of nine pen
            holders becomes eleven or eight, a lid rack of ten fins becomes twelve — without going
            back to CAD. The ends stay as they are.
          </p>
          <p>
            The tool finds the repeat itself: the direction, the pitch, and the stretch of the part
            that repeats. The units are tinted on the part and the cut is outlined. Choose how many
            units to put in under <b>Units</b> — negative takes them out — and the part is shown as it
            will be, the new units tinted stronger. The + and − beside the arrows on the cut do the
            same. Drag an arrow on the cut, or click the part, to move the cut; it snaps to where the
            part is the same a pitch further on, and <b>Reset</b> puts it back where the search placed
            it. Once the units are in, the tool is put down.
          </p>
          <p>
            It looks along X, Y and Z — after a datum alignment, the datum’s — and along the part’s
            own axes where those lie at an angle, for a unit repeated in a straight line, the same in
            every copy. The part must be closed. The edit is made on the edited copy;{' '}
            <b>Ctrl+Z</b> puts it back.
          </p>
        </InfoDot>
      </div>

      {m.patternStatus === 'running' && (
        <ProgressBar testId="pattern-progress" fraction={progress} text={statusText || 'Searching the part…'} />
      )}
      {m.patternStatus === 'failed' && (
        <p className="warnnote" data-test="pattern-failed">
          {m.patternError}{' '}
          <button data-test="pattern-retry" onClick={m.retrySurvey}>
            Retry
          </button>
        </p>
      )}
      {m.patternStatus === 'ready' && !found && (
        <p className="hint" data-test="pattern-none">
          No repeating unit found along {orList(patternAxes().map((a) => a.name))}. Magic extend looks for a unit repeated in a
          straight line, the same in every copy.
        </p>
      )}

      {m.patternStatus === 'ready' && found && cut !== null && length !== null && (
        <>
          <p className="pattern-found" data-test="pattern-found">
            Repeats along <b>{found.name}</b> every <b>{len.fmt(found.pitch, 2)}</b> — about {found.units} units
          </p>
          {others.length > 0 && (
            <div className="pattern-also" data-test="pattern-also">
              {others.map((f) => (
                <button key={f.name} data-test="pattern-also-dir" disabled={busy} onClick={() => m.setPatternAlong(f.name)}>
                  Also repeats along {f.name} ({len.fmt(f.pitch, 2)})
                </button>
              ))}
            </div>
          )}

          <div className="pattern-units" data-test="pattern-units">
            <span>Units</span>
            {m.patternPending && <span className="spinner" />}
            <button data-test="pattern-less" disabled={busy || count <= lowest} title="One unit fewer (−)" onClick={() => step(-1)}>
              −
            </button>
            <output data-test="pattern-count">{signed(count)}</output>
            <button data-test="pattern-more" disabled={busy || count >= highest} title="One unit more (+)" onClick={() => step(1)}>
              +
            </button>
          </div>

          <div className="kv pattern-cut" data-test="pattern-cut">
            <span className="name">Cut at {found.name}</span>
            <b>{len.fmt(cut, 2)}</b>
            <button
              data-test="pattern-cut-reset"
              disabled={busy || m.patternAtAuto}
              title="Put the cut back where the search placed it"
              onClick={m.resetPatternAt}
            >
              Reset
            </button>
          </div>
          <div className="kv" data-test="pattern-reach">
            <span className="name">Part along {found.name}</span>
            <b>
              {len.fmt(length, 2)} → {len.fmt(length + count * found.pitch, 2)}
            </b>
          </div>
          {m.patternError && (
            <p className="warnnote" data-test="pattern-error">
              {m.patternError}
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
                {count > 0 ? 'Extending…' : 'Removing…'}
              </>
            ) : count < 0 ? (
              'Remove'
            ) : (
              'Extend'
            )}
          </button>
          {ready && count === 0 && (
            <p className="hint" data-test="pattern-hint">
              Units are tinted on the part. Drag the arrows on the cut to move it, and use + and − beside them — or here — for units to add or take out.
            </p>
          )}
        </>
      )}
    </div>
  )
}
