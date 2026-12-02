/** One bar of the date chart, heights in px. */
export type DateChartBar = {
  /** Photos in this part of the scale. */
  count: number
  height: number
  /** Photos of the highlighted part (`highlightCapturedAt`) in this bar, or `null` without one. */
  highlight: number | null
  /** Height of the highlighted part at the foot of the bar. */
  highlightHeight: number
}

/**
 * The bars of the date chart. Logarithmic: a few photos stay visible next to thousands (the first
 * bar holds everything older than the slider spans and is often by far the largest). A highlighted
 * part takes its share of its bar's height, at least 1 px, so a few matching photos in a full bar
 * still show as a line.
 */
export const dateChartBars = (
  bins: readonly number[],
  highlightBins: readonly number[] | null,
  chartHeightPx: number,
): DateChartBar[] => {
  const maxCount = Math.max(1, ...bins)
  return bins.map((count, index) => {
    const height =
      count === 0 ? 0 : Math.max(2, (Math.log1p(count) / Math.log1p(maxCount)) * chartHeightPx)
    if (!highlightBins) return { count, height, highlight: null, highlightHeight: 0 }
    const highlight = Math.min(count, highlightBins[index] ?? 0)
    const highlightHeight = highlight === 0 ? 0 : Math.max(1, (highlight / count) * height)
    return { count, height, highlight, highlightHeight }
  })
}
