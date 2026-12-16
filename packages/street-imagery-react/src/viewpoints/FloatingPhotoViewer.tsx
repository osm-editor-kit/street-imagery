import type { PhotoCandidate, ViewSuggestion } from '@osm-editor-kit/street-imagery'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { PhotoCount } from '../i18n/PhotoCount'
import { PhotoDate } from '../i18n/PhotoDate'
import { useStreetImageryI18n } from '../i18n/StreetImageryLocaleProvider'
import {
  FLOATING_VIEWER_EDGE,
  FLOATING_VIEWER_MIN_PHOTO_HEIGHT,
  FLOATING_VIEWER_MIN_WIDTH,
  clampFloatingViewerPosition,
  fitFloatingViewer,
  resizeAnchor,
  resizeFloatingViewer,
  type FloatingViewerContent,
  type FloatingViewerResizeHandle,
  type FloatingViewerWish,
} from './floatingViewerPosition'
import { viewSuggestionLabel } from './viewDirectionLabels'

/** Place and size the user wants; what is shown may differ (`fitFloatingViewer`). */
type Layout = {
  right: number
  bottom: number
  width: number
  minimized: boolean
  /**
   * Width per height of the photo, once a corner was dragged: the box then has the size it was
   * given. Without it the photo is 4:3 and the height follows the width.
   */
  photoAspect?: number
}

const DEFAULT_LAYOUT: Layout = { right: 16, bottom: 32, width: 420, minimized: false }
/** The photo panel in the box, whose aspect ratio a resize sets (`--street-imagery-photo-aspect`). */
const PHOTO_SELECTOR = '[data-street-imagery-photo]'
/**
 * A press on a header button only moves the box from this far on; less is a click. The same for a
 * box that had to give way: a shaky click must not replace the place the user wants.
 */
const DRAG_SLOP = 4
const EDGE = FLOATING_VIEWER_EDGE
/** Keeps a minimized viewer within reach, so that it can be opened again. */
const minimizedOffset = (offset: number, size: string) =>
  `clamp(${EDGE}px, ${offset}px, calc(100% - ${size}))`
const MINIMIZED_WIDTH = '6rem'
const MINIMIZED_HEIGHT = '2.5rem'

/** The element the box moves in: the viewport for `position="fixed"`, or its positioned parent. */
const containerOf = (box: HTMLElement, position: 'absolute' | 'fixed') => {
  const parent = box.offsetParent
  // `offsetParent` falls back to the body, but then the box is placed in the viewport
  const inViewport =
    position === 'fixed' ||
    (parent === document.body && getComputedStyle(document.body).position === 'static')
  return inViewport ? document.documentElement : parent
}

const containerSize = (box: HTMLElement, position: 'absolute' | 'fixed') => {
  const container = containerOf(box, position)
  return { width: container?.clientWidth ?? 0, height: container?.clientHeight ?? 0 }
}

/** Natural sizes of the content in a box of `width`. Nothing of this is painted. */
const measureContent = (
  box: HTMLElement,
  body: HTMLElement,
  width: number,
): FloatingViewerContent => {
  const { style } = box
  const before = { width: style.width, maxHeight: style.maxHeight, scrollTop: body.scrollTop }
  style.width = `${width}px`
  style.maxHeight = 'none'
  const boxRect = box.getBoundingClientRect()
  const photo = box.querySelector(PHOTO_SELECTOR)?.getBoundingClientRect()
  const content = {
    chrome: photo
      ? { width: boxRect.width - photo.width, height: boxRect.height - photo.height }
      : { width: 0, height: boxRect.height },
    hasPhoto: photo !== undefined,
    barsHeight: boxRect.height - body.getBoundingClientRect().height,
  }
  style.width = before.width
  style.maxHeight = before.maxHeight
  if (body.scrollTop !== before.scrollTop) {
    body.scrollTop = before.scrollTop
  }
  return content
}

/**
 * Container and content for `fitFloatingViewer`. Always starts from the wished width, so that the
 * result does not depend on how the box is shown now; a narrower box may need more lines, so then
 * its content is measured again. Null while the container is hidden.
 */
const measureForFit = (
  box: HTMLElement,
  body: HTMLElement,
  wish: FloatingViewerWish,
  position: 'absolute' | 'fixed',
  minVisibleShare: number | undefined,
) => {
  const container = containerSize(box, position)
  if (container.width === 0 || container.height === 0) {
    return null
  }
  let width = wish.width
  let content = measureContent(box, body, width)
  for (let round = 0; round < 3; round++) {
    const fitted = fitFloatingViewer(wish, content, container, minVisibleShare).width
    if (fitted > width - 0.5) {
      break
    }
    width = fitted
    content = measureContent(box, body, width)
  }
  return { container, content }
}

type Measured = NonNullable<ReturnType<typeof measureForFit>>

const sameMeasured = (a: Measured | null, b: Measured) =>
  a !== null &&
  a.content.hasPhoto === b.content.hasPhoto &&
  a.container.width === b.container.width &&
  a.container.height === b.container.height &&
  Math.abs(a.content.chrome.width - b.content.chrome.width) < 0.1 &&
  Math.abs(a.content.chrome.height - b.content.chrome.height) < 0.1 &&
  Math.abs(a.content.barsHeight - b.content.barsHeight) < 0.1

/**
 * Whether the user has placed the box. Minimizing it at the host's `defaultPosition` stores a
 * layout too, with `moved: false`; layouts of older versions do not have the field.
 */
const wasMoved = (storageKey: string): boolean => {
  try {
    const raw = localStorage.getItem(storageKey)
    return raw != null && (JSON.parse(raw) as { moved?: boolean }).moved !== false
  } catch {
    return false
  }
}

const readLayout = (storageKey: string): Layout => {
  try {
    const raw = localStorage.getItem(storageKey)
    return raw ? { ...DEFAULT_LAYOUT, ...(JSON.parse(raw) as Partial<Layout>) } : DEFAULT_LAYOUT
  } catch {
    return DEFAULT_LAYOUT
  }
}

const writeLayout = (storageKey: string, layout: Layout, moved: boolean) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...layout, moved }))
  } catch {
    // Storage may be unavailable (private mode); layout just isn't remembered.
  }
}

const Icon = ({ path, className = 'size-4' }: { path: string; className?: string }) => (
  <svg
    aria-hidden
    className={className}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={1.75}
    viewBox="0 0 24 24"
  >
    <path d={path} />
  </svg>
)

const ICONS = {
  back: 'M15 18l-6-6 6-6',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  forward: 'M9 18l6-6-6-6',
  close: 'M18 6 6 18M6 6l12 12',
  minimize: 'M5 12h14',
  expand: 'M4 14v6h6M20 10V4h-6M14 10l6-6M10 14l-6 6',
  arrow: 'M12 20V5M6 11l6-6 6 6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
}

/**
 * Handle in a corner of the box (12px radius, `rounded-xl`). Only a band along the corner's edge
 * takes the pointer, so text and buttons close to the corner stay clickable. Bottom right a thick
 * line in it shows that the box resizes; in the other corners that line only shows while in use.
 * A double click sets the photo back to 4:3.
 */
const ResizeCorner = ({
  handle,
  active,
  onPointerDown,
  onDoubleClick,
  ...dragHandlers
}: {
  handle: FloatingViewerResizeHandle
  active: boolean
  onPointerDown: (event: PointerEvent<Element>) => void
  onDoubleClick: () => void
  onPointerMove: (event: PointerEvent<Element>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
}) => {
  const isRight = handle.endsWith('right')
  const isTop = handle.startsWith('top')
  const marked = handle === 'bottom-right'
  // drawn for the bottom right corner, mirrored for the others
  return (
    <svg
      aria-hidden
      className={[
        'group/handle pointer-events-none absolute z-20 size-6 touch-none',
        isTop ? 'top-0 -scale-y-100' : 'bottom-0',
        isRight ? 'right-0' : 'left-0 -scale-x-100',
      ].join(' ')}
      fill="none"
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
      viewBox="0 0 24 24"
      {...dragHandlers}
    >
      {/* 9px wide along the edge, up to 7.5px into the box: clear of a footer with 8px padding. */}
      <path
        className={isRight === isTop ? 'cursor-nesw-resize' : 'cursor-nwse-resize'}
        d="M21 4v8a9 9 0 0 1-9 9H4"
        stroke="transparent"
        strokeWidth={9}
        style={{ pointerEvents: 'stroke' }}
      />
      <path
        className={[
          'transition-colors',
          active
            ? 'text-(--resize-handle-color)'
            : marked
              ? 'text-slate-300 group-hover/viewer:text-slate-400 group-hover/handle:text-(--resize-handle-color)!'
              : 'text-transparent group-hover/handle:text-(--resize-handle-color)',
        ].join(' ')}
        d="M20.5 9v3a8.5 8.5 0 0 1-8.5 8.5H9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={3}
      />
    </svg>
  )
}

const RESIZE_CORNERS: FloatingViewerResizeHandle[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]

const ToolbarButton = ({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) => (
  <button
    aria-label={label}
    className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
    disabled={disabled}
    onClick={onClick}
    title={label}
    type="button"
  >
    {children}
  </button>
)

const SuggestionChip = ({
  suggestion,
  active,
  shownPhotoId,
  showPlace,
  onSelect,
}: {
  suggestion: ViewSuggestion
  active: boolean
  shownPhotoId: string | null | undefined
  /** Several viewpoints (start, end, junction …): name the place; one viewpoint needs no name. */
  showPlace: boolean
  onSelect: (candidate: PhotoCandidate) => void
}) => {
  const { messages } = useStreetImageryI18n()
  const { candidates } = suggestion
  const best = candidates[0]
  // The active view counts through its photos, best match first: "2/5".
  const shownIndex = active
    ? candidates.findIndex((candidate) => candidate.photo.photoId === shownPhotoId)
    : -1
  const shown = shownIndex >= 0 ? candidates[shownIndex] : best
  const canStep = active && candidates.length > 1
  // Like the day buttons of a map feature: every view shows how many photos it has.
  const hasCount = candidates.length > 0
  const name = viewSuggestionLabel(suggestion, messages)
  const label = canStep ? messages.viewer.nextPhotoOfView(name) : name
  return (
    <button
      aria-label={best ? label : messages.viewer.noPhoto(label)}
      aria-pressed={active}
      className={[
        'flex min-w-0 flex-col items-center rounded-md border px-1 py-0.5 text-xs leading-tight',
        active
          ? 'border-fuchsia-600 bg-fuchsia-600 text-white'
          : best
            ? 'border-slate-300 bg-white text-slate-700 hover:border-fuchsia-500'
            : 'border-dashed border-slate-200 bg-white text-slate-400',
      ].join(' ')}
      disabled={!best}
      onClick={() => {
        // The active view again: its next photo. Another view: its best photo.
        const next = canStep ? candidates[(shownIndex + 1) % candidates.length] : best
        if (next) {
          onSelect(next)
        }
      }}
      title={best ? label : messages.viewer.noMatchingPhoto(label)}
      type="button"
    >
      {/* Direction left and count right when there is a count; else the direction centred. */}
      <span
        className={`flex items-center gap-1 font-medium ${hasCount ? 'w-full justify-between px-1' : 'max-w-full'}`}
      >
        <span className="flex min-w-0 items-center gap-1">
          <span
            aria-hidden
            className="inline-flex shrink-0"
            style={{ transform: `rotate(${suggestion.direction.bearing}deg)` }}
          >
            <Icon className="size-3" path={ICONS.arrow} />
          </span>
          <span className="truncate">
            {showPlace
              ? `${suggestion.viewpoint.label ?? messages.viewpointRole[suggestion.viewpoint.role]} `
              : ''}
            {messages.compass[Math.round(suggestion.direction.bearing / 45) % 8]}
          </span>
        </span>
        {/* The active view also shows which of its photos is up: a click shows the next one. */}
        {hasCount ? (
          <PhotoCount
            className={`font-normal ${active ? 'text-fuchsia-100' : 'text-slate-500'}`}
            index={shownIndex >= 0 ? shownIndex + 1 : undefined}
            total={candidates.length}
          />
        ) : null}
      </span>
      {shown ? (
        <PhotoDate
          className={`max-w-full truncate ${active ? 'text-fuchsia-100' : 'text-slate-400'}`}
          timestamp={shown.photo.capturedAt}
        />
      ) : (
        <span className="text-slate-400">—</span>
      )}
    </button>
  )
}

/** Info button for `titleActions`; `label` is its tooltip and accessible name. */
export const FloatingViewerInfoButton = ({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) => (
  <ToolbarButton label={label} onClick={onClick}>
    <Icon path={ICONS.info} />
  </ToolbarButton>
)

export type FloatingPhotoViewerProps = {
  title: ReactNode
  /**
   * Buttons or links right after the title, e.g. `<FloatingViewerInfoButton>` for the photo's
   * details. They keep their size; a long title gives way.
   */
  titleActions?: ReactNode
  /** Suggested views (viewpoint × direction); shown as chips. Empty or left out hides the strip. */
  suggestions?: ViewSuggestion[]
  activeDirectionKey?: string | null
  /**
   * A view button was clicked. `candidate` is the photo to show: the view's best one, or the next
   * one when the active view is clicked again.
   */
  onSelectSuggestion?: (suggestion: ViewSuggestion, candidate: PhotoCandidate) => void
  /** The photo in the viewer, so the active view can show which of its photos that is. */
  shownPhotoId?: string | null
  /**
   * History of shown photos: the back and forward buttons and the keys [ and ]. Leave out
   * `onBack` and `onForward` for a host without a history; the buttons are then not shown.
   */
  canGoBack?: boolean
  canGoForward?: boolean
  onBack?: () => void
  onForward?: () => void
  onClose: () => void
  /**
   * Step to the neighbouring photo, e.g. along the clicked street: the `<` `>` buttons at the
   * left of the header. A missing handler disables its button.
   */
  step?: {
    onPrevious?: () => void
    onNext?: () => void
    previousLabel: string
    nextLabel: string
  }
  /**
   * Bar below the header, in place of the suggested-view chips; e.g. the map feature the photos
   * belong to, with a button per capture day.
   */
  toolbar?: ReactNode
  /** Short status line, e.g. "Loading…" or "No photos from the last 2 years". */
  status?: ReactNode
  /** Viewer body (provider panel). */
  children?: ReactNode
  footer?: ReactNode
  /** Collapsible list below the footer, e.g. other photos near the click. */
  drawer?: { label: ReactNode; content: ReactNode }
  /**
   * localStorage key for position, size and minimized state, as the user set them: what the box
   * does to fit into its container is not stored.
   */
  storageKey?: string
  /**
   * Where the box is until the user moves it: the bottom right corner (default), or the top left
   * one with `left` and `top` in px from the container's edges, e.g. next to a side panel.
   */
  defaultPosition?: { corner: 'top-left'; left?: number; top?: number }
  /**
   * What the box moves in: its positioned parent (`absolute`, default), or the viewport (`fixed`),
   * for a box over the whole page. A `fixed` box needs an ancestor without `transform` or `filter`.
   */
  position?: 'absolute' | 'fixed'
  /**
   * Lets the box leave its container until only this share (0–1) of its width and height shows,
   * like a free window; never over the top, where the header is. It also stays that way when the
   * container or the box changes size. Without it the box always stays inside, 8px from the edges:
   * when there is less room it moves, then shrinks with its photo, then minimizes, and it returns
   * to the place and size the user set once there is room again.
   */
  minVisibleShare?: number
  /**
   * CSS colour of a resize corner under the pointer and while resizing, e.g. the host's focus
   * colour. Default: fuchsia.
   */
  resizeHandleColor?: string
}

/**
 * Photo viewer box floating over the map. Render inside a positioned (relative) map container,
 * or anywhere with `position="fixed"`.
 * Drag the header to move; drag a corner to resize (the mark in the bottom right corner shows
 * it), the opposite corner stays in place: freely, with Shift in proportion, with Alt (Option)
 * from the centre. Keeps itself within the container (see `minVisibleShare`). Keys: Esc closes, [ and ] step history,
 * Alt + arrow left/right step along (`step`).
 */
export const FloatingPhotoViewer = ({
  title,
  titleActions,
  suggestions = [],
  activeDirectionKey,
  onSelectSuggestion,
  shownPhotoId,
  canGoBack = false,
  canGoForward = false,
  onBack,
  onForward,
  onClose,
  step,
  toolbar,
  status,
  children,
  footer,
  drawer,
  storageKey = 'street-imagery:floating-viewer',
  defaultPosition,
  position = 'absolute',
  minVisibleShare,
  resizeHandleColor = 'oklch(66.7% 0.295 322.15)',
}: FloatingPhotoViewerProps) => {
  const { messages } = useStreetImageryI18n()
  const severalViewpoints =
    new Set(suggestions.map((suggestion) => suggestion.viewpoint.id)).size > 1
  const [layout, setLayout] = useState<Layout>(() => readLayout(storageKey))
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Until the user has moved the box (now or in an earlier visit) it sits at `defaultPosition`.
  const [moved, setMoved] = useState(() => wasMoved(storageKey))
  const atTopLeft = defaultPosition?.corner === 'top-left' && !moved
  const wish: FloatingViewerWish = {
    place: atTopLeft
      ? { left: defaultPosition.left ?? EDGE, top: defaultPosition.top ?? EDGE }
      : { right: layout.right, bottom: layout.bottom },
    width: layout.width,
    photoAspect: layout.photoAspect,
    minimized: layout.minimized,
  }
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [resizing, setResizing] = useState<FloatingViewerResizeHandle | null>(null)
  // A resize has its own limits, and what it sets is the new wish: show it as it is.
  const shown =
    measured && !resizing
      ? fitFloatingViewer(wish, measured.content, measured.container, minVisibleShare)
      : null
  const noRoom = shown !== null && shown.minimized && !layout.minimized
  const bodyRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLElement>(null)
  const dragRef = useRef<{
    x: number
    y: number
    layout: Layout
    mode: 'move' | FloatingViewerResizeHandle
    /** Size of the box at the start of a resize. */
    size: { width: number; height: number }
    /** The box around the photo: its size less the photo's. Null without a photo. */
    chrome: { width: number; height: number } | null
    /** Share of the change in height that goes to the bottom (resizeAnchor), for the effect below. */
    anchorBottom: number
    /** Distance the pointer moves before the drag begins; less is a click. */
    slop: number
    started: boolean
  } | null>(null)

  const updateLayout = (next: Layout) => {
    setLayout(next)
    writeLayout(storageKey, next, moved)
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (
      target instanceof Element &&
      target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return
    }
    if (event.key === 'Escape') {
      onClose()
    } else if (event.key === '[' && canGoBack) {
      onBack?.()
    } else if (event.key === ']' && canGoForward) {
      onForward?.()
    } else if (event.key === 'ArrowLeft' && event.altKey) {
      step?.onPrevious?.()
    } else if (event.key === 'ArrowRight' && event.altKey) {
      step?.onNext?.()
    }
  })

  useEffect(function subscribeKeyboardShortcuts() {
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])

  const measure = useEffectEvent(() => {
    const box = boxRef.current
    const body = bodyRef.current
    if (!box || !body || resizing) {
      return
    }
    const next = measureForFit(box, body, wish, position, minVisibleShare)
    if (next && !sameMeasured(measured, next)) {
      setMeasured(next)
    }
  })

  useLayoutEffect(
    function measureBeforePaint() {
      measure()
    },
    [layout.width, layout.photoAspect, layout.minimized, atTopLeft, resizing, minVisibleShare],
  )

  useEffect(
    function followContentAndContainerSize() {
      const box = boxRef.current
      if (!box) {
        return undefined
      }
      // Measuring changes styles for a moment. Inside the callback that can leave sizes the observer
      // reports as "loop completed with undelivered notifications", so it runs right after.
      let timer: ReturnType<typeof setTimeout> | undefined
      let container: Element | null = null
      const observer = new ResizeObserver(() => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          observeContainer()
          measure()
        })
      })
      // The box itself keeps its size when it is as high as the container and its content grows.
      for (const element of [box, bodyRef.current, contentRef.current]) {
        if (element) {
          observer.observe(element)
        }
      }
      // A box in a hidden part of the page has no container until that part is shown.
      const observeContainer = () => {
        const next = containerOf(box, position)
        if (next && next !== container) {
          if (container) {
            observer.unobserve(container)
          }
          container = next
          observer.observe(next)
        }
      }
      observeContainer()
      window.addEventListener('resize', measure)
      return () => {
        observer.disconnect()
        clearTimeout(timer)
        window.removeEventListener('resize', measure)
      }
    },
    [position, layout.minimized],
  )

  // The box counts from the bottom and its height comes from its content: while resizing, set the
  // bottom so that the side opposite the handle stays where it was, before the new height is
  // painted.
  useLayoutEffect(
    function keepTopWhileResizing() {
      const drag = dragRef.current
      const box = boxRef.current
      if (!drag || drag.mode === 'move' || !drag.started || !box) {
        return
      }
      const container = containerSize(box, position)
      const next = clampFloatingViewerPosition(
        {
          right: layout.right,
          bottom:
            drag.layout.bottom -
            drag.anchorBottom * (box.getBoundingClientRect().height - drag.size.height),
        },
        { width: box.offsetWidth, height: box.offsetHeight },
        container,
        minVisibleShare,
      )
      if (next.bottom !== layout.bottom || next.right !== layout.right) {
        setLayout({ ...layout, ...next })
      }
    },
    [layout, position, minVisibleShare],
  )

  const startDrag = (event: PointerEvent<Element>, mode: 'move' | FloatingViewerResizeHandle) => {
    const target = event.target as Element
    if (event.button !== 0 || target.closest('a')) {
      return
    }
    // A box far off to one side may show nothing but buttons: they must move it too.
    const button = target.closest('button')
    ;(button ?? event.currentTarget).setPointerCapture(event.pointerId)
    const box = boxRef.current
    // Take over what is shown: where and how large the box is now becomes the new wish.
    const start = shown
      ? {
          ...layout,
          right: shown.right,
          bottom: shown.bottom,
          width: shown.width,
          photoAspect: shown.photoAspect,
        }
      : layout
    const gaveWay =
      shown !== null &&
      (shown.right !== layout.right ||
        shown.bottom !== layout.bottom ||
        shown.width !== layout.width ||
        shown.photoAspect !== layout.photoAspect)
    const size = {
      width: box?.getBoundingClientRect().width ?? start.width,
      height: box?.getBoundingClientRect().height ?? 0,
    }
    const photo = box?.querySelector(PHOTO_SELECTOR)?.getBoundingClientRect()
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      layout: { ...start, width: size.width },
      mode,
      size,
      chrome: photo
        ? { width: size.width - photo.width, height: size.height - photo.height }
        : null,
      anchorBottom: 0,
      slop: button || gaveWay ? DRAG_SLOP : 1,
      started: false,
    }
  }

  const onDrag = (event: PointerEvent<Element>) => {
    const drag = dragRef.current
    if (!drag) {
      return
    }
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.started) {
      if (Math.hypot(dx, dy) < drag.slop) {
        return
      }
      // With the capture the release goes to the header, so a button gets no click.
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.started = true
      setMoved(true)
      if (drag.mode !== 'move') {
        setResizing(drag.mode)
      }
    }
    const box = boxRef.current
    if (drag.mode !== 'move' && box) {
      // the keys are read on every move: pressing or letting go of one switches at once
      const keys = { proportional: event.shiftKey, fromCentre: event.altKey }
      const anchor = resizeAnchor(drag.mode, keys.fromCentre)
      const start = drag.layout
      const container = containerSize(box, position)
      // room on each side, without leaving the container
      const room = {
        right: Math.max(0, start.right - EDGE),
        left: Math.max(0, container.width - start.right - drag.size.width - EDGE),
        bottom: Math.max(0, start.bottom - EDGE),
        top: Math.max(0, container.height - start.bottom - drag.size.height - EDGE),
      }
      const grow = (share: number, after: number, before: number) =>
        share === 0.5 ? 2 * Math.min(after, before) : share === 1 ? after : before
      // without a photo only the width changes, the height follows the content
      const chrome = drag.chrome
      const size = resizeFloatingViewer(drag.mode, drag.size, { dx, dy: chrome ? dy : 0 }, keys, {
        minWidth: FLOATING_VIEWER_MIN_WIDTH,
        maxWidth: drag.size.width + grow(anchor.right, room.right, room.left),
        minHeight: chrome ? chrome.height + FLOATING_VIEWER_MIN_PHOTO_HEIGHT : drag.size.height,
        maxHeight: drag.size.height + grow(anchor.bottom, room.bottom, room.top),
      })
      drag.anchorBottom = anchor.bottom
      // The bottom follows in `keepTopWhileResizing`, once the new height is known.
      setLayout({
        ...layout,
        width: size.width,
        right: start.right - anchor.right * (size.width - drag.size.width),
        ...(chrome
          ? { photoAspect: (size.width - chrome.width) / (size.height - chrome.height) }
          : {}),
      })
    } else if (box) {
      const next = clampFloatingViewerPosition(
        { right: drag.layout.right - dx, bottom: drag.layout.bottom - dy },
        { width: box.offsetWidth, height: box.offsetHeight },
        containerSize(box, position),
        minVisibleShare,
      )
      setLayout({ ...drag.layout, ...next })
    }
  }

  const endDrag = () => {
    const wasDragged = dragRef.current?.started === true
    dragRef.current = null
    setResizing(null)
    if (wasDragged) {
      writeLayout(storageKey, layout, true)
    }
  }

  const dragHandlers = { onPointerMove: onDrag, onPointerUp: endDrag, onPointerCancel: endDrag }

  const minimizedPlacement =
    'left' in wish.place
      ? {
          left: minimizedOffset(wish.place.left, MINIMIZED_WIDTH),
          top: minimizedOffset(wish.place.top, MINIMIZED_HEIGHT),
        }
      : {
          right: minimizedOffset(wish.place.right, MINIMIZED_WIDTH),
          bottom: minimizedOffset(wish.place.bottom, MINIMIZED_HEIGHT),
        }
  const pill = `${position} z-10 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-medium shadow-lg ring-1 ring-slate-200`

  if (layout.minimized) {
    return (
      <button
        className={`${pill} text-slate-800 hover:bg-slate-50`}
        onClick={() => updateLayout({ ...layout, minimized: false })}
        style={minimizedPlacement}
        type="button"
      >
        <Icon path={ICONS.expand} />
        {title}
      </button>
    )
  }

  // The same side as the wish, so that the box does not jump before a new size is measured.
  const placement = !shown
    ? wish.place
    : atTopLeft
      ? { left: shown.left, top: shown.top }
      : { right: shown.right, bottom: shown.bottom }
  const photoAspect = shown ? shown.photoAspect : layout.photoAspect

  return (
    <>
      {noRoom ? (
        // Nothing to open here, but the viewer can still be closed.
        <div
          className={`${pill} text-slate-500`}
          style={minimizedPlacement}
          title={messages.viewer.noRoom}
        >
          {title}
          <button
            aria-label={messages.viewer.close}
            className="-my-1 -mr-2 inline-flex size-7 shrink-0 items-center justify-center rounded-full hover:bg-slate-100 hover:text-slate-900"
            onClick={onClose}
            title={messages.viewer.close}
            type="button"
          >
            <Icon path={ICONS.close} />
          </button>
        </div>
      ) : null}
      <section
        aria-label={messages.viewer.regionLabel}
        // Without room it is only hidden: the photo keeps its view, and its size tells when it fits.
        className={`group/viewer ${position} z-10 flex max-h-[calc(100%-1rem)] flex-col overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200 ${resizing ? 'select-none' : ''} ${noRoom ? 'invisible opacity-0' : ''}`}
        inert={noRoom}
        ref={boxRef}
        style={{
          ...placement,
          width: `min(${shown?.width ?? layout.width}px, calc(100% - 1rem))`,
          ...(photoAspect
            ? { ['--street-imagery-photo-aspect' as string]: String(photoAspect) }
            : {}),
          ['--resize-handle-color' as string]: resizeHandleColor,
        }}
      >
        {RESIZE_CORNERS.map((handle) => (
          <ResizeCorner
            active={resizing === handle}
            handle={handle}
            key={handle}
            onDoubleClick={() => {
              const { photoAspect: _, ...rest } = layout
              updateLayout(rest)
            }}
            onPointerDown={(event) => startDrag(event, handle)}
            {...dragHandlers}
          />
        ))}
        <header
          className="flex cursor-move touch-none items-center gap-1 border-b border-slate-100 px-2 py-1.5 select-none"
          onPointerDown={(event) => startDrag(event, 'move')}
          {...dragHandlers}
        >
          {step ? (
            <>
              <ToolbarButton
                disabled={!step.onPrevious}
                label={step.previousLabel}
                onClick={() => step.onPrevious?.()}
              >
                <Icon path={ICONS.back} />
              </ToolbarButton>
              <ToolbarButton
                disabled={!step.onNext}
                label={step.nextLabel}
                onClick={() => step.onNext?.()}
              >
                <Icon path={ICONS.forward} />
              </ToolbarButton>
            </>
          ) : null}
          <div className="flex min-w-0 flex-1 items-center gap-0.5">
            <h2 className="min-w-0 truncate px-1 text-sm font-semibold text-slate-800">{title}</h2>
            {titleActions ? (
              <div className="flex shrink-0 items-center gap-0.5">{titleActions}</div>
            ) : null}
          </div>
          {onBack && onForward ? (
            <>
              <ToolbarButton
                disabled={!canGoBack}
                label={messages.viewer.backInHistory}
                onClick={onBack}
              >
                <Icon path={ICONS.undo} />
              </ToolbarButton>
              <ToolbarButton
                disabled={!canGoForward}
                label={messages.viewer.forwardInHistory}
                onClick={onForward}
              >
                <Icon path={ICONS.redo} />
              </ToolbarButton>
            </>
          ) : null}
          <ToolbarButton
            label={messages.viewer.minimize}
            onClick={() => updateLayout({ ...layout, minimized: true })}
          >
            <Icon path={ICONS.minimize} />
          </ToolbarButton>
          <ToolbarButton label={messages.viewer.close} onClick={onClose}>
            <Icon path={ICONS.close} />
          </ToolbarButton>
        </header>

        {toolbar ? (
          <div className="border-b border-slate-100 px-2 py-1.5">{toolbar}</div>
        ) : suggestions.length > 0 ? (
          <nav
            aria-label={messages.viewer.suggestedViews}
            className="grid grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] gap-1 border-b border-slate-100 px-2 py-1.5"
            title={messages.viewer.suggestedViewsHint}
          >
            {suggestions.map((suggestion) => (
              <SuggestionChip
                active={suggestion.direction.key === activeDirectionKey}
                key={suggestion.direction.key}
                onSelect={(candidate) => onSelectSuggestion?.(suggestion, candidate)}
                shownPhotoId={shownPhotoId}
                showPlace={severalViewpoints}
                suggestion={suggestion}
              />
            ))}
          </nav>
        ) : null}

        <div className="min-h-0 overflow-x-hidden overflow-y-auto" ref={bodyRef}>
          <div ref={contentRef}>
            {status ? (
              <p className="px-3 py-2 text-xs text-slate-500" role="status">
                {status}
              </p>
            ) : null}
            {children}
            {footer ? <div className="px-3 py-2 text-xs text-slate-600">{footer}</div> : null}
            {drawer ? (
              <div className="border-t border-slate-100">
                <button
                  aria-expanded={drawerOpen}
                  className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  onClick={() => setDrawerOpen((open) => !open)}
                  type="button"
                >
                  {drawer.label}
                  <span
                    aria-hidden
                    className={drawerOpen ? 'inline-flex rotate-90' : 'inline-flex'}
                  >
                    <Icon className="size-3.5" path={ICONS.forward} />
                  </span>
                </button>
                {drawerOpen ? <div className="px-2 pb-2">{drawer.content}</div> : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </>
  )
}
