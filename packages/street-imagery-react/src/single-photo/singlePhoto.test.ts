import { describe, expect, test } from 'bun:test'
import type { MapillaryImageDetails, NormalizedPhoto } from '@osm-editor-kit/street-imagery'
import {
  isPhotoOfRef,
  mapillaryImageToPhoto,
  photoLicense,
  photoRefFromSelection,
  photosOfSequence,
} from './singlePhoto'
import { nextViewerPhotos } from './useViewerPhotoStore'

const photo = (photoId: string, change: Partial<NormalizedPhoto> = {}): NormalizedPhoto => ({
  providerId: 'mapillary',
  photoId,
  sequenceId: 'a',
  capturedAt: 0,
  isPano: false,
  heading: null,
  lngLat: [13, 52],
  ...change,
})

test('isPhotoOfRef compares provider and id', () => {
  expect(isPhotoOfRef(photo('1'), { provider: 'mapillary', id: '1' })).toBe(true)
  expect(isPhotoOfRef(photo('1'), { provider: 'panoramax', id: '1' })).toBe(false)
  expect(isPhotoOfRef(photo('1'), { provider: 'mapillary', id: '2' })).toBe(false)
  expect(isPhotoOfRef(null, { provider: 'mapillary', id: '1' })).toBe(false)
  expect(isPhotoOfRef(photo('1'), undefined)).toBe(false)
})

describe('photosOfSequence', () => {
  const photos = [
    photo('1'),
    photo('2'),
    photo('3', { sequenceId: 'b' }),
    photo('4', { providerId: 'panoramax' }),
  ]

  test('the photos of the same provider and sequence', () => {
    expect(photosOfSequence(photo('1'), photos).map(({ photoId }) => photoId)).toEqual(['1', '2'])
  })

  test('the photo alone without a sequence, or when its sequence is not loaded', () => {
    expect(photosOfSequence(photo('9', { sequenceId: null }), photos)).toHaveLength(1)
    expect(photosOfSequence(photo('9', { sequenceId: 'c' }), photos)).toHaveLength(1)
  })
})

describe('mapillaryImageToPhoto', () => {
  const image: MapillaryImageDetails = {
    id: '1',
    capturedAt: 5,
    isPano: true,
    lngLat: [1, 2],
    originalLngLat: [3, 4],
    heading: 90,
    username: null,
    creatorId: null,
    sequenceId: 's',
  }

  test('uses the computed position, else the one of the camera', () => {
    expect(mapillaryImageToPhoto(image)).toMatchObject({ photoId: '1', lngLat: [1, 2] })
    expect(mapillaryImageToPhoto({ ...image, lngLat: null })?.lngLat).toEqual([3, 4])
  })

  test('null for an unknown image or one without a position', () => {
    expect(mapillaryImageToPhoto(undefined)).toBeNull()
    expect(mapillaryImageToPhoto({ ...image, lngLat: null, originalLngLat: null })).toBeNull()
  })
})

test('nextViewerPhotos keeps the photo before until the viewer closes', () => {
  const none = { viewerPhoto: null, previousPhoto: null }
  const first = nextViewerPhotos(none, photo('1'))
  expect(first).toEqual({ viewerPhoto: photo('1'), previousPhoto: null })
  const second = nextViewerPhotos(first, photo('2'))
  expect(second).toEqual({ viewerPhoto: photo('2'), previousPhoto: photo('1') })
  // Reported again, now with more data
  const again = photo('2', { creatorName: 'a' })
  expect(nextViewerPhotos(second, again)).toEqual({
    viewerPhoto: again,
    previousPhoto: photo('1'),
  })
  expect(nextViewerPhotos(second, null)).toEqual(none)
})

test('photoRefFromSelection drops placeholder sequences and providers without a viewer', () => {
  const selection = { provider: 'mapillary', photoId: '1', sequenceId: 's' } as const
  expect(photoRefFromSelection(selection)).toEqual({
    provider: 'mapillary',
    id: '1',
    sequence: 's',
  })
  expect(photoRefFromSelection({ ...selection, sequenceId: 'photo:1' })?.sequence).toBeUndefined()
  expect(photoRefFromSelection({ ...selection, provider: 'kartaview' })).toBeNull()
})

test('photoLicense: per photo, or the one licence of Mapillary', () => {
  expect(photoLicense(null)).toBeNull()
  expect(photoLicense(photo('1'))).toBe('CC BY-SA 4.0')
  expect(photoLicense(photo('1', { providerId: 'panoramax' }))).toBeNull()
  expect(
    photoLicense(photo('1', { providerId: 'panoramax', details: { license: 'etalab-2.0' } })),
  ).toBe('etalab-2.0')
})
