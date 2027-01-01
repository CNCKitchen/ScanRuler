// SPDX-License-Identifier: AGPL-3.0-only
// The words on screen, by key. English is in src/locales/en and is part of
// the app; every other language is a file of the same keys, loaded when it
// is chosen (languages.ts). A key with no translation reads in English.
//
// Two ways to the screen:
//
//   t('draft.create', { kind })     in a component, which re-renders when the
//                                   language changes (useT, react.tsx)
//   msg('fit.tooFewPoints', { n })  anywhere else — core, a worker, a store —
//                                   which makes a Message: the key and its
//                                   values, as plain data
//
// A Message is words not yet said. It crosses a worker's postMessage, sits in
// a store, and is turned into text only where it is shown: t.words(m) on
// screen, in the language chosen then; english(m) for an agent, a log or a
// test, whatever the screen is set to. So nothing outside a component asks
// what the language is, and nothing an agent reads changes with it.
//
// An entry is a sentence with {placeholders}, or several forms of it:
//
//   'mark.points': { one: '{n} point', other: '{n} points' }
//       by the count n, in the plural forms the language has (Intl.PluralRules);
//       a form named by a number ('0') is taken for exactly that count
//   'draft.back': { $by: 'kind', plane: 'Die Ebene ist …', other: '…' }
//       by the value of the parameter $by names — a language whose words
//       change with what is inserted writes the sentence out for each
//
// {n} prints with the language's thousands separator; every other number as
// it is. A sentence is never put together from translated pieces: word order,
// case and gender are the translator's, so the whole sentence is one entry.
//
// The parameters a key takes are read off its English text by the compiler,
// so a missing or misspelt one does not build, and neither does a key that
// is not there.
//
// A plugin brings its own words — plugins/<id>/locales, the same shape as
// src/locales — and adds them with pluginWords(), which hands back a msg()
// that knows its keys beside the app's. They are said like any others.

import en from '../locales/en'

/** Several forms of one sentence: by plural category of `n`, or by the value
 *  of the parameter `$by` names. `other` is the form taken when none fits. */
export type Variants = { readonly [form: string]: string }
export type Entry = string | Variants
export type Catalog = { readonly [key: string]: Entry }

/** Words not yet said: a key and the values for its placeholders. Plain data. */
export interface Message {
  readonly key: string
  readonly params?: Readonly<Record<string, Param>>
}

/** What a placeholder is filled with: text as it is, a number, or a message
 *  said in the same language as the sentence around it. */
export type Param = string | number | Message

/** Words either way: a message, or text that is already what it should be —
 *  a file's name, something a person typed, an error from a library. */
export type Words = string | Message

type Names<S> = S extends `${string}{${infer N}}${infer R}` ? N | Names<R> : never
type ParamNames<E> = E extends string
  ? Names<E>
  : E extends { readonly $by: infer B extends string }
    ? B | Names<E[keyof E]>
    : E extends Variants
      ? 'n' | Names<E[keyof E]>
      : never

/** The arguments after a key: none, or the values its English text names. */
export type Args<C, K extends keyof C> = [ParamNames<C[K]>] extends [never]
  ? []
  : [params: { readonly [P in ParamNames<C[K]>]: Param }]

export type En = typeof en
export type Key = keyof En & string

/** A language's file: every key of the English one, in forms of its own. */
export type Translation<C = En> = { readonly [K in keyof C]: Entry }

const tables: Record<string, Catalog> = { en }
let current = 'en'
const listeners = new Set<() => void>()

/** A language's file as a bundler hands it over: loaded when asked for. */
export type LanguageFile = () => Promise<{ default: Catalog }>

/** The plugins' own languages, by language id: what languages.ts loads
 *  beside the app's file when a language is chosen. */
const pluginFiles = new Map<string, LanguageFile[]>()
const fileListeners = new Set<(lang: string, file: LanguageFile) => void>()

/** The plugins' files for a language. */
export const pluginLanguageFiles = (lang: string): readonly LanguageFile[] => pluginFiles.get(lang) ?? []

/** Called when a plugin adds a language file — one may after the language
 *  on screen was chosen; returns how to stop. */
export function onLanguageFile(listener: (lang: string, file: LanguageFile) => void): () => void {
  fileListeners.add(listener)
  return () => fileListeners.delete(listener)
}

/** Entries added to a language already in hand, or kept for when it is
 *  shown; what is on screen is said again if it is the one. */
export function addWords(lang: string, table: Catalog): void {
  tables[lang] = { ...tables[lang], ...table }
  if (lang === current) for (const listener of listeners) listener()
}

// A plugin's words, added beside the app's: its English entries, and its
// other languages as files to load when one is chosen —
//
//   import en from './locales/en'
//   export const msg = pluginWords(en, import.meta.glob(['./locales/*/index.ts', '!./locales/en/index.ts']))
//
// (each file is plugins/<id>/locales/<language>/index.ts). Returns msg() for
// the plugin's keys and the app's. Its keys start with the plugin's own
// prefix, so that none is one of the app's.
export function pluginWords<const C extends Catalog>(
  english: C,
  files: Readonly<Record<string, () => Promise<unknown>>> = {},
): <K extends keyof (En & C) & string>(key: K, ...args: Args<En & C, K>) => Message {
  addWords('en', english)
  for (const [path, file] of Object.entries(files)) {
    const lang = path.split('/').at(-2)
    if (!lang || lang === 'en') continue
    const list = pluginFiles.get(lang) ?? []
    pluginFiles.set(lang, list)
    list.push(file as LanguageFile)
    for (const listener of fileListeners) listener(lang, file as LanguageFile)
  }
  return msg as never
}

/** The language on screen. */
export const language = (): string => current

/** Called when the language on screen changes; returns how to stop. */
export function onLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Put a language on screen, given its entries — languages.ts loads them. */
export function showLanguage(id: string, table?: Catalog): void {
  if (table) tables[id] = { ...tables[id], ...table }
  if (!tables[id] || id === current) return
  current = id
  for (const listener of listeners) listener()
}

const pluralRules = new Map<string, Intl.PluralRules>()
function pluralOf(lang: string, n: number): string {
  let rules = pluralRules.get(lang)
  if (!rules) pluralRules.set(lang, (rules = new Intl.PluralRules(lang)))
  return rules.select(n)
}

/** A count with the language's thousands separator. Decimals are not this
 *  module's: a length is written by core/units.ts. */
function grouped(n: number, lang: string): string {
  if (!Number.isInteger(n) || Math.abs(n) < 1000) return String(n)
  const separator = tables[lang]?.['number.group']
  return String(n).replace(/\B(?=(\d{3})+$)/g, typeof separator === 'string' ? separator : ',')
}

/** The sentence a key stands for in `lang`, its form chosen, placeholders
 *  still in it. English where the language has none; the key where neither. */
export function template(lang: string, key: string, params?: Message['params']): string {
  const entry = tables[lang]?.[key] ?? tables.en[key]
  if (entry === undefined) return key
  if (typeof entry === 'string') return entry
  const by = entry.$by
  const value = params?.[by ?? 'n']
  const form = by !== undefined
    ? String(value)
    : typeof value === 'number'
      ? (entry[String(value)] !== undefined ? String(value) : pluralOf(lang, value))
      : 'other'
  return entry[form] ?? entry.other ?? key
}

/** A sentence's placeholders filled. One with no value given stays as written. */
export function fill(lang: string, text: string, params?: Message['params']): string {
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name]
    if (value === undefined) return whole
    if (typeof value === 'number') return name === 'n' ? grouped(value, lang) : String(value)
    return typeof value === 'string' ? value : say(lang, value)
  })
}

/** A message, said in `lang`. */
export function say(lang: string, m: Words): string {
  return typeof m === 'string' ? m : fill(lang, template(lang, m.key, m.params), m.params)
}

/** Words for later: the key and its values, to be said where they are shown. */
export function msg<K extends Key>(key: K, ...args: Args<En, K>): Message {
  return args[0] ? { key, params: args[0] } : { key }
}

export const isMessage = (v: unknown): v is Message =>
  typeof v === 'object' && v !== null && typeof (v as Message).key === 'string'

export interface Translate<C = En> {
  /** The text of a key, in the language on screen. */
  <K extends keyof C & string>(key: K, ...args: Args<C, K>): string
  /** A message made elsewhere, said in the language on screen; plain text as it is. */
  words(m: Words): string
}

/**
 * The text of a key in the language on screen. In a component take it from
 * useT(), which also re-renders the component when the language changes;
 * this one is for where text becomes someone's data as it is made — an
 * element's name, a file written out.
 */
export const t: Translate = Object.assign(
  (key: string, params?: Message['params']) => say(current, { key, params }),
  { words: (m: Words) => say(current, m) },
) as Translate

/** Words in English, whatever the screen is set to: what an agent is
 *  answered, what a log and an Error's message say, what a test reads. */
export const english = (m: Words): string => say('en', m)

/** An error whose reason can be shown in the language on screen. Its
 *  `message` is the English, as any Error's; `words` is what to show. */
export class MessageError extends Error {
  readonly words: Message
  constructor(words: Message) {
    super(english(words))
    this.name = 'MessageError'
    this.words = words
  }
}

/** Whole sentences one after another, as one: a status line made of several
 *  notes. Each part is a sentence of its own, never a piece of one. */
export function sentences(parts: readonly Words[]): Words {
  return parts.length === 0 ? '' : parts.reduce((a, b) => msg('common.sentences', { a, b }))
}

/** Why something failed, to show: the error's own words where it has them. */
export function wordsOf(e: unknown): Words {
  if (e instanceof MessageError) return e.words
  return e instanceof Error ? e.message : String(e)
}
