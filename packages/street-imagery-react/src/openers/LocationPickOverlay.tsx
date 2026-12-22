import { findLocationOpener, type LocationOpener } from '@osm-editor-kit/street-imagery'
import { useEffect, useState } from 'react'
import { useMap } from 'react-map-gl/maplibre'
import { useStreetImageryI18n } from '../i18n/StreetImageryLocaleProvider'
import { useArmedLocationOpenerId, useLocationPickActions } from './useLocationPickStore'

/** Each `…ClassName` replaces the default look of its part; the parts keep their place. */
export type LocationPickOverlayProps = {
  /** react-map-gl `<Map id=…>` */
  mapId: string
  /** The layer over the map, for its stacking order. Default: `z-10`. */
  className?: string | undefined
  /** Where the hint is, in the box of the map. Default: `inset-x-4 top-4`. */
  hintPositionClassName?: string | undefined
  hintClassName?: string | undefined
  cancelClassName?: string | undefined
  /** The ring around the pointer: border, background, shadow. */
  ringClassName?: string | undefined
  /** Diameter of the ring in px. Default: 72, about three times the crosshair cursor. */
  ringSize?: number | undefined
}

/**
 * While a location opener is armed: a hint over the map with a cancel button, and a ring that
 * follows the pointer, so the place that will open is easy to see. Render it next to `<Map>`, in a
 * positioned box of the same size. `<LocationPickOnMap>` inside the map handles the click.
 */
export const LocationPickOverlay = (props: LocationPickOverlayProps) => {
  const armedOpenerId = useArmedLocationOpenerId()
  const opener = armedOpenerId ? findLocationOpener(armedOpenerId) : undefined
  return opener ? <LocationPickOverlaySession {...props} opener={opener} /> : null
}

const CancelIcon = () => (
  <svg
    aria-hidden="true"
    className="size-4"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeWidth={2}
    viewBox="0 0 24 24"
  >
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

/** Its own component, so that the place of the ring is gone when the next pick starts. */
export const LocationPickOverlaySession = ({
  opener,
  mapId,
  className = 'z-10',
  hintPositionClassName = 'inset-x-4 top-4',
  hintClassName = 'gap-2 rounded-md bg-slate-900 py-1.5 pr-1.5 pl-3 text-sm text-white shadow-lg',
  cancelClassName = 'rounded-sm p-1 hover:bg-white/20',
  ringClassName = 'border-2 border-slate-900 bg-slate-900/10 shadow-[0_0_0_1px_rgba(255,255,255,0.9)]',
  ringSize = 72,
}: LocationPickOverlayProps & { opener: LocationOpener }) => {
  const { [mapId]: map } = useMap()
  const { disarm } = useLocationPickActions()
  const { messages } = useStreetImageryI18n()
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)

  useEffect(
    function followPointerOverMap() {
      if (!map) {
        return
      }
      const onMove = ({ point }: { point: { x: number; y: number } }) =>
        setPointer({ x: point.x, y: point.y })
      const onOut = () => setPointer(null)
      map.on('mousemove', onMove)
      map.on('mouseout', onOut)
      return function stopFollowingPointer() {
        map.off('mousemove', onMove)
        map.off('mouseout', onOut)
      }
    },
    [map],
  )

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {pointer ? (
        <div
          aria-hidden="true"
          className={`absolute rounded-full ${ringClassName}`}
          style={{
            width: ringSize,
            height: ringSize,
            left: pointer.x - ringSize / 2,
            top: pointer.y - ringSize / 2,
          }}
        />
      ) : null}
      <div className={`absolute flex justify-center ${hintPositionClassName}`}>
        <div className={`pointer-events-auto flex items-center ${hintClassName}`}>
          <span role="status">
            {messages.locationPick.hintBefore}
            <strong>{opener.label}</strong>
            {messages.locationPick.hintAfter}
          </span>
          <button
            aria-label={messages.locationPick.cancel}
            className={`flex-none ${cancelClassName}`}
            onClick={disarm}
            title={messages.locationPick.cancel}
            type="button"
          >
            <CancelIcon />
          </button>
        </div>
      </div>
    </div>
  )
}
