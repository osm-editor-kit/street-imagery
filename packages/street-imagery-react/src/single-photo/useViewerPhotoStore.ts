import type { NormalizedPhoto } from '@osm-editor-kit/street-imagery'
import { create } from 'zustand'

type ViewerPhotos = {
  /** The last photo the viewer loaded: it may be outside of what the map has loaded. */
  viewerPhoto: NormalizedPhoto | null
  /** The photo before it. */
  previousPhoto: NormalizedPhoto | null
}

type ViewerPhotoStore = ViewerPhotos & {
  actions: { setViewerPhoto: (photo: NormalizedPhoto | null) => void }
}

/** `null` forgets both. The viewer can report one photo twice; that is no step. */
export const nextViewerPhotos = (
  { viewerPhoto, previousPhoto }: ViewerPhotos,
  next: NormalizedPhoto | null,
): ViewerPhotos => {
  if (!next) {
    return { viewerPhoto: null, previousPhoto: null }
  }
  const isSame = viewerPhoto?.providerId === next.providerId && viewerPhoto.photoId === next.photoId
  return { viewerPhoto: next, previousPhoto: isSame ? previousPhoto : viewerPhoto }
}

const useViewerPhotoStore = create<ViewerPhotoStore>()((set) => ({
  viewerPhoto: null,
  previousPhoto: null,
  actions: { setViewerPhoto: (photo) => set((state) => nextViewerPhotos(state, photo)) },
}))

export const useViewerPhoto = () => useViewerPhotoStore((state) => state.viewerPhoto)

export const usePreviousViewerPhoto = () => useViewerPhotoStore((state) => state.previousPhoto)

export const useViewerPhotoActions = () => useViewerPhotoStore((state) => state.actions)
