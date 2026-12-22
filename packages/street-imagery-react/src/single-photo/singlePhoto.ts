import type { MapillaryImageDetails, NormalizedPhoto } from '@osm-editor-kit/street-imagery'
import type { StreetImageryPhotoRef, StreetImageryPhotoSelection } from '../types'

export const isPhotoOfRef = (
  photo: NormalizedPhoto | null | undefined,
  ref: StreetImageryPhotoRef | null | undefined,
): photo is NormalizedPhoto =>
  photo != null && ref != null && photo.providerId === ref.provider && photo.photoId === ref.id

/** The loaded photos of the same sequence, for the viewer; at least the photo itself. */
export const photosOfSequence = (
  photo: NormalizedPhoto,
  photos: NormalizedPhoto[],
): NormalizedPhoto[] => {
  const sequence = photo.sequenceId
    ? photos.filter(
        (other) => other.providerId === photo.providerId && other.sequenceId === photo.sequenceId,
      )
    : []
  return sequence.length > 0 ? sequence : [photo]
}

export const mapillaryImageToPhoto = (
  image: MapillaryImageDetails | undefined,
): NormalizedPhoto | null => {
  const lngLat = image?.lngLat ?? image?.originalLngLat
  if (!image || !lngLat) {
    return null
  }
  return {
    providerId: 'mapillary',
    photoId: image.id,
    sequenceId: image.sequenceId,
    capturedAt: image.capturedAt,
    isPano: image.isPano,
    heading: image.heading,
    lngLat,
  }
}

/** `null` for a photo of a provider without a viewer. */
export const photoRefFromSelection = ({
  provider,
  photoId,
  sequenceId,
}: StreetImageryPhotoSelection): StreetImageryPhotoRef | null => {
  if (provider !== 'mapillary' && provider !== 'panoramax') {
    return null
  }
  // Without a sequence the viewers report `photo:<id>`; that is not a sequence id.
  const sequence = sequenceId.startsWith('photo:') ? undefined : sequenceId
  return { provider, id: photoId, sequence }
}

/** Mapillary's licence is the same for every image; Panoramax states it per photo. */
export const photoLicense = (viewerPhoto: NormalizedPhoto | null): string | null =>
  viewerPhoto?.details?.license ?? (viewerPhoto?.providerId === 'mapillary' ? 'CC BY-SA 4.0' : null)
