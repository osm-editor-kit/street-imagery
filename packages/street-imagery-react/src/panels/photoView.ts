import type { PhotoView } from '@osm-editor-kit/street-imagery'
import type { Viewer } from 'mapillary-js'

/** After the view has been still for this long it is reported: a drag is one report. */
const REPORT_DELAY_MS = 200

/** The least vertical field of view of the Panoramax viewer, at zoom level 100. */
const PANORAMAX_MIN_FOV = 5
/** The most it shows of any picture; of a flat one only three quarters of its width. */
const PANORAMAX_MAX_FOV = 90

const tanOfHalf = (degrees: number) => Math.tan((degrees * Math.PI) / 360)

/**
 * The Panoramax viewer's zoom level (0–100) for a vertical field of view in mapillary-js, from
 * that viewer's own limits, so that both show the same height of the picture. In a flat picture
 * the degrees differ: mapillary-js draws it through a lens, the Panoramax viewer as part of a
 * sphere, where each degree has the same width.
 */
export const panoramaxZoomLevel = (verticalFov: number, horizontalFovOfPicture: number): number => {
  const maxFov = Math.min((horizontalFovOfPicture * 3) / 4, PANORAMAX_MAX_FOV)
  const fov =
    horizontalFovOfPicture >= 360
      ? verticalFov
      : (tanOfHalf(verticalFov) / tanOfHalf(horizontalFovOfPicture)) * horizontalFovOfPicture
  const level = ((maxFov - fov) / (maxFov - PANORAMAX_MIN_FOV)) * 100
  return Math.min(100, Math.max(0, level))
}

/** The vertical field of view for a zoom level of the Panoramax viewer: `panoramaxZoomLevel` back. */
const verticalFovOfLevel = (level: number, horizontalFovOfPicture: number): number => {
  const maxFov = Math.min((horizontalFovOfPicture * 3) / 4, PANORAMAX_MAX_FOV)
  const fov = maxFov - (Math.min(100, Math.max(0, level)) / 100) * (maxFov - PANORAMAX_MIN_FOV)
  return horizontalFovOfPicture >= 360
    ? fov
    : (Math.atan(tanOfHalf(horizontalFovOfPicture) * (fov / horizontalFovOfPicture)) * 360) /
        Math.PI
}

/** What the conversion needs to know about a Panoramax picture. */
type PanoramaxCamera = {
  isPano: boolean
  /** Compass direction of the picture's center in degrees. */
  heading: number
  horizontalFov: number
  /** Relative to the longer side, see `panoramaxItemFocal`. */
  focal: number
  /** Width and height; only their proportion matters. */
  size: [width: number, height: number]
}

/**
 * Center and zoom for mapillary-js that show a Panoramax view. The pictures have no 3D
 * reconstruction, so mapillary-js takes each camera as level. `aspect` is width / height of the
 * viewer. `null` when a flat picture does not reach into that direction.
 */
export const mapillaryJsViewOfPanoramax = (
  { heading, pitch, zoom }: Extract<PhotoView, { providerId: 'panoramax' }>,
  camera: PanoramaxCamera,
  aspect: number,
): { center: [x: number, y: number]; zoom: number } | null => {
  const tan = tanOfHalf(verticalFovOfLevel(zoom, camera.horizontalFov))
  const turn = ((((heading - camera.heading) % 360) + 540) % 360) - 180

  if (camera.isPano) {
    return {
      center: [(((0.5 + turn / 360) % 1) + 1) % 1, 0.5 - pitch / 180],
      // mapillary-js shows 90° of a 360° picture at zoom 0; each step halves the picture's part.
      zoom: Math.max(0, Math.log2(1 / tan)),
    }
  }

  const yaw = (turn * Math.PI) / 180
  if (Math.cos(yaw) <= 0) {
    return null
  }
  // Half of the picture's width and height at distance 1 from the camera.
  const longerSide = Math.max(...camera.size)
  const halfWidth = camera.size[0] / longerSide / 2 / camera.focal
  const halfHeight = camera.size[1] / longerSide / 2 / camera.focal
  const x = Math.tan(yaw) / halfWidth
  const y = Math.tan((pitch * Math.PI) / 180) / Math.cos(yaw) / halfHeight
  if (Math.abs(x) > 1 || Math.abs(y) > 1) {
    return null
  }
  // At zoom 0 the picture just fills the viewer.
  const fullView = Math.min(halfHeight, halfWidth / aspect)
  return {
    center: [0.5 + x / 2, 0.5 - y / 2],
    // Level 0 is all the Panoramax viewer shows, also where mapillary-js showed more.
    zoom: zoom <= 0 ? 0 : Math.max(0, Math.log2(fullView / tan)),
  }
}

/** Rounded: the viewers wobble in the last digits of a view that does not move. */
const viewKey = (view: PhotoView): string =>
  JSON.stringify(view, (_, value: unknown) =>
    typeof value === 'number' ? Number(value.toFixed(4)) : value,
  )

/**
 * Calls `report` once the view has stopped changing, and only when it differs from the last one.
 * `viewChanged` is cheap enough for every frame of a drag.
 */
export const createPhotoViewReporter = (
  read: () => Promise<PhotoView | null>,
  report: (view: PhotoView) => void,
  delayMs = REPORT_DELAY_MS,
) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last: string | null = null
  let stopped = false

  const send = () => {
    void read()
      .then((view) => {
        if (view && !stopped && viewKey(view) !== last) {
          last = viewKey(view)
          report(view)
        }
      })
      .catch(() => {})
  }

  return {
    viewChanged: () => {
      clearTimeout(timer)
      timer = setTimeout(send, delayMs)
    },
    stop: () => {
      stopped = true
      clearTimeout(timer)
    },
  }
}

/** Runs the reporter on a mapillary-js viewer until the returned function is called. */
export const watchMapillaryJsView = (
  viewer: Viewer,
  read: () => Promise<PhotoView | null>,
  report: (view: PhotoView) => void,
): (() => void) => {
  const reporter = createPhotoViewReporter(read, report)
  const { viewChanged } = reporter
  viewer.on('image', viewChanged)
  viewer.on('pov', viewChanged)
  viewer.on('fov', viewChanged)
  viewer.on('moveend', viewChanged)
  viewChanged()
  return () => {
    reporter.stop()
    viewer.off('image', viewChanged)
    viewer.off('pov', viewChanged)
    viewer.off('fov', viewChanged)
    viewer.off('moveend', viewChanged)
  }
}
