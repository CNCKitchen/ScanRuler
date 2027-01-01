// SPDX-License-Identifier: AGPL-3.0-only
// A sentence with markup in it (src/i18n/react.tsx): its tags become
// elements, the values filled in stay text whatever they hold, and a tag
// the component gives stands for a node of its own.
import { createElement, Fragment, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { richText, type Tags } from '../src/i18n/react'

const html = (text: string, params: Record<string, string | number> | undefined, tags: Tags) =>
  renderToStaticMarkup(createElement(Fragment, null, richText('en', text, params, tags)))

const b = (c: ReactNode) => createElement('b', null, c)

describe('a sentence with tags', () => {
  it('wraps the words inside a tag, and fills values in the text around and in it', () => {
    expect(html('Fit <b>{name}</b> to {n} points', { name: 'Plane 1', n: 1200 }, { b })).toBe('Fit <b>Plane 1</b> to 1,200 points')
  })

  it('keeps a value that looks like markup as text', () => {
    expect(html('Open <b>{name}</b>', { name: '<i>x</i>.stl' }, { b })).toBe('Open <b>&lt;i&gt;x&lt;/i&gt;.stl</b>')
  })

  it('puts a node in for a tag that stands alone, and nests', () => {
    const tags: Tags = { b, i: (c) => createElement('i', null, c), key: createElement('kbd', null, 'Esc') }
    expect(html('Press <key/> to <b>stop <i>now</i></b>', undefined, tags)).toBe('Press <kbd>Esc</kbd> to <b>stop <i>now</i></b>')
  })

  it('leaves the words of a tag it does not know, or that is never closed, as they are', () => {
    expect(html('a <x>b</x> <b>c', undefined, { b })).toBe('a b c')
  })
})
