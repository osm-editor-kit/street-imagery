import {
  getProviderAdapter,
  PROVIDER_IDS,
  sequenceTilesSourceId,
  type PhotoTypeFilter,
  type ProviderId,
} from '@osm-editor-kit/street-imagery'
import { useEffect, useState } from 'react'
import { useMap } from 'react-map-gl/maplibre'
import { capturedAtOfLineTiles } from './lineCapturedAt'
import { useAllProviderPhotos } from './useAllProviderPhotos'
import { useMapViewportBbox } from './useMapViewportBbox'
import { useProviderSequences } from './useProviderData'

/** Capture times of the track lines MapLibre has loaded from the providers' own line tiles. */
const useLineTileCapturedAt = (
  mapId: string,
  providers: ProviderId[],
  photoType: PhotoTypeFilter | undefined,
  enabled: boolean,
): number[] => {
  const { [mapId]: map } = useMap()
  const [capturedAt, setCapturedAt] = useState<number[]>([])
  const providersKey = providers.join(',')

  useEffect(
    function readLineTilesWhenMapIsIdle() {
      if (!map || !enabled) {
        return
      }
      const providerIds = PROVIDER_IDS.filter((id) => providersKey.split(',').includes(id))
      const read = () => {
        setCapturedAt(
          providerIds.flatMap((providerId) => {
            const tiles = getProviderAdapter(providerId)?.sequenceTiles?.()
            const sourceId = sequenceTilesSourceId(providerId)
            if (!tiles || !map.getSource(sourceId)) {
              return []
            }
            const lines = map.querySourceFeatures(sourceId, { sourceLayer: tiles.sourceLayer })
            return capturedAtOfLineTiles(lines, tiles.properties, photoType)
          }),
        )
      }
      map.on('idle', read)
      // The map may be idle already: a repaint makes it report idle once more.
      map.triggerRepaint()
      return function stopReadingLineTiles() {
        map.off('idle', read)
      }
    },
    [map, enabled, providersKey, photoType],
  )

  return enabled ? capturedAt : []
}

export type StreetImageryCapturedAtOptions = {
  /** react-map-gl `<Map id=…>` */
  mapId: string
  /** The zoom the photo layers get, so that both share their requests. */
  zoom: number
  /** Providers whose photos are on the map. */
  providers: ProviderId[]
  /** Count only photos of this type. */
  photoType?: PhotoTypeFilter | undefined
}

/**
 * Capture times for the marks of `PhotoDateRangeFilter`: of the photos in view, or, zoomed out
 * where no photos are loaded, of the track lines (`counts` says which). It uses the data the photo
 * layers load for the same map and zoom; with their `minZoom` option it can load more than they do.
 */
export const useStreetImageryCapturedAt = ({
  mapId,
  zoom,
  providers,
  photoType,
}: StreetImageryCapturedAtOptions): { capturedAt: number[]; counts: 'photos' | 'lines' } => {
  const bbox = useMapViewportBbox(mapId)
  // All photos in view, before the date filter: the slider marks where photos exist.
  const { photos } = useAllProviderPhotos(
    providers,
    bbox,
    zoom,
    photoType ? [photoType] : undefined,
  )
  const noPhotos = photos.length === 0
  const lineTileTimes = useLineTileCapturedAt(mapId, providers, photoType, noPhotos)
  // Panoramax has no line tiles; its lines are loaded as data (same query as the map layers).
  const { data: panoramaxLines = [] } = useProviderSequences(
    'panoramax',
    noPhotos && providers.includes('panoramax') ? bbox : null,
    zoom,
  )

  if (!noPhotos) {
    return {
      capturedAt: photos.flatMap(({ capturedAt }) => (capturedAt == null ? [] : [capturedAt])),
      counts: 'photos',
    }
  }
  const panoramaxTimes = panoramaxLines.flatMap(({ capturedAt, isPano }) =>
    capturedAt == null || (photoType && isPano !== (photoType === 'pano')) ? [] : [capturedAt],
  )
  return { capturedAt: [...lineTileTimes, ...panoramaxTimes], counts: 'lines' }
}
