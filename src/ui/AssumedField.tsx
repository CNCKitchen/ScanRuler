// SPDX-License-Identifier: AGPL-3.0-only
// The diameter the feature being made is assumed to have been designed at.
// Empty until the user types one — nothing is suggested, because a guess
// would reach CAD as if it had been decided. A typed value is sanity-checked:
// one far from the measurement is flagged as a likely typo rather than
// silently accepted. Clearing the field takes the assumption back.

import { useRef } from 'react'
import { InfoDot } from './InfoDot'
import { useStore } from '../state/store'
import { assumedWarning, measuredDiameter, type SizedFit } from '../core/elements/assumed'
import { useLength } from '../app/useUnits'
import { useFieldUnits } from './NumberField'
import { useT } from '../i18n/react'

export function AssumedField({ fit }: { fit: SizedFit }) {
  const assumed = useStore((s) => s.draft?.assumed)
  const setDraftAssumed = useStore((s) => s.setDraftAssumed)
  const ref = useRef<HTMLInputElement>(null)
  // Held in millimetres, typed in the display units.
  const len = useLength()
  const u = useFieldUnits('length', undefined)
  const t = useT()

  const measured = measuredDiameter(fit)
  const warning = assumed === undefined ? null : assumedWarning(measured, assumed, len.units)
  const shown = assumed === undefined ? '' : u.text(assumed)

  const commit = (text: string) => {
    if (text.trim() === '') {
      setDraftAssumed(undefined)
      return
    }
    // Text left as it was shown commits nothing: in inches it is rounded.
    if (text === shown) return
    const v = u.read(Number(text))
    if (Number.isFinite(v) && v > 0) setDraftAssumed(v)
  }

  return (
    <>
      <label className="field">
        <span>
          {t('field.assumed')}
          <InfoDot title={t('field.assumed')}>
            <p>
              {t.rich(
                'field.assumed.info.designed',
                len.units === 'in' ? { measured: '0.2495 in', drawn: '0.25' } : { measured: `5.98 ${len.word()}`, drawn: '6' },
              )}
            </p>
            <p>{t('field.assumed.info.drawn')}</p>
          </InfoDot>
        </span>
        <span className="unitfield">
          <input
            ref={ref}
            type="number" lang="en"
            data-test="assumed-diameter"
            step={u.step(0.01)}
            min={u.min(0.001)}
            placeholder={t('field.assumed.placeholder', { value: len.fmt(measured, 3, { bare: true }) })}
            defaultValue={shown}
            key={shown}
            onBlur={(e) => {
              commit(e.target.value)
              // A rejected entry is put back to what the draft holds: when the
              // store does not change, nothing re-keys the input over it.
              e.target.value = shown
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') ref.current?.blur()
            }}
          />
          <i>{u.word}</i>
        </span>
      </label>
      {warning !== null && (
        <p className="warnnote" data-test="assumed-warning">
          ⚠ {t.words(warning)}
        </p>
      )}
    </>
  )
}
