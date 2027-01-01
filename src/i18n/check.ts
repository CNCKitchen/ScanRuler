// SPDX-License-Identifier: AGPL-3.0-only
// What a language's file must hold to be one, as a list of what is wrong
// with it: every key of the English file and no other, no placeholder the
// English entry is not given, the same tags, forms the language has. The
// app's languages are held to it by tests/i18n.test.ts, a plugin's by a
// test of its own.

import type { Catalog, Entry } from './index'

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

/** What is wrong with an English file: forms without an `other`. */
export function englishFaults(en: Catalog): string[] {
  return Object.entries(en).flatMap(([key, entry]) => (typeof entry !== 'string' && typeof entry.other !== 'string' ? [`${key}: no \`other\` form`] : []))
}

/** What is wrong with the file of language `id`, read against the English one. */
export function translationFaults(id: string, en: Catalog, table: Catalog): string[] {
  const plural = new Set<string>(new Intl.PluralRules(id).resolvedOptions().pluralCategories)
  const wrong: string[] = []
  for (const key of Object.keys(table)) if (!(key in en)) wrong.push(`${key}: not a key of the English file`)
  for (const key of Object.keys(en)) if (!(key in table)) wrong.push(`${key}: missing`)
  for (const [key, entry] of Object.entries(table)) {
    const source = en[key]
    if (source === undefined) continue
    const known = paramsOf(source)
    const sourceTags = tags(forms(source).find(([form]) => form === 'other' || form === '')?.[1] ?? '').join()
    for (const [form, text] of forms(entry)) {
      for (const name of placeholders(text)) if (!known.has(name)) wrong.push(`${key}${form && `.${form}`}: {${name}} is not a value of this entry`)
      if (tags(text).join() !== sourceTags) wrong.push(`${key}${form && `.${form}`}: tags <${tags(text).join()}> for English <${sourceTags}>`)
    }
    if (typeof entry === 'string') continue
    if (typeof entry.other !== 'string') wrong.push(`${key}: no \`other\` form`)
    if (!known.has(entry.$by ?? 'n')) wrong.push(`${key}: forms by {${entry.$by ?? 'n'}}, which the entry is not given`)
    if (entry.$by === undefined)
      for (const [form] of forms(entry)) if (!plural.has(form) && !/^\d+$/.test(form)) wrong.push(`${key}.${form}: not a plural form of ${id}`)
  }
  return wrong
}

/** A plugin's keys that are the app's own, or lack the plugin's prefix. */
export function keyFaults(prefix: string, own: Catalog, app: Catalog): string[] {
  return Object.keys(own).flatMap((key) =>
    key in app ? [`${key}: a key of the app's`] : key.startsWith(prefix) ? [] : [`${key}: does not start with ${prefix}`],
  )
}
