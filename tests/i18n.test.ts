// SPDX-License-Identifier: AGPL-3.0-only
// The words by key (src/i18n): a sentence's placeholders and forms, a message
// as data said in two languages at once, and what a language's file must
// hold to be one — checked for every language in src/locales.
import { afterEach, describe, expect, it } from 'vitest'
import { english, fill, isMessage, language, MessageError, msg, say, showLanguage, t, template, wordsOf, type Catalog, type Entry } from '../src/i18n'
import en from '../src/locales/en'

const languages = import.meta.glob<{ default: Catalog }>(['../src/locales/*/index.ts', '!../src/locales/en/index.ts'], { eager: true })
const idOf = (path: string) => path.split('/').at(-2)!

afterEach(() => showLanguage('en'))

describe('saying a key', () => {
  it('fills placeholders, and leaves one with no value as written', () => {
    expect(t('row.delete.title', { name: 'Plane 1' })).toBe('Delete Plane 1')
    expect(fill('en', '{a} and {b}', { a: 'one' })).toBe('one and {b}')
  })

  it('picks the plural form by n and groups n by thousands', () => {
    expect(t('count.points', { n: 1 })).toBe('1 point')
    expect(t('count.points', { n: 0 })).toBe('0 points')
    expect(t('count.points', { n: 12345 })).toBe('12,345 points')
  })

  it('picks a form by the parameter $by names, else other', () => {
    expect(t('panel.create.needsScan', { kind: 'torus', noun: 'round' })).toBe('A torus is fitted to a scan — open one first')
    expect(t('panel.create.needsScan', { kind: 'cone', noun: 'cone' })).toBe('A cone is fitted to a scan — open one first')
  })

  it('takes a form named by a number for exactly that count', () => {
    showLanguage('xx', { 'count.points': { 0: 'none', one: 'one', other: '{n} many' } })
    expect(say('xx', msg('count.points', { n: 0 }))).toBe('none')
    expect(say('xx', msg('count.points', { n: 5 }))).toBe('5 many')
  })

  it('reads in English where the language has no entry, and as the key where neither has', () => {
    showLanguage('xx', { 'common.cancel': 'Abbrechen' })
    expect(t('common.cancel')).toBe('Abbrechen')
    expect(t('common.delete')).toBe('Delete')
    expect(template('xx', 'no.such.key')).toBe('no.such.key')
  })
})

describe('a message', () => {
  it('is plain data, said where it is shown', () => {
    const m = msg('origin.pick.cutAlong', { plane: msg('plane.z') })
    expect(isMessage(m)).toBe(true)
    expect(structuredClone(m)).toEqual(m)
    expect(english(m)).toBe('Cut along the XY plane')
  })

  it('is said in the language on screen by t.words and in English by english, at once', () => {
    const de = Object.entries(languages).find(([path]) => idOf(path) === 'de')![1].default
    const m = msg('origin.pick.cutAlong', { plane: msg('plane.z') })
    showLanguage('de', de)
    expect(language()).toBe('de')
    expect(t.words(m)).toBe('Entlang der XY-Ebene schneiden')
    expect(english(m)).toBe('Cut along the XY plane')
    expect(t.words('scan.stl')).toBe('scan.stl')
  })

  it('rides on an error, whose message stays English', () => {
    const e = new MessageError(msg('count.points', { n: 2 }))
    expect(e.message).toBe('2 points')
    expect(wordsOf(e)).toEqual(msg('count.points', { n: 2 }))
    expect(wordsOf(new Error('plain'))).toBe('plain')
  })
})

/** The placeholders a sentence names. */
const placeholders = (text: string) => new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))
/** The tags a sentence carries, opened or standing alone. */
const tags = (text: string) => [...text.matchAll(/<([a-zA-Z][\w-]*)\s*\/?>/g)].map((m) => m[1]).sort()
const forms = (entry: Entry): [form: string, text: string][] =>
  typeof entry === 'string' ? [['', entry]] : Object.entries(entry).filter(([form]) => form !== '$by')
/** Every value a key can be given: what its English forms name, the count of
 *  a plural, and what $by selects on. */
function paramsOf(entry: Entry): Set<string> {
  const names = new Set(forms(entry).flatMap(([, text]) => [...placeholders(text)]))
  if (typeof entry !== 'string') names.add(entry.$by ?? 'n')
  return names
}

describe('the English entries', () => {
  it('have an `other` form wherever they have forms', () => {
    for (const [key, entry] of Object.entries(en as Catalog))
      if (typeof entry !== 'string') expect(entry.other, key).toBeTypeOf('string')
  })
})

describe.each(Object.entries(languages).map(([path, file]) => [idOf(path), file.default] as const))('the %s entries', (id, table) => {
  const plural = new Set(new Intl.PluralRules(id).resolvedOptions().pluralCategories)

  it('are the English keys, no more and no fewer', () => {
    expect(Object.keys(table).filter((k) => !(k in en))).toEqual([])
    expect(Object.keys(en).filter((k) => !(k in table))).toEqual([])
  })

  it('name only values the English entry is given, and keep its tags', () => {
    const wrong: string[] = []
    for (const [key, entry] of Object.entries(table)) {
      const source = (en as Catalog)[key]
      if (source === undefined) continue
      const known = paramsOf(source)
      const sourceTags = tags(forms(source).find(([form]) => form === 'other' || form === '')![1]).join()
      for (const [form, text] of forms(entry)) {
        for (const name of placeholders(text)) if (!known.has(name)) wrong.push(`${key}${form && `.${form}`}: {${name}} is not a value of this entry`)
        if (tags(text).join() !== sourceTags) wrong.push(`${key}${form && `.${form}`}: tags <${tags(text).join()}> for English <${sourceTags}>`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('have forms the language has, on a value the entry is given', () => {
    const wrong: string[] = []
    for (const [key, entry] of Object.entries(table)) {
      if (typeof entry === 'string') continue
      const source = (en as Catalog)[key]
      if (source === undefined) continue
      if (typeof entry.other !== 'string') wrong.push(`${key}: no \`other\` form`)
      if (!paramsOf(source).has(entry.$by ?? 'n')) wrong.push(`${key}: forms by {${entry.$by ?? 'n'}}, which the entry is not given`)
      if (entry.$by === undefined)
        for (const [form] of forms(entry)) if (!plural.has(form as Intl.LDMLPluralRule) && !/^\d+$/.test(form)) wrong.push(`${key}.${form}: not a plural form of ${id}`)
    }
    expect(wrong).toEqual([])
  })
})
