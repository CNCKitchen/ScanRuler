// SPDX-License-Identifier: AGPL-3.0-only
// The words for a component: useT() gives t, bound to the language on screen,
// and renders the component again when the language changes.
//
//   const t = useT()
//   <button title={t('draft.cancel.title')}>{t('common.cancel')}</button>
//   <p>{t.rich('model.info.formats')}</p>        // 'An <b>STL</b>, <b>PLY</b> or …'
//   <span>{t.words(draft.message)}</span>         // a Message made elsewhere
//
// t.rich is for a sentence with markup inside it: the sentence stays one
// entry, with its emphasis as tags the translator moves with the words. The
// tags below are known; a component gives its own for anything else —
//   t.rich('mark.count', { n }, { count: (c) => <b data-test="mark-count">{c}</b> })
// — and `<name/>` stands for a node put in whole. Tags are not HTML: only
// the names given are elements, and values filled in are always text.

import { Fragment, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { fill, language, onLanguage, say, template, type Args, type En, type Message, type Translate, type Words } from './index'

/** What a tag in a sentence becomes: a node as it is (`<name/>`), or what to
 *  wrap the words inside it in. */
export type Tags = Record<string, ReactNode | ((children: ReactNode) => ReactNode)>

type RichArgs<C, K extends keyof C> = Args<C, K> extends [] ? [params?: undefined, tags?: Tags] : [...Args<C, K>, tags?: Tags]

export interface TranslateRich<C = En> extends Translate<C> {
  /** A sentence with markup in it, as nodes. */
  rich<K extends keyof C & string>(key: K, ...args: RichArgs<C, K>): ReactNode
}

const DEFAULT_TAGS: Tags = {
  b: (c) => <b>{c}</b>,
  i: (c) => <i>{c}</i>,
  em: (c) => <em>{c}</em>,
  strong: (c) => <strong>{c}</strong>,
  kbd: (c) => <kbd>{c}</kbd>,
  code: (c) => <code>{c}</code>,
  sub: (c) => <sub>{c}</sub>,
  sup: (c) => <sup>{c}</sup>,
  br: <br />,
}

const TAG = /<(\/?)([a-zA-Z][\w-]*)\s*(\/?)>/g

/** A sentence's tags made nodes, its placeholders filled in the text between
 *  them — after the tags are read, so a value with a `<` in it is text. */
export function richText(lang: string, text: string, params: Message['params'], tags: Tags): ReactNode {
  type Frame = { name: string | null; children: ReactNode[] }
  const stack: Frame[] = [{ name: null, children: [] }]
  const top = () => stack[stack.length - 1]
  const push = (node: ReactNode) => {
    const into = top().children
    into.push(<Fragment key={into.length}>{node}</Fragment>)
  }
  const wrap = (name: string, children: ReactNode[]): ReactNode => {
    const tag = tags[name]
    return typeof tag === 'function' ? tag(children) : tag !== undefined ? tag : children
  }
  let at = 0
  for (const m of text.matchAll(TAG)) {
    const [whole, closing, name, selfClosing] = m
    if (m.index > at) push(fill(lang, text.slice(at, m.index), params))
    at = m.index + whole.length
    if (selfClosing) push(wrap(name, []))
    else if (!closing) stack.push({ name, children: [] })
    else if (top().name === name) {
      const frame = stack.pop()!
      push(wrap(name, frame.children))
    }
    // A closing tag with nothing open under its name is dropped.
  }
  if (at < text.length) push(fill(lang, text.slice(at), params))
  // A tag never closed keeps its words, unwrapped.
  while (stack.length > 1) {
    const frame = stack.pop()!
    for (const child of frame.children) push(child)
  }
  return stack[0].children
}

function bound(lang: string): TranslateRich {
  const translate = (key: string, params?: Message['params']) => say(lang, { key, params })
  return Object.assign(translate, {
    words: (m: Words) => say(lang, m),
    rich: (key: string, params?: Message['params'], tags?: Tags) =>
      richText(lang, template(lang, key, params), params, tags ? { ...DEFAULT_TAGS, ...tags } : DEFAULT_TAGS),
  }) as TranslateRich
}

/** The language on screen, for a component that shows which it is. */
export function useLanguage(): string {
  return useSyncExternalStore(onLanguage, language, () => 'en')
}

/** t for a component: in the language on screen, and the component rendered
 *  again when that changes. A new function for each language, so a memo that
 *  depends on it is made again too. A plugin's components take it for the
 *  plugin's keys and the app's: `useT<En & typeof en>()`, said once in the
 *  plugin's words.ts. */
export function useT<C = En>(): TranslateRich<C> {
  const lang = useLanguage()
  return useMemo(() => bound(lang) as unknown as TranslateRich<C>, [lang])
}
