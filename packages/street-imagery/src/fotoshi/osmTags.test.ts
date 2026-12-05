import { describe, expect, it } from 'bun:test'
import {
  fotoshiPhotoIdsOfTags,
  fotoshiPlaceIdsOfTags,
  hasFotoshiPhotoTag,
  withFotoshiPhotoIds,
} from './osmTags'

describe('fotoshiPhotoIdsOfTags', () => {
  it('reads `fotoshi` and the older keys, each id once', () => {
    expect(
      fotoshiPhotoIdsOfTags({
        amenity: 'cafe',
        fotoshi: 'a; b',
        'fotoshi:photo': 'b',
        'image:fotoshi': 'c;',
      }),
    ).toEqual(['a', 'b', 'c'])
  })

  it('returns nothing without Fotoshi keys', () => {
    expect(fotoshiPhotoIdsOfTags({ mapillary: '123' })).toEqual([])
  })
})

describe('fotoshiPlaceIdsOfTags', () => {
  it('reads `ref:fotoshi`', () => {
    expect(fotoshiPlaceIdsOfTags({ 'ref:fotoshi': 'Z5Xx6AWC;Q1' })).toEqual(['Z5Xx6AWC', 'Q1'])
  })
})

describe('hasFotoshiPhotoTag', () => {
  it('counts an empty value as there', () => {
    expect(hasFotoshiPhotoTag({ 'image:fotoshi': '' })).toBe(true)
    expect(hasFotoshiPhotoTag({ 'ref:fotoshi': 'x' })).toBe(false)
  })
})

describe('withFotoshiPhotoIds', () => {
  it('adds `fotoshi` with the ids', () => {
    expect(withFotoshiPhotoIds({ amenity: 'cafe' }, ['a', ' b ', 'a', ''])).toEqual({
      amenity: 'cafe',
      fotoshi: 'a;b',
    })
  })

  it('leaves an existing photo key as it is and returns the same object', () => {
    const tags = { amenity: 'cafe', 'fotoshi:photo': 'old' }
    expect(withFotoshiPhotoIds(tags, ['new'])).toBe(tags)
  })

  it('returns the same object without ids', () => {
    const tags = { amenity: 'cafe' }
    expect(withFotoshiPhotoIds(tags, [])).toBe(tags)
  })
})
