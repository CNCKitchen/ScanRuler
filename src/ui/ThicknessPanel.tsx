// SPDX-License-Identifier: AGPL-3.0-only
// The wall thickness faceplate. One model, then the two halves of the job kept
// apart: what the search is allowed to look for, which only takes effect when
// the part is measured again, and how the result is read, which takes effect
// as it is turned. Laid out like the deviation panel next door, because it is
// the same instrument pointed at a different question.

import { useShallow } from 'zustand/react/shallow'
import { CONE_CHOICES, useThickness } from '../state/thicknessStore'
import { useCloudRefusal } from './cloudGate'
import { useStore } from '../state/store'
import { usePulse } from '../app/useHints'
import { CopyButton } from './CopyButton'
import { InfoDot } from './InfoDot'
import { ModelSlot } from './ModelSlot'
import { NumberField } from './NumberField'
import { useLength } from '../app/useUnits'
import { lengthInputText } from '../core/units'
import { ProbeList } from './ProbeList'
import { ScaleControls } from './ScaleControls'
import { useT } from '../i18n/react'

export function ThicknessPanel({
  onOpenScan,
  onMeasure,
  onCopy,
}: {
  onOpenScan: (file: File) => void
  onMeasure: () => void
  onCopy: () => void
}) {
  const scanName = useStore((s) => s.fileName)
  const noThickness = useCloudRefusal('thickness')
  const scanTriangles = useStore((s) => s.triangleCount)
  const scanBusy = useStore((s) => s.busy)
  // Only what the panel shows and sets: the store is also written when a map
  // lands (stats, histogram, mapVersion), none of which this panel reads, and
  // the actions are stable, so picking them costs no re-render.
  const th = useThickness(
    useShallow((s) => ({
      bands: s.bands,
      clearProbes: s.clearProbes,
      coneAngleDeg: s.coneAngleDeg,
      coneRays: s.coneRays,
      high: s.high,
      limit: s.limit,
      low: s.low,
      maxThickness: s.maxThickness,
      message: s.message,
      method: s.method,
      normalDeviationDeg: s.normalDeviationDeg,
      probes: s.probes,
      removeProbe: s.removeProbe,
      setBands: s.setBands,
      setConeAngle: s.setConeAngle,
      setConeRays: s.setConeRays,
      setHigh: s.setHigh,
      setLimit: s.setLimit,
      setLow: s.setLow,
      setMaxThickness: s.setMaxThickness,
      setMethod: s.setMethod,
      setNormalDeviation: s.setNormalDeviation,
      setShowHistogram: s.setShowHistogram,
      showHistogram: s.showHistogram,
      status: s.status,
    })),
  )
  // Lengths are held in millimetres and shown in the units shown.
  const len = useLength()
  const t = useT()
  const pulse = usePulse('measure-thickness')

  const busy = scanBusy || th.status === 'running'
  const ready = Boolean(scanName)

  return (
    <aside className="panel">
      <div className="group">
        <div className="sec-head">
          {t('thickness.model')}
          <InfoDot title={t('thickness.model.info.title')}>
            <p>{t.rich('thickness.model.info.part')}</p>
            <p>{t('thickness.model.info.drop')}</p>
          </InfoDot>
        </div>
        <ModelSlot
          role="Scan"
          name={scanName}
          detail={t('count.triangles', { n: scanTriangles })}
          dotColor="#8b9099"
          busy={busy}
          onOpen={onOpenScan}
        />
        {!scanName && <p className="hint">{t('model.dropHint')}</p>}
      </div>

      <div className="group">
        <div className="sec-head">{t('thickness.measurement')}</div>
        <label className="field">
          <span>
            {t('thickness.method')}
            <InfoDot title={t('thickness.method.info.title')}>
              <p>{t.rich('thickness.method.info.ray')}</p>
              <p>{t.rich('thickness.method.info.sphere')}</p>
              <p>{t('thickness.method.info.neither')}</p>
            </InfoDot>
          </span>
          <select
            data-test="thickness-method"
            value={th.method}
            disabled={busy}
            onChange={(e) => th.setMethod(e.target.value as 'ray' | 'sphere')}
          >
            <option value="ray">{t('thickness.method.ray')}</option>
            <option value="sphere">{t('thickness.method.sphere')}</option>
          </select>
        </label>

        <NumberField
          label={t('thickness.max')}
          testId="thickness-max"
          value={th.maxThickness}
          step={1}
          min={0.001}
          kind="length"
          disabled={busy}
          onCommit={th.setMaxThickness}
          hint={
            <>
              <p>{t('thickness.max.hint.stop')}</p>
              <p>{t('thickness.max.hint.unmeasured')}</p>
            </>
          }
        />

        {th.method === 'ray' && (
          <>
            <label className="field">
              <span>
                {t('thickness.rays')}
                <InfoDot title={t('thickness.rays')}>
                  <p>{t('thickness.rays.info.single')}</p>
                  <p>{t('thickness.rays.info.cone')}</p>
                </InfoDot>
              </span>
              <select
                data-test="thickness-rays"
                value={th.coneRays}
                disabled={busy}
                onChange={(e) => th.setConeRays(Number(e.target.value))}
              >
                {CONE_CHOICES.map((c) => (
                  <option key={c.rays} value={c.rays}>
                    {t(c.label)}
                  </option>
                ))}
              </select>
            </label>
            {th.coneRays > 0 && (
              <NumberField
                label={t('thickness.cone.angle')}
                testId="thickness-cone-angle"
                value={th.coneAngleDeg}
                step={5}
                min={0}
                unit="°"
                disabled={busy}
                onCommit={th.setConeAngle}
                hint={t('thickness.cone.angle.hint')}
              />
            )}
          </>
        )}

        <label className="checkrow">
          <input
            type="checkbox"
            data-test="thickness-facing"
            disabled={busy}
            checked={th.normalDeviationDeg !== null}
            onChange={(e) => th.setNormalDeviation(e.target.checked ? 60 : null)}
          />
          <span>{t('thickness.facing')}</span>
          <InfoDot title={t('thickness.facing')}>
            <p>{t('thickness.facing.info.rib')}</p>
            <p>{t('thickness.facing.info.on')}</p>
          </InfoDot>
        </label>
        {th.normalDeviationDeg !== null && (
          <NumberField
            label={t('thickness.facing.normals')}
            testId="thickness-normal-deviation"
            value={th.normalDeviationDeg}
            step={5}
            min={0}
            unit="°"
            disabled={busy}
            onCommit={(v) => th.setNormalDeviation(v)}
            hint={t('thickness.facing.normals.hint')}
          />
        )}

        <button
          className={pulse ? 'primary block pulse' : 'primary block'}
          data-test="measure-thickness"
          data-confirm={th.status === 'ready' ? undefined : 1}
          disabled={!ready || busy || noThickness !== null}
          title={noThickness ?? undefined}
          onClick={onMeasure}
        >
          {th.status === 'running' ? (
            <>
              <span className="spinner" />
              {t('thickness.measuring')}
            </>
          ) : th.status === 'ready' ? (
            t('thickness.measure.again')
          ) : (
            t('thickness.measure')
          )}
        </button>
        <p className="hint">{t('thickness.measure.hint')}</p>
        {th.message && <p className="alarmtext">{t.words(th.message)}</p>}
      </div>

      {th.status === 'ready' && (
        <>
          <div className="group">
            <div className="sec-head">
              {t('thickness.scale')}
              <InfoDot title={t('thickness.scale')}>
                <p>{t('thickness.scale.info.colours')}</p>
                <p>{t('thickness.scale.info.caps')}</p>
                <p>{t('thickness.scale.info.repaint')}</p>
              </InfoDot>
            </div>
            <NumberField
              label={t('thickness.scale.low')}
              testId="thickness-low"
              value={th.low}
              step={0.1}
              min={0}
              kind="length"
              onCommit={th.setLow}
              hint={t('thickness.scale.low.hint')}
            />
            <NumberField
              label={t('thickness.scale.high')}
              testId="thickness-high"
              value={th.high}
              step={0.1}
              min={0.001}
              kind="length"
              onCommit={th.setHigh}
              hint={t('thickness.scale.high.hint')}
            />
            <ScaleControls
              bands={th.bands}
              onBands={th.setBands}
              showHistogram={th.showHistogram}
              onShowHistogram={th.setShowHistogram}
              histogramTestId="toggle-thickness-histogram"
            />
          </div>

          <div className="group">
            <div className="sec-head">{t('thickness.min')}</div>
            <NumberField
              label={t('thickness.limit')}
              testId="thickness-limit"
              value={th.limit}
              step={0.1}
              min={0.0001}
              kind="length"
              onCommit={th.setLimit}
              hint={
                <>
                  <p>
                    {t.rich('thickness.limit.hint.wall', {
                      limit: `${lengthInputText(th.limit, len.units)} ${len.word()}`,
                    })}
                  </p>
                  <p>{t('thickness.limit.hint.tally')}</p>
                </>
              }
            />
          </div>

          <ProbeList
            probes={th.probes}
            rowTestId="thickness-probe-row"
            format={(v) => len.fmt(v, 3, { bare: true })}
            onRemove={th.removeProbe}
            onClear={th.clearProbes}
          />

          <div className="divider" />
          <CopyButton className="block" label={t('deviation.copyReport')} onCopy={onCopy} />
        </>
      )}
    </aside>
  )
}
