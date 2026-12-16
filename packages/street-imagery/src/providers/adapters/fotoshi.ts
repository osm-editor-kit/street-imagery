import { getFotoshiConfig } from '../../config'
import type { Bbox, NormalizedPhoto, ProviderAdapter, TileCoord } from '../model'
import { fetchTileCached, getTileCacheKey } from '../tileCache'
import { tileBbox, tilesForBbox } from '../tileMath'

/**
 * Fotoshi photos from its public STAC API (https://fotoshi.com/developers/stac): one item per
 * photo, with camera position, heading, day of capture, creator and licence.
 *
 * Without a key Fotoshi allows 30 requests a minute and 200 requests and 200 photos a day per
 * network, at most 20 photos per page. So photos load per z17 tile (about 300 m), one page per
 * tile, only when zoomed in, and a 429 pauses all requests until Fotoshi's `Retry-After`.
 *
 * Fotoshi's places (its photo galleries linked to OSM and Overture) are not here: the API for them
 * needs a key that must stay on a server. Rapid's integration (bhousel/Rapid#16) uses a gateway
 * that only answers Rapid's own origins.
 */
const TILE_ZOOM = 17

export type FotoshiStacItem = {
  id?: string
  geometry?: { type?: string; coordinates?: unknown } | null
  properties?: {
    'view:azimuth'?: number | null
    'pers:interior_orientation'?: { field_of_view?: number | null } | null
    capture_date?: string | null
    start_datetime?: string | null
    source_capture_precision?: 'day' | 'month' | 'year' | null
    temporal_source?: string | null
    username?: string | null
    creator_name?: string | null
    source_organization?: string | null
    width?: number | null
    height?: number | null
    image_license?: string | null
  }
  assets?: Record<string, { href?: string; roles?: string[] } | undefined>
  links?: { rel?: string; href?: string }[]
}

type FotoshiStacResponse = {
  features?: FotoshiStacItem[]
}

const finiteOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/**
 * Fotoshi gives no capture time, only a day (or a month or year for imported photos). The start
 * of that period, in ms; `null` when the date is only the upload day.
 */
export const parseFotoshiCapturedAt = (item: FotoshiStacItem): number | null => {
  const properties = item.properties
  if (!properties || properties.temporal_source === 'upload') {
    return null
  }
  const value = properties.capture_date ?? properties.start_datetime
  if (typeof value !== 'string' || value.length === 0) {
    return null
  }
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

const assetHref = (item: FotoshiStacItem, key: string): string | undefined => {
  const href = item.assets?.[key]?.href
  return typeof href === 'string' && href.length > 0 ? href : undefined
}

/** The rendition meant for viewing (role `visual`, today `image-1280`). */
const visualAssetHref = (item: FotoshiStacItem): string | undefined => {
  for (const asset of Object.values(item.assets ?? {})) {
    if (asset?.roles?.includes('visual') && typeof asset.href === 'string') {
      return asset.href
    }
  }
  return assetHref(item, 'image-1280')
}

export const normalizeFotoshiItem = (item: FotoshiStacItem): NormalizedPhoto | null => {
  if (typeof item.id !== 'string' || item.id.length === 0) {
    return null
  }
  const coordinates = item.geometry?.type === 'Point' ? item.geometry.coordinates : null
  if (!Array.isArray(coordinates)) {
    return null
  }
  const lng = finiteOrNull(coordinates[0])
  const lat = finiteOrNull(coordinates[1])
  if (lng == null || lat == null) {
    return null
  }

  const properties = item.properties ?? {}
  const licenseUrl = item.links?.find((link) => link.rel === 'license')?.href
  const fieldOfViewDeg = finiteOrNull(properties['pers:interior_orientation']?.field_of_view)
  // Fotoshi names the creator; the username is the fallback, an organisation for imports.
  const creatorName =
    properties.creator_name || properties.username || properties.source_organization || undefined

  return {
    providerId: 'fotoshi',
    photoId: item.id,
    sequenceId: null,
    capturedAt: parseFotoshiCapturedAt(item),
    // Phone photos of places; Fotoshi has no panoramas in its API.
    isPano: false,
    // Fotoshi gives no heading when it does not know it (e.g. imported photos).
    heading: finiteOrNull(properties['view:azimuth']),
    lngLat: [lng, lat],
    creatorName,
    thumbUrl: assetHref(item, 'thumbnail') ?? assetHref(item, 'image-640'),
    fullUrl: visualAssetHref(item),
    details: {
      license: properties.image_license ?? undefined,
      licenseUrl,
      fieldOfViewDeg: fieldOfViewDeg ?? undefined,
    },
  }
}

/** After a 429: no requests before this time (ms), so the daily allowance is not burnt on errors. */
let pausedUntil = 0

const retryAfterMs = (response: Response): number => {
  const seconds = Number.parseInt(response.headers.get('Retry-After') ?? '', 10)
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60_000
}

export class FotoshiRateLimitError extends Error {
  constructor(readonly retryAt: number) {
    super('Fotoshi allowance used up; try again later')
  }
}

const fetchFotoshiTilePhotos = async (
  tile: TileCoord,
  signal: AbortSignal,
): Promise<NormalizedPhoto[]> => {
  const { apiBase, apiKey, pageSize } = getFotoshiConfig()
  if (Date.now() < pausedUntil) {
    throw new FotoshiRateLimitError(pausedUntil)
  }
  const params = new URLSearchParams({
    collections: 'fotoshi-photos',
    bbox: tileBbox(tile).join(','),
    limit: String(pageSize),
  })
  const response = await fetch(`${apiBase}/search?${params}`, {
    signal,
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
  })
  if (response.status === 429) {
    pausedUntil = Date.now() + retryAfterMs(response)
    throw new FotoshiRateLimitError(pausedUntil)
  }
  if (!response.ok) {
    // Thrown, so the tile is not cached as empty and the next view tries again.
    throw new Error(`Fotoshi answered ${response.status}`)
  }
  const data = (await response.json()) as FotoshiStacResponse
  const [west, south, east, north] = tileBbox(tile)
  const photos: NormalizedPhoto[] = []
  for (const item of data.features ?? []) {
    const photo = normalizeFotoshiItem(item)
    if (!photo) continue
    // A photo on a tile edge matches both tiles; keep it in one.
    const [lng, lat] = photo.lngLat
    if (lng < west || lng >= east || lat <= south || lat > north) continue
    photos.push(photo)
  }
  return photos
}

const fetchFotoshiTile = (tile: TileCoord, signal: AbortSignal) =>
  fetchTileCached(
    getTileCacheKey('fotoshi', tile),
    (innerSignal) => fetchFotoshiTilePhotos(tile, innerSignal),
    signal,
  )

/** More tiles than this in view: nothing is requested, so one wide view does not use the day up. */
const MAX_TILES = 12

const fetchPhotos = async (bbox: Bbox, _zoom: number, signal: AbortSignal) => {
  const tiles = tilesForBbox(bbox, TILE_ZOOM, { skipNullIsland: true })
  if (tiles.length > MAX_TILES) {
    return []
  }
  const photos: NormalizedPhoto[] = []
  // One after the other: stays below Fotoshi's 30 requests a minute and stops at the first 429.
  for (const tile of tiles) {
    if (signal.aborted) break
    try {
      photos.push(...(await fetchFotoshiTile(tile, signal)))
    } catch (error) {
      if (error instanceof FotoshiRateLimitError) break
      // A failed tile is skipped; it is not cached, so the next view retries it.
    }
  }
  return photos
}

export const fotoshiAdapter: ProviderAdapter = {
  id: 'fotoshi',
  fetchPhotos,
}
