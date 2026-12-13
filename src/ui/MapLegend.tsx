// SPDX-License-Identifier: AGPL-3.0-only
// The scale beside a map, read the way an inspection report reads it: the ramp
// itself, the values it stands for, and — on request — how much of the part
// actually sits at each of them.
//
// One instrument for every map the tool paints. Deviation and wall thickness
// differ only in what they hand it: the scale, how a number is written, and
// which figures belong under it.

import { useEffect, useRef, useState } from 'react'
import { colormapById, cssRgb, legendGradient, scaleCaps, type FieldScale } from '../core/field/colormap'
import type { FieldHistogram } from '../core/field/stats'
import { usePrefs } from '../state/prefsStore'
import { useLength } from '../app/useUnits'
import { useT } from '../i18n/react'

const TICKS = 9

/** One figure under the ramp. `wide` gives it the full width, for a pair of
 *  numbers that would not otherwise fit. */
export interface LegendStat {
  label: string
  value: string
  wide?: boolean
}

/** A value called out on the ramp — the edge of a band read differently
 *  inside the scale: a line across the ramp there, and its figure beside
 *  it. With `to`, the stretch of the scale from `value` to `to` is marked
 *  along the ramp's edge as well. */
export interface LegendMark {
  value: number
  to?: number
  /** The figure beside the line. */
  label: string
  /** What the mark and its stretch mean, on hover. */
  title?: string
}

/** What the two ends of a signed scale mean, in words. The numbers alone say
 *  "+0.4" and "−0.4" and leave everyone to guess which way that is — so the
 *  scale spells it out, at the end it belongs to. */
export interface LegendEnds {
  high: string
  low: string
}

export function MapLegend({
  id,
  scale,
  kind,
  unit,
  format,
  histogram,
  stats,
  showHistogram,
  zeroAt,
  ends,
  marks,
  onLimit,
}: {
  /** Names this legend's test hooks — one map's legend per workspace. */
  id: string
  scale: FieldScale
  /** 'length': the map reads lengths — the scale, the marks and the ends
   *  typed at it are millimetres held and shown in the display units. The
   *  head then writes the unit word itself, with `unit` after it ("wall"),
   *  and `format` is handed millimetres to write in the units shown. */
  kind?: 'length'
  /** The head of the scale: the unit the figures are in — for a length,
   *  what follows the unit word, if anything. */
  unit?: string
  format: (v: number) => string
  histogram: FieldHistogram | null
  stats: LegendStat[] | null
  showHistogram: boolean
  /** Value to call out on the scale — the nominal a map is read against, where
   *  it has one. */
  zeroAt?: number
  /** What each end of the ramp means. Omit on an unsigned map, where a large
   *  reading and a small one need no explaining. */
  ends?: LegendEnds
  /** Values to call out on the ramp. */
  marks?: LegendMark[]
  /** Makes the two end figures of the scale editable: a click on either
   *  opens it for typing, and the number entered — with its sign, as typed —
   *  is handed back with the end it was typed at. Whether the other end
   *  follows is the caller's: a deviation map's ends are linked, symmetric
   *  about zero, until they are set apart. Omit on a scale the user does not
   *  set. */
  onLimit?: (end: 'high' | 'low', value: number) => void
}) {
  // Drawn in the same ramp as the map it stands beside — the one chosen in
  // the settings.
  const map = colormapById(usePrefs((s) => s.colormap))
  const len = useLength()
  const t = useT()
  const length = kind === 'length'
  const head = length ? [len.word(), unit].filter(Boolean).join(' ') : (unit ?? '')
  const caps = scaleCaps(scale, map)
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const fraction = i / (TICKS - 1)
    return { value: scale.low + (scale.high - scale.low) * fraction, fraction }
  })
  // Placed as the ticks are, by their share of the scale; one at an end
  // of it, or outside it, is the cap's business.
  const share = (v: number): number => (v - scale.low) / (scale.high - scale.low || 1)
  // Zero called out on the ramp where no tick falls on it — a scale whose
  // ends were set apart unevenly.
  const zeroOnTick = zeroAt === undefined || ticks.some((tick) => Math.abs(tick.value - zeroAt) < 1e-9 * Math.max(1, Math.abs(scale.high - scale.low)))
  const zeroMark: LegendMark[] = zeroOnTick ? [] : [{ value: zeroAt!, label: format(zeroAt!), title: t('deviation.legend.zero') }]
  const shown = [...zeroMark, ...(marks ?? [])].filter((m) => share(m.value) > 0 && share(m.value) < 1)

  return (
    <div className="devlegend" data-test={`${id}-legend`}>
      <div className="devlegend-unit">{head}</div>
      {ends && (
        <div className="devlegend-end high" data-test={`${id}-end-high`}>
          <b>+</b> {ends.high}
        </div>
      )}
      <div className="devlegend-body">
        {showHistogram && histogram && <Histogram id={id} histogram={histogram} format={format} />}
        <div className="devramp">
          <div
            className="devramp-cap"
            style={{ background: cssRgb(caps.high) }}
            title={t('deviation.legend.cap.high')}
          />
          <div
            className="devramp-bar"
            style={{ background: legendGradient(map, scale.bands, scale.reversed) }}
          />
          <div
            className="devramp-cap"
            style={{ background: cssRgb(caps.low) }}
            title={t('deviation.legend.cap.low')}
          />
          {shown.map((m) => {
            const a = share(m.value)
            const b = m.to !== undefined ? Math.min(1, Math.max(0, share(m.to))) : a
            return (
              <div key={`${m.value}:${m.label}`} title={m.title}>
                {b !== a && (
                  <div className="devramp-band" style={{ bottom: `${Math.min(a, b) * 100}%`, height: `${Math.abs(b - a) * 100}%` }} />
                )}
                <div className="devramp-mark" data-test={`${id}-mark`} style={{ bottom: `${a * 100}%` }} />
              </div>
            )
          })}
        </div>
        <div className="devticks">
          {ticks.map((tick, i) => {
            const end = onLimit && (i === TICKS - 1 ? 'high' : i === 0 ? 'low' : null)
            return end ? (
              <LimitTick
                key={tick.fraction}
                id={id}
                end={end}
                value={tick.value}
                fraction={tick.fraction}
                format={format}
                // A length is typed in the units shown and handed back held.
                toTyped={length ? len.toDisplay : undefined}
                fromTyped={length ? len.fromDisplay : undefined}
                onCommit={(v) => onLimit(end, v)}
              />
            ) : (
              <span
                key={tick.fraction}
                className={
                  zeroAt !== undefined && Math.abs(tick.value - zeroAt) < 1e-9 ? 'zero' : undefined
                }
                style={{ bottom: `${tick.fraction * 100}%` }}
              >
                {format(tick.value)}
              </span>
            )
          })}
          {shown.map((m) => (
            <span key={`${m.value}:${m.label}`} className={m === zeroMark[0] ? 'mark zero' : 'mark'} title={m.title} style={{ bottom: `${share(m.value) * 100}%` }}>
              {m.label}
            </span>
          ))}
        </div>
      </div>
      {ends && (
        <div className="devlegend-end low" data-test={`${id}-end-low`}>
          <b>−</b> {ends.low}
        </div>
      )}

      {stats && (
        <div className="devstats" data-test={`${id}-stats`}>
          {stats.map((s) => (
            <div key={s.label} className={s.wide ? 'wide' : undefined}>
              <span>{s.label}</span>
              <b>{s.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** The distribution beside the ramp. It shares the ramp's vertical axis, so a
 *  bar sits at exactly the height of the colour it is counting; hovering a
 *  bar reads out the stretch of the scale it covers and how many points fall
 *  in it. The end bins also hold everything past the scale, as the caps do,
 *  so they read open-ended. */
function Histogram({
  id,
  histogram,
  format,
}: {
  id: string
  histogram: FieldHistogram
  format: (v: number) => string
}) {
  const t = useT()
  const [hover, setHover] = useState<number | null>(null)
  const { bins, low, high, peak } = histogram
  const n = bins.length
  const step = (high - low) / n
  let total = 0
  for (let i = 0; i < n; i++) total += bins[i]
  const range = (i: number): string =>
    i === 0
      ? t('deviation.legend.bin.under', { value: format(low + step) })
      : i === n - 1
        ? t('deviation.legend.bin.over', { value: format(high - step) })
        : `${format(low + i * step)} – ${format(low + (i + 1) * step)}`

  return (
    <div className="devhist" data-test={`${id}-histogram`} onMouseLeave={() => setHover(null)}>
      {Array.from(bins)
        .map((count, i) => ({ count, i }))
        .reverse()
        .map(({ count, i }) => (
          <div
            className={i === hover ? 'devhist-row hover' : 'devhist-row'}
            key={i}
            data-test={`${id}-histogram-bin`}
            onMouseEnter={() => setHover(i)}
          >
            <span style={{ width: peak ? `${(count / peak) * 100}%` : 0 }} />
          </div>
        ))}
      {hover !== null && hover < n && (
        <div
          className="devhist-readout"
          data-test={`${id}-histogram-readout`}
          style={{ bottom: `calc(3px + (100% - 6px) * ${(hover + 0.5) / n})` }}
        >
          <b>{range(hover)}</b>
          <span>
            {t('deviation.legend.bin.count', {
              n: bins[hover],
              percent: total ? ((bins[hover] / total) * 100).toFixed(1) : '0.0',
            })}
          </span>
        </div>
      )}
    </div>
  )
}

/** An end of the scale the user can set: the figure as a key until it is
 *  clicked, then a box holding it to retype, sign and all. Enter or leaving
 *  the box commits a number; Escape, or anything that is not one, keeps the
 *  scale as it was. */
function LimitTick({
  id,
  end,
  value,
  fraction,
  format,
  toTyped = (v) => v,
  fromTyped = (v) => v,
  onCommit,
}: {
  id: string
  end: 'high' | 'low'
  value: number
  fraction: number
  format: (v: number) => string
  /** What the box shows for a value held, and what a typed figure is held
   *  as — a length's conversion, or none. */
  toTyped?: (v: number) => number
  fromTyped?: (v: number) => number
  onCommit: (value: number) => void
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  // Closing the box takes the focus with it, and the blur that follows must
  // not commit what Escape threw away or Enter already took.
  const closed = useRef(false)
  // The figure as typed: no float noise left from a conversion.
  const shown = String(Number(toTyped(value).toFixed(6)))
  useEffect(() => {
    if (editing) {
      closed.current = false
      ref.current?.select()
    }
  }, [editing])
  const close = (commit: boolean) => {
    if (closed.current) return
    closed.current = true
    const typed = (ref.current?.value ?? '').trim()
    const v = fromTyped(Number(typed))
    setEditing(false)
    // Text left as it was shown commits nothing: in inches it is rounded.
    if (commit && typed !== '' && typed !== shown && Number.isFinite(v) && v !== value) onCommit(v)
  }
  return editing ? (
    <input
      ref={ref}
      className="devtick-input"
      data-test={`${id}-limit-${end}-input`}
      type="number" lang="en"
      step="any"
      defaultValue={shown}
      style={{ bottom: `${fraction * 100}%` }}
      autoFocus
      onBlur={() => close(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') close(true)
        else if (e.key === 'Escape') close(false)
      }}
    />
  ) : (
    <button
      type="button"
      className="devtick-edit"
      data-test={`${id}-limit-${end}`}
      style={{ bottom: `${fraction * 100}%` }}
      title={t(end === 'high' ? 'deviation.legend.limit.high' : 'deviation.legend.limit.low')}
      onClick={() => setEditing(true)}
    >
      {format(value)}
    </button>
  )
}
