---
"@osm-editor-kit/street-imagery": minor
---

New provider Fotoshi: photos of places from Fotoshi's public STAC API, with creator, licence, heading and day of capture, from zoom 17. Register `fotoshiAdapter` from `@osm-editor-kit/street-imagery/providers/fotoshi` (it is in `ALL_PROVIDER_ADAPTERS`). It works without a key; Fotoshi then allows 200 photos a day per network, so the provider is off by default. The new `fotoshi` config option points to another API root, such as your own proxy that adds a developer key. Photo links and the "open in Fotoshi" opener go to fotoshi.com.

For editors that link photos to OSM objects: `fotoshiPhotoIdsOfTags` and `fotoshiPlaceIdsOfTags` read Fotoshi ids from `fotoshi` (and the older `fotoshi:photo`, `image:fotoshi`) and `ref:fotoshi`. `withFotoshiPhotoIds` adds `fotoshi=<photo id>` to an object's tags and never changes a Fotoshi photo key that is already there.
