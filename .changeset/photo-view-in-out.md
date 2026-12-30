---
"@osm-editor-kit/street-imagery": minor
"@osm-editor-kit/street-imagery-react": minor
---

Save the view inside a photo and open the photo with it again, for Mapillary and Panoramax. `StreetImageryPhotoViewer` reports the view with `onViewChange` and takes one with `initialView`; `StreetLevelImageryViewer` takes `initialView`, too. A `PhotoView` of Mapillary now has the compass direction as `heading`, like one of Panoramax. `photoViewSchema` (entry `url-param`) checks a stored view.

`StreetImageryPhotoViewer` and `useShownStreetImageryPhoto` also open a Panoramax photo that is not loaded on the map, as they do for Mapillary.

Changing Panoramax photos quickly no longer reports an unhandled `undefined` error on the page.
