// SPDX-License-Identifier: AGPL-3.0-only
// Fill holes: the gaps in the scan under a size closed, flat or following
// the surface round them.

import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { useMeshTools } from '../../state/meshStore'
import { SurveyWait } from '../SurveyWait'
import { typedLen } from '../meshFormat'
import { useT } from '../../useT'

export function HolesTool({ ready, busy, onFill }: { ready: boolean; busy: boolean; onFill: () => void }) {
  const holeSize = useMeshTools((s) => s.holeSize)
  const setHoleSize = useMeshTools((s) => s.setHoleSize)
  const fillMode = useMeshTools((s) => s.fillMode)
  const setFillMode = useMeshTools((s) => s.setFillMode)
  const survey = useMeshTools((s) => s.holeSurvey)
  const editing = useMeshTools((s) => s.editing)
  const len = useLength()
  // A count for another size than the one in the field is on its way out.
  const s = survey && survey.maxSize === holeSize ? survey : null
  const t = useT()

  return (
    <div className="group" data-test="holes-tool">
      <div className="sec-head">
        {t('mesh.holes.name')}
        <InfoDot title={t('mesh.holes.info.title')}>
          <p>{t('mesh.holes.info.what')}</p>
          <p>{t.rich('mesh.holes.info.how')}</p>
          <p>{t.rich('mesh.holes.info.guess')}</p>
        </InfoDot>
      </div>

      <NumberField
        label={t('mesh.holes.size')}
        testId="holes-size"
        value={holeSize}
        step={0.5}
        min={0.001}
        kind="length"
        disabled={busy}
        onCommit={setHoleSize}
        hint={t('mesh.holes.size.hint')}
      />

      <div className="field">
        <span>{t('mesh.holes.patch')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.holes.patch.label')}>
          {(['curved', 'flat'] as const).map((mode) => (
            <button
              key={mode}
              role="radio"
              aria-checked={fillMode === mode}
              className={fillMode === mode ? 'on' : undefined}
              data-test={`fill-${mode}`}
              disabled={busy}
              onClick={() => setFillMode(mode)}
              title={t(`mesh.holes.patch.${mode}.title`)}
            >
              {t(`mesh.holes.patch.${mode}`)}
            </button>
          ))}
        </div>
      </div>

      {ready && !s && <SurveyWait looking={t('mesh.holes.looking')} />}
      {s && (
        <>
          <div className="kv" data-test="holes-rims">
            <span className="name">{t('mesh.holes.rims')}</span>
            <b>{t('number.count', { n: s.rims })}</b>
          </div>
          <div className="kv" data-test="holes-count">
            <span className="name">{t('mesh.holes.count', { size: typedLen(s.maxSize, len.units) })}</span>
            <b>{t('number.count', { n: s.holes })}</b>
          </div>
          {s.holes > 0 && (
            <p className="hint" data-test="holes-gap">
              {s.smallestOpen !== null
                ? t('mesh.holes.gap.open', { largest: len.fmt(s.largestHole!, 2), smallest: len.fmt(s.smallestOpen, 2) })
                : t('mesh.holes.gap', { largest: len.fmt(s.largestHole!, 2) })}
            </p>
          )}
          {s.rims === 0 && (
            <p className="hint" data-test="holes-closed">
              {t('mesh.holes.closed')}
            </p>
          )}
          {s.rims > 0 && s.holes === 0 && (
            <p className="hint" data-test="holes-none">
              {t('mesh.holes.none', { smallest: len.fmt(s.smallestOpen!, 2) })}
            </p>
          )}
        </>
      )}

      <button
        className="primary block"
        data-test="fill-holes"
        data-confirm={1}
        disabled={!ready || busy || !s || s.holes === 0}
        onClick={onFill}
      >
        {editing ? (
          <>
            <span className="spinner" />
            {t('mesh.holes.filling')}
          </>
        ) : s && s.holes > 0 ? (
          t('mesh.holes.fill.n', { n: s.holes })
        ) : (
          t('mesh.holes.fill')
        )}
      </button>
    </div>
  )
}
