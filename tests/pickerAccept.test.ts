// SPDX-License-Identifier: AGPL-3.0-only
// iOS greys out the files whose extension it has no type for, an STL among
// them, so the picker's filter is left out there.

import { describe, expect, it } from 'vitest'
import { IMAGE_ACCEPT, REFERENCE_ACCEPT, SCAN_ACCEPT } from '../src/core/formats'
import { PROJECT_ACCEPT } from '../src/core/project/manifest'
import { isTouchApple, pickerAccept } from '../src/ui/platform'

describe('the file picker on an iPad', () => {
  it('has no filter where a model or a project is opened', () => {
    for (const list of [SCAN_ACCEPT, REFERENCE_ACCEPT, PROJECT_ACCEPT, '.step,.stp']) expect(pickerAccept(list, true)).toBeUndefined()
  })

  it('keeps the filter for images, and every filter elsewhere', () => {
    expect(pickerAccept(IMAGE_ACCEPT, true)).toBe(IMAGE_ACCEPT)
    expect(pickerAccept(SCAN_ACCEPT, false)).toBe(SCAN_ACCEPT)
  })
})

describe('an iPad', () => {
  it('is told from a Mac by its touch screen', () => {
    expect(isTouchApple({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe(true)
    expect(isTouchApple({ platform: 'iPhone', userAgent: 'iPhone', maxTouchPoints: 5 })).toBe(true)
    expect(isTouchApple({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 0 })).toBe(false)
    expect(isTouchApple({ platform: 'Win32', userAgent: 'Windows', maxTouchPoints: 10 })).toBe(false)
  })
})
