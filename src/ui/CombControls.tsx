// SPDX-License-Identifier: AGPL-3.0-only
// The curvature comb's switch and its two settings — the same row in the 2D
// Measure panel, under the sheet's edges, and in the 3D Measure panel, under
// the sections: one comb, drawn on both. Off when the app opens.

import { COMB_WINDOW_MAX, COMB_WINDOW_MIN } from '../core/flat/curvature'
import { COMB_SCALE_MAX, COMB_SCALE_MIN, useComb } from '../state/combStore'
import { useLength } from '../app/useUnits'
import { useT } from '../i18n/react'
import { InfoDot } from './InfoDot'
import { NumberField } from './NumberField'

export function CombControls({ where }: { where: 'sheet' | 'part' }) {
  const on = useComb((s) => s.on)
  const smoothing = useComb((s) => s.window)
  const scale = useComb((s) => s.scale)
  const { setOn, setWindow, setScale } = useComb.getState()
  const len = useLength()
  const t = useT()
  return (
    <>
      <label className="checkrow">
        <input type="checkbox" data-test="comb-show" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>{t('comb.name')}</span>
        <InfoDot title={t('comb.name')}>
          <p>
            {t('comb.info.what')} {t(where === 'sheet' ? 'comb.info.onSheet' : 'comb.info.onPart')}
          </p>
          <p>{t('comb.info.teeth')}</p>
          <p>{t.rich('comb.info.smoothing')}</p>
          <p>{t.rich('comb.info.length')}</p>
        </InfoDot>
      </label>
      {on && (
        <>
          <input
            className="slider"
            type="range"
            data-test="comb-window-slider"
            aria-label={t('comb.smoothing')}
            min={Math.log10(COMB_WINDOW_MIN)}
            max={Math.log10(COMB_WINDOW_MAX)}
            step={0.01}
            // Logarithmic: a fine scan's 0.3 mm and a rough one's 10 mm both
            // want room on it.
            value={Math.log10(smoothing)}
            onChange={(e) => setWindow(len.fromDisplay(Number(len.toDisplay(10 ** Number(e.target.value)).toPrecision(2))))}
          />
          <NumberField
            label={t('comb.smoothing')}
            testId="comb-window"
            value={smoothing}
            step={0.1}
            min={COMB_WINDOW_MIN}
            kind="length"
            onCommit={setWindow}
            hint={t('comb.smoothing.hint')}
          />
          <label className="field">
            <span>{t('comb.length')}</span>
            <input
              type="range"
              data-test="comb-scale"
              min={Math.log2(COMB_SCALE_MIN)}
              max={Math.log2(COMB_SCALE_MAX)}
              step={0.05}
              value={Math.log2(scale)}
              onChange={(e) => setScale(Number((2 ** Number(e.target.value)).toPrecision(2)))}
              title={t('comb.length.title', { scale: scale.toPrecision(2) })}
            />
          </label>
        </>
      )}
    </>
  )
}
