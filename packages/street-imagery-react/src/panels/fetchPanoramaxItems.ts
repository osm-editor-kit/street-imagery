import type { PanoramaxItem } from './panoramaxItem'

/**
 * Panoramax pictures by their ids; ids the server does not know are left out.
 *
 * @param endpoint The Panoramax API, e.g. `https://api.panoramax.xyz/api`.
 */
export const fetchPanoramaxItems = async (
  endpoint: string,
  ids: string[],
  signal?: AbortSignal,
): Promise<PanoramaxItem[]> => {
  const response = await fetch(
    `${endpoint}/search?ids=${ids.map(encodeURIComponent).join(',')}&limit=${ids.length}`,
    signal ? { signal } : {},
  )
  if (!response.ok) {
    throw new Error(`Panoramax search: HTTP ${response.status}`)
  }
  const result = (await response.json()) as { features?: PanoramaxItem[] }
  return result.features ?? []
}
