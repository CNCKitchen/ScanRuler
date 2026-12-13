// SPDX-License-Identifier: AGPL-3.0-only
// Choosing the element the scan is measured against — the whole of the setup
// for an element map, because the element was already measured on this scan.
// There is no button to press afterwards: the map is a few milliseconds of
// arithmetic, so it appears with the choice and follows every change to it.

import type { ElementTarget, MaterialSide } from '../core/deviation/elementField'
import { describeTarget, isDeviationTarget } from '../core/deviation/elementField'
import type { Element } from '../state/store'
import { usePulse } from '../app/useHints'
import { useUnits } from '../app/useUnits'
import { msg } from '../i18n'
import { useT } from '../i18n/react'
import { InfoDot } from './InfoDot'
import { MarkTools } from './MarkTools'

/** Which side of the element the material is on, said in words rather than as a
 *  sign — what "outward" means depends on the shape, and a bore is the case
 *  where getting it wrong inverts the entire map. */
function sideLabel(fit: ElementTarget, side: MaterialSide) {
  if (fit.kind === 'plane') return side === 1 ? 'deviation.side.plane.along' : 'deviation.side.plane.against'
  return side === 1 ? 'deviation.side.outside' : 'deviation.side.inside'
}

export function TargetSection({
  className,
  elements,
  targetId,
  target,
  side,
  shown,
  disabled,
  scope,
  scopeMarking,
  scopeCount,
  markCount,
  onSelect,
  onShown,
  onFlip,
  onScope,
  onScopeDone,
  onScopeClear,
  onGoToMeasure,
}: {
  className: string
  elements: Element[]
  targetId: number | null
  /** The chosen element as drawn, or null when nothing usable is chosen. */
  target: ElementTarget | null
  side: MaterialSide
  /** The elements are on the part — which is also what makes them clickable. */
  shown: boolean
  disabled: boolean
  /** Which part of the scan the map covers — everything the element bounds,
   *  or only a hand-marked region of it. */
  scope: 'all' | 'marked'
  /** The marking tools are out, collecting that region. */
  scopeMarking: boolean
  /** Points in the region the map is currently restricted to. */
  scopeCount: number
  /** Points currently marked on the part (live, while the tools are out). */
  markCount: number
  onSelect: (id: number | null) => void
  onShown: (v: boolean) => void
  onFlip: () => void
  onScope: (scope: 'all' | 'marked') => void
  onScopeDone: () => void
  onScopeClear: () => void
  onGoToMeasure: () => void
}) {
  // Only the kinds with a surface, and only the ones that have actually been
  // measured — a construction that has gone degenerate has no geometry to be
  // measured against.
  const options = elements.filter((e) => isDeviationTarget(e.fit))
  const pulseGo = usePulse('target-goto-measure')
  const units = useUnits()
  const t = useT()
  // A dropdown is a poor thing to ring on its own, so the whole row wears it —
  // label included, which is also what says what is being chosen.
  const pulseSelect = usePulse('target-select')

  return (
    <div className={className}>
      <div className="sec-head">
        {t('deviation.target')}
        <InfoDot title={t('deviation.target.info.title')}>
          <p>{t.rich('deviation.target.info.any')}</p>
          <p>{t.rich('deviation.target.info.drawn')}</p>
          <p>{t('deviation.target.info.noPoint')}</p>
        </InfoDot>
      </div>

      {options.length === 0 ? (
        <>
          <p className="hint">{t('deviation.target.none')}</p>
          <button
            className={pulseGo ? 'block pulse' : 'block'}
            data-test="target-goto-measure"
            onClick={onGoToMeasure}
          >
            {t('deviation.target.goto')}
          </button>
        </>
      ) : (
        <>
          <label className={pulseSelect && !disabled ? 'field pulse' : 'field'}>
            <span>{t('deviation.target.measureTo')}</span>
            <select
              data-test="target-select"
              disabled={disabled}
              value={targetId ?? ''}
              onChange={(e) => onSelect(e.target.value === '' ? null : Number(e.target.value))}
            >
              <option value="">{t('deviation.target.select')}</option>
              {options.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.name} · {t(`kind.${el.kind}.noun`)}
                </option>
              ))}
            </select>
          </label>

          <label className="checkrow">
            <input
              type="checkbox"
              data-test="toggle-element"
              checked={shown}
              onChange={(e) => onShown(e.target.checked)}
            />
            <span>{t('deviation.target.show')}</span>
            <InfoDot title={t('deviation.target.show.info.title')}>
              <p>{t.rich('deviation.target.show.info.click')}</p>
              <p>{t.rich('deviation.target.show.info.border')}</p>
              <p>{t('deviation.target.show.info.hidden')}</p>
            </InfoDot>
          </label>

          {targetId === null && options.length > 1 && (
            <p className="hint">{t('deviation.target.clickOne')}</p>
          )}

          {target && (
            <>
              <p className="hint" data-test="target-detail">
                {t.words(describeTarget(target, units))}
              </p>

              <label className="field">
                <span>
                  {t('deviation.region')}
                  <InfoDot title={t('deviation.region.info.title')}>
                    <p>{t.rich('deviation.region.info.all')}</p>
                    <p>{t.rich('deviation.region.info.marked')}</p>
                    <p>{t('deviation.region.info.yours')}</p>
                  </InfoDot>
                </span>
                <select
                  data-test="target-scope"
                  disabled={disabled}
                  value={scope}
                  onChange={(e) => onScope(e.target.value as 'all' | 'marked')}
                >
                  <option value="all">{t('deviation.region.all')}</option>
                  <option value="marked">{t('deviation.region.marked')}</option>
                </select>
              </label>

              {scope === 'marked' &&
                (scopeMarking ? (
                  <>
                    <MarkTools
                      escapeNote={msg('deviation.region.escape')}
                      onClear={onScopeClear}
                    />
                    <button className="block" data-test="scope-done" onClick={onScopeDone}>
                      {t('deviation.mark.putAway')}
                    </button>
                    {markCount === 0 && (
                      <p className="hint">{t('deviation.region.empty')}</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="hint" data-test="scope-count">
                      {t('deviation.region.count', { n: scopeCount })}
                    </p>
                    <button
                      className="block"
                      data-test="scope-edit"
                      disabled={disabled}
                      onClick={() => onScope('marked')}
                    >
                      {t('deviation.region.edit')}
                    </button>
                  </>
                ))}

              <div className="field">
                <span>
                  {t('deviation.side')}
                  <InfoDot title={t('deviation.side.info.title')}>
                    <p>{t('deviation.side.info.why')}</p>
                    <p>{t.rich('deviation.side.info.bore')}</p>
                  </InfoDot>
                </span>
                <div className="sidepick">
                  <b data-test="target-side">{t(sideLabel(target, side))}</b>
                  <button data-test="target-flip" disabled={disabled} onClick={onFlip}>
                    {t('deviation.side.flip')}
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
