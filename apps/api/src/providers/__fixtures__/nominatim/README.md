# Nominatim answers, for tests

Trimmed answers of `nominatim.openstreetmap.org/search` (`format=jsonv2&polygon_geojson=1&extratags=1&namedetails=1&addressdetails=1`), fetched on 1 and 2 December 2026: only the fields `providers/city-boundaries.ts` reads, with outlines thinned and, for cities of many parts, only the larger parts kept. Used by `city-boundaries.test.ts` and `app.test.ts`; nothing at run time reads them.

Data © OpenStreetMap contributors, available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) — https://www.openstreetmap.org/copyright. These are small extracts of that database and stay under that licence, not the repository's.

| File                                 | What it shows                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `lyon`                               | the city first, then namesake counties                                             |
| `paris`                              | the commune labelled a "suburb" first, the city second, a namesake town third      |
| `springfield`                        | three cities of one name; parts of a few metres; enclaves                          |
| `timbuktu`                           | a city mapped as a point only, and the region of the same name                     |
| `stockholm`                          | a city mapped as a point, and the municipality named for it round it               |
| `tokyo`                              | a "province" linked to the city; islands and sea territory far away                |
| `jakarta`, `denpasar`                | boundaries drawn far out to sea                                                    |
| `calgary`, `los-angeles`             | long straight limits, and a district at the end of a corridor: both the city's own |
| `hong-kong`, `singapore`, `new-york` | a region, a country or a state of the same name beside the city                    |
| `rio-de-janeiro`                     | a municipality by its own tag; islands in the bay                                  |
| `san-francisco`                      | islands 45 km out                                                                  |
