// SPDX-License-Identifier: AGPL-3.0-only
// Which end of a map a pin window asks for, by the modifiers held at the press.
import { describe, expect, it } from 'vitest'
import { windowExtreme } from '../src/viewer/extremeWindow'

const keys = (k: Partial<{ shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }>) => ({
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...k,
})

describe('pin window modifiers', () => {
  it('pins the highest reading with Shift', () => {
    expect(windowExtreme(keys({ shiftKey: true }))).toBe('max')
  })
  it('pins the lowest with Ctrl, or Command', () => {
    expect(windowExtreme(keys({ ctrlKey: true }))).toBe('min')
    expect(windowExtreme(keys({ metaKey: true }))).toBe('min')
  })
  it('is no window with none, both, or Alt', () => {
    expect(windowExtreme(keys({}))).toBeNull()
    expect(windowExtreme(keys({ shiftKey: true, ctrlKey: true }))).toBeNull()
    expect(windowExtreme(keys({ shiftKey: true, altKey: true }))).toBeNull()
  })
})
