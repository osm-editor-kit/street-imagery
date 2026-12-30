import { describe, expect, test } from 'bun:test'
import type { PhotoView } from '@osm-editor-kit/street-imagery'
import {
  createPhotoViewReporter,
  mapillaryJsViewOfPanoramax,
  panoramaxZoomLevel,
} from './photoView'

describe('panoramaxZoomLevel', () => {
  test('uses the limits of the Panoramax viewer for a 360 picture', () => {
    expect(panoramaxZoomLevel(90, 360)).toBe(0)
    expect(panoramaxZoomLevel(5, 360)).toBe(100)
    expect(panoramaxZoomLevel(64.5, 360)).toBeCloseTo(30, 10)
  })

  test('a flat picture has less room: three quarters of its width', () => {
    // field_of_view 95: the live viewer has maxFov 71.25, and level 30 is 51.375 of its degrees.
    // The same share of the picture: 51.375 / 95. Through a lens that is 2 × atan(tan(47.5°) × share).
    const lensFov =
      (2 * Math.atan(Math.tan((47.5 * Math.PI) / 180) * (51.375 / 95)) * 180) / Math.PI
    expect(panoramaxZoomLevel(lensFov, 95)).toBeCloseTo(30, 10)
  })

  test('stays in 0 to 100', () => {
    expect(panoramaxZoomLevel(120, 70)).toBe(0)
    expect(panoramaxZoomLevel(1, 70)).toBe(100)
  })
})

const panoramaxView = (heading: number, pitch: number, zoom: number) => ({
  providerId: 'panoramax' as const,
  photoId: 'a',
  heading,
  pitch,
  zoom,
})

describe('mapillaryJsViewOfPanoramax', () => {
  const pano = {
    isPano: true,
    heading: 350,
    horizontalFov: 360,
    focal: 1,
    size: [2, 1] as [number, number],
  }
  const focal = 0.5 / Math.tan((35 * Math.PI) / 180)
  const flat = {
    isPano: false,
    heading: 350,
    horizontalFov: 70,
    focal,
    size: [4, 3] as [number, number],
  }

  test('360°: turns over north, up is up, zoom is the inverse of the level', () => {
    const view = mapillaryJsViewOfPanoramax(panoramaxView(80, 18, 0), pano, 4 / 3)
    expect(view?.center[0]).toBeCloseTo(0.75, 10)
    expect(view?.center[1]).toBeCloseTo(0.4, 10)
    expect(view?.zoom).toBeCloseTo(0, 10)
    const zoomed = mapillaryJsViewOfPanoramax(panoramaxView(80, 18, 40), pano, 4 / 3)
    const fov = (Math.atan(1 / 2 ** (zoomed?.zoom ?? 0)) * 360) / Math.PI
    expect(panoramaxZoomLevel(fov, 360)).toBeCloseTo(40, 8)
  })

  test('flat: center and edge of the picture, zoom is the inverse of the level', () => {
    const center = mapillaryJsViewOfPanoramax(panoramaxView(350, 0, 0), flat, 4 / 3)
    expect(center).toEqual({ center: [0.5, 0.5], zoom: 0 })
    const edge = mapillaryJsViewOfPanoramax(panoramaxView(24.99, 0, 60), flat, 4 / 3)
    expect(edge?.center[0]).toBeCloseTo(1, 3)
    const halfHeight = (Math.tan((35 * Math.PI) / 180) * 3) / 4
    const fov = (Math.atan(halfHeight / 2 ** (edge?.zoom ?? 0)) * 360) / Math.PI
    expect(panoramaxZoomLevel(fov, 70)).toBeCloseTo(60, 8)
  })

  test('flat: null for a direction the picture does not show', () => {
    expect(mapillaryJsViewOfPanoramax(panoramaxView(170, 0, 50), flat, 4 / 3)).toBeNull()
    expect(mapillaryJsViewOfPanoramax(panoramaxView(40, 0, 50), flat, 4 / 3)).toBeNull()
  })
})

const view = (zoom: number): PhotoView => ({
  providerId: 'mapillary',
  photoId: 'a',
  x: 0.5,
  y: 0.5,
  zoom,
})
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('createPhotoViewReporter', () => {
  test('a burst of changes reports once, with the last view', async () => {
    const reports: PhotoView[] = []
    let current = view(0)
    const reporter = createPhotoViewReporter(
      async () => current,
      (v) => reports.push(v),
      5,
    )
    for (const zoom of [1, 2, 3]) {
      current = view(zoom)
      reporter.viewChanged()
    }
    await wait(20)
    expect(reports).toEqual([view(3)])
  })

  test('the same view is not reported twice', async () => {
    const reports: PhotoView[] = []
    const reporter = createPhotoViewReporter(
      async () => view(1),
      (v) => reports.push(v),
      1,
    )
    reporter.viewChanged()
    await wait(10)
    reporter.viewChanged()
    await wait(10)
    expect(reports).toHaveLength(1)
  })

  test('a change in the last digits is no change', async () => {
    const reports: PhotoView[] = []
    let zoom = 1
    const reporter = createPhotoViewReporter(
      async () => view(zoom),
      (v) => reports.push(v),
      1,
    )
    reporter.viewChanged()
    await wait(10)
    zoom = 1 + 1e-12
    reporter.viewChanged()
    await wait(10)
    expect(reports).toHaveLength(1)
  })

  test('reports nothing after stop, and survives a failed read', async () => {
    const reports: PhotoView[] = []
    const reporter = createPhotoViewReporter(
      async () => view(1),
      (v) => reports.push(v),
      1,
    )
    reporter.viewChanged()
    reporter.stop()
    await wait(10)
    expect(reports).toEqual([])

    const failing = createPhotoViewReporter(
      () => Promise.reject(new Error('gone')),
      () => {},
      1,
    )
    failing.viewChanged()
    await wait(5)
  })
})
