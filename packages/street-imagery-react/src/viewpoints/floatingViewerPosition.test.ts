import { describe, expect, test } from 'bun:test'
import {
  clampFloatingViewerPosition,
  resizeAnchor,
  resizeFloatingViewer,
} from './floatingViewerPosition'

const box = { width: 500, height: 400 }
const screen = { width: 1000, height: 800 }

describe('clampFloatingViewerPosition without minVisibleShare', () => {
  test('keeps 8px from the right and bottom edge', () => {
    expect(clampFloatingViewerPosition({ right: -50, bottom: 2 }, box, screen)).toEqual({
      right: 8,
      bottom: 8,
    })
  })

  test('has no limit on the other sides', () => {
    expect(clampFloatingViewerPosition({ right: 5000, bottom: 5000 }, box, screen)).toEqual({
      right: 5000,
      bottom: 5000,
    })
  })
})

describe('clampFloatingViewerPosition with minVisibleShare', () => {
  const clamp = (right: number, bottom: number) =>
    clampFloatingViewerPosition({ right, bottom }, box, screen, 0.2)
  // The same numbers as left and top, the way a host thinks of a window.
  const left = (right: number) => screen.width - right - box.width
  const top = (bottom: number) => screen.height - bottom - box.height

  test('leaves a place in the container as it is', () => {
    expect(clamp(100, 50)).toEqual({ right: 100, bottom: 50 })
  })

  test('keeps a fifth of the width on screen on both sides', () => {
    expect(left(clamp(5000, 50).right)).toBe(-400)
    expect(left(clamp(-5000, 50).right)).toBe(900)
  })

  test('keeps a fifth of the height at the bottom', () => {
    expect(top(clamp(0, -5000).bottom)).toBe(720)
  })

  test('never goes over the top, where the header is', () => {
    expect(top(clamp(0, 5000).bottom)).toBe(0)
  })

  test('the top limit wins for a box taller than the container', () => {
    const tall = { width: 500, height: 1000 }
    const { bottom } = clampFloatingViewerPosition({ right: 0, bottom: 0 }, tall, screen, 0.2)
    expect(screen.height - bottom - tall.height).toBe(0)
  })

  test('share 1 keeps the whole box inside', () => {
    expect(clampFloatingViewerPosition({ right: -9, bottom: -9 }, box, screen, 1)).toEqual({
      right: -0,
      bottom: -0,
    })
  })
})

describe('resizeFloatingViewer', () => {
  const limits = { minWidth: 280, maxWidth: 1000, minHeight: 200, maxHeight: 800 }
  const start = { width: 400, height: 300 }

  test('free by default: width and height follow the pointer on their own', () => {
    expect(resizeFloatingViewer('bottom-right', start, { dx: 50, dy: 100 }, {}, limits)).toEqual({
      width: 450,
      height: 400,
    })
    expect(resizeFloatingViewer('bottom-right', start, { dx: -100, dy: 300 }, {}, limits)).toEqual({
      width: 300,
      height: 600,
    })
  })

  test('each corner grows away from the opposite one', () => {
    const out = { dx: -10, dy: -20 }
    expect(resizeFloatingViewer('top-left', start, out, {}, limits)).toEqual({
      width: 410,
      height: 320,
    })
    expect(resizeFloatingViewer('top-right', start, { dx: 10, dy: -20 }, {}, limits)).toEqual({
      width: 410,
      height: 320,
    })
    expect(resizeFloatingViewer('bottom-left', start, { dx: -10, dy: 20 }, {}, limits)).toEqual({
      width: 410,
      height: 320,
    })
  })

  test('from the centre the size changes on both sides', () => {
    expect(
      resizeFloatingViewer('bottom-right', start, { dx: 10, dy: 20 }, { fromCentre: true }, limits),
    ).toEqual({ width: 420, height: 340 })
  })

  test('proportional keeps the start aspect, by the axis the pointer moved further', () => {
    expect(
      resizeFloatingViewer(
        'bottom-right',
        start,
        { dx: 40, dy: 0 },
        { proportional: true },
        limits,
      ),
    ).toEqual({ width: 440, height: 330 })
    expect(
      resizeFloatingViewer(
        'bottom-right',
        start,
        { dx: 0, dy: 60 },
        { proportional: true },
        limits,
      ),
    ).toEqual({ width: 480, height: 360 })
  })

  test('stays within the limits', () => {
    expect(resizeFloatingViewer('bottom-right', start, { dx: -500, dy: -500 }, {}, limits)).toEqual(
      {
        width: 280,
        height: 200,
      },
    )
    expect(resizeFloatingViewer('bottom-right', start, { dx: 900, dy: 900 }, {}, limits)).toEqual({
      width: 1000,
      height: 800,
    })
    const tall = resizeFloatingViewer(
      'bottom-right',
      start,
      { dx: 0, dy: 900 },
      { proportional: true },
      limits,
    )
    // the width reaches its limit first
    expect(tall).toEqual({ width: 1000, height: 750 })
  })
})

describe('resizeAnchor', () => {
  test('the side of the handle takes the change, or both halves from the centre', () => {
    expect(resizeAnchor('top-left')).toEqual({ right: 0, bottom: 0 })
    expect(resizeAnchor('bottom-right')).toEqual({ right: 1, bottom: 1 })
    expect(resizeAnchor('top-right', true)).toEqual({ right: 0.5, bottom: 0.5 })
  })
})
