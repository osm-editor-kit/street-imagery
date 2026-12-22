import type { ProviderId } from '@osm-editor-kit/street-imagery'

export type StreetImageryPhotoSelection = {
  provider: ProviderId
  sequenceId: string
  photoId: string
}

/** The open photo as a host keeps it, e.g. in the URL. Providers: those with a viewer. */
export type StreetImageryPhotoRef = {
  provider: 'mapillary' | 'panoramax'
  id: string
  sequence?: string | undefined
}
