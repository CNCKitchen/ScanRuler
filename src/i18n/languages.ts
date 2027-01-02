// SPDX-License-Identifier: AGPL-3.0-only
// The languages the app can be shown in, and the choosing of one. Only the
// page's own thread loads a language: a worker and the headless engine make
// messages (index.ts) and never say them in anything but English.
//
// A language is a folder src/locales/<id>/ whose index.ts default-exports
// every key of the English one. To add one: copy src/locales/en, translate
// the values, and list it below — see docs/translating.md.

import { addWords, language, onLanguageFile, pluginLanguageFiles, showLanguage, type Catalog, type LanguageFile } from './index'

export interface Language {
  id: string
  /** Its own name, as its speakers write it. */
  name: string
  /** Not all of the app is in it yet: offered in Settings, but not chosen
   *  from the browser's language — no one is moved into half a translation
   *  without asking for it. */
  partial?: boolean
}

/** Sorted by name, as the picker shows them. */
export const LANGUAGES: readonly Language[] = [
  { id: 'de', name: 'Deutsch', partial: true },
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'Français', partial: true },
  { id: 'nl', name: 'Nederlands', partial: true },
]

const LANGUAGE_KEY = 'scanruler.lang'

const files = import.meta.glob<{ default: Catalog }>(['../locales/*/index.ts', '!../locales/en/index.ts'])

/** A plugin's file read, or nothing where it would not load. */
const loaded = (file: LanguageFile): Promise<Catalog> => file().then((m) => m.default, () => ({}))

// A plugin that brings its words after the language was chosen — one found
// late — has them said as soon as they are read.
let loading: string | null = null
onLanguageFile((lang, file) => {
  if (lang === language() || lang === loading) void loaded(file).then((table) => addWords(lang, table))
})

const known = (id: unknown): id is string => typeof id === 'string' && LANGUAGES.some((l) => l.id === id)

/** The language to start in: `?lang=` in the address (not remembered — a
 *  link, a test), else the one chosen in Settings, else the browser's where
 *  the app is whole in it, else English. */
export function startLanguage(): string {
  try {
    const asked = new URLSearchParams(location.search).get('lang')
    if (known(asked)) return asked
    const stored = localStorage.getItem(LANGUAGE_KEY)
    if (known(stored)) return stored
  } catch {
    // No address or no storage: the browser's language, below.
  }
  for (const tag of typeof navigator === 'undefined' ? [] : navigator.languages ?? []) {
    const id = tag.toLowerCase().split('-')[0]
    const found = LANGUAGES.find((l) => l.id === id)
    if (found && !found.partial) return found.id
  }
  return 'en'
}

/**
 * Show the app in a language, loading it first. Resolves false, with the
 * language on screen unchanged, when it is not one or would not load — a
 * network gone mid-session is no reason to blank the words.
 */
export async function setLanguage(id: string, remember = true): Promise<boolean> {
  if (!known(id)) return false
  if (id !== 'en') {
    const load = files[`../locales/${id}/index.ts`]
    if (!load) return false
    loading = id
    try {
      // The app's file and the plugins' own, as one table: a plugin's that
      // will not load leaves its words in English, and the rest in place.
      const [own, ...added] = await Promise.all([load(), ...pluginLanguageFiles(id).map(loaded)])
      showLanguage(id, Object.assign({}, own.default, ...added))
    } catch {
      return false
    } finally {
      if (loading === id) loading = null
    }
  } else showLanguage('en')
  if (typeof document !== 'undefined') document.documentElement.lang = id
  if (remember) {
    try {
      localStorage.setItem(LANGUAGE_KEY, id)
    } catch {
      // Not remembered, but shown.
    }
  }
  return true
}
