import {
  fetchMapillaryImages,
  type NormalizedPhoto,
  type ProviderId,
} from '@osm-editor-kit/street-imagery'
import { useQuery } from '@tanstack/react-query'
import { useAllProviderPhotos } from '../hooks/useAllProviderPhotos'
import { useMapViewportBbox } from '../hooks/useMapViewportBbox'
import type { StreetImageryPhotoRef } from '../types'
import { isPhotoOfRef, mapillaryImageToPhoto, photosOfSequence } from './singlePhoto'
import { usePreviousViewerPhoto, useViewerPhoto } from './useViewerPhotoStore'

export type ShownStreetImageryPhotoOptions = {
  /** react-map-gl `<Map id=…>` */
  mapId: string
  /** The zoom the photo layers get, so that both share their requests. */
  zoom: number
  /** Providers whose photos are on the map. The shown photo can be from another one. */
  providers: ProviderId[]
  /** The open photo, e.g. from the URL. */
  photo: StreetImageryPhotoRef | null | undefined
}

/**
 * The data (position, date …) of a photo the host knows only by its id. It comes from the photos
 * loaded for the map, or from `StreetImageryPhotoViewer` once it has loaded the photo. A Mapillary
 * photo that is in neither (from a shared link) is looked up by its id.
 *
 * `StreetImageryPhotoViewer` uses it too; call it for the `selectedPhoto` of the map layers.
 */
export const useShownStreetImageryPhoto = ({
  mapId,
  zoom,
  providers,
  photo: ref,
}: ShownStreetImageryPhotoOptions): {
  photo: NormalizedPhoto | null
  /** The loaded photos of its sequence, at least the photo itself. */
  sequencePhotos: NormalizedPhoto[]
} => {
  const bbox = useMapViewportBbox(mapId)
  const { photos } = useAllProviderPhotos(providers, ref ? bbox : null, zoom)
  const viewerPhoto = useViewerPhoto()
  const previousPhoto = usePreviousViewerPhoto()

  const loadedPhoto =
    photos.find((photo) => isPhotoOfRef(photo, ref)) ??
    // The host may take a moment to follow the viewer to the next photo (a router does).
    [viewerPhoto, previousPhoto].find((photo) => isPhotoOfRef(photo, ref)) ??
    null

  const mapillaryId = ref?.provider === 'mapillary' && !loadedPhoto ? ref.id : null
  const { data: lookedUpPhoto } = useQuery({
    queryKey: ['mapillary-photo-by-id', mapillaryId],
    queryFn: async ({ signal }) => {
      const [image] = await fetchMapillaryImages(mapillaryId ? [mapillaryId] : [], signal)
      return mapillaryImageToPhoto(image)
    },
    enabled: mapillaryId != null,
    staleTime: Infinity,
  })

  const photo = loadedPhoto ?? (isPhotoOfRef(lookedUpPhoto, ref) ? lookedUpPhoto : null)
  return { photo, sequencePhotos: photo ? photosOfSequence(photo, photos) : [] }
}
