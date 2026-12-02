import { describe, expect, test } from 'bun:test'
import { dateChartBars } from './dateChartBars'

describe('dateChartBars', () => {
  test('without a highlight the bars are as before: log height, at least 2 px', () => {
    const bars = dateChartBars([0, 1, 100], null, 64)
    expect(bars.map((bar) => bar.highlight)).toEqual([null, null, null])
    expect(bars[0]?.height).toBe(0)
    expect(bars[2]?.height).toBe(64)
    expect(bars[1]?.height).toBeGreaterThanOrEqual(2)
  })

  test('a highlighted part takes its share of the bar', () => {
    const [bar] = dateChartBars([100, 10], [50, 0], 64)
    expect(bar?.highlight).toBe(50)
    expect(bar?.highlightHeight).toBe(32)
  })

  test('a bar without matching photos has no highlighted part', () => {
    const bars = dateChartBars([100, 10], [50, 0], 64)
    expect(bars[1]?.highlight).toBe(0)
    expect(bars[1]?.highlightHeight).toBe(0)
  })

  test('one matching photo in a full bar shows as at least 1 px', () => {
    const [bar] = dateChartBars([10000], [1], 64)
    expect(bar?.highlightHeight).toBe(1)
  })

  test('a highlight is never more than its bar', () => {
    const [bar] = dateChartBars([5], [9], 64)
    expect(bar?.highlight).toBe(5)
    expect(bar?.highlightHeight).toBe(bar?.height)
  })
})
