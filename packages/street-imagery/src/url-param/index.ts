/**
 * Optional entry: the state of the photo layers as one URL search param. Import it from
 * `@osm-editor-kit/street-imagery/url-param`; it needs `zod` 3.25 or newer.
 */
import { format, subYears } from 'date-fns'
// Zod 4, also in apps whose `zod` is 3.25 or newer.
import { z } from 'zod/v4'
import { isIsoDate, type DateRange, type PhotoTypeFilter } from '../filters/searchFilters'
import type { ProviderId } from '../providers/model'
import type { PhotoView } from '../viewer/externalLinks'

export const STREET_IMAGERY_STYLE_IDS = ['type', 'age'] as const
/** Colour the photos by type (flat, 360°) or by age. */
export type StreetImageryStyleId = (typeof STREET_IMAGERY_STYLE_IDS)[number]
export const DEFAULT_STREET_IMAGERY_STYLE: StreetImageryStyleId = 'type'

/** Photos older than this are hidden until the user picks other dates. */
export const DEFAULT_MAX_AGE_YEARS = 2

const PHOTO_TYPES = ['flat', 'pano'] as const satisfies PhotoTypeFilter[]

const isoDate = z.string().refine(isIsoDate)

/** `Id`: the providers of the host. */
export type StreetImageryParam<Id extends ProviderId = ProviderId> = {
  /** Providers whose photos are on the map. */
  providers: Id[]
  /** Absent: `DEFAULT_STREET_IMAGERY_STYLE`. */
  style?: StreetImageryStyleId | undefined
  /** Absent: the host's default, see `defaultStreetImageryDate`. `{}`: all dates. */
  date?: DateRange | undefined
  /** Only photos of this type. Absent: flat and 360° photos. */
  photoType?: PhotoTypeFilter | undefined
  /** The photo in the viewer. */
  photo?: { provider: Id; id: string; sequence?: string | undefined } | undefined
}

/**
 * Schema of the param for the host's providers. An invalid part only drops itself, so an old or
 * hand-edited link keeps the rest: unknown providers are left out one by one, every other field
 * falls back to absent. A date range with one invalid end is dropped as a whole, because half of
 * it would show other photos than the link meant.
 *
 * Only a value that is no object at all fails; add `.optional().catch(undefined)` for that.
 */
export const createStreetImageryParamSchema = <const Id extends ProviderId>(
  providerIds: readonly [Id, ...Id[]],
): z.ZodType<StreetImageryParam<Id>, Partial<StreetImageryParam<Id>>> => {
  const providerId = z.enum(providerIds)
  // Named types, so that the structure of the schema is not part of the API.
  const schema: z.ZodType<StreetImageryParam<Id>> = z.object({
    providers: z
      .array(providerId.nullable().catch(null))
      .transform((ids) => ids.filter((id) => id !== null))
      .default([])
      .catch([]),
    style: z.enum(STREET_IMAGERY_STYLE_IDS).optional().catch(undefined),
    date: z
      .object({ from: isoDate.optional(), to: isoDate.optional() })
      .optional()
      .catch(undefined),
    photoType: z.enum(PHOTO_TYPES).optional().catch(undefined),
    photo: z
      .object({
        provider: providerId,
        id: z.string().min(1),
        sequence: z.string().optional().catch(undefined),
      })
      .optional()
      .catch(undefined),
  })
  // It reads any object; what a host writes should be a valid param.
  return schema as z.ZodType<StreetImageryParam<Id>, Partial<StreetImageryParam<Id>>>
}

/** Checks a stored `PhotoView`, e.g. one saved as JSON, before it goes to `initialView`. */
export const photoViewSchema: z.ZodType<PhotoView> = z.discriminatedUnion('providerId', [
  z.object({
    providerId: z.literal('mapillary'),
    photoId: z.string().min(1),
    x: z.number(),
    y: z.number(),
    zoom: z.number(),
    heading: z.number().nullable().optional(),
  }),
  z.object({
    providerId: z.literal('panoramax'),
    photoId: z.string().min(1),
    heading: z.number(),
    pitch: z.number(),
    zoom: z.number(),
  }),
])

/** The param when it is not in the URL: no photos on the map. */
export const DEFAULT_STREET_IMAGERY_PARAM: StreetImageryParam<never> = { providers: [] }

/**
 * Keeps defaults out of the URL. `undefined` removes the param: no provider is on and no photo is
 * open.
 */
export const compactStreetImageryParam = <Id extends ProviderId>(
  value: StreetImageryParam<Id>,
): StreetImageryParam<Id> | undefined => {
  if (value.providers.length === 0 && !value.photo) {
    return undefined
  }
  return {
    providers: value.providers,
    style: value.style === DEFAULT_STREET_IMAGERY_STYLE ? undefined : value.style,
    date: value.date,
    photoType: value.photoType,
    photo: value.photo,
  }
}

/**
 * The date range for a param without `date`: the last `maxAgeYears` years. It reads the clock, so
 * call it once per component (`useState(() => defaultStreetImageryDate())`), not in each render.
 */
export const defaultStreetImageryDate = ({
  maxAgeYears = DEFAULT_MAX_AGE_YEARS,
  now = new Date(),
}: { maxAgeYears?: number; now?: Date } = {}): DateRange => ({
  from: format(subYears(now, maxAgeYears), 'yyyy-MM-dd'),
})
