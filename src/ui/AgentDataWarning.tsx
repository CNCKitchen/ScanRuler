// SPDX-License-Identifier: AGPL-3.0-only
// The warning before the agent connection first comes on, in Settings or by a
// pairing link: from then on the person's data does not stay on this computer.
// Up while prefsStore's agentDataAsking is; nothing connects until "Connect the
// agent" is pressed, and Cancel, Escape or a click beside it leave it off. The
// answer "yes" is remembered in this browser.

import { usePrefs } from '../state/prefsStore'
import { useModal } from './modalFocus'
import { useT } from '../i18n/react'

export function AgentDataWarning() {
  const t = useT()
  const asking = usePrefs((s) => s.agentDataAsking)
  const answer = usePrefs((s) => s.answerAgentData)
  // Over Settings when its switch asked: Escape answers this, not both.
  const dialog = useModal(asking, () => answer(false))

  if (!asking) return null
  return (
    <div className="modalback" onClick={() => answer(false)}>
      <div
        ref={dialog}
        className="modal agentdata"
        data-test="agent-data-warning"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="agent-data-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modalhead">
          <h2 id="agent-data-title">{t('shell.agentData.title')}</h2>
          <button className="x" onClick={() => answer(false)} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        <p>{t.rich('shell.agentData.what')}</p>
        <p>{t('shell.agentData.own')}</p>
        <p className="dim">{t('shell.agentData.once')}</p>
        <div className="modalfoot">
          <button data-test="agent-data-decline" onClick={() => answer(false)}>
            {t('common.cancel')}
          </button>
          <button className="primary" data-test="agent-data-accept" onClick={() => answer(true)}>
            {t('shell.agentData.connect')}
          </button>
        </div>
      </div>
    </div>
  )
}
