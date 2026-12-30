import {
  providerById,
  providerExternalLink,
  type DateRange,
  type PhotoView,
} from '@osm-editor-kit/street-imagery'
import { useState } from 'react'
import { useMap } from 'react-map-gl/maplibre'
import { PhotoDate } from '../i18n/PhotoDate'
import { useStreetImageryI18n } from '../i18n/StreetImageryLocaleProvider'
import { StreetLevelImageryViewer } from '../StreetLevelImageryViewer'
import type { StreetImageryPhotoRef } from '../types'
import { useViewerActions } from '../useViewerStore'
import {
  FloatingPhotoViewer,
  type FloatingPhotoViewerProps,
} from '../viewpoints/FloatingPhotoViewer'
import { isPhotoOfRef, photoLicense, photoRefFromSelection } from './singlePhoto'
import {
  useShownStreetImageryPhoto,
  type ShownStreetImageryPhotoOptions,
} from './useShownStreetImageryPhoto'
import { useViewerPhoto, useViewerPhotoActions } from './useViewerPhotoStore'

const noop = () => {}

export type StreetImageryPhotoViewerProps = ShownStreetImageryPhotoOptions & {
  /** The viewer moved on to another photo, or was closed (`undefined`). */
  onPhotoChange: (photo: StreetImageryPhotoRef | undefined) => void
  /**
   * The view inside the photo (zoom, pan, compass direction), once it has stopped moving and when
   * the photo changes. Store it to open the photo with `initialView` later.
   */
  onViewChange?: ((view: PhotoView) => void) | undefined
  /**
   * Open the photo with this view. Ignored while its `photoId` is not the shown photo, so `photo`
   * and `initialView` can change together. A new object turns the photo that is already open again;
   * the same object is used only once, so keep it stable between renders.
   */
  initialView?: PhotoView | null | undefined
  /** Date filter of the map; the link to Mapillary opens with it. */
  date?: DateRange | undefined
  /** Replaces the classes of the box around the photo. Default: `px-2`. */
  bodyClassName?: string | undefined
  /** Replaces the classes of the line below the photo (date, creator, licence, link). */
  footerClassName?: string | undefined
  /** Replaces the classes of the links in that line. */
  linkClassName?: string | undefined
} & Pick<
    FloatingPhotoViewerProps,
    | 'defaultPosition'
    | 'minVisibleShare'
    | 'position'
    | 'resizeHandleColor'
    | 'storageKey'
    | 'titleActions'
  >

/**
 * One photo in a box floating over the map, for hosts that keep the open photo as provider and id
 * (e.g. in the URL): no suggested views, no history. The footer shows date, creator and licence
 * and links to the photo on the provider's site, with the zoom and pan shown here. Renders nothing
 * while there is no photo.
 */
export const StreetImageryPhotoViewer = ({
  mapId,
  zoom,
  providers,
  photo: ref,
  onPhotoChange,
  onViewChange,
  initialView,
  date,
  bodyClassName = 'px-2',
  footerClassName = 'flex items-center justify-between gap-3 text-xs',
  linkClassName = 'underline underline-offset-2',
  ...floatingViewerProps
}: StreetImageryPhotoViewerProps) => {
  const { messages } = useStreetImageryI18n()
  const { photo, sequencePhotos } = useShownStreetImageryPhoto({
    mapId,
    zoom,
    providers,
    photo: ref,
  })
  const { [mapId]: map } = useMap()
  const viewerActions = useViewerActions()
  const { setViewerPhoto } = useViewerPhotoActions()
  const viewerPhoto = useViewerPhoto()
  const [view, setView] = useState<PhotoView | null>(null)

  if (!photo) {
    return null
  }

  // Only the viewer knows creator and licence, once it has loaded the photo.
  const shown = isPhotoOfRef(viewerPhoto, ref) ? viewerPhoto : null
  const license = photoLicense(shown)
  const licenseUrl = shown?.details?.licenseUrl
  const providerLabel = providerById[photo.providerId].label

  const close = () => {
    onPhotoChange(undefined)
    setViewerPhoto(null)
    setView(null)
    viewerActions.reset()
  }

  return (
    <FloatingPhotoViewer
      {...floatingViewerProps}
      title={providerLabel}
      onClose={close}
      footer={
        <div className={footerClassName}>
          <p className="min-w-0 truncate">
            <PhotoDate timestamp={photo.capturedAt} />
            {photo.isPano ? ' · 360°' : ''}
            {shown?.creatorName ? ` · ${shown.creatorName}` : ''}
            {license ? ' · ' : ''}
            {license && licenseUrl ? (
              <a
                className={linkClassName}
                href={licenseUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                {license}
              </a>
            ) : (
              license
            )}
          </p>
          <span className="flex-none">
            <a
              className={linkClassName}
              href={providerExternalLink(photo, view, { date })}
              rel="noopener noreferrer"
              target="_blank"
            >
              {messages.viewer.openIn(providerLabel)}
            </a>
          </span>
        </div>
      }
    >
      <div className={bodyClassName}>
        <StreetLevelImageryViewer
          groupPhotos={sequencePhotos}
          // The footer has it.
          hideAttribution
          onEaseMapToPoint={noop}
          onPhotoSelected={(selection) => {
            const next = photoRefFromSelection(selection)
            if (next) {
              onPhotoChange(next)
            }
          }}
          onViewerPhoto={(loaded) => {
            setViewerPhoto(loaded)
            // Only photos the viewer moves on to pan the map; the host's photo keeps its position.
            if (loaded.photoId !== photo.photoId) {
              map?.easeTo({ center: loaded.lngLat })
            }
          }}
          onViewerView={(shownView) => {
            setView(shownView)
            onViewChange?.(shownView)
          }}
          initialView={initialView}
          photo={photo}
        />
      </div>
    </FloatingPhotoViewer>
  )
}
