import { getStreetImageryConfig, providerExternalLink } from '@osm-editor-kit/street-imagery'
import type { NormalizedPhoto, PhotoView } from '@osm-editor-kit/street-imagery'
import 'mapillary-js/dist/mapillary.css'

import {
  Viewer,
  type ViewerBearingEvent,
  type ViewerImageEvent,
  type ViewerNavigableEvent,
} from 'mapillary-js'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { StreetImageryPhotoSelection } from '../types'
import { useViewerActions } from '../useViewerStore'
import { PanoramaxDataProvider } from './panoramaxDataProvider'
import {
  isPanoramaxItemSpherical,
  panoramaxItemFieldOfView,
  panoramaxItemFocal,
  panoramaxItemSize,
  panoramaxPhotoFromItem,
} from './panoramaxItem'
import { mapillaryJsViewOfPanoramax, panoramaxZoomLevel, watchMapillaryJsView } from './photoView'

export type PanoramaxPanelProps = {
  photo: NormalizedPhoto
  groupPhotos: NormalizedPhoto[]
  onPhotoSelected: (selection: StreetImageryPhotoSelection) => void
  onEaseMapToPoint: (lng: number, lat: number) => void
  /** The shown picture with creator, licence, local capture time and camera. */
  onViewerPhoto?: (photo: NormalizedPhoto) => void
  /**
   * The view inside the shown photo, after it has stopped moving and when the photo changes. Pass
   * it to `providerExternalLink` for a link that opens the same view.
   */
  onViewerView?: (view: PhotoView) => void
  /**
   * Open the photo with this view, e.g. a stored one of `onViewerView`. Ignored while another
   * photo is shown. A new object turns the photo that is already open again; the same object is
   * used only once, so keep it stable between renders.
   */
  initialView?: PhotoView | null
  /**
   * Hide the line with creator and licence. The host must then show both itself, from
   * `onViewerPhoto`.
   */
  hideAttribution?: boolean
}

/**
 * Panoramax pictures in the Mapillary viewer (`mapillary-js` with a `PanoramaxDataProvider`): no
 * second viewer engine to load, and the same handling as Mapillary photos.
 */
export const PanoramaxPanel = ({
  photo,
  onPhotoSelected,
  onEaseMapToPoint,
  onViewerPhoto,
  onViewerView,
  initialView,
  hideAttribution = false,
}: PanoramaxPanelProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const dataProviderRef = useRef<PanoramaxDataProvider | null>(null)
  const navigableRef = useRef(false)
  const pendingImageIdRef = useRef<string | null>(null)
  const lastViewerPhotoIdRef = useRef<string | null>(null)
  const bearingRafRef = useRef<number | null>(null)
  const pendingBearingRef = useRef<number | null>(null)
  const actions = useViewerActions()
  const initialPhotoIdRef = useRef(photo.photoId)
  const [shownPhoto, setShownPhoto] = useState<NormalizedPhoto | null>(null)
  const [shownView, setShownView] = useState<PhotoView | null>(null)
  // Callbacks may change identity every render; the viewer must not remount for that.
  const emitPhotoSelected = useEffectEvent(onPhotoSelected)
  const emitEaseMapToPoint = useEffectEvent(onEaseMapToPoint)
  const emitViewerPhoto = useEffectEvent((viewerPhoto: NormalizedPhoto) =>
    onViewerPhoto?.(viewerPhoto),
  )

  const appliedViewRef = useRef<PhotoView | null>(null)
  const applyInitialView = useEffectEvent((viewer: Viewer, imageId: string) => {
    const item = dataProviderRef.current?.getItem(imageId)
    const container = containerRef.current
    if (
      !item ||
      !container ||
      initialView?.providerId !== 'panoramax' ||
      initialView.photoId !== imageId ||
      appliedViewRef.current === initialView
    ) {
      return
    }
    appliedViewRef.current = initialView
    const view = mapillaryJsViewOfPanoramax(
      initialView,
      {
        isPano: isPanoramaxItemSpherical(item),
        heading: item.properties?.['view:azimuth'] ?? 0,
        horizontalFov: panoramaxItemFieldOfView(item),
        focal: panoramaxItemFocal(item),
        size: panoramaxItemSize(item),
      },
      container.clientWidth / container.clientHeight,
    )
    if (view) {
      viewer.setCenter(view.center)
      viewer.setZoom(view.zoom)
    }
  })

  useEffect(
    function resetViewerStoreOnProviderChange() {
      return () => {
        actions.reset()
      }
    },
    [actions, photo.providerId],
  )

  useEffect(
    function mountViewer() {
      const container = containerRef.current
      if (!container) {
        return
      }

      const dataProvider = new PanoramaxDataProvider({
        endpoint: `${getStreetImageryConfig().panoramaxApiBase}/api`,
      })
      dataProviderRef.current = dataProvider
      const viewer = new Viewer({
        container,
        dataProvider,
        imageId: initialPhotoIdRef.current,
        component: {
          // The attribution of the viewer links to mapillary.com.
          attribution: false,
          // Load only the direct neighbours ahead.
          cache: { depth: { sequence: 1, spherical: 0, step: 0, turn: 0 } },
          cover: false,
          sequence: { visible: true },
        },
      })
      viewerRef.current = viewer
      lastViewerPhotoIdRef.current = initialPhotoIdRef.current

      const flushPendingMove = () => {
        const pendingId = pendingImageIdRef.current
        if (!pendingId) {
          return
        }
        pendingImageIdRef.current = null
        void viewer.moveTo(pendingId).catch(() => {})
      }

      const onNavigable = (event: ViewerNavigableEvent) => {
        navigableRef.current = event.navigable
        if (event.navigable) {
          flushPendingMove()
        }
      }

      const onImage = (event: ViewerImageEvent) => {
        const { image } = event
        lastViewerPhotoIdRef.current = image.id
        const item = dataProvider.getItem(image.id)
        if (!item) {
          return
        }
        const viewerPhoto = panoramaxPhotoFromItem(item)
        applyInitialView(viewer, image.id)

        emitPhotoSelected({
          provider: 'panoramax',
          sequenceId: viewerPhoto.sequenceId ?? `photo:${image.id}`,
          photoId: image.id,
        })
        setShownPhoto(viewerPhoto)
        emitViewerPhoto(viewerPhoto)

        // A flat photo looks where its camera looked: set that right away, so the map's cone does
        // not show the previous photo's direction until the viewer's first `bearing` event.
        actions.setPov({
          lngLat: viewerPhoto.lngLat,
          ...(!viewerPhoto.isPano && viewerPhoto.heading != null
            ? { bearing: viewerPhoto.heading }
            : {}),
        })
        emitEaseMapToPoint(...viewerPhoto.lngLat)
      }

      const flushBearing = () => {
        bearingRafRef.current = null
        if (pendingBearingRef.current != null) {
          actions.setPov({ bearing: pendingBearingRef.current })
          pendingBearingRef.current = null
        }
        void viewer
          .getFieldOfView()
          .then((fov) => {
            actions.setPov({ hfov: fov })
          })
          .catch(() => {})
      }

      const onBearing = (event: ViewerBearingEvent) => {
        pendingBearingRef.current = event.bearing
        if (bearingRafRef.current == null) {
          bearingRafRef.current = requestAnimationFrame(flushBearing)
        }
      }

      viewer.on('navigable', onNavigable)
      viewer.on('image', onImage)
      viewer.on('bearing', onBearing)

      const resizeObserver = new ResizeObserver(() => {
        viewer.resize()
      })
      resizeObserver.observe(container)

      return () => {
        if (bearingRafRef.current != null) {
          cancelAnimationFrame(bearingRafRef.current)
          bearingRafRef.current = null
        }
        resizeObserver.disconnect()
        viewer.off('navigable', onNavigable)
        viewer.off('image', onImage)
        viewer.off('bearing', onBearing)
        viewer.remove()
        viewerRef.current = null
      }
    },
    [actions],
  )

  const emitViewerView = useEffectEvent((view: PhotoView) => {
    setShownView(view)
    onViewerView?.(view)
  })
  // The link in the attribution line needs the view, too.
  const reportsView = onViewerView !== undefined || !hideAttribution
  useEffect(
    function reportViewInPhoto() {
      const viewer = viewerRef.current
      if (!viewer || !reportsView) {
        return undefined
      }
      // In the terms of panoramax.xyz, whose viewer is not this one: same direction and same
      // height of the picture in view.
      const read = async (): Promise<PhotoView | null> => {
        const [image, { bearing, tilt }, fov] = await Promise.all([
          viewer.getImage(),
          viewer.getPointOfView(),
          viewer.getFieldOfView(),
        ])
        const item = dataProviderRef.current?.getItem(image.id)
        return item
          ? {
              providerId: 'panoramax',
              photoId: image.id,
              heading: bearing,
              pitch: tilt,
              zoom: panoramaxZoomLevel(fov, panoramaxItemFieldOfView(item)),
            }
          : null
      }
      return watchMapillaryJsView(viewer, read, (view) => emitViewerView(view))
    },
    [actions, reportsView],
  )

  useEffect(
    function syncExternalPhotoSelection() {
      const viewer = viewerRef.current
      if (!viewer || photo.photoId === lastViewerPhotoIdRef.current) {
        return
      }

      actions.reset()

      lastViewerPhotoIdRef.current = photo.photoId

      if (navigableRef.current) {
        void viewer.moveTo(photo.photoId).catch(() => {})
      } else {
        pendingImageIdRef.current = photo.photoId
      }
    },
    [actions, photo.photoId],
  )

  useEffect(
    function applyNewInitialView() {
      const viewer = viewerRef.current
      if (!viewer || !initialView) {
        return
      }
      void viewer
        .getImage()
        .then((image) => applyInitialView(viewer, image.id))
        .catch(() => {})
    },
    [initialView],
  )

  const attribution = hideAttribution ? null : shownPhoto
  const license = attribution?.details?.license

  return (
    <div
      data-street-imagery-photo=""
      className="relative min-h-48 overflow-hidden rounded-lg border border-slate-200 bg-slate-900"
      // a host's floating viewer may set its own aspect ratio (FloatingPhotoViewer's corners)
      style={{ aspectRatio: 'var(--street-imagery-photo-aspect, 4 / 3)' }}
    >
      <div ref={containerRef} className="h-full w-full" />
      {attribution ? (
        <div className="absolute right-0 bottom-0 flex gap-1.5 rounded-tl bg-black/50 px-1.5 py-0.5 text-[11px] leading-4 text-white">
          <a
            className="underline-offset-2 hover:underline"
            href={providerExternalLink(attribution, shownView)}
            rel="noreferrer"
            target="_blank"
          >
            {['Panoramax', attribution.creatorName].filter(Boolean).join(' · ')}
          </a>
          {license ? (
            attribution.details?.licenseUrl ? (
              <a
                className="underline-offset-2 hover:underline"
                href={attribution.details.licenseUrl}
                rel="noreferrer"
                target="_blank"
              >
                {license}
              </a>
            ) : (
              <span>{license}</span>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
