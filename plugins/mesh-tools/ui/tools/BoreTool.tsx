// SPDX-License-Identifier: AGPL-3.0-only
// Hole size: the round holes and bosses of the mesh found and tinted on the
// part; one clicked there shows its diameter, and is made the diameter
// typed — its wall moved (core/bores), or material cut away or added
// (core/boreBoolean).

import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { chosenBore, useMeshTools } from '../../state/meshStore'
import { SurveyWait } from '../SurveyWait'
import { useT } from '../../useT'

export function BoreTool({ ready, busy, onResize }: { ready: boolean; busy: boolean; onResize: () => void }) {
  const bores = useMeshTools((s) => s.boreSurvey)
  const chosen = useMeshTools(chosenBore)
  const mode = useMeshTools((s) => s.boreMode)
  const setMode = useMeshTools((s) => s.setBoreMode)
  const typed = useMeshTools((s) => s.boreDiameter)
  const setDiameter = useMeshTools((s) => s.setBoreDiameter)
  const editing = useMeshTools((s) => s.editing)
  const len = useLength()
  const t = useT()
  const bore = bores && chosen >= 0 ? bores[chosen] : null
  const now = bore ? 2 * bore.radius : null
  // The size it has, to two places in the units shown: what the field
  // starts at, any figure typed into it taken as typed.
  const wanted = typed ?? (now === null ? null : len.fromDisplay(Math.round(len.toDisplay(now) * 100) / 100))

  return (
    <div className="group" data-test="bore-tool">
      <div className="sec-head">
        {t('mesh.bore.name')}
        <InfoDot title={t('mesh.bore.info.title')}>
          <p>{t('mesh.bore.info.what')}</p>
          <p>{t('mesh.bore.info.how')}</p>
          <p>{t('mesh.bore.info.safe')}</p>
          <p>{t('mesh.bore.info.boolean')}</p>
        </InfoDot>
      </div>

      {ready && !bores && <SurveyWait looking={t('mesh.bore.looking')} />}
      {bores && (
        <>
          <div className="kv" data-test="bore-found">
            <span className="name">{t('mesh.bore.found')}</span>
            <b>{t('number.count', { n: bores.length })}</b>
          </div>
          {bores.length === 0 && (
            <p className="hint" data-test="bore-none">
              {t('mesh.bore.none')}
            </p>
          )}
        </>
      )}

      {bores && bores.length > 0 && !bore && (
        <p className="hint" data-test="bore-hint">
          {t.rich('mesh.bore.hint')}
        </p>
      )}

      {bore && now !== null && wanted !== null && (
        <>
          <div className="kv" data-test="bore-current">
            <span className="name">{t('mesh.bore.current')}</span>
            <b>{len.fmt(now, 3)}</b>
          </div>
          <NumberField
            label={t('mesh.bore.diameter')}
            testId="bore-diameter"
            value={wanted}
            step={0.1}
            min={0.001}
            kind="length"
            disabled={busy}
            onCommit={setDiameter}
            hint={t('mesh.bore.diameter.hint')}
          />
        </>
      )}

      <div className="field">
        <span>{t('mesh.bore.mode')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.bore.mode.label')}>
          {(['move', 'boolean'] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? 'on' : undefined}
              data-test={`bore-mode-${m}`}
              disabled={busy}
              onClick={() => setMode(m)}
              title={t(`mesh.bore.mode.${m}.title`)}
            >
              {t(`mesh.bore.mode.${m}`)}
            </button>
          ))}
        </div>
      </div>

      <button
        className="primary block"
        data-test="bore-run"
        data-confirm={1}
        disabled={!ready || busy || !bore || typed === null || now === null || Math.abs(typed - now) < 1e-6}
        onClick={onResize}
      >
        {editing ? (
          <>
            <span className="spinner" />
            {t('mesh.bore.running')}
          </>
        ) : (
          t(bore?.kind === 'boss' ? 'mesh.bore.run.boss' : 'mesh.bore.run.hole')
        )}
      </button>
    </div>
  )
}
