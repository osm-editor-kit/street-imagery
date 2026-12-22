import type { PhotoTypeFilter, SequenceTiles } from '@osm-editor-kit/street-imagery'

/** Capture times of the track lines in vector tiles, each line once: tile borders cut them. */
export const capturedAtOfLineTiles = (
  features: { properties: Record<string, unknown> | null }[],
  { capturedAt, isPano, sequenceId }: SequenceTiles['properties'],
  photoType?: PhotoTypeFilter,
): number[] => {
  const bySequence = new Map<unknown, number>()
  for (const { properties } of features) {
    const time = properties?.[capturedAt]
    if (typeof time !== 'number') {
      continue
    }
    if (photoType && properties?.[isPano] !== (photoType === 'pano')) {
      continue
    }
    bySequence.set(properties?.[sequenceId], time)
  }
  return [...bySequence.values()]
}
