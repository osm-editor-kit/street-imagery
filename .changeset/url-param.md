---
"@osm-editor-kit/street-imagery": minor
---

New entry `@osm-editor-kit/street-imagery/url-param`: a zod schema for the state of the photo layers in one URL param (providers, style, dates, photo type, open photo), with `compactStreetImageryParam` and `defaultStreetImageryDate`. An invalid part of the param only drops itself. `zod` is a new optional peer dependency, needed only for this entry, from version 3.25. `providerExternalLink` takes a `date` option: the link to Mapillary then opens with that date filter.
