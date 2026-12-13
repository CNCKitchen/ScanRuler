// SPDX-License-Identifier: AGPL-3.0-only
// Shell: a closed part hollowed to a wall, or an open surface thickened to
// one, on the side chosen.

import { useShallow } from 'zustand/react/shallow'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import type { ThickenSide } from '../../core/offset'
import { shellModeOf, useMeshTools } from '../../state/meshStore'
import { typedLen } from '../meshFormat'
import { useT } from '../../useT'
import { SurveyWait } from '../SurveyWait'

const SIDES: ThickenSide[] = ['in', 'out', 'both']

export function ShellTool({ ready, busy, onShell }: { ready: boolean; busy: boolean; onShell: (mode: 'hollow' | 'thicken') => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      setShellSide: s.setShellSide,
      setShellThickness: s.setShellThickness,
      setTool: s.setTool,
      shellSide: s.shellSide,
      shellSurvey: s.shellSurvey,
      shellThickness: s.shellThickness,
    })),
  )
  const survey = m.shellSurvey
  const mode = survey ? shellModeOf(survey) : null
  const len = useLength()
  const t = useT()
  const wall = typedLen(m.shellThickness, len.units)
  const twice = typedLen(2 * m.shellThickness, len.units)

  return (
    <div className="group" data-test="shell-tool">
      <div className="sec-head">
        {t('mesh.shell.title')}
        <InfoDot title={t('mesh.shell.info.title')}>
          <p>{t.rich('mesh.shell.info.closed')}</p>
          <p>{t.rich('mesh.shell.info.open')}</p>
          <p>{t.rich('mesh.shell.info.holes')}</p>
        </InfoDot>
      </div>

      <NumberField
        label={t(mode === 'hollow' ? 'mesh.shell.wall' : 'mesh.shell.thickness')}
        testId="shell-thickness"
        value={m.shellThickness}
        step={0.5}
        min={0.001}
        kind="length"
        disabled={busy}
        onCommit={m.setShellThickness}
        hint={t('mesh.shell.thickness.hint', { example: len.fmt(2, 0) })}
      />

      {mode !== null && mode !== 'hollow' && (
        <div className="moderow shell-sides" role="radiogroup" aria-label={t('mesh.shell.side.label')}>
          {SIDES.map((side) => (
            <button
              key={side}
              role="radio"
              aria-checked={m.shellSide === side}
              className={m.shellSide === side ? 'on' : undefined}
              data-test={`shell-side-${side}`}
              disabled={busy}
              onClick={() => m.setShellSide(side)}
              title={t(`mesh.shell.side.${side}.title`)}
            >
              {t(`mesh.shell.side.${side}`)}
            </button>
          ))}
        </div>
      )}

      {ready && survey === null && <SurveyWait looking={t('mesh.shell.looking')} />}
      {survey && mode === 'hollow' && (
        <p className="hint" data-test="shell-closed">
          {t('mesh.shell.closed', { wall, twice })}
          {survey.bad > 0 ? ` ${t('mesh.shell.closed.bad', { n: survey.bad })}` : ''}
        </p>
      )}
      {survey && mode === 'thicken' && (
        <p className="hint" data-test="shell-open">
          {t(`mesh.shell.open.${m.shellSide}`, { n: survey.rims, thickness: wall })}
        </p>
      )}
      {survey && mode === 'holes' && (
        <p className="warnnote" data-test="shell-holes">
          {t('mesh.shell.holes', { n: survey.holes, size: typedLen(survey.holeSize, len.units) })}
        </p>
      )}

      {mode === 'holes' ? (
        <div className="toolrow">
          <button data-test="shell-thicken-anyway" disabled={!ready || busy} onClick={() => onShell('thicken')} title={t('mesh.shell.thickenAnyway.title')}>
            {t('mesh.shell.thickenAnyway')}
          </button>
          <button className="primary" data-test="shell-fill-first" data-confirm={1} disabled={busy} onClick={() => m.setTool('holes')} title={t('mesh.shell.fillFirst.title')}>
            {t('mesh.shell.fillFirst')}
          </button>
        </div>
      ) : (
        <button
          className="primary block"
          data-test="shell-run"
          data-confirm={1}
          disabled={!ready || busy || mode === null}
          onClick={() => mode && onShell(mode === 'hollow' ? 'hollow' : 'thicken')}
        >
          {m.editing ? (
            <>
              <span className="spinner" />
              {t(mode === 'hollow' ? 'mesh.shell.hollowing' : 'mesh.shell.thickening')}
            </>
          ) : mode === 'hollow' ? (
            t('mesh.shell.run.hollow', { wall })
          ) : mode === 'thicken' ? (
            t(`mesh.shell.run.thicken.${m.shellSide}`, { thickness: wall })
          ) : (
            t('mesh.shell.run')
          )}
        </button>
      )}
    </div>
  )
}
