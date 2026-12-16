type Size = { width: number; height: number }

/** Offset of the box from the right and bottom edge of its container. */
export type FloatingViewerPosition = { right: number; bottom: number }

/** Distance the box keeps from the edges of its container without `minVisibleShare`. */
export const FLOATING_VIEWER_EDGE = 8
export const FLOATING_VIEWER_MIN_WIDTH = 280
/** The photo panels' own minimum height (`min-h-48`). */
export const FLOATING_VIEWER_MIN_PHOTO_HEIGHT = 192
const DEFAULT_PHOTO_ASPECT = 4 / 3

/**
 * Offset from the right or bottom edge that keeps the box inside. `nearEdge` is the distance from
 * the left or top; it wins when the box is larger than the container, because the header is there.
 */
const keepInside = (
  offset: number,
  size: number,
  container: number,
  nearEdge = FLOATING_VIEWER_EDGE,
) => Math.min(container - size - nearEdge, Math.max(FLOATING_VIEWER_EDGE, offset))

/**
 * Keeps the box in its container, 8px from each edge. With `minVisibleShare` (0–1) it may leave
 * the container until only that share of its width and height shows, but never over the top: the
 * header up there is what moves it, so the top limit wins when the box is taller than the
 * container.
 */
export const clampFloatingViewerPosition = (
  { right, bottom }: FloatingViewerPosition,
  box: Size,
  container: Size,
  minVisibleShare?: number,
): FloatingViewerPosition => {
  if (minVisibleShare === undefined) {
    return {
      right: keepInside(right, box.width, container.width),
      bottom: keepInside(bottom, box.height, container.height),
    }
  }
  return {
    right: Math.min(
      container.width - box.width * minVisibleShare,
      Math.max(-box.width * (1 - minVisibleShare), right),
    ),
    bottom: Math.min(
      container.height - box.height,
      Math.max(-box.height * (1 - minVisibleShare), bottom),
    ),
  }
}

/** Place and size the user (or the host's default) wants, whatever the container has room for. */
export type FloatingViewerWish = {
  place: FloatingViewerPosition | { left: number; top: number }
  width: number
  /** Width per height of the photo; 4:3 without it. */
  photoAspect?: number
  minimized: boolean
}

/** Natural sizes of what is in the box. */
export type FloatingViewerContent = {
  /** The box less its photo; the whole box (width 0) when it has no photo that can shrink. */
  chrome: Size
  hasPhoto: boolean
  /** Header and toolbar: they never scroll. */
  barsHeight: number
}

/** Where and how large the box is shown. The offsets are from all four edges of the container. */
export type FloatingViewerFit = FloatingViewerPosition & {
  left: number
  top: number
  width: number
  height: number
  photoAspect?: number
  minimized: boolean
}

/** Offset on one axis; a box that had to shrink stays at the edge it was nearer to. */
const fitAxis = (
  wishedOffset: number,
  wishedSize: number,
  size: number,
  container: number,
  nearEdge: number,
) => {
  const near = container - wishedOffset - wishedSize
  const offset = size < wishedSize && near < wishedOffset ? container - near - size : wishedOffset
  return keepInside(offset, size, container, nearEdge)
}

/**
 * What to show of a wished place and size in a container: the wish itself when there is room, else
 * moved, else also shrunk (the photo in proportion, until a minimum is reached), else minimized.
 * Below its minimum the photo no longer gives way and the part below the bars scrolls.
 * With `minVisibleShare` the box is only moved. The wish is never changed, so the box returns to it.
 */
export const fitFloatingViewer = (
  wish: FloatingViewerWish,
  { chrome, hasPhoto, barsHeight }: FloatingViewerContent,
  container: Size,
  minVisibleShare?: number,
): FloatingViewerFit => {
  const room = {
    width: container.width - 2 * FLOATING_VIEWER_EDGE,
    height: container.height - 2 * FLOATING_VIEWER_EDGE,
  }
  const wishedPhoto = { width: 0, height: 0 }
  if (hasPhoto) {
    wishedPhoto.width = wish.width - chrome.width
    wishedPhoto.height = Math.max(
      FLOATING_VIEWER_MIN_PHOTO_HEIGHT,
      wishedPhoto.width / (wish.photoAspect ?? DEFAULT_PHOTO_ASPECT),
    )
  }
  const wished = { width: wish.width, height: chrome.height + wishedPhoto.height }
  const wishedPlace =
    'left' in wish.place
      ? {
          right: container.width - wish.place.left - wished.width,
          bottom: container.height - wish.place.top - wished.height,
        }
      : wish.place

  const result = (
    size: Size,
    { right, bottom }: FloatingViewerPosition,
    photoAspect: number | undefined,
    minimized: boolean,
  ): FloatingViewerFit => ({
    right,
    bottom,
    left: container.width - right - size.width,
    top: container.height - bottom - size.height,
    ...size,
    ...(photoAspect === undefined ? {} : { photoAspect }),
    minimized,
  })

  if (minVisibleShare !== undefined) {
    const size = {
      width: Math.min(wished.width, room.width),
      height: Math.min(wished.height, room.height),
    }
    const place = clampFloatingViewerPosition(wishedPlace, size, container, minVisibleShare)
    return result(size, place, wish.photoAspect, wish.minimized)
  }

  let width = Math.max(FLOATING_VIEWER_MIN_WIDTH, Math.min(wished.width, room.width))
  let height = wished.height
  let photoAspect = wish.photoAspect
  const scale = hasPhoto
    ? Math.min(
        1,
        (room.width - chrome.width) / wishedPhoto.width,
        (room.height - chrome.height) / wishedPhoto.height,
      )
    : 1
  if (scale < 1) {
    width = Math.max(FLOATING_VIEWER_MIN_WIDTH, chrome.width + wishedPhoto.width * scale)
    const photoHeight = Math.max(FLOATING_VIEWER_MIN_PHOTO_HEIGHT, wishedPhoto.height * scale)
    height = chrome.height + photoHeight
    photoAspect = (width - chrome.width) / photoHeight
  }
  const minHeight = Math.min(height, barsHeight + FLOATING_VIEWER_MIN_PHOTO_HEIGHT)
  const hasRoom = room.width >= FLOATING_VIEWER_MIN_WIDTH && room.height >= minHeight
  const size = { width, height: Math.min(height, room.height) }
  // a host's default place may be closer to the edge than the box otherwise gets
  const nearEdge = (offset: number) => Math.min(FLOATING_VIEWER_EDGE, Math.max(0, offset))
  const [leftEdge, topEdge] =
    'left' in wish.place
      ? [nearEdge(wish.place.left), nearEdge(wish.place.top)]
      : [FLOATING_VIEWER_EDGE, FLOATING_VIEWER_EDGE]
  const place = {
    right: fitAxis(wishedPlace.right, wished.width, width, container.width, leftEdge),
    bottom: fitAxis(wishedPlace.bottom, wished.height, size.height, container.height, topEdge),
  }
  return result(size, place, photoAspect, wish.minimized || !hasRoom)
}

/** Corner that resizes the box; the opposite corner stays where it is. */
export type FloatingViewerResizeHandle = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

/** Keys held while dragging a corner, as with windows on macOS and Maid's resize of map features. */
export type FloatingViewerResizeKeys = {
  /** Shift: the box keeps the proportions it had when the drag began. */
  proportional?: boolean
  /** Alt (Option): the box grows or shrinks on all sides alike, its centre stays. */
  fromCentre?: boolean
}

/**
 * How much of the change in size goes to the right and to the bottom: 1 for the side the handle
 * is on, 0 for the other, half each from the centre. The rest goes to the left and the top.
 */
export const resizeAnchor = (handle: FloatingViewerResizeHandle, fromCentre = false) => ({
  right: fromCentre ? 0.5 : handle.endsWith('right') ? 1 : 0,
  bottom: fromCentre ? 0.5 : handle.startsWith('bottom') ? 1 : 0,
})

/**
 * Size of the box after dragging `handle` by `dx`, `dy` from `start`. Free by default; with
 * `proportional` the height follows the width (by the axis the pointer moved further); with
 * `fromCentre` both sides move, so the size changes twice as much. Kept between the limits.
 */
export const resizeFloatingViewer = (
  handle: FloatingViewerResizeHandle,
  start: Size,
  { dx, dy }: { dx: number; dy: number },
  keys: FloatingViewerResizeKeys,
  limits: { minWidth: number; maxWidth: number; minHeight: number; maxHeight: number },
): Size => {
  const sides = keys.fromCentre ? 2 : 1
  const grownWidth = (handle.endsWith('left') ? -dx : dx) * sides
  const grownHeight = (handle.startsWith('top') ? -dy : dy) * sides
  const clampWidth = (width: number) =>
    Math.min(Math.max(limits.minWidth, limits.maxWidth), Math.max(limits.minWidth, width))
  const clampHeight = (height: number) =>
    Math.min(Math.max(limits.minHeight, limits.maxHeight), Math.max(limits.minHeight, height))
  if (!keys.proportional || start.height <= 0) {
    return {
      width: clampWidth(start.width + grownWidth),
      height: clampHeight(start.height + grownHeight),
    }
  }
  const aspect = start.width / start.height
  const byHeight = grownHeight * aspect
  const grown = Math.abs(byHeight) > Math.abs(grownWidth) ? byHeight : grownWidth
  // the smaller of the two limits wins, so that the proportions stay
  const width = Math.min(
    clampWidth(start.width + grown),
    clampHeight((start.width + grown) / aspect) * aspect,
  )
  return { width, height: width / aspect }
}
