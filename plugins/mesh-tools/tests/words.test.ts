// SPDX-License-Identifier: AGPL-3.0-only
// The plugin's words (../locales): keys of its own, and every language a
// whole translation of the English — the same test the app's languages are
// held to (src/i18n/check.ts).
import { describe, expect, it } from 'vitest'
import type { Catalog } from '../../../src/i18n'
import { englishFaults, keyFaults, translationFaults } from '../../../src/i18n/check'
import appEn from '../../../src/locales/en'
import en from '../locales/en'

const languages = import.meta.glob<{ default: Catalog }>(['../locales/*/index.ts', '!../locales/en/index.ts'], { eager: true })

describe('the English entries', () => {
  it('are keys of the plugin\'s own, with an `other` form wherever they have forms', () => {
    expect(keyFaults('mesh.', en, appEn)).toEqual([])
    expect(englishFaults(en)).toEqual([])
  })
})

describe.each(Object.entries(languages).map(([path, file]) => [path.split('/').at(-2)!, file.default] as const))('the %s entries', (id, table) => {
  it('are the English keys, with only the values and tags the English entry has, in forms the language has', () => {
    expect(translationFaults(id, en, table)).toEqual([])
  })
})
