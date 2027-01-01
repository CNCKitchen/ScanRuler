// SPDX-License-Identifier: AGPL-3.0-only
// The diameter a sphere or a cylinder is known to be — a gauge ball's, a
// ballbar's, a gauge pin's, a reamed bore's — for the fit to hold. Empty
// until one is typed: holding a diameter that is not the feature's would
// move the centre or the axis with it, so nothing is suggested. Under it,
// once the fit holds one, the diameter the same points give when it is free
// and how far holding it moved the centre or the axis — the check that the
// scan and the number agree.

import { useRef } from 'react'
import { InfoDot } from './InfoDot'
import { useStore } from '../state/store'
import { useLength, type BoundLength } from '../app/useUnits'
import { useFieldUnits } from './NumberField'
import { useT } from '../i18n/react'

export function KnownDiameterField({
  kind,
  busy,
  onChange,
}: {
  kind: 'sphere' | 'cylinder'
  busy: boolean
  onChange: (mm: number | undefined) => void
}) {
  const known = useStore((s) => s.draft?.settings.knownDiameter)
  const fit = useStore((s) => s.draft?.fit)
  const ref = useRef<HTMLInputElement>(null)
  // Held in millimetres, typed in the display units.
  const len = useLength()
  const u = useFieldUnits('length', undefined)
  const shown = known === undefined ? '' : u.text(known)
  const held = fit?.kind === kind ? fit.held : undefined
  const t = useT()

  const commit = (text: string) => {
    if (text.trim() === '') {
      if (known !== undefined) onChange(undefined)
      return
    }
    // Text left as it was shown commits nothing: in inches it is rounded.
    if (text === shown) return
    const v = u.read(Number(text))
    if (Number.isFinite(v) && v > 0 && v !== known) onChange(v)
  }

  return (
    <>
      <label className="field">
        <span>
          {t('field.known')}
          <InfoDot title={t('field.known')}>
            <p>{t.rich(kind === 'sphere' ? 'field.known.info.sphere' : 'field.known.info.cylinder')}</p>
            <p>{t('field.known.info.partly', { kind })}</p>
            <p>{t('field.known.info.uniform', { kind })}</p>
            <p>{t('field.known.info.empty', { kind })}</p>
          </InfoDot>
        </span>
        <span className="unitfield">
          <input
            ref={ref}
            type="number" lang="en"
            data-test="known-diameter"
            step={u.step(0.001)}
            min={u.min(0.001)}
            placeholder={t('field.known.placeholder')}
            disabled={busy}
            defaultValue={shown}
            key={shown}
            onBlur={(e) => {
              commit(e.target.value)
              e.target.value = shown
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') ref.current?.blur()
            }}
          />
          <i>{u.word}</i>
        </span>
      </label>
      {held && known !== undefined && (
        <p className="dro-note" data-test="known-diameter-free">
          {t('field.known.free', {
            kind,
            diameter: len.fmt(held.freeDiameter, 4),
            delta: fine(held.freeDiameter - known, len, true),
            shift: fine(held.shift, len, false),
          })}
        </p>
      )}
    </>
  )
}

/** A small length: in micrometres beside millimetres, in inches to five
 *  decimals beside inches — no metric figure on an inch screen. */
function fine(mm: number, len: BoundLength, signed: boolean): string {
  const sign = signed ? (mm < 0 ? '−' : '+') : ''
  if (len.units === 'in') return `${sign}${len.fmt(Math.abs(mm), 4)}`
  return `${sign}${(Math.abs(mm) * 1000).toFixed(1)} µm` // i18n-ok: a figure and its unit
}
