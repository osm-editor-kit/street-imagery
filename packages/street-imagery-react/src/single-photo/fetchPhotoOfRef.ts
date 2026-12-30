import {
  fetchMapillaryImages,
  getStreetImageryConfig,
  type NormalizedPhoto,
} from '@osm-editor-kit/street-imagery'
import { fetchPanoramaxItems } from '../panels/fetchPanoramaxItems'
import { panoramaxPhotoFromItem } from '../panels/panoramaxItem'
import type { StreetImageryPhotoRef } from '../types'
import { mapillaryImageToPhoto } from './singlePhoto'

/** Looks a photo up by its id; `null` when the provider does not know it. */
export const fetchPhotoOfRef = async (
  { provider, id }: StreetImageryPhotoRef,
  signal?: AbortSignal,
): Promise<NormalizedPhoto | null> => {
  if (provider === 'mapillary') {
    const [image] = await fetchMapillaryImages([id], signal)
    return mapillaryImageToPhoto(image)
  }
  const endpoint = `${getStreetImageryConfig().panoramaxApiBase}/api`
  const [item] = await fetchPanoramaxItems(endpoint, [id], signal)
  return item ? panoramaxPhotoFromItem(item) : null
}
