import { afterEach, expect, spyOn, test } from 'bun:test'
import { fetchPanoramaxItems } from './fetchPanoramaxItems'

const fetchSpy = spyOn(globalThis, 'fetch')
afterEach(() => fetchSpy.mockReset())

test('asks for the ids and returns the pictures', async () => {
  const item = { id: 'a', geometry: { type: 'Point', coordinates: [13, 52] } }
  fetchSpy.mockResolvedValue(Response.json({ features: [item] }))
  expect(await fetchPanoramaxItems('https://example.org/api', ['a', 'b'])).toEqual([item] as never)
  expect(fetchSpy.mock.calls[0]?.[0]).toBe('https://example.org/api/search?ids=a,b&limit=2')
})

test('gives an empty list for unknown ids and throws on an HTTP error', async () => {
  fetchSpy.mockResolvedValueOnce(Response.json({ features: [] }))
  expect(await fetchPanoramaxItems('https://example.org/api', ['x'])).toEqual([])
  fetchSpy.mockResolvedValueOnce(new Response('', { status: 500 }))
  expect(fetchPanoramaxItems('https://example.org/api', ['x'])).rejects.toThrow('HTTP 500')
})
