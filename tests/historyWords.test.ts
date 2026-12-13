// SPDX-License-Identifier: AGPL-3.0-only
// The names of the undo steps (src/state/historyStore.ts): every store action
// the app wraps as a step has its words in src/locales, so that no step reads
// as a function's name split into words — and a step is said in the language
// on screen while an agent reads it in English.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { english, showLanguage, t } from '../src/i18n'
import en from '../src/locales/en'
import de from '../src/locales/de'
import { CORE_STEPS, clearHistory, configureHistory, installHistory, useHistory } from '../src/state/historyStore'
import { useShell } from '../src/state/shellStore'
import { useThickness } from '../src/state/thicknessStore'

let uninstall: () => void
let unconfigure: () => void
beforeEach(() => {
  useThickness.setState(useThickness.getInitialState(), true)
  useShell.getState().setWorkspace('thickness')
  clearHistory()
  unconfigure = configureHistory({})
  uninstall = installHistory()
})
afterEach(() => {
  uninstall()
  unconfigure()
  showLanguage('en')
})

describe('the names of the undo steps', () => {
  it('have an entry for every store action the app wraps', () => {
    const missing = Object.values(CORE_STEPS)
      .flat()
      .filter((name) => !(`history.action.${name}` in en))
    expect(missing).toEqual([])
  })

  it('are said in the language on screen, and in English to an agent', () => {
    useThickness.getState().setLow(2)
    const label = useHistory.getState().past.at(-1)!.label
    expect(english(label)).toBe('Thickness: set low')
    showLanguage('de', de)
    expect(t.words(label)).toBe('Wandstärke: unteres Ende der Skala ändern')
    expect(english(label)).toBe('Thickness: set low')
  })
})
