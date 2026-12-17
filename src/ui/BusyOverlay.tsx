// SPDX-License-Identifier: AGPL-3.0-only
// Whenever the tool is reading a file or grinding on the mesh, it says so in
// the middle of the viewport — where the user is already looking, rather than
// in the corner of the status strip.
//
// A workspace's own long job — finding faces, building a solid, flattening —
// comes on the same card, from its WorkspaceTab.useBusy, so every workspace
// says it is working the same way.
//
// It subscribes to the stores itself instead of taking props, so a progress
// line arriving every few hundred milliseconds re-renders this card and
// nothing else.

import { useEffect, useState } from 'react'
import { useStore } from '../state/store'
import { useDeviation } from '../state/deviationStore'
import { useShell } from '../state/shellStore'
import { useThickness } from '../state/thicknessStore'
import { plugins } from '../plugins/registry'
import type { WorkspaceBusy } from '../plugins/api'
import { useT } from '../i18n/react'

/** A workspace's job quicker than this shows nothing, so an edit that lands
 *  at once does not flash the card. */
const WORKSPACE_SHOW_AFTER_MS = 300

/** Whether `active` has held for `ms` — false again the moment it lets go. */
function useHeldFor(active: boolean, ms: number): boolean {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    setHeld(false)
    if (!active) return
    const timer = window.setTimeout(() => setHeld(true), ms)
    return () => window.clearTimeout(timer)
  }, [active, ms])
  return active && held
}

/** The workspace on screen's job, if it has one. Every plugin's is asked for,
 *  in the same order on every render, so the hooks behind them stay put. */
function useWorkspaceBusy(): WorkspaceBusy | null {
  const workspace = useShell((s) => s.workspace)
  const tabs = plugins().flatMap((p) => (p.workspace ? [p.workspace] : []))
  const answers = tabs.map((tab) => tab.useBusy?.() ?? null)
  const i = tabs.findIndex((tab) => tab.id === workspace)
  return i >= 0 ? answers[i] : null
}

export function BusyOverlay() {
  const own = useWorkspaceBusy()
  const loading = useStore((s) => s.busy)
  // A search run for the user — Auto-align, Use symmetry — that takes
  // seconds on a big scan, with nothing on the part to show for it until it
  // ends.
  const workingWords = useStore((s) => s.working)
  const fitting = useStore(
    (s) => s.draft?.status === 'fitting' || s.elements.some((e) => e.status === 'fitting'),
  )
  const t = useT()
  const working = workingWords === null ? null : t.words(workingWords)
  const statusText = t.words(useStore((s) => s.statusText))
  // How far the job has got, when it says: a bar under the spinner.
  const progress = useStore((s) => s.progress)
  const nominalBusy = useDeviation((s) => s.nominalBusy)
  const aligning = useDeviation((s) => s.alignStatus === 'running')
  const mapping = useDeviation((s) => s.mapStatus === 'running')
  const volume = useDeviation((s) => s.volumeStatus === 'running')
  const measuring = useThickness((s) => s.status === 'running')
  // The split picker owns the whole stage while it is up, and runs the
  // alignment it was opened for from its own buttons.
  const picking = useDeviation((s) => s.picking)

  const busy = loading || nominalBusy || working !== null || fitting || aligning || mapping || measuring || volume
  // The workspace's job waits a moment before it shows — unless the app's
  // card is up already for the same work (an edit read in as a scan), which
  // it then names more closely.
  const ownLate = useHeldFor(own !== null, WORKSPACE_SHOW_AFTER_MS)
  if (picking) return null
  if (own && (ownLate || busy)) {
    const p = own.progress ?? null
    return (
      <div className="busyoverlay" data-test="workspace-busy">
        <div className="busycard">
          <span className="spinner big" />
          <b>{t.words(own.label)}</b>
          {p !== null && <BusyBar progress={p} />}
          {own.note && <span className="busynote">{t.words(own.note)}</span>}
        </div>
      </div>
    )
  }
  if (!busy || own) return null

  const label =
    loading || nominalBusy
      ? t('shell.busy.loading')
      : working !== null
        ? working
        : fitting
          ? t('shell.busy.fitting')
          : aligning
            ? t('shell.busy.aligning')
            : volume && !mapping && !measuring
              ? t('shell.busy.volume')
              : t('shell.busy.measuring')

  // A fit is short and reports nothing, so the strip still holds the
  // instruction that started it — repeating that under the spinner would read
  // as if the tool were still waiting to be told what to do.
  const note = fitting && !loading && !nominalBusy && working === null ? null : statusText

  return (
    <div className="busyoverlay" data-test="fitting-chip">
      <div className="busycard">
        <span className="spinner big" />
        <b>{label}</b>
        {progress !== null && <BusyBar progress={progress} />}
        {note && <span className="busynote">{note}</span>}
      </div>
    </div>
  )
}

/** How far the job has got, 0–1. */
function BusyBar({ progress }: { progress: number }) {
  return (
    <div className="busybar" data-test="busy-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      <span style={{ width: `${Math.max(2, Math.min(100, progress * 100))}%` }} />
    </div>
  )
}
