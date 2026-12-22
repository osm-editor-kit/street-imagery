---
"@osm-editor-kit/street-imagery-react": minor
---

For apps that keep one open photo in their URL: `StreetImageryPhotoViewer` (entry `viewer`) shows it in the floating viewer with date, creator, licence and a link to the provider, and `useShownStreetImageryPhoto` gives its data for the map layers. `LocationPickOverlay` is the hint and pointer ring while a place is picked on the map. `useStreetImageryCapturedAt` gives the capture times for `PhotoDateRangeFilter`. Their look can be replaced with class name props. New entry `@osm-editor-kit/street-imagery-react/logos` with `StreetImageryLogo`: Mapillary, Panoramax, Google Street View, Apple Look Around and infra3D. New texts `messages.viewer.openIn` and `messages.locationPick`.
