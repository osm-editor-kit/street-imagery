type Size = { width: number; height: number }

/** Offset of the box from the right and bottom edge of its container. */
export type FloatingViewerPosition = { right: number; bottom: number }

/** Distance the box keeps from the right and bottom edge without `minVisibleShare`. */
export const FLOATING_VIEWER_EDGE = 8

/**
 * Keeps the box in its container. With `minVisibleShare` (0–1) it may leave the container until
 * only that share of its width and height shows, but never over the top: the header up there is
 * what moves it, so the top limit wins when the box is taller than the container.
 */
export const clampFloatingViewerPosition = (
  { right, bottom }: FloatingViewerPosition,
  box: Size,
  container: Size,
  minVisibleShare?: number,
): FloatingViewerPosition => {
  if (minVisibleShare === undefined) {
    return {
      right: Math.max(FLOATING_VIEWER_EDGE, right),
      bottom: Math.max(FLOATING_VIEWER_EDGE, bottom),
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
