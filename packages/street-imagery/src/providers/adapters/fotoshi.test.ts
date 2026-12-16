import { describe, expect, it } from 'bun:test'
import { normalizeFotoshiItem, parseFotoshiCapturedAt, type FotoshiStacItem } from './fotoshi'

/** Shortened from `GET https://api.fotoshi.com/v1/stac/search` (Azores, 2026-12-05). */
const azoresItem: FotoshiStacItem = {
  id: 'neS5KCOHAYJNmJhku6HBuSlx',
  geometry: { type: 'Point', coordinates: [-27.2573035, 38.8033128] },
  properties: {
    'pers:interior_orientation': { field_of_view: 49.684778210910366 },
    'view:azimuth': 256.22678,
    start_datetime: '2026-07-26T00:00:00.000Z',
    capture_date: '2026-07-26',
    source_capture_precision: 'day',
    temporal_source: 'capture',
    username: 'strabo',
    creator_name: 'strabo',
    source_organization: null,
    width: 3000,
    height: 4000,
    image_license: 'CC-BY-4.0',
  },
  assets: {
    thumbnail: {
      href: 'https://cdn.fotoshi.com/thumbnails/neS5KCOHAYJNmJhku6HBuSlx.jpeg',
      roles: ['thumbnail'],
    },
    'image-640': {
      href: 'https://cdn.fotoshi.com/images/neS5KCOHAYJNmJhku6HBuSlx-640.jpeg',
      roles: ['overview'],
    },
    'image-1280': {
      href: 'https://cdn.fotoshi.com/images/neS5KCOHAYJNmJhku6HBuSlx-1280.jpeg',
      roles: ['overview', 'visual'],
    },
  },
  links: [{ rel: 'license', href: 'https://creativecommons.org/licenses/by/4.0/' }],
}

describe('normalizeFotoshiItem', () => {
  it('maps a STAC photo item to a normalized photo', () => {
    expect(normalizeFotoshiItem(azoresItem)).toEqual({
      providerId: 'fotoshi',
      photoId: 'neS5KCOHAYJNmJhku6HBuSlx',
      sequenceId: null,
      capturedAt: Date.parse('2026-07-26'),
      isPano: false,
      heading: 256.22678,
      lngLat: [-27.2573035, 38.8033128],
      creatorName: 'strabo',
      thumbUrl: 'https://cdn.fotoshi.com/thumbnails/neS5KCOHAYJNmJhku6HBuSlx.jpeg',
      fullUrl: 'https://cdn.fotoshi.com/images/neS5KCOHAYJNmJhku6HBuSlx-1280.jpeg',
      details: {
        license: 'CC-BY-4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        fieldOfViewDeg: 49.684778210910366,
      },
    })
  })

  it('keeps an unknown heading unknown', () => {
    const item = { ...azoresItem, properties: { ...azoresItem.properties, 'view:azimuth': null } }
    expect(normalizeFotoshiItem(item)?.heading).toBeNull()
  })

  it('credits the source organisation of imported photos without a creator', () => {
    const item = {
      ...azoresItem,
      properties: {
        ...azoresItem.properties,
        creator_name: null,
        username: null,
        source_organization: 'Korea Tourism Organization',
      },
    }
    expect(normalizeFotoshiItem(item)?.creatorName).toBe('Korea Tourism Organization')
  })

  it('returns null without an id or a point', () => {
    expect(normalizeFotoshiItem({ ...azoresItem, id: undefined })).toBeNull()
    expect(normalizeFotoshiItem({ ...azoresItem, geometry: null })).toBeNull()
    expect(
      normalizeFotoshiItem({ ...azoresItem, geometry: { type: 'Point', coordinates: ['x', 1] } }),
    ).toBeNull()
  })
})

describe('parseFotoshiCapturedAt', () => {
  it('uses the start of a month or year for imported photos', () => {
    expect(
      parseFotoshiCapturedAt({
        properties: {
          start_datetime: '2019-05-01T00:00:00.000Z',
          source_capture_precision: 'month',
        },
      }),
    ).toBe(Date.parse('2019-05-01T00:00:00.000Z'))
  })

  it('has no capture date when Fotoshi only knows the upload day', () => {
    expect(
      parseFotoshiCapturedAt({
        properties: { start_datetime: '2026-11-02T00:00:00.000Z', temporal_source: 'upload' },
      }),
    ).toBeNull()
  })
})
