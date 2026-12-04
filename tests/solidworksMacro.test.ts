// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { lit, m, pt, SolidWorksMacro, solidWorksMatrix, str, toSolidWorks } from '../src/core/solidworks'

describe('SolidWorks frame', () => {
  it('turns Z up into Y up and the front (−Y) to +Z', () => {
    expect(toSolidWorks([0, 0, 1], true)).toEqual([0, 1, 0])
    expect(toSolidWorks([0, -1, 0], true)).toEqual([0, 0, 1])
    expect(toSolidWorks([1, 0, 0], true)).toEqual([1, 0, 0])
    expect(toSolidWorks([1, 2, 3], false)).toEqual([1, 2, 3])
  })
  it('keeps handedness: the matrix is a rotation', () => {
    const a = solidWorksMatrix(true)
    const det =
      a[0] * (a[5] * a[10] - a[6] * a[9]) - a[1] * (a[4] * a[10] - a[6] * a[8]) + a[2] * (a[4] * a[9] - a[5] * a[8])
    expect(det).toBe(1)
    const p: [number, number, number] = [1, 2, 3]
    const q = [0, 1, 2].map((r) => a[r * 4] * p[0] + a[r * 4 + 1] * p[1] + a[r * 4 + 2] * p[2])
    expect(q).toEqual(toSolidWorks(p, true))
  })
})

describe('SolidWorks Basic literals', () => {
  it('writes metres with a decimal point and no exponent', () => {
    expect(m(12.5)).toBe('0.0125')
    expect(m(0.0001)).toBe('0.0000001')
    expect(m(-0)).toBe('0')
    expect(lit(3)).toBe('3')
    expect(pt([10, 20, 30], true)).toBe('0.01, 0.03, -0.02')
  })
  it('doubles quotes in strings', () => {
    expect(str('a "b"\nc')).toBe('"a ""b"" c"')
  })
})

describe('SolidWorksMacro', () => {
  it('wraps each step in its own error trap and reports at the end', () => {
    const t = new SolidWorksMacro('Test').step('First', ['x = 1']).step('Second', ['ok = False']).text()
    expect(t).toContain('Sub main()')
    expect(t).toContain('On Error GoTo Fail0')
    expect(t).toContain('Fail1:')
    expect(t).toContain('of 2 steps built')
    expect(t).toContain('Function StdPlane(')
    expect(t.split('Function StdPlane(').length).toBe(2)
    expect(t.endsWith('\r\n')).toBe(true)
  })
})
