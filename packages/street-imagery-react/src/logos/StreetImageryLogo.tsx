import type { LocationOpenerId, ProviderId } from '@osm-editor-kit/street-imagery'
import googleStreetViewLogoUrl from './google-street-view-logo.svg'
import infra3dLogoUrl from './infra3d-logo.svg'
import mapillaryLogoMonoUrl from './mapillary-logo-mono.svg'
import mapillaryLogoUrl from './mapillary-logo.svg'
import panoramaxLogoUrl from './panoramax-logo.svg'

// Mapillary: the 'dotcompass' logo from Mapillary's logo files, cropped to the circle.
// Google Street View: https://commons.wikimedia.org/wiki/File:Google_Street_View_icon.svg
// Apple Look Around: binoculars as in Apple Maps; this drawing is from Phosphor Icons (MIT).
// Panoramax: the project's own logo as shipped with `@panoramax/web-viewer` (MIT).
// infra3D: the symbol (without the wordmark) of the logo on https://www.infra3d.com.

/** The logo files as image URLs. Apple Look Around has none: it is drawn in the text colour. */
export const STREET_IMAGERY_LOGO_URLS = {
  mapillary: mapillaryLogoUrl,
  /** The disc in near black, the arrow in white. */
  mapillaryMono: mapillaryLogoMonoUrl,
  panoramax: panoramaxLogoUrl,
  streetview: googleStreetViewLogoUrl,
  infra3d: infra3dLogoUrl,
} as const

/** A provider, or a location opener such as `infra3d:<project uid>`. */
export type StreetImageryLogoId = ProviderId | LocationOpenerId

const logoUrl = (id: StreetImageryLogoId, mono: boolean): string | null => {
  if (id.startsWith('infra3d:')) {
    return STREET_IMAGERY_LOGO_URLS.infra3d
  }
  switch (id) {
    case 'mapillary':
    case 'mapillary-signs':
    case 'mapillary-map-features':
      return mono ? STREET_IMAGERY_LOGO_URLS.mapillaryMono : STREET_IMAGERY_LOGO_URLS.mapillary
    case 'panoramax':
      return STREET_IMAGERY_LOGO_URLS.panoramax
    case 'streetview':
      return STREET_IMAGERY_LOGO_URLS.streetview
    default:
      return null
  }
}

const AppleLookAroundLogo = ({ className }: { className?: string | undefined }) => (
  <svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 0 256 256">
    <path d="M237.22,151.9l0-.1a1.42,1.42,0,0,0-.07-.22,48.46,48.46,0,0,0-2.31-5.3L193.27,51.8a8,8,0,0,0-1.67-2.44,32,32,0,0,0-45.26,0A8,8,0,0,0,144,55V80H112V55a8,8,0,0,0-2.34-5.66,32,32,0,0,0-45.26,0,8,8,0,0,0-1.67,2.44L21.2,146.28a48.46,48.46,0,0,0-2.31,5.3,1.72,1.72,0,0,0-.07.21s0,.08,0,.11a48,48,0,0,0,90.32,32.51,47.49,47.49,0,0,0,2.9-16.59V96h32v71.83a47.49,47.49,0,0,0,2.9,16.59,48,48,0,0,0,90.32-32.51Zm-143.15,27a32,32,0,0,1-60.2-21.71l1.81-4.13A32,32,0,0,1,96,167.88V168h0A32,32,0,0,1,94.07,178.94ZM203,198.07A32,32,0,0,1,160,168h0v-.11a32,32,0,0,1,60.32-14.78l1.81,4.13A32,32,0,0,1,203,198.07Z" />
  </svg>
)

export type StreetImageryLogoProps = {
  id: StreetImageryLogoId
  /** Set the size here, e.g. `size-5`. */
  className?: string | undefined
  /**
   * For a coloured background, such as a pressed button: Mapillary and infra3D in black. The other
   * logos have no such version and stay as they are; put a white disc behind them if needed.
   */
  mono?: boolean | undefined
}

/**
 * Logo of a photo provider or location opener, without a text alternative: name the service next
 * to it or on the button. Renders nothing for services without a logo here.
 */
export const StreetImageryLogo = ({ id, className, mono = false }: StreetImageryLogoProps) => {
  if (id === 'lookaround') {
    return <AppleLookAroundLogo className={className} />
  }
  const url = logoUrl(id, mono)
  if (!url) {
    return null
  }
  return (
    <img
      alt=""
      aria-hidden="true"
      className={className}
      src={url}
      style={mono && id.startsWith('infra3d:') ? { filter: 'brightness(0)' } : undefined}
    />
  )
}
