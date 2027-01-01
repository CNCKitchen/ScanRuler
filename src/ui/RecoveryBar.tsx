// SPDX-License-Identifier: AGPL-3.0-only
// The strip under the top bar that offers what another page left in this
// browser's local recovery: pick a checkpoint, restore it, or discard it.
// What a checkpoint holds, and how one comes back, is useRecovery's.

import { useState } from 'react'
import type { RecoveryStatus } from '../app/useRecovery'
import { useStore } from '../state/store'
import { useT } from '../i18n/react'

// The closed dropdown has a set width (styles.css) so the buttons after it do
// not move with the file's name; a long name gives up its middle to fit, and
// keeps the start and the extension that tell one file from another.
const NAME_LENGTH = 36
function shortName(name: string): string {
  if (name.length <= NAME_LENGTH) return name
  const head = Math.ceil((NAME_LENGTH - 1) * 0.6)
  return `${name.slice(0, head)}…${name.slice(name.length - (NAME_LENGTH - 1 - head))}`
}

export function RecoveryBar({ recovery }: { recovery: RecoveryStatus }) {
  const t = useT()
  const [selected, setSelected] = useState('')
  const busy = useStore((s) => s.busy)
  if (!recovery.available.length) return null
  const id = recovery.available.some((item) => item.id === selected) ? selected : recovery.available[0].id
  const current = recovery.available.find((item) => item.id === id)
  return <aside className="recovery-bar" data-test="recovery-bar" aria-label={t('shell.recovery.label')}>
    <span>{t('shell.recovery.available')}</span>
    <select aria-label={t('shell.recovery.checkpoint')} title={current?.name} value={id} onChange={(event) => setSelected(event.target.value)}>
      {recovery.available.map((item) => <option key={item.id} value={item.id}>
        {shortName(item.name)} — {new Date(item.savedAt).toLocaleString()}
      </option>)}
    </select>
    <button data-test="restore-checkpoint" disabled={busy || recovery.working} onClick={() => void recovery.restore(id)}>{t('common.restore')}</button>
    <button data-test="discard-checkpoint" disabled={busy || recovery.working} onClick={() => void recovery.discard(id)}>{t('shell.recovery.discard')}</button>
  </aside>
}
