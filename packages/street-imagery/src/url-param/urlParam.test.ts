import { describe, expect, test } from 'bun:test'
import {
  compactStreetImageryParam,
  createStreetImageryParamSchema,
  DEFAULT_STREET_IMAGERY_PARAM,
  defaultStreetImageryDate,
  photoViewSchema,
  type StreetImageryParam,
} from './index'

const schema = createStreetImageryParamSchema(['mapillary', 'panoramax'])

const full = {
  providers: ['mapillary', 'panoramax'],
  style: 'age',
  date: { from: '2024-01-01', to: '2025-01-01' },
  photoType: 'pano',
  photo: { provider: 'panoramax', id: 'abc', sequence: 'seq' },
} satisfies StreetImageryParam

describe('createStreetImageryParamSchema', () => {
  test('keeps a complete value', () => {
    expect(schema.parse(full)).toEqual(full)
  })

  test('the result has the ids of the host', () => {
    const parsed: StreetImageryParam<'mapillary' | 'panoramax'> = schema.parse(full)
    expect(parsed.providers).toEqual(['mapillary', 'panoramax'])
  })

  test('an empty object has no providers', () => {
    expect(schema.parse({})).toEqual({ providers: [] })
  })

  test.each([
    ['style', 'rainbow'],
    ['date', 'yesterday'],
    ['date', { from: '2024-02-30' }],
    ['date', { from: '2024-01-01', to: 'nope' }],
    ['photoType', 'fisheye'],
    ['photo', { provider: 'kartaview', id: 'abc' }],
    ['photo', { provider: 'mapillary' }],
    ['photo', { provider: 'mapillary', id: '' }],
  ] as const)('an invalid `%s` (%j) only drops itself', (field, value) => {
    const { [field]: _dropped, ...rest } = full
    expect(schema.parse({ ...full, [field]: value })).toEqual(rest)
  })

  test('drops unknown providers and keeps the others', () => {
    expect(schema.parse({ ...full, providers: ['flickr', 'panoramax', 7] })).toEqual({
      ...full,
      providers: ['panoramax'],
    })
  })

  test('providers that are no list: none', () => {
    expect(schema.parse({ ...full, providers: 'mapillary' })).toEqual({ ...full, providers: [] })
  })

  test('an invalid sequence keeps the photo', () => {
    const photo = { provider: 'mapillary', id: '1', sequence: 5 }
    expect(schema.parse({ photo }).photo).toEqual({ provider: 'mapillary', id: '1' })
  })

  test('`date: {}` stays: it means all dates', () => {
    expect(schema.parse({ date: {} }).date).toEqual({})
  })

  test('a value that is no object fails', () => {
    expect(schema.safeParse('mapillary').success).toBe(false)
  })
})

describe('compactStreetImageryParam', () => {
  test('removes the param without providers and photo', () => {
    expect(compactStreetImageryParam({ ...DEFAULT_STREET_IMAGERY_PARAM, style: 'age' })).toBe(
      undefined,
    )
  })

  test('keeps the param for an open photo', () => {
    const { photo } = full
    expect(compactStreetImageryParam({ providers: [], photo })).toEqual({ providers: [], photo })
  })

  test('leaves out the default style, keeps the rest', () => {
    const { style: _style, ...rest } = full
    expect(compactStreetImageryParam({ ...full, style: 'type' })).toEqual(rest)
    expect(compactStreetImageryParam(full)).toEqual(full)
  })
})

test('defaultStreetImageryDate goes back 2 years, or as many as given', () => {
  const now = new Date(2026, 5, 15)
  expect(defaultStreetImageryDate({ now })).toEqual({ from: '2024-06-15' })
  expect(defaultStreetImageryDate({ now, maxAgeYears: 5 })).toEqual({ from: '2021-06-15' })
})

describe('photoViewSchema', () => {
  const mapillary = { providerId: 'mapillary', photoId: '1', x: 0.2, y: 0.5, zoom: 2.5 }
  const panoramax = { providerId: 'panoramax', photoId: 'a', heading: 45, pitch: -5, zoom: 30 }

  test('keeps the views of both providers, through JSON', () => {
    for (const view of [
      mapillary,
      { ...mapillary, heading: 45 },
      { ...mapillary, heading: null },
      panoramax,
    ]) {
      expect(photoViewSchema.parse(JSON.parse(JSON.stringify(view)))).toEqual(view as never)
    }
  })

  test('fails for other providers, missing and invalid numbers', () => {
    for (const view of [
      { ...mapillary, providerId: 'kartaview' },
      { ...mapillary, x: undefined },
      { ...panoramax, zoom: Number.NaN },
      { ...panoramax, photoId: '' },
      null,
    ]) {
      expect(photoViewSchema.safeParse(view).success).toBe(false)
    }
  })
})
