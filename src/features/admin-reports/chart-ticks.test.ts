import { describe, expect, it } from 'vitest'
import { integerTicks } from './chart-ticks'

describe('integerTicks', () => {
  it('BUG-020: yields only [0, 1] when the maximum is 1, so no rounded label repeats', () => {
    expect(integerTicks([0, 1, 1, 0, 1])).toEqual([0, 1])
  })

  it('uses whole, evenly spaced steps that cover the data maximum', () => {
    expect(integerTicks([3, 7, 0])).toEqual([0, 2, 4, 6, 8])
    expect(integerTicks([100, 40])).toEqual([0, 20, 40, 60, 80, 100])
    expect(integerTicks([45_000_000, 12_000_000])).toEqual([
      0,
      10_000_000,
      20_000_000,
      30_000_000,
      40_000_000,
      50_000_000,
    ])
  })

  it('falls back to a 0–1 axis when there is no data or only zeros', () => {
    expect(integerTicks([])).toEqual([0, 1])
    expect(integerTicks([0])).toEqual([0, 1])
  })
})
