// SPDX-License-Identifier: AGPL-3.0-only
// The units window: what an STL or point-cloud file about to be opened is in. Put up by the
// import (state/unitsPromptStore) before it reads the file, with the last
// answer offered first; Open reads the file in the units picked, Cancel and
// Escape leave it unopened. Open has the focus when it comes up (modalFocus). "Don't ask again" makes the answer stand for
// every such file from here on — Settings → Files brings the question back.

import { useEffect, useState } from 'react'
import { extensionOf } from '../core/formats'
import { MESH_UNITS, type MeshUnits } from '../core/meshUnits'
import { usePrefs } from '../state/prefsStore'
import { useUnitsPrompt } from '../state/unitsPromptStore'
import { useModal } from './modalFocus'
import { useT } from '../i18n/react'

export function UnitsModal() {
  const request = useUnitsPrompt((s) => s.request)
  const answer = useUnitsPrompt((s) => s.answer)
  const cancel = useUnitsPrompt((s) => s.cancel)
  const offered = usePrefs((s) => s.stlUnits)
  const [units, setUnits] = useState<MeshUnits>(offered)
  const [remember, setRemember] = useState(false)
  const t = useT()

  // Each question starts from the last answer, and without the switch set:
  // "Don't ask again" is a decision for each file it is put to, not a
  // leftover from the one before.
  useEffect(() => {
    if (!request) return
    setUnits(usePrefs.getState().stlUnits)
    setRemember(false)
  }, [request])

  // Escape dismisses (modalFocus), Enter opens. Captured, so the workspace
  // behind never sees them.
  const dialog = useModal(request !== null, cancel)
  useEffect(() => {
    if (!request) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.stopPropagation()
        // Enter on a focused button is that button's: Cancel focused and
        // Enter pressed opened the file all the same (issue 34). The browser
        // clicks it.
        if ((e.target as HTMLElement | null)?.closest?.('button')) return
        answer(units, remember)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [request, units, remember, answer])

  if (!request) return null
  const kind = extensionOf(request.fileName).toUpperCase()
  return (
    <div className="modalback" onClick={cancel}>
      <div
        ref={dialog}
        className="modal units"
        data-test="units-modal"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="units-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modalhead">
          <h2 id="units-title">{t('units.title', { file: request.fileName })}</h2>
          <button className="x" data-test="units-cancel" onClick={cancel} aria-label={t('common.cancel')}>
            ×
          </button>
        </div>
        <p className="dim">{t('units.intro', { kind })}</p>
        <div className="setting">
          <span id="units-label">{t('units.label')}</span>
          <div className="keys" role="radiogroup" aria-labelledby="units-label">
            {MESH_UNITS.map((u) => (
              <button
                key={u.id}
                role="radio"
                aria-checked={units === u.id}
                className={units === u.id ? 'on' : undefined}
                data-test={`units-${u.id}`}
                onClick={() => setUnits(u.id)}
              >
                {t(`units.name.${u.id}`)}
              </button>
            ))}
          </div>
        </div>
        <label className="checkrow settings-check">
          <input
            type="checkbox"
            data-test="units-remember"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <span>{t.rich('units.remember', { kind })}</span>
        </label>
        <div className="modalfoot">
          <button onClick={cancel}>{t('common.cancel')}</button>
          <button className="primary" data-test="units-open" data-autofocus onClick={() => answer(units, remember)}>
            {t('units.open')}
          </button>
        </div>
      </div>
    </div>
  )
}
