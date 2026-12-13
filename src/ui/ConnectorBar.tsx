// SPDX-License-Identifier: AGPL-3.0-only
// The strip under the top bar that tells the person their AI app's
// ScanRuler connector — the scanruler-mcp server it starts — is older than
// this page's commands assume, and how to update it: a sentence to ask the
// agent with, or by hand one copy-ready step per app, then quitting the app
// and opening it again. Shown while the agent connection is on and the server
// it reached is too old.

import { useState } from 'react'
import { CONNECTOR_ASK, CONNECTOR_STEPS, serverTooOld, useAgentLink, WANTS_SERVER } from '../commands/agentLink'
import { usePrefs } from '../state/prefsStore'
import { CopyButton } from './CopyButton'
import { msg } from '../i18n'
import { useT } from '../i18n/react'

export function ConnectorBar() {
  const t = useT()
  const agentLink = usePrefs((s) => s.agentLink)
  const server = useAgentLink((s) => s.server)
  const [hidden, setHidden] = useState<string | null>(null)
  if (!agentLink || !serverTooOld(server)) return null
  const which = server?.version ?? 'old'
  if (hidden === which) return null
  return (
    <aside className="connector-bar" data-test="connector-bar" aria-label={t('shell.connector.label')}>
      <p>
        {server?.version
          ? t.rich('shell.connector.old', { version: server.version, wants: WANTS_SERVER })
          : t.rich('shell.connector.old.unknown', { wants: WANTS_SERVER })}
      </p>
      <div className="connector-ask" data-test="connector-bar-ask">
        {t.rich('shell.connector.ask')}
        <code>{CONNECTOR_ASK}</code>
        <CopyButton label={t('shell.copy')} className="ghost" onCopy={() => void navigator.clipboard?.writeText(CONNECTOR_ASK)} />
      </div>
      <p>{t.rich('shell.connector.byHand')}</p>
      <ul>
        {CONNECTOR_STEPS.map((step) => (
          <li key={step.app}>
            <span>{t.rich('shell.connector.step', { app: step.app, how: msg(`shell.connector.how.${step.kind}`) })}</span>
            <code>{step.text}</code>
            <CopyButton label={t('shell.copy')} className="ghost" onCopy={() => void navigator.clipboard?.writeText(step.text)} />
          </li>
        ))}
      </ul>
      <button className="ghost" data-test="connector-bar-hide" onClick={() => setHidden(which)}>
        {t('shell.connector.hide')}
      </button>
    </aside>
  )
}
