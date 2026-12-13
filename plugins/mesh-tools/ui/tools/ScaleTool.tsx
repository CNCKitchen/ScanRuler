// SPDX-License-Identifier: AGPL-3.0-only
// Smart scale: the part scaled, every wall the scale takes under a limit
// thickened back to it — a model drawn at 1:10 printed at 1:40. The scale is
// a factor, or the size the part is to have along X, Y or Z — the same in
// every direction either way.

import { useShallow } from 'zustand/react/shallow'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField, NumberInput, useFieldUnits } from '../../../../src/ui/NumberField'
import { AXIS_COLORS } from '../../../../src/viewer/axisGizmo'
import type { GrowSide } from '../../core/smartScale'
import { factorText, useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

const SIDES: GrowSide[] = ['hidden', 'both']

const AXES = ['X', 'Y', 'Z'] as const
/** Each axis in the colour the view's axis cross draws it in. */
const AXIS_INK = (['x', 'y', 'z'] as const).map((a) => `#${AXIS_COLORS[a].toString(16).padStart(6, '0')}`)

export function ScaleTool({ ready, busy, onScale }: { ready: boolean; busy: boolean; onScale: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      scaleFactor: s.scaleFactor,
      scaleMinWall: s.scaleMinWall,
      scaleMinTopBottom: s.scaleMinTopBottom,
      scaleGrow: s.scaleGrow,
      scaleSize: s.scaleSize,
      setScaleFactor: s.setScaleFactor,
      setScaleMinWall: s.setScaleMinWall,
      setScaleMinTopBottom: s.setScaleMinTopBottom,
      setScaleGrow: s.setScaleGrow,
    })),
  )
  const t = useT()
  const len = useLength()
  const u = useFieldUnits('length', undefined)
  const size = m.scaleSize

  return (
    <div className="group" data-test="scale-tool">
      <div className="sec-head">
        {t('mesh.scale.title')}
        <InfoDot title={t('mesh.scale.info.title')}>
          <p>{t('mesh.scale.info.what', { wall: len.fmt(1.2, 1) })}</p>
          <p>{t.rich('mesh.scale.info.walls')}</p>
          <p>{t.rich('mesh.scale.info.limits')}</p>
          <p>{t.rich('mesh.scale.info.sides')}</p>
        </InfoDot>
      </div>

      <NumberField
        label={t('mesh.scale.factor')}
        testId="scale-factor"
        value={Number(m.scaleFactor.toPrecision(6))}
        step={0.05}
        min={0.001}
        unit="×"
        disabled={busy}
        onCommit={m.setScaleFactor}
        hint={t('mesh.scale.factor.hint')}
      />
      <div className="field">
        <span>
          {t('mesh.scale.size', { unit: len.word() })}
          <InfoDot title={t('mesh.scale.size.info.title')}>
            <p>{t('mesh.scale.size.info.what')}</p>
          </InfoDot>
        </span>
        <span className="scale-xyz">
          {AXES.map((axis, k) => (
            <span key={axis} className="scale-axis" style={{ borderColor: AXIS_INK[k] }} title={t('mesh.scale.size.axis', { axis })}>
              <b style={{ color: AXIS_INK[k] }}>{axis}</b>
              <NumberInput
                value={size ? Number((size[k] * m.scaleFactor).toPrecision(6)) : null}
                text={u.text}
                step={u.step(1)}
                min={u.min(0.001)}
                data-test={`scale-size-${axis.toLowerCase()}`}
                disabled={busy || !size || !(size[k] > 0)}
                onCommit={(typed) => {
                  if (typed === null || !size || !(size[k] > 0)) return
                  const v = u.read(typed)
                  if (Number.isFinite(v) && v > 0) m.setScaleFactor(v / size[k])
                }}
              />
            </span>
          ))}
        </span>
      </div>

      <NumberField
        label={t('mesh.scale.minWall')}
        testId="scale-min-wall"
        value={m.scaleMinWall}
        step={0.1}
        min={0}
        kind="length"
        disabled={busy}
        onCommit={m.setScaleMinWall}
        hint={t('mesh.scale.minWall.hint', { nozzle: len.fmt(0.4, 1), lines: len.fmt(0.8, 1) })}
      />
      <NumberField
        label={t('mesh.scale.minTopBottom')}
        testId="scale-min-top-bottom"
        value={m.scaleMinTopBottom}
        step={0.1}
        min={0}
        kind="length"
        disabled={busy}
        onCommit={m.setScaleMinTopBottom}
        hint={t('mesh.scale.minTopBottom.hint', { layer: len.fmt(0.2, 1), layers: len.fmt(0.6, 1) })}
      />

      <div className="moderow scale-sides" role="radiogroup" aria-label={t('mesh.scale.grow.label')}>
        {SIDES.map((side) => (
          <button
            key={side}
            role="radio"
            aria-checked={m.scaleGrow === side}
            className={m.scaleGrow === side ? 'on' : undefined}
            data-test={`scale-grow-${side}`}
            disabled={busy}
            onClick={() => m.setScaleGrow(side)}
            title={t(`mesh.scale.grow.${side}.title`)}
          >
            {t(`mesh.scale.grow.${side}`)}
          </button>
        ))}
      </div>

      <button className="primary block" data-test="scale-run" data-confirm={1} disabled={!ready || busy} onClick={onScale}>
        {m.editing ? (
          <>
            <span className="spinner" />
            {t('mesh.scale.running')}
          </>
        ) : (
          t('mesh.scale.run', { factor: factorText(m.scaleFactor) })
        )}
      </button>
    </div>
  )
}
