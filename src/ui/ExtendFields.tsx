// SPDX-License-Identifier: AGPL-3.0-only
// How far past the measured surface the element being made is drawn: one
// field per side, matching one grip per side in the viewport. Millimetres,
// positive outward, and negative to pull an edge back in — the clamp that
// stops an element being given away entirely lives in the store, so anything
// can be typed here and what comes back is what was allowed.

import { InfoDot } from './InfoDot'
import { useLength } from '../app/useUnits'
import { typedFigure, useFieldUnits } from './NumberField'
import { useStore } from '../state/store'
import {
  extendedSpans,
  extensionOf,
  fitsInside,
  isExtended,
  sideValue,
  sides,
  type ExtendSide,
  type ExtendableFit,
} from '../core/elements/extend'
import { useT } from '../i18n/react'

/** A plane's four sides are named by its own axes, the same in any language;
 *  a cylinder's two ends by a word. */
const SIDE_AXIS: Partial<Record<ExtendSide, string>> = {
  uMin: '− U',
  uMax: '+ U',
  vMin: '− V',
  vMax: '+ V',
}

export function ExtendFields({ fit }: { fit: ExtendableFit }) {
  const extend = useStore((s) => s.draft?.extend)
  const setDraftExtend = useStore((s) => s.setDraftExtend)
  const squareDraftExtend = useStore((s) => s.squareDraftExtend)
  const setDraftFitInside = useStore((s) => s.setDraftFitInside)
  const resetDraftExtend = useStore((s) => s.resetDraftExtend)

  const ext = extensionOf(fit, extend)
  const spans = extendedSpans(fit, ext)
  const len = useLength()
  const t = useT()
  const plane = fit.kind === 'plane'
  const sideLabel = (side: ExtendSide): string =>
    SIDE_AXIS[side] ?? t(side === 'start' ? 'field.extend.start' : 'field.extend.end')

  return (
    <div className="extend">
      <div className="g-label">
        <span>
          {t('field.extend')}
          <InfoDot title={t('field.extend.info.title')}>
            <p>{t.rich('field.extend.info.how')}</p>
            <p>{t.rich('field.extend.info.uv')}</p>
            <p>{t('field.extend.info.measured')}</p>
            <p>{t.rich('field.extend.info.inside')}</p>
          </InfoDot>
        </span>
        <b data-test="extend-size">
          {plane
            ? `${len.fmt(spans[0], 2, { bare: true })} × ${len.fmt(spans[1], 2)}`
            : t('field.extend.long', { length: len.fmt(spans[0], 3) })}
        </b>
      </div>

      <div className="extend-grid">
        {sides(ext).map((side) => (
          <SideField
            key={side}
            label={sideLabel(side)}
            value={sideValue(ext, side)}
            testId={`extend-${side}`}
            onCommit={(v) => setDraftExtend(side, v)}
          />
        ))}
      </div>

      {!plane && (
        <label className="checkrow" title={t('field.extend.inside.title')}>
          <input
            type="checkbox"
            data-test="extend-fit-inside"
            checked={fitsInside(ext)}
            onChange={(e) => setDraftFitInside(e.target.checked)}
          />
          {t('field.extend.inside')}
          <InfoDot title={t('field.extend.inside.info.title')}>
            <p>{t('field.extend.inside.info.pull')}</p>
            <p>{t('field.extend.inside.info.rerun')}</p>
          </InfoDot>
        </label>
      )}

      <div className="toolrow">
        {plane && (
          <button
            data-test="extend-square"
            title={t('field.extend.square.title')}
            onClick={squareDraftExtend}
          >
            {t('field.extend.square')}
          </button>
        )}
        <button
          data-test="extend-reset"
          disabled={!isExtended(ext)}
          title={t('field.extend.reset.title')}
          onClick={resetDraftExtend}
        >
          {t('common.reset')}
        </button>
      </div>
    </div>
  )
}

/** One side's length, held in millimetres and typed in the units shown.
 *  Committed on blur or Enter like every other number in the panel, and
 *  re-keyed on the value so a grip dragged in the viewport types itself into
 *  the field. */
function SideField({
  label,
  value,
  testId,
  onCommit,
}: {
  label: string
  value: number
  testId: string
  onCommit: (v: number) => void
}) {
  const u = useFieldUnits('length', undefined)
  const shown = u.text(round(value))
  return (
    <label className="extend-field">
      <span>{label}</span>
      <input
        type="number" lang="en"
        step="any"
        data-test={testId}
        key={value}
        defaultValue={shown}
        onBlur={(e) => {
          // Text left as it was shown commits nothing: in inches it is
          // rounded, and committing it back would move the edge.
          // An emptied field or a typo commits nothing.
          const typed = typedFigure(e.target)
          if (e.target.value !== shown && typed !== null) onCommit(u.read(typed))
          // Rewrite the text either way: a commit the store clamps back to
          // the value already held re-renders nothing, and the rejected text
          // would otherwise stay. A changed value re-keys the input over this.
          e.target.value = shown
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}

/** Three decimals is a micrometre — past what a grip dragged across the screen
 *  means, and enough for anything typed. */
function round(v: number): number {
  return Math.round(v * 1000) / 1000
}
