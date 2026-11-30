// SPDX-License-Identifier: AGPL-3.0-only
// A job's progress in a tool panel: a thin bar filled as far as the job has
// got, the percent beside it and the step it is at under it — so a search
// that takes a few seconds never looks frozen. In the app's colours, light
// or dark.

export function ProgressBar({ fraction, text, testId }: { fraction: number | null; text: string | null; testId?: string }) {
  const percent = fraction === null || !Number.isFinite(fraction) ? null : Math.round(Math.max(0, Math.min(1, fraction)) * 100)
  return (
    <div className="progressbar" data-test={testId} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}>
      <div className="progressbar-row">
        <div className="progressbar-track">
          <span className={percent === null ? 'waiting' : undefined} style={percent === null ? undefined : { width: `${percent}%` }} />
        </div>
        <b>{percent === null ? '' : `${percent} %`}</b>
      </div>
      {text && <p className="progressbar-note">{text}</p>}
    </div>
  )
}
