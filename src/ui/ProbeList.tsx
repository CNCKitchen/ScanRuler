// SPDX-License-Identifier: AGPL-3.0-only
// The pinned readings of a map, panel-side: the count, one row per pin and
// the way to take them off again. The deviation and thickness panels share
// it — only how a value is written differs, and the caller says that. The
// switch that puts away the pins on the far side of the part sits here too,
// with the list it thins.

import { usePrefs } from '../state/prefsStore'
import { useLength } from '../app/useUnits'
import type { Probe } from '../state/probes'
import { Icon } from './icons'
import { InfoDot } from './InfoDot'
import { copyText, useContextMenu } from './ContextMenu'
import { modLabel } from './platform'
import { useT } from '../i18n/react'

export function ProbeList({
  probes,
  format,
  onRemove,
  onClear,
  className = 'group',
  rowTestId,
  hint,
}: {
  probes: Probe[]
  /** How a pinned value is written — signed for a deviation, plain for a
   *  wall thickness. */
  format: (value: number) => string
  onRemove: (id: number) => void
  onClear: () => void
  /** The group's class, so a panel that fades its sections can fade this one
   *  with them. */
  className?: string
  rowTestId: string
  /** What an empty list says instead of how a reading is pinned. */
  hint?: string
}) {
  const t = useT()
  const hidePinsBehind = usePrefs((s) => s.hidePinsBehind)
  const setHidePinsBehind = usePrefs((s) => s.setHidePinsBehind)
  return (
    <div className={className}>
      <div className="g-label">
        <span>{t('deviation.pins')}</span>
        <b>{probes.length}</b>
      </div>
      {probes.length === 0 ? (
        <p className="hint">{hint ?? t('deviation.pins.hint', { mod: modLabel })}</p>
      ) : (
        <>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="toggle-pins-behind"
              checked={hidePinsBehind}
              onChange={(e) => setHidePinsBehind(e.target.checked)}
            />
            <span>{t('deviation.pins.hideBehind')}</span>
            <InfoDot title={t('deviation.pins.hideBehind')}>
              <p>{t('deviation.pins.hideBehind.info.on')}</p>
              <p>{t('deviation.pins.hideBehind.info.off')}</p>
            </InfoDot>
          </label>
          {probes.map((p, i) => (
            <ProbeRow key={p.id} probe={p} no={i + 1} rowTestId={rowTestId} format={format} onRemove={onRemove} />
          ))}
          <button className="block" onClick={onClear}>
            {t('deviation.pins.clear')}
          </button>
        </>
      )}
    </div>
  )
}

/** One pinned reading; a right click offers its value and spot to copy. */
function ProbeRow({ probe: p, no, rowTestId, format, onRemove }: { probe: Probe; no: number; rowTestId: string; format: (value: number) => string; onRemove: (id: number) => void }) {
  const len = useLength()
  const t = useT()
  const spot = p.point.map((v) => len.fmt(v, 1, { bare: true })).join(', ')
  const ctx = useContextMenu(t('deviation.pins.menu.heading', { no }), () => [
    { label: t('deviation.pins.menu.copyReading'), onSelect: () => copyText(format(p.value)) },
    { label: t('deviation.pins.menu.copyPosition'), onSelect: () => copyText(spot) },
    { label: t('deviation.pins.menu.remove'), danger: true, rule: true, onSelect: () => onRemove(p.id) },
  ])
  return (
    <>
      <div className="kv" data-test={rowTestId} onContextMenu={ctx.onContextMenu}>
        <span className="probeno">{no}</span>
        <span className="name">{spot}</span>
        <b>{format(p.value)}</b>
        <button className="x" title={t('deviation.pins.remove')} onClick={() => onRemove(p.id)}>
          <Icon name="bin" size={14} />
        </button>
      </div>
      {ctx.menu}
    </>
  )
}
