// SPDX-License-Identifier: AGPL-3.0-only
// The undo and redo keys in the top bar, each naming in its tooltip the step
// it would take — the editor's own, while an editor with a history of its
// own is active. The store subscriptions are not read: they are there so the
// keys are drawn again when a computation or an editor starts or finishes,
// the things that block a step.

import { useT } from '../i18n/react'
import { useRef } from 'react'
import { activeLocalHistory, historyBlocked, historyWatchers, redo, undo, useHistory } from '../state/historyStore'
import { useStore } from '../state/store'
import { useFlat } from '../state/flatStore'
import { useDeviation } from '../state/deviationStore'
import { useThickness } from '../state/thicknessStore'
import { Icon } from './icons'
import { modLabel } from './platform'

export function UndoRedo() {
  const t = useT()
  const history = useHistory()
  // Re-evaluate availability as computations and editors start or finish.
  useStore((s) => !!(s.busy || s.draft || s.dimDraft || s.alignDraft || s.sectionDraft))
  useFlat((s) => !!(s.imageBusy || s.draft || s.dimDraft || s.tool.kind !== 'none'))
  useDeviation((s) => s.alignStatus === 'running' || s.mapStatus === 'running' || s.nominalBusy)
  useThickness((s) => s.status === 'running')
  // What the plugins' histories hang on — the same hooks on every render,
  // those registered before the keys were first drawn.
  const watchers = useRef(historyWatchers()).current
  for (const watch of watchers) watch()
  const local = activeLocalHistory()
  const blocked = historyBlocked()
  const canUndo = !blocked && (local ? local.canUndo() : history.past.length > 0)
  const canRedo = !blocked && (local ? local.canRedo() : history.future.length > 0)
  const hint = blocked ? t('history.blocked') : null
  const undoKeys = `${modLabel}+Z`
  const redoKeys = `${modLabel}+Y / ${modLabel}+Shift+Z`
  const last = history.past.at(-1)
  const next = history.future.at(-1)
  return <div className="undokeys" data-test="undo-keys">
    <button className="ghost" data-test="undo" aria-label={t('history.undo')} disabled={!canUndo}
      title={hint ?? (local ? t('history.undo.title.local', { what: local.label, keys: undoKeys })
        : last ? t('history.undo.title.step', { step: last.label, keys: undoKeys }) : t('history.undo.title', { keys: undoKeys }))}
      onClick={() => void undo()}><Icon name="undo" size={16} /></button>
    <button className="ghost" data-test="redo" aria-label={t('history.redo')} disabled={!canRedo}
      title={hint ?? (local ? t('history.redo.title.local', { what: local.label, keys: redoKeys })
        : next ? t('history.redo.title.step', { step: next.label, keys: redoKeys }) : t('history.redo.title', { keys: redoKeys }))}
      onClick={() => void redo()}><Icon name="redo" size={16} /></button>
  </div>
}
