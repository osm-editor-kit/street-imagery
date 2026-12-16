import { describe, expect, test } from 'bun:test'
import {
  clampFloatingViewerPosition,
  fitFloatingViewer,
  resizeAnchor,
  resizeFloatingViewer,
  type FloatingViewerWish,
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

  test('and from the left and top edge', () => {
    expect(clampFloatingViewerPosition({ right: 5000, bottom: 5000 }, box, screen)).toEqual({
      right: 492,
      bottom: 392,
    })
  })

  test('the top edge wins for a box taller than the container', () => {
    const { bottom } = clampFloatingViewerPosition(
      { right: 8, bottom: 8 },
      { width: 500, height: 900 },
      screen,
    )
    expect(screen.height - bottom - 900).toBe(8)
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

describe('fitFloatingViewer', () => {
  // 416 × 400 with a photo of 400 × 300
  const wish: FloatingViewerWish = {
    place: { right: 100, bottom: 300 },
    width: 416,
    minimized: false,
  }
  const content = { chrome: { width: 16, height: 100 }, hasPhoto: true, barsHeight: 40 }
  const fit = (
    container: { width: number; height: number },
    changes: Partial<FloatingViewerWish> = {},
    minVisibleShare?: number,
  ) => fitFloatingViewer({ ...wish, ...changes }, content, container, minVisibleShare)

  test('1: shows the wish where there is room, and does not change it', () => {
    const before = structuredClone(wish)
    expect(fit(screen)).toEqual({
      right: 100,
      bottom: 300,
      left: 484,
      top: 100,
      width: 416,
      height: 400,
      minimized: false,
    })
    fit({ width: 300, height: 300 })
    expect(wish).toEqual(before)
  })

  test('2: moves first, only as far as needed', () => {
    expect(fit({ width: 1000, height: 600 })).toMatchObject({
      right: 100,
      top: 8,
      bottom: 192,
      width: 416,
      height: 400,
    })
    expect(fit({ width: 480, height: 800 })).toMatchObject({ left: 8, right: 56, width: 416 })
  })

  test('2: then shrinks with the photo in proportion', () => {
    const shown = fit({ width: 1000, height: 341 })
    expect(shown).toMatchObject({ top: 8, bottom: 8, height: 325, width: 316, minimized: false })
    expect(shown.photoAspect).toBeCloseTo(4 / 3)
    const narrow = fit({ width: 332, height: 800 })
    expect(narrow).toMatchObject({ left: 8, right: 8, width: 316, height: 325 })
  })

  test('2: at the minimum width only the height still shrinks', () => {
    const shown = fit({ width: 1000, height: 308 }, { width: 280, photoAspect: 1 / 2 })
    expect(shown).toMatchObject({ width: 280, height: 292 })
    expect(shown.photoAspect).toBeCloseTo(264 / 192)
  })

  test('2: a shrunk box stays at the side it was nearer to', () => {
    const container = { width: 1000, height: 341 }
    expect(fit(container, { place: { right: 20, bottom: 8 } }).right).toBe(20)
    expect(fit(container, { place: { right: 564, bottom: 8 } }).left).toBe(20)
  })

  test('3: is back at the wish once there is room again', () => {
    const before = fit(screen)
    fit({ width: 300, height: 320 })
    expect(fit(screen)).toEqual(before)
  })

  test('4: what is shown, taken as the new wish, is shown unchanged', () => {
    const container = { width: 700, height: 341 }
    const { right, bottom, width, photoAspect, ...rest } = fit(container)
    const again = fit(container, { place: { right, bottom }, width, photoAspect })
    expect(again.width).toBeCloseTo(width)
    expect(again.height).toBeCloseTo(rest.height)
    expect(again.right).toBeCloseTo(right)
    expect(again.bottom).toBeCloseTo(bottom)
  })

  test('5: minimized only when header and smallest photo have no room', () => {
    // 40 + 192 + 2 × 8
    expect(fit({ width: 1000, height: 248 })).toMatchObject({ minimized: false, top: 8 })
    expect(fit({ width: 1000, height: 247 }).minimized).toBe(true)
    expect(fit({ width: 296, height: 800 }).minimized).toBe(false)
    expect(fit({ width: 295, height: 800 }).minimized).toBe(true)
  })

  test('5: minimized by the user stays minimized', () => {
    expect(fit(screen, { minimized: true }).minimized).toBe(true)
  })

  test('5: long content without a photo scrolls instead of minimizing', () => {
    const list = { chrome: { width: 0, height: 900 }, hasPhoto: false, barsHeight: 40 }
    expect(fitFloatingViewer(wish, list, { width: 1000, height: 400 })).toMatchObject({
      top: 8,
      height: 384,
      minimized: false,
    })
  })

  test('6: a stored place of a larger screen comes back inside', () => {
    expect(fit({ width: 500, height: 500 }, { place: { right: 1500, bottom: 900 } })).toMatchObject(
      { left: 8, top: 8, width: 416 },
    )
  })

  test('6: content that grows pushes the box down, then shrinks the photo', () => {
    const grow = (height: number) =>
      fitFloatingViewer(wish, { ...content, chrome: { width: 16, height } }, screen)
    expect(grow(250)).toMatchObject({ top: 8, bottom: 242, width: 416 })
    expect(grow(550)).toMatchObject({ top: 8, bottom: 8, height: 784 })
    expect(grow(550).width).toBeLessThan(416)
  })

  test('6: a top-left default moves and shrinks too', () => {
    const place = { left: 20, top: 30 }
    expect(fit(screen, { place })).toMatchObject({ left: 20, top: 30, width: 416 })
    expect(fit({ width: 430, height: 420 }, { place })).toMatchObject({ left: 8, width: 414 })
    expect(fit({ width: 1000, height: 420 }, { place })).toMatchObject({ left: 20, top: 12 })
    expect(fit(screen, { place: { left: 0, top: 0 } })).toMatchObject({ left: 0, top: 0 })
  })

  test('with minVisibleShare it hangs out, keeps its size and is never minimized', () => {
    expect(fit(screen, { place: { right: -200, bottom: 300 } }, 0.2).right).toBe(-200)
    expect(fit({ width: 1000, height: 200 }, {}, 0.2)).toMatchObject({
      top: 0,
      width: 416,
      minimized: false,
    })
  })
})
