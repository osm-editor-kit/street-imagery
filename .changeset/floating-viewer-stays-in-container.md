---
"@osm-editor-kit/street-imagery-react": minor
---

The floating photo viewer always stays inside its container, so its header can be reached. When the container gets smaller, or the content grows, the box first moves, then shrinks with its photo, and minimizes when even the smallest size has no room; it can still be closed then. It returns to the place and size the user set once there is room again; only those are stored. This is the default for `FloatingPhotoViewer` without `minVisibleShare`, and also holds for a stored place from a larger screen, for `position="fixed"` and for `defaultPosition`. A box with `minVisibleShare` still hangs out of the container as before, and now also returns to its place. A viewer minimized at its `defaultPosition` is still there after a reload. New text `messages.viewer.noRoom`.
