// SPDX-License-Identifier: AGPL-3.0-only
// Machine status strip: ready-lamp, what the tool is doing right now, the
// running tally of what has been measured, and the imprint. Nothing that is a
// switch — the ways of looking at the part are on the view bar in the corner
// of the stage, and what is set once and left is in Settings; a strip that
// held both was a row of small print nobody could find anything in.

import { useStore } from '../state/store'
import { useSyncExternalStore } from 'react'
import { pluginBusy, useCommandActivity, watchSession } from '../commands/activity'
import { useAgentLink } from '../commands/agentLink'
import { progressPhaseText, useTaskActivity } from '../state/taskActivity'
import { useDeviation } from '../state/deviationStore'
import { useThickness } from '../state/thicknessStore'
import { useFlat } from '../state/flatStore'
import { useT } from '../i18n/react'

export function StatusStrip() {
  const busy = useStore((s) => s.busy)
  // What the tool has to say comes as words to be said in the language on
  // screen.
  const t = useT()
  const errorWords = useStore((s) => s.errorText)
  const errorText = errorWords === null ? null : t.words(errorWords)
  const statusText = t.words(useStore((s) => s.statusText))
  const elements = useStore((s) => s.elements)
  const draft = useStore((s) => s.draft)
  const openImprint = useStore((s) => s.openImprint)
  // A command an agent is running: named here, for as long as it runs.
  const agent = useCommandActivity((s) => s.running)
  const agentConnected = useAgentLink((s) => s.status === 'connected')
  const tasks = useTaskActivity((s) => s.tasks)
  const taskList = Object.values(tasks)
  const task = taskList.find((t) => t.percent !== null) ?? taskList[0]
  const progress = useStore((s) => s.progress)
  const workingWords = useStore((s) => s.working)
  const working = workingWords === null ? null : t.words(workingWords)
  // Said here, so that the snapshot is text: a message made anew on every
  // look would never compare equal.
  const pluginSaid = () => {
    const work = pluginBusy()
    return work === null ? null : t.words(work)
  }
  const pluginWork = useSyncExternalStore(watchSession, pluginSaid, pluginSaid)
  const nominalBusy = useDeviation((s) => s.nominalBusy)
  const aligning = useDeviation((s) => s.alignStatus === 'running')
  const mapping = useDeviation((s) => s.mapStatus === 'running' || s.referenceStatus === 'running' || s.elementStatus === 'running')
  const volume = useDeviation((s) => s.volumeStatus === 'running')
  const measuring = useThickness((s) => s.status === 'running')
  const imageBusy = useFlat((s) => s.imageBusy)
  const edges = useFlat((s) => s.edgeStatus === 'running')

  const fitting = draft?.status === 'fitting' || elements.some((e) => e.status === 'fitting')
  const activity = working ?? (nominalBusy ? t('shell.strip.loadingReference') : imageBusy ? t('shell.strip.loadingImage') : fitting ? t('shell.strip.fitting')
    : aligning ? t('shell.strip.aligning') : mapping ? t('shell.strip.mapping') : volume ? t('shell.strip.volume')
      : measuring ? t('shell.strip.thickness') : edges ? t('shell.strip.edges') : pluginWork)
  const active = Boolean(busy || agent || activity || task)
  const lamp = errorText ? 'lamp err' : active ? 'lamp busy' : 'lamp' // i18n-ok: class names
  const state = errorText ? 'error' : active ? 'working' : 'ready'
  const fraction = (busy || working || aligning || mapping || volume || measuring) && progress !== null && Number.isFinite(progress)
    ? Math.round(Math.max(0, Math.min(100, progress * 100))) : null
  const percent = task ? task.percent : fraction
  const note = (task ? t.words(task.text) : null) ?? (busy || working ? statusText || activity : activity) ?? statusText
  const phase = progressPhaseText(note, percent)

  const done = elements.filter((e) => e.fit)
  const dimensions = useStore((s) => s.dimensions)

  return (
    <footer className="strip">
      <div data-test="app-activity-state" role="status">
        <span className={lamp} />{' '}
        {state === 'working' && percent !== null ? t('shell.strip.working.percent', { percent }) : t(`shell.strip.${state}`)}
      </div>
      {elements.length > 0 && (
        <div>
          {done.length !== elements.length
            ? t.rich('shell.strip.tally.partial', { done: done.length, total: elements.length, dims: dimensions.length })
            : t.rich('shell.strip.tally', { done: done.length, dims: dimensions.length })}
        </div>
      )}
      <div className="msg grow">
        {errorText ? (
          <span className="warn">⚠ {errorText}</span>
        ) : agent ? (
          <span data-test="agent-running">
            <b>{agent.title}</b> <code>{agent.name}</code>
            {phase ? ` — ${phase}` : ''}
          </span>
        ) : active ? (
          <span data-test="task-progress">{phase}</span>
        ) : (
          statusText
        )}
      </div>
      <button
        className="stripimprint"
        onClick={() => openImprint(true)}
        title={t('shell.strip.imprint.title')}
      >
        § <span className="btxt">{t('shell.strip.imprint')}</span>
      </button>
      <a href="https://www.cnckitchen.com" target="_blank" rel="noreferrer" data-test="local-note">
        {t.rich(agentConnected ? 'shell.strip.agent' : 'shell.strip.local', undefined, { l: (c) => <span className="ltxt">{c}</span> })}
      </a>
    </footer>
  )
}
