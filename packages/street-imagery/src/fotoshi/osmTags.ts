import type { OsmTags } from '../mapillary/osmTagKeys'

/**
 * Fotoshi ids in OSM tags, as Fotoshi's own iD prototype and Rapid (bhousel/Rapid#16) write them:
 * `fotoshi=<photo id>` for photos, `ref:fotoshi=<feature id>` for a Fotoshi place (a gallery).
 * Both are a draft on the OSM wiki (Proposal:Key:fotoshi).
 *
 * Reading and computing tags only; the editor writes them to the OSM object, with its own undo.
 */

/** The key new edits write photo ids to. */
export const FOTOSHI_PHOTO_TAG_KEY = 'fotoshi'

/** Older keys of the prototype: still read, never written. */
export const FOTOSHI_LEGACY_PHOTO_TAG_KEYS = ['fotoshi:photo', 'image:fotoshi'] as const

/** The key of a Fotoshi feature id (`fid`). Only Fotoshi's keyed APIs know these ids. */
export const FOTOSHI_PLACE_TAG_KEY = 'ref:fotoshi'

// A plain literal, not a spread of the constants above: bundlers drop it when unused.
const PHOTO_TAG_KEYS = ['fotoshi', 'fotoshi:photo', 'image:fotoshi']

const splitIds = (value: string | undefined): string[] =>
  value
    ? value
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean)
    : []

/** Fotoshi photo ids in `tags`, from `fotoshi` and the older keys, each id once. */
export const fotoshiPhotoIdsOfTags = (tags: OsmTags): string[] => [
  ...new Set(PHOTO_TAG_KEYS.flatMap((key) => splitIds(tags[key]))),
]

/** Fotoshi feature ids in `ref:fotoshi`. */
export const fotoshiPlaceIdsOfTags = (tags: OsmTags): string[] => [
  ...new Set(splitIds(tags[FOTOSHI_PLACE_TAG_KEY])),
]

/** Whether `tags` has a Fotoshi photo key, even an empty one. */
export const hasFotoshiPhotoTag = (tags: OsmTags): boolean =>
  PHOTO_TAG_KEYS.some((key) => tags[key] !== undefined)

/**
 * `tags` with `fotoshi=<id;id…>` added. A Fotoshi photo key that is already there is left as it is,
 * never replaced or extended (as in Rapid): what someone saved is changed by hand only. Returns
 * the same `tags` object when nothing changes, so `result === tags` tells "nothing to do".
 */
export const withFotoshiPhotoIds = (tags: OsmTags, photoIds: readonly string[]): OsmTags => {
  const ids = [...new Set(photoIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0 || hasFotoshiPhotoTag(tags)) {
    return tags
  }
  return { ...tags, [FOTOSHI_PHOTO_TAG_KEY]: ids.join(';') }
}
