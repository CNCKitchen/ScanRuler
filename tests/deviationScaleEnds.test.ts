// SPDX-License-Identifier: AGPL-3.0-only
// The deviation colour scale's two ends: linked, symmetric about zero, until
// they are set apart — and what the paint, the report and the agent read of
// them either way.
import { beforeEach, describe, expect, it } from 'vitest'
import { deviationScale } from '../src/core/deviation/deviation'
import { scaleEnds, useDeviation } from '../src/state/deviationStore'
import { describeColormap } from '../src/commands/state'

const initial = useDeviation.getState()

describe('deviation scale ends', () => {
  beforeEach(() => useDeviation.setState(initial, true))

  it('starts linked, and a range keeps it symmetric', () => {
    const d = useDeviation.getState()
    expect(d.rangeLow).toBeNull()
    d.setRange(0.3)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.3, high: 0.3 })
  })

  it('sets the ends apart where they are, and links them as wide as the wider end', () => {
    const d = useDeviation.getState()
    d.setRange(0.2)
    d.setRangeLinked(false)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.2, high: 0.2 })
    useDeviation.getState().setRangeEnds(-0.5, 0.1)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.5, high: 0.1 })
    expect(useDeviation.getState().rangeAuto).toBe(false)
    useDeviation.getState().setRangeLinked(true)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.5, high: 0.5 })
    expect(useDeviation.getState().rangeLow).toBeNull()
  })

  it('leaves a pair that is not low below high alone', () => {
    const d = useDeviation.getState()
    d.setRangeEnds(-0.1, 0.4)
    useDeviation.getState().setRangeEnds(0.5, 0.4)
    useDeviation.getState().setRangeEnds(Number.NaN, 0.4)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.1, high: 0.4 })
  })

  it('a range given plainly links the ends again', () => {
    useDeviation.getState().setRangeEnds(-0.1, 0.4)
    useDeviation.getState().setRange(0.25)
    expect(scaleEnds(useDeviation.getState())).toEqual({ low: -0.25, high: 0.25 })
  })

  it('paints between the two ends', () => {
    expect(deviationScale({ low: -0.1, high: 0.4 }, 2, null)).toMatchObject({ low: -0.1, high: 0.4, validMin: -2, validMax: 2 })
    expect(deviationScale(0.3, 2, null)).toMatchObject({ low: -0.3, high: 0.3 })
  })

  it('tells an agent where zero falls on an uneven scale', () => {
    const c = describeColormap('jet', 0.3, -0.1)
    expect(c.low.mm).toBe(-0.1)
    expect(c.high.mm).toBe(0.3)
    expect(c.zero?.mm).toBe(0)
    expect(describeColormap('jet', 0.3, 0.1).zero).toBeUndefined()
  })

  it('shows the histogram from the start', () => {
    expect(useDeviation.getState().showHistogram).toBe(true)
  })
})
