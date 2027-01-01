// SPDX-License-Identifier: AGPL-3.0-only
// The words by key (src/i18n): a sentence's placeholders and forms, a message
// as data said in two languages at once, and what a language's file must
// hold to be one — checked for every language in src/locales.
import { afterEach, describe, expect, it } from 'vitest'
import { addWords, english, fill, isMessage, language, MessageError, msg, pluginWords, say, showLanguage, t, template, wordsOf, type Catalog } from '../src/i18n'
import { englishFaults, keyFaults, translationFaults } from '../src/i18n/check'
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

describe('the English entries', () => {
  it('have an `other` form wherever they have forms', () => {
    expect(englishFaults(en)).toEqual([])
  })
})

describe.each(Object.entries(languages).map(([path, file]) => [idOf(path), file.default] as const))('the %s entries', (id, table) => {
  it('are the English keys, with only the values and tags the English entry has, in forms the language has', () => {
    expect(translationFaults(id, en, table)).toEqual([])
  })
})

describe("a plugin's words", () => {
  it('are said beside the app\'s, in English until its language is in hand', () => {
    const own = pluginWords({ 'zz.hello': 'Hello {name}', 'zz.parts': { one: '{n} part', other: '{n} parts' } } as const)
    expect(english(own('zz.hello', { name: 'you' }))).toBe('Hello you')
    expect(english(own('common.cancel'))).toBe('Cancel')
    showLanguage('xx', { 'common.cancel': 'Abbrechen' })
    expect(t.words(own('zz.parts', { n: 2 }))).toBe('2 parts')
    addWords('xx', { 'zz.parts': { one: '{n} Teil', other: '{n} Teile' } })
    expect(t.words(own('zz.parts', { n: 2 }))).toBe('2 Teile')
    expect(t.words(own('common.cancel'))).toBe('Abbrechen')
  })

  it('must keep to its prefix and off the app\'s keys', () => {
    expect(keyFaults('zz.', { 'zz.a': 'A', 'common.cancel': 'No', other: 'B' }, en)).toEqual([
      "common.cancel: a key of the app's",
      'other: does not start with zz.',
    ])
  })
})
