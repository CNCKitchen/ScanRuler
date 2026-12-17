// SPDX-License-Identifier: AGPL-3.0-only
// The volume error — the deviation as volumes — panel-side, folded away at
// the foot of the deviation panel until it is opened: the button that
// measures it under the alignment in hand, the totals — material the
// reference has and the part has not, material the part has and the
// reference has not, and what the scan does not say — and the regions
// largest first. A row lights its region in
// the viewport while the pointer is on it; a click frames it.

import type { Vec3 } from '../core/types'
import type { VolumeKind } from '../core/deviation/volume'
import { useDeviation } from '../state/deviationStore'
import { useStore } from '../state/store'
import { VOLUME_COLORS } from '../viewer/volumeLayer'
import { FoldSection } from './FoldSection'
import { InfoDot } from './InfoDot'
import { useCloudRefusal } from './cloudGate'
import { useLength } from '../app/useUnits'
import { fmtVol, lengthInputText, MM_PER_INCH, unitWord, type DisplayUnits } from '../core/units'
import type { Key } from '../i18n'
import { useT } from '../i18n/react'

/** Rows in the list; the rest are counted under it. */
const LISTED = 15

const KIND_NAMES = {
  excess: 'deviation.volume.kind.excess',
  missing: 'deviation.volume.kind.missing',
  unsure: 'deviation.volume.kind.unsure',
} as const satisfies Record<VolumeKind, Key>

/** A volume: cubic centimetres or millimetres beside millimetres, cubic
 *  inches beside inches — four decimals under one, three over. */
function volumeText(v: number, units: DisplayUnits): string {
  if (units === 'in') return fmtVol(v, units, v >= MM_PER_INCH ** 3 ? 1 : 3)
  // i18n-ok: a figure and its unit
  return v >= 1000 ? `${(v / 1000).toFixed(2)} cm³` : `${v.toFixed(v >= 100 ? 0 : 1)} ${unitWord(units, 3)}`
}

export function VolumeSection({
  className,
  onMeasure,
  onFrame,
}: {
  className: string
  onMeasure: () => void
  /** Frame a box in the viewport, in the reference's frame. */
  onFrame: (min: Vec3, max: Vec3) => void
}) {
  const volume = useDeviation((s) => s.volume)
  const status = useDeviation((s) => s.volumeStatus)
  const noVolume = useCloudRefusal('deviate-volume')
  const message = useDeviation((s) => s.volumeMessage)
  const tolerance = useDeviation((s) => s.tolerance)
  const show = useDeviation((s) => s.showVolume)
  const setShow = useDeviation((s) => s.setShowVolume)
  const hover = useDeviation((s) => s.volumeHover)
  const setHover = useDeviation((s) => s.setVolumeHover)
  const running = status === 'running'
  const progress = useStore((s) => s.progress)
  const kept = volume ? volume.regions.filter((r) => r.kind !== 'unsure' || r.volume >= volume.cell ** 3 * 64) : []
  // Lengths and volumes in the units shown; a tolerance as it was typed.
  const len = useLength()
  const t = useT()
  const mm3 = (v: number): string => volumeText(v, len.units)
  const typed = (mm: number): string => `${lengthInputText(mm, len.units)} ${len.word()}`

  return (
    <FoldSection
      id="volume"
      icon="volumeError"
      title={t('deviation.volume.title')}
      className={className}
      tally={
        running
          ? t('deviation.volume.tally.measuring')
          : volume
            ? t('deviation.volume.tally.regions', { n: kept.length })
            : undefined
      }
      info={
        <InfoDot title={t('deviation.volume.title')}>
          <p>{t.rich('deviation.volume.info.what')}</p>
          <p>{t.rich('deviation.volume.info.holes')}</p>
        </InfoDot>
      }
    >
      <button className="primary block" data-test="volume-measure" disabled={running || noVolume !== null} title={noVolume ?? undefined} onClick={onMeasure}>
        {running ? (
          <>
            <span className="spinner" />{' '}
            {progress !== null
              ? t('deviation.volume.finding.percent', { percent: Math.round(progress * 100) })
              : t('deviation.volume.finding')}
          </>
        ) : volume ? (
          t('deviation.volume.findAgain')
        ) : (
          t('deviation.volume.find')
        )}
      </button>
      {message && <p className="alarmtext">{t.words(message)}</p>}
      {!volume && !running && !message && (
        <p className="hint">{t('deviation.volume.hint', { tolerance: typed(tolerance) })}</p>
      )}
      {volume && (
        <>
          {volume.tolerance !== tolerance && <p className="hint">{t('deviation.volume.measuredAt', { was: typed(volume.tolerance), now: typed(tolerance) })}</p>}
          {(['excess', 'missing', 'unsure'] as const).map((k) => (
            <div className="kv" key={k} data-test={`volume-total-${k}`}>
              <span className="dot" style={{ background: VOLUME_COLORS[k] }} />
              <span className="name">{t(KIND_NAMES[k])}</span>
              <b>
                {mm3(volume.totals[k].volume)} · {volume.totals[k].share.toFixed(2)} %
              </b>
            </div>
          ))}
          <p className="hint">
            {t('deviation.volume.cells', {
              cell: len.fmt(volume.cell, 2),
              smallest: len.fmt(volume.smallestSeen, 2),
              volume: mm3(volume.modelVolume),
              seconds: (volume.timings.total / 1000).toFixed(1),
            })}
          </p>
          <label className="checkrow">
            <input type="checkbox" data-test="volume-show" checked={show} onChange={(e) => setShow(e.target.checked)} />
            <span>{t('deviation.volume.show')}</span>
          </label>
          {kept.length === 0 ? (
            <p className="hint">{t('deviation.volume.noRegion')}</p>
          ) : (
            <div onPointerLeave={() => setHover(null)}>
              {kept.slice(0, LISTED).map((r) => {
                const index = volume.regions.indexOf(r)
                return (
                  <div
                    className={'kv' + (hover === index ? ' sel' : '')}
                    key={index}
                    data-test="volume-region"
                    style={{ cursor: 'pointer' }}
                    title={t(
                      r.thickness < 3 * volume.cell
                        ? 'deviation.volume.region.title.layer'
                        : 'deviation.volume.region.title.lump',
                      {
                        kind: t(KIND_NAMES[r.kind]),
                        volume: mm3(r.volume),
                        depth: len.fmt(r.maxDepth, 2),
                        thickness: len.fmt(r.thickness, 2),
                      },
                    )}
                    onPointerEnter={() => setHover(index)}
                    onClick={() => onFrame(r.box.min, r.box.max)}
                  >
                    <span className="dot" style={{ background: VOLUME_COLORS[r.kind] }} />
                    <span className="name">
                      {t('deviation.volume.region.name', { kind: t(KIND_NAMES[r.kind]), depth: len.fmt(r.maxDepth, 1) })}
                    </span>
                    <b>{mm3(r.volume)}</b>
                  </div>
                )
              })}
              {kept.length > LISTED && <p className="hint">{t('deviation.volume.more', { n: kept.length - LISTED })}</p>}
            </div>
          )}
        </>
      )}
    </FoldSection>
  )
}
