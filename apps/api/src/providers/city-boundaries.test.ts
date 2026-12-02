import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CityLookupSchema, haversineKm, type CityLookup } from '@worldlens/shared';
import {
  boundaryLines,
  chooseCity,
  CityBoundaryProvider,
  isSettlement,
  limitsHold,
  MAX_BOUNDARY_POINTS,
  norm,
  settlementKind,
  toCity,
  withoutFarLimits,
  type CityQuery,
  type NominatimResult,
} from './city-boundaries';
import { ProviderHealth } from './health';

// Answers of nominatim.openstreetmap.org (1–2 December 2026), trimmed: see the README beside
// them. © OpenStreetMap contributors, ODbL.
const fixtureText = (city: string) =>
  readFileSync(path.join(import.meta.dirname, '__fixtures__', 'nominatim', `${city}.json`), 'utf8');
const fixture = (city: string) => JSON.parse(fixtureText(city)) as NominatimResult[];
const id = (r: NominatimResult | null | undefined) => (r ? `${r.osm_type}/${r.osm_id}` : null);
const choose = (city: string, want: CityQuery, qualifier = '') =>
  chooseCity(fixture(city), want, qualifier);
const cityOf = (file: string, want: CityQuery) => toCity(choose(file, want)!, want);

const LYON_COUNTY_IOWA = { lat: 43.37, lon: -96.21 };
const PARIS_TEXAS = { lat: 33.66, lon: -95.56 };
const SPRINGFIELD_MISSOURI = { lat: 37.21, lon: -93.29 };
const JAKARTA = { lat: -6.17, lon: 106.83 };

/** A closed ring of `n` points round a centre, `r` degrees out. */
function circle(lon: number, lat: number, r: number, n: number): number[][] {
  const ring = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    return [lon + r * Math.cos(a), lat + r * Math.sin(a)];
  });
  return [...ring, ring[0]!];
}
const closed = (ring: number[][]) =>
  ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1];
/** west, south, east, north of some lines. */
function box(lines: number[][][]): [number, number, number, number] {
  const lons = lines.flatMap((r) => r.map((p) => p[0]!));
  const lats = lines.flatMap((r) => r.map((p) => p[1]!));
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}
const spanKm = (lines: number[][][]) => {
  const [w, s, e, n] = box(lines);
  return [Math.round(haversineKm(s, w, s, e)), Math.round(haversineKm(s, w, n, w))];
};

/** A search result made up for a case no saved answer shows. */
function result(o: Partial<NominatimResult> & { name: string }): NominatimResult {
  return { osm_type: 'relation', osm_id: 1, lat: '0', lon: '0', ...o };
}
const square = (lon: number, lat: number, half: number) => ({
  lat: String(lat),
  lon: String(lon),
  boundingbox: [lat - half, lat + half, lon - half, lon + half].map(String),
  geojson: {
    type: 'Polygon',
    coordinates: [
      [
        [lon - half, lat - half],
        [lon + half, lat - half],
        [lon + half, lat + half],
        [lon - half, lat + half],
        [lon - half, lat - half],
      ],
    ],
  },
});

describe('names as they are compared', () => {
  it('ignores case, accents and the short forms of maps', () => {
    expect(norm('São Paulo')).toBe('sao paulo');
    expect(norm('Ft.  Worth')).toBe('fort worth');
    expect(norm('St. Petersburg')).toBe(norm('Saint Petersburg'));
    expect(norm('Mt. Hagen')).toBe('mount hagen');
    // Letters that are no letter with an accent are written as they are read.
    expect(norm('Tromsø')).toBe('tromso');
    expect(norm('Łódź')).toBe('lodz');
    expect(norm('Tromsø')).not.toBe(norm('Troms'));
  });

  it('a name in another script is compared in that script, whole', () => {
    expect(norm('Москва')).toBe('москва');
    expect(norm('東京都')).toBe('東京都');
    // Not by what Latin letters and digits happen to be in it.
    expect(norm('Арзамас-16')).not.toBe(norm('Томск-16'));
    expect(norm('  ')).toBe('');
  });
});

describe('which search result is the city', () => {
  it('a settlement is one by how it is mapped or tagged, by its linked place — or, more weakly, by its rank', () => {
    const [lyon, lyonCountyIowa] = fixture('lyon');
    expect(settlementKind(lyon!)).toBe('city');
    expect(isSettlement(lyonCountyIowa!)).toBe(false);
    // Tokyo Metropolis is a "province" there — linked to the city of Tokyo.
    expect(settlementKind(fixture('tokyo')[0]!)).toBe('city');
    // The city of Timbuktu is a point; Timbuktu Region is a state.
    const [timbuktu, region] = fixture('timbuktu');
    expect(isSettlement(timbuktu!)).toBe(true);
    expect(isSettlement(region!)).toBe(false);
    // Paris comes first as a "suburb" (the commune inside the department of the same name).
    expect(fixture('paris').map(isSettlement)).toEqual([false, true, true]);
    // Rio de Janeiro is tagged a municipality itself; Hong Kong's first result is a region.
    expect(settlementKind(fixture('rio-de-janeiro')[0]!)).toBe('municipality');
    expect(fixture('hong-kong').map(isSettlement)).toEqual([false, true, false]);
  });

  it('takes the city, not the counties, regions and districts that share its name', () => {
    const lyon = choose('lyon', { name: 'Lyon' })!;
    expect(id(lyon.place)).toBe('relation/120965');
    expect(lyon.area).toBe(lyon.place);
    expect(lyon.kind).toBe('city');
    // Where Lyon County, Iowa is, there is no city of Lyon: nothing, not the county.
    expect(choose('lyon', { name: 'Lyon', at: LYON_COUNTY_IOWA })).toBeNull();
    // The most important "Paris" is the commune labelled a suburb; the city is at the same spot.
    expect(id(choose('paris', { name: 'Paris' })!.place)).toBe('relation/71525');
    expect(id(choose('paris', { name: 'Paris', at: PARIS_TEXAS })!.place)).toBe('relation/115357');
    expect(id(choose('tokyo', { name: 'Tokyo' })!.area)).toBe('relation/1543125');
    // A region or a country first, the city of that name inside it second.
    expect(id(choose('hong-kong', { name: 'Hong Kong' })!.place)).toBe('relation/20044132');
    expect(id(choose('singapore', { name: 'Singapore' })!.place)).toBe('relation/17140517');
    expect(id(choose('new-york', { name: 'New York' })!.place)).toBe('relation/175905');
    expect(id(choose('rio-de-janeiro', { name: 'Rio de Janeiro' })!.place)).toBe(
      'relation/2697338',
    );
  });

  it('by name alone, a name that first of all means something else is no city elsewhere', () => {
    const borough = result({
      name: 'Manhattan',
      addresstype: 'suburb',
      ...square(-73.97, 40.78, 0.1),
    });
    const kansas = result({
      name: 'Manhattan',
      osm_id: 2,
      addresstype: 'city',
      extratags: { linked_place: 'city' },
      ...square(-96.57, 39.18, 0.05),
    });
    // "Manhattan" is the borough of New York: not the city in Kansas.
    expect(chooseCity([borough, kansas], { name: 'Manhattan' })).toBeNull();
    // Said which: "Manhattan, Kansas".
    const said = { ...kansas, display_name: 'Manhattan, Riley County, Kansas, United States' };
    const elsewhere = { ...borough, display_name: 'Manhattan, New York, United States' };
    expect(id(chooseCity([elsewhere, said], { name: 'Manhattan' }, 'Kansas')?.place)).toBe(
      'relation/2',
    );
    // A state before its namesake town: "Georgia" is not a town in Vermont.
    const state = result({ name: 'Georgia', addresstype: 'state', ...square(-83, 32.5, 2) });
    const town = result({
      name: 'Georgia',
      osm_id: 3,
      addresstype: 'town',
      extratags: { linked_place: 'town' },
      ...square(-73.1, 44.7, 0.05),
    });
    expect(chooseCity([state, town], { name: 'Georgia' })).toBeNull();
    expect(id(chooseCity([town, state], { name: 'Georgia' })?.place)).toBe('relation/3');
  });

  it('what follows the comma must be said of the result too', () => {
    const springfield = fixture('springfield');
    expect(id(chooseCity(springfield, { name: 'Springfield' })!.place)).toBe('relation/126326');
    expect(id(chooseCity(springfield, { name: 'Springfield' }, 'Missouri')!.place)).toBe(
      'relation/141244',
    );
    // A state by its letters, a country by its name, several parts at once.
    expect(id(chooseCity(springfield, { name: 'Springfield' }, 'MA')!.place)).toBe(
      'relation/1181618',
    );
    expect(
      id(chooseCity(springfield, { name: 'Springfield' }, 'Missouri, United States')!.place),
    ).toBe('relation/141244');
    expect(chooseCity(springfield, { name: 'Springfield' }, 'Atlantis')).toBeNull();
  });

  it('a city mapped as a point only has no limits: nothing is borrowed from its region', () => {
    const timbuktu = choose('timbuktu', { name: 'Timbuktu' })!;
    expect(id(timbuktu.place)).toBe('node/89381749');
    expect(timbuktu.area).toBeNull();
    expect(toCity(timbuktu, { name: 'Timbuktu' })).toEqual({
      name: 'Timbuktu',
      kind: 'city',
      lat: 16.7719091,
      lon: -3.0087272,
      region: 'Timbuktu',
      country: 'Mali',
      countryCode: 'ml',
      osm: 'node/89381749',
      wikidata: 'Q9427',
      boundary: null,
    });
    // The region listed first changes nothing: the city is the point inside it.
    const [node, region] = fixture('timbuktu');
    const swapped = chooseCity([region!, node!], { name: 'Timbuktu' })!;
    expect(id(swapped.place)).toBe('node/89381749');
    expect(swapped.area).toBeNull();
  });

  it('a point city takes the area that is the same Wikidata item, at the same place', () => {
    const [node, region] = fixture('timbuktu');
    const same = { ...region!, extratags: { ...region!.extratags, wikidata: 'Q9427' } };
    expect(id(chooseCity([node!, same], { name: 'Timbuktu' })!.area)).toBe('relation/2096902');
    // The same item somewhere else is not this city's area.
    const elsewhere = { ...same, ...square(10.5, 40.5, 0.5) };
    expect(chooseCity([node!, elsewhere], { name: 'Timbuktu' })!.area).toBeNull();
  });

  it('…or the municipality named for it whose outline holds the point', () => {
    // Stockholm is a point; "Stockholm Municipality" is another Wikidata item, round it.
    const stockholm = choose('stockholm', { name: 'Stockholm' })!;
    expect(id(stockholm.place)).toBe('node/25929985');
    expect(id(stockholm.area)).toBe('relation/398021');
    const city = toCity(stockholm, { name: 'Stockholm' });
    expect(city).toMatchObject({ name: 'Stockholm', osm: 'node/25929985', countryCode: 'se' });
    expect(city.boundary).toMatchObject({ osm: 'relation/398021' });
    // The village of Stockholm, Wisconsin is named for it too — and does not hold it.
    const [node, , village] = fixture('stockholm');
    expect(chooseCity([node!, village!], { name: 'Stockholm' })!.area).toBeNull();
  });

  it('several cities of one name: the most important, or the one at the known place', () => {
    const springfield = fixture('springfield');
    expect(
      id(chooseCity(springfield, { name: 'Springfield', at: SPRINGFIELD_MISSOURI })!.place),
    ).toBe('relation/141244');
    // A known place where none of them is: no city.
    expect(
      chooseCity(springfield, { name: 'Springfield', at: { lat: 51.5, lon: -0.1 } }),
    ).toBeNull();
  });

  it('of two namesakes side by side, the one whose own outline holds the place', () => {
    const west = result({ name: 'Twin', addresstype: 'city', ...square(9.9, 50, 0.1) });
    const east = result({ name: 'Twin', osm_id: 2, addresstype: 'city', ...square(10.1, 50, 0.1) });
    const at = { lat: 50, lon: 10.02 };
    // 2 km inside the eastern one — and inside the western one's box, with its margin.
    expect(id(chooseCity([west, east], { name: 'Twin', at })!.place)).toBe('relation/2');
    expect(id(chooseCity([east, west], { name: 'Twin', at })!.place)).toBe('relation/2');
  });

  it('a boundary that only ranks as a settlement gives way to one tagged as the city', () => {
    const commune = fixture('lyon')[0]!;
    const arrondissement = result({
      name: 'Lyon',
      osm_id: 9,
      addresstype: 'municipality',
      ...square(4.83, 45.76, 0.5),
    });
    for (const results of [
      [arrondissement, commune],
      [commune, arrondissement],
    ]) {
      expect(id(chooseCity(results, { name: 'Lyon' })!.place)).toBe('relation/120965');
      expect(id(chooseCity(results, { name: 'Lyon', at: { lat: 45.76, lon: 4.83 } })!.place)).toBe(
        'relation/120965',
      );
    }
    // Nothing stronger there: the unit that ranks as a municipality is the city's area.
    expect(id(chooseCity([arrondissement], { name: 'Lyon' })!.place)).toBe('relation/9');
  });

  it('matches any current name, in any language — a former name only at the known place', () => {
    // "Special Capital Region of Jakarta" there; "Jakarta" is the place it is linked to.
    expect(id(choose('jakarta', { name: 'Jakarta' })!.place)).toBe('relation/6362934');
    expect(id(choose('jakarta', { name: 'DKI Jakarta' })!.place)).toBe('relation/6362934');
    expect(choose('jakarta', { name: 'Batavia' })).toBeNull();
    expect(id(choose('jakarta', { name: 'Batavia', at: JAKARTA })!.place)).toBe('relation/6362934');
    expect(choose('paris', { name: 'Lutèce' })).toBeNull();
    // A name in another script is compared in that script.
    expect(id(choose('tokyo', { name: '東京都' })!.place)).toBe('relation/1543125');
    expect(choose('tokyo', { name: '京都' })).toBeNull();
    expect(choose('tokyo', { name: '  ' })).toBeNull();
    // Names of the linked place count ("_place_name"), and short forms are written out.
    const fort = result({
      name: 'City of Fort Worth',
      addresstype: 'city',
      namedetails: { name: 'City of Fort Worth', _place_name: 'Fort Worth' },
      extratags: { linked_place: 'city' },
      ...square(-97.33, 32.75, 0.2),
    });
    expect(chooseCity([fort], { name: 'Ft. Worth' })).not.toBeNull();
    expect(chooseCity([fort], { name: 'Fort Worth' })).not.toBeNull();
    const tromso = result({ name: 'Tromsø', addresstype: 'city', ...square(18.95, 69.65, 0.1) });
    expect(chooseCity([tromso], { name: 'Tromso' })).not.toBeNull();
    expect(chooseCity([tromso], { name: 'Troms' })).toBeNull();
  });

  it('a name that is only part of the result’s name counts at the known place alone', () => {
    const [jakarta] = fixture('jakarta');
    const plain = {
      ...jakarta!,
      namedetails: { name: 'Daerah Khusus Ibukota Jakarta', 'name:en': jakarta!.name! },
    };
    expect(chooseCity([plain], { name: 'Jakarta' })).toBeNull();
    expect(id(chooseCity([plain], { name: 'Jakarta', at: JAKARTA })!.place)).toBe(
      'relation/6362934',
    );
    // Whole words only: "Jak" is nobody's name.
    expect(chooseCity([plain], { name: 'Jak', at: JAKARTA })).toBeNull();
  });

  it('a country no bigger than a city is the city: its limits are the city’s', () => {
    const monaco = result({
      name: 'Monaco',
      addresstype: 'country',
      ...square(7.42, 43.735, 0.015),
    });
    const at = { lat: 43.74, lon: 7.42 };
    expect(id(chooseCity([monaco], { name: 'Monaco', at })?.area)).toBe('relation/1');
    expect(id(chooseCity([monaco], { name: 'Monaco' })?.area)).toBe('relation/1');
    // A country of a country's size is no city.
    const mexico = result({ name: 'Mexico', addresstype: 'country', ...square(-102, 23, 9) });
    expect(chooseCity([mexico], { name: 'Mexico', at: { lat: 19.4, lon: -99.1 } })).toBeNull();
    expect(chooseCity([mexico], { name: 'Mexico' })).toBeNull();
  });

  it('calls the city by the name it was asked for, as OpenStreetMap writes it', () => {
    const name = (file: string, asked: string) => cityOf(file, { name: asked }).name;
    expect(name('jakarta', 'jakarta')).toBe('Jakarta');
    expect(name('jakarta', 'dki jakarta')).toBe('DKI Jakarta');
    expect(name('tokyo', 'TOKYO')).toBe('Tokyo');
    expect(name('timbuktu', 'tombouctou')).toBe('Tombouctou');
    expect(name('timbuktu', 'timbuktu')).toBe('Timbuktu');
    // …and says where it is.
    expect(cityOf('springfield', { name: 'Springfield' })).toMatchObject({
      region: 'Illinois',
      country: 'United States',
      countryCode: 'us',
    });
  });
});

describe('a city’s limits from its area', () => {
  it('keeps the city and what lies by it, not territory an ocean away', () => {
    const tokyo = fixture('tokyo')[0]!;
    // Seven parts here (nineteen in full): the mainland, islands, and a ring round sea
    // territory that begins near the city and runs a thousand kilometres south.
    const lines = boundaryLines(tokyo.geojson, { lat: 35.6768601, lon: 139.7638947 })!;
    expect(lines).toHaveLength(1);
    const [west, south, east, north] = box(lines);
    expect(south).toBeGreaterThan(35);
    expect(north).toBeLessThan(36);
    expect(west).toBeGreaterThan(138.5);
    expect(east).toBeLessThan(140.5);
    expect(lines.every(closed)).toBe(true);
    // San Francisco without the Farallon Islands, 45 km out.
    const sf = fixture('san-francisco')[0]!;
    expect(spanKm(boundaryLines(sf.geojson, { lat: 37.779, lon: -122.419 })!)[0]).toBeLessThan(40);
  });

  it('outer limits only, and no specks: enclaves and slivers are not a city’s border', () => {
    const springfield = fixture('springfield')[0]!;
    // Four parts — three of them a few metres across — and enclaves in the first.
    expect((springfield.geojson!.coordinates as number[][][][]).length).toBe(4);
    const lines = boundaryLines(springfield.geojson, { lat: 39.7990175, lon: -89.6439575 })!;
    expect(lines).toHaveLength(1);
    // A borough across the water stays: Rio de Janeiro's islands in the bay.
    const rio = fixture('rio-de-janeiro')[0]!;
    const parts = boundaryLines(rio.geojson, { lat: -22.9110137, lon: -43.2093727 })!;
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every(closed)).toBe(true);
  });

  it('the part the city’s own point is in leads; without one, the nearest', () => {
    const near = circle(10, 50, 0.1, 40);
    const far = circle(30, 50, 0.1, 40);
    const geojson = { type: 'MultiPolygon', coordinates: [[far], [near]] };
    expect(box(boundaryLines(geojson, { lat: 50, lon: 10 })!)[2]).toBeLessThan(11);
    expect(box(boundaryLines(geojson, { lat: 50, lon: 30 })!)[0]).toBeGreaterThan(29);
    // A point in neither (the sea between them): the nearer part.
    expect(box(boundaryLines(geojson, { lat: 50, lon: 12 })!)[2]).toBeLessThan(11);
    // A point just outside a large part, beside a speck: the large part, not the speck.
    const large = circle(0.3, 0.3, 0.3, 60);
    const speck = circle(0.611, 0.611, 0.001, 8);
    const beside = { type: 'MultiPolygon', coordinates: [[speck], [large]] };
    const [lonSpan] = spanKm(boundaryLines(beside, { lat: 0.605, lon: 0.605 })!);
    expect(lonSpan).toBeGreaterThan(50);
  });

  it('limits far out at sea are left out: the land limits stay, the coast is the imagery’s', () => {
    // OpenStreetMap draws Jakarta round the Thousand Islands, 130 km into the Java Sea.
    const jakarta = fixture('jakarta')[0]!;
    const whole = (jakarta.geojson!.coordinates as number[][][])[0]!;
    expect(spanKm([whole])).toEqual([73, 153]);
    const lines = boundaryLines(jakarta.geojson, JAKARTA)!;
    const [across, down] = spanKm(lines);
    expect(across).toBeLessThan(40);
    expect(down).toBeLessThan(50);
    // One open line: from the coast in the west, round the city by land, to the coast in the east.
    expect(lines).toHaveLength(1);
    expect(closed(lines[0]!)).toBe(false);
    expect(lines[0]!.length).toBeGreaterThan(whole.length * 0.9);
    // Nothing of it is left more than a few kilometres off the coast (at 6.09° S there).
    const north = Math.max(...lines[0]!.map((p) => p[1]!));
    expect(north).toBeLessThan(-6);
    // Denpasar's runs out to the strait as well.
    const denpasar = fixture('denpasar')[0]!;
    const trimmed = boundaryLines(denpasar.geojson, { lat: -8.65, lon: 115.22 })!;
    expect(spanKm(trimmed)[1]).toBeLessThan(30);
    expect(closed(trimmed[0]!)).toBe(false);
  });

  it('…but limits that are merely straight, or merely far, are the city’s own', () => {
    // Calgary: surveyors' lines of ten kilometres and more. Los Angeles: the harbour, 35 km
    // down a corridor. Hong Kong and Singapore: limits in the water, all round, not far out.
    for (const [file, at] of [
      ['calgary', { lat: 51.0456, lon: -114.0575 }],
      ['los-angeles', { lat: 34.0537, lon: -118.2428 }],
      ['hong-kong', { lat: 22.2793, lon: 114.1628 }],
      ['singapore', { lat: 1.2899, lon: 103.8519 }],
    ] as const) {
      const area = choose(file, { name: fixture(file)[0]!.name! })!.area!;
      const ring = (
        area.geojson!.type === 'Polygon'
          ? (area.geojson!.coordinates as number[][][])
          : (area.geojson!.coordinates as number[][][][])[0]!
      )[0]!;
      expect(withoutFarLimits(ring as [number, number][], at), file).toEqual([ring]);
    }
    // A ring too coarse to tell its usual step from a long one stays whole.
    const coarse = circle(0, 0, 1, 6) as [number, number][];
    expect(withoutFarLimits(coarse, { lat: 0, lon: 0 })).toEqual([coarse]);
  });

  it('thins a heavy outline to a few thousand points, still closed and still the same shape', () => {
    // A coast of 20,000 points: a circle 0.2° out, in and out by up to 0.004° at every point.
    const jagged = circle(4.83, 45.76, 0.2, 20_000).map(([lon, lat], i) => {
      const k = 1 + 0.02 * Math.sin(i * 12.9898);
      return [4.83 + (lon! - 4.83) * k, 45.76 + (lat! - 45.76) * k];
    });
    jagged[jagged.length - 1] = jagged[0]!;
    const light = { type: 'Polygon', coordinates: [circle(4.83, 45.76, 0.2, 2_000)] };
    // Light enough already: every point stays.
    expect(boundaryLines(light, { lat: 45.76, lon: 4.83 })![0]).toHaveLength(2_001);
    const lines = boundaryLines(
      { type: 'Polygon', coordinates: [jagged] },
      { lat: 45.76, lon: 4.83 },
    )!;
    const points = lines.reduce((n, r) => n + r.length, 0);
    expect(points).toBeLessThanOrEqual(MAX_BOUNDARY_POINTS);
    expect(points).toBeGreaterThan(100);
    expect(lines.every(closed)).toBe(true);
    const [west, south, east, north] = box(lines);
    expect(east - west).toBeCloseTo(0.4, 1);
    expect(north - south).toBeCloseTo(0.4, 1);
  });

  it('nothing drawable: no limits', () => {
    const at = { lat: 0, lon: 0 };
    expect(boundaryLines(undefined, at)).toBeNull();
    expect(boundaryLines({ type: 'Point', coordinates: [1, 2] }, at)).toBeNull();
    expect(
      boundaryLines(
        {
          type: 'Polygon',
          coordinates: [
            [
              [1, 2],
              [3, 4],
            ],
          ],
        },
        at,
      ),
    ).toBeNull();
    expect(boundaryLines({ type: 'Polygon', coordinates: 'x' }, at)).toBeNull();
    // A ring that is one spot once rounded.
    const spot = { type: 'Polygon', coordinates: [circle(1, 1, 0.000001, 8)] };
    expect(boundaryLines(spot, { lat: 1, lon: 1 })).toBeNull();
  });

  it('every saved answer gives what the browser accepts', () => {
    for (const [file, name] of [
      ['lyon', 'Lyon'],
      ['jakarta', 'Jakarta'],
      ['tokyo', 'Tokyo'],
      ['stockholm', 'Stockholm'],
      ['rio-de-janeiro', 'Rio de Janeiro'],
      ['timbuktu', 'Timbuktu'],
    ]) {
      const answer: CityLookup = { status: 'found', city: cityOf(file!, { name: name! }) };
      expect(CityLookupSchema.safeParse(answer).success, file).toBe(true);
    }
  });
});

const NOW = Date.UTC(2026, 11, 1);
type Answer = string | number | Error | (() => Response | Promise<Response>);

function harness(answers: Record<string, Answer>, o: { enabled?: boolean; gap?: number } = {}) {
  let t = NOW;
  const calls: Array<{ url: URL; headers: Record<string, string> }> = [];
  const fetchImpl = vi.fn(async (input: string | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const answer = answers[url.searchParams.get('q') ?? ''] ?? '[]';
    if (answer instanceof Error) throw answer;
    if (typeof answer === 'function') return answer();
    if (typeof answer === 'number') return new Response('busy', { status: answer });
    return new Response(answer, { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const health = new ProviderHealth(() => t);
  const provider = new CityBoundaryProvider({
    enabled: o.enabled ?? true,
    baseUrl: 'https://nominatim.example.org/',
    userAgent: 'WorldLens-test/1.0',
    fetchImpl,
    now: () => t,
    health,
    minGapMs: o.gap ?? 0,
  });
  return { provider, calls, fetchImpl, health, advance: (ms: number) => (t += ms) };
}

describe('CityBoundaryProvider', () => {
  afterEach(() => vi.useRealTimers());

  it('asks Nominatim for the city with its polygon, and says who is asking', async () => {
    const h = harness({ Lyon: fixtureText('lyon') });
    const found = await h.provider.find({ name: ' Lyon ' });
    expect(found).toMatchObject({
      status: 'found',
      city: {
        name: 'Lyon',
        kind: 'city',
        region: 'Auvergne-Rhône-Alpes',
        country: 'France',
        countryCode: 'fr',
        osm: 'relation/120965',
        wikidata: 'Q456',
        boundary: { osm: 'relation/120965' },
      },
    });
    const city = found.status === 'found' ? found.city : null;
    expect(city!.boundary!.lines).toHaveLength(1);
    expect(box(city!.boundary!.lines)).toEqual([4.7718, 45.7074, 4.8984, 45.8083]);
    const { url, headers } = h.calls[0]!;
    expect(url.origin + url.pathname).toBe('https://nominatim.example.org/search');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      q: 'Lyon',
      format: 'jsonv2',
      layer: 'address',
      limit: '10',
      polygon_geojson: '1',
      extratags: '1',
      namedetails: '1',
      addressdetails: '1',
      'accept-language': 'en',
    });
    expect(url.searchParams.has('viewbox')).toBe(false);
    expect(headers['User-Agent']).toBe('WorldLens-test/1.0');
    expect(h.health.get('openstreetmap').state).toBe('ok');
  });

  it('a known place narrows the search to round it; "City, Region" names the city by its first part', async () => {
    const h = harness({
      Springfield: fixtureText('springfield'),
      'Springfield, Missouri': fixtureText('springfield'),
    });
    const at = await h.provider.find({
      name: 'Springfield',
      at: SPRINGFIELD_MISSOURI,
      countryCode: 'US',
    });
    expect(at).toMatchObject({ status: 'found', city: { osm: 'relation/141244' } });
    const params = h.calls[0]!.url.searchParams;
    expect(params.get('countrycodes')).toBe('us');
    expect(params.get('viewbox')).toBe('-95.29,39.21,-91.29,35.21');
    expect(params.get('bounded')).toBe('1');
    expect(params.get('limit')).toBe('6');
    // The whole of it is searched for; "Springfield" is what the result must be called, and
    // "Missouri" what must be said of it — whichever Springfield the server lists first.
    const named = await h.provider.find({ name: 'Springfield,  Missouri' });
    expect(h.calls[1]!.url.searchParams.get('q')).toBe('Springfield, Missouri');
    expect(named).toMatchObject({
      status: 'found',
      city: { name: 'Springfield', region: 'Missouri', osm: 'relation/141244' },
    });
    // With and without the comma are two questions.
    expect(await h.provider.find({ name: 'Springfield Missouri' })).toEqual({ status: 'none' });
    expect(await h.provider.find({ name: 'Springfield, Missouri' })).toBe(named);
  });

  it('keeps every answer: a city, and that there is none', async () => {
    const h = harness({ Lyon: fixtureText('lyon') });
    const first = await h.provider.find({ name: 'Lyon' });
    expect(await h.provider.find({ name: 'lyon' })).toBe(first);
    expect(await h.provider.find({ name: 'Atlantis' })).toEqual({ status: 'none' });
    expect(await h.provider.find({ name: 'Atlantis' })).toEqual({ status: 'none' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    // Found by name: asked again by name and place (the browser, for the marked city), it is
    // the same answer without another request.
    const city = first.status === 'found' ? first.city : null;
    const again = await h.provider.find({ name: 'Lyon', at: { lat: city!.lat, lon: city!.lon } });
    expect(again).toBe(first);
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    // "None" is asked again after a day; a city after a week.
    h.advance(25 * 3_600_000);
    await h.provider.find({ name: 'Atlantis' });
    await h.provider.find({ name: 'Lyon' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(3);
    h.advance(7 * 24 * 3_600_000);
    await h.provider.find({ name: 'Lyon' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(4);
  });

  it('the answer for a place is the answer for that place: a near miss does not poison it', async () => {
    const h = harness({ Lyon: fixtureText('lyon') });
    // 15 km north of Lyon there is no city of Lyon.
    expect(await h.provider.find({ name: 'Lyon', at: { lat: 45.9, lon: 4.83 } })).toEqual({
      status: 'none',
    });
    // Lyon at Lyon is found all the same — its own question, its own answer.
    const found = await h.provider.find({ name: 'Lyon', at: { lat: 45.772, lon: 4.828 } });
    expect(found).toMatchObject({ status: 'found', city: { osm: 'relation/120965' } });
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    // Names in another script do not share an answer.
    const other = harness({ Москва: '[]', 東京: '[]' });
    await other.provider.find({ name: 'Москва' });
    await other.provider.find({ name: '東京' });
    expect(other.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('asks once for the same city wanted twice at the same moment', async () => {
    const h = harness({ Lyon: fixtureText('lyon') });
    const [a, b] = await Promise.all([
      h.provider.find({ name: 'Lyon' }),
      h.provider.find({ name: 'LYON' }),
    ]);
    expect(a).toBe(b);
    expect(h.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('a failure is "unavailable" (a pin), tried again after a few minutes — never a guess', async () => {
    const h = harness({ Lyon: new Error('socket hang up'), Tokyo: '{"error":"x"}' });
    expect(await h.provider.find({ name: 'Lyon' })).toEqual({ status: 'unavailable' });
    expect(await h.provider.find({ name: 'Tokyo' })).toEqual({ status: 'unavailable' });
    expect(h.health.get('openstreetmap')).toMatchObject({ state: 'down' });
    await h.provider.find({ name: 'Lyon' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    h.advance(6 * 60_000);
    await h.provider.find({ name: 'Lyon' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(3);
    // An id as a string (older and compatible servers) is an id.
    const stringId = fixtureText('lyon').replace('"osm_id": 120965', '"osm_id": "120965"');
    const compatible = harness({ Lyon: stringId });
    expect(await compatible.provider.find({ name: 'Lyon' })).toMatchObject({
      status: 'found',
      city: { osm: 'relation/120965' },
    });
  });

  it('a city once known stays known while the server cannot be asked', async () => {
    const answers: Record<string, Answer> = { Lyon: fixtureText('lyon') };
    const h = harness(answers);
    const found = await h.provider.find({ name: 'Lyon' });
    h.advance(8 * 24 * 3_600_000);
    answers.Lyon = new Error('down');
    // A week on, a refresh fails: the limits of a week ago are still Lyon's.
    expect(await h.provider.find({ name: 'Lyon' })).toBe(found);
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    // Not asked again for a few minutes; then it is.
    expect(await h.provider.find({ name: 'Lyon' })).toBe(found);
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    h.advance(6 * 60_000);
    answers.Lyon = fixtureText('lyon');
    expect(await h.provider.find({ name: 'Lyon' })).toMatchObject({ status: 'found' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(3);
    // Kept a month at most.
    h.advance(31 * 24 * 3_600_000);
    answers.Lyon = new Error('down');
    expect(await h.provider.find({ name: 'Lyon' })).toEqual({ status: 'unavailable' });
  });

  it('when the server refuses, everything pauses — longer each time, as long as it asks', async () => {
    const answers: Record<string, Answer> = { Lyon: 429, Paris: fixtureText('paris') };
    const h = harness(answers);
    expect(await h.provider.find({ name: 'Lyon' })).toEqual({ status: 'unavailable' });
    // Another city is not even asked for: the server said stop.
    expect(await h.provider.find({ name: 'Paris' })).toEqual({ status: 'unavailable' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(1);
    // A minute later it is — and what was not asked was not remembered as a failure.
    h.advance(61_000);
    expect(await h.provider.find({ name: 'Paris' })).toMatchObject({ status: 'found' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(2);
    // Retry-After is honoured; a block (403) pauses for an hour.
    answers.Rome = () =>
      new Response('slow down', { status: 503, headers: { 'retry-after': '600' } });
    await h.provider.find({ name: 'Rome' });
    h.advance(9 * 60_000);
    expect(await h.provider.find({ name: 'Madrid' })).toEqual({ status: 'unavailable' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(3);
    h.advance(2 * 60_000);
    // Refused again, and this time blocked: hours, not minutes — twice the hour of a first block.
    answers.Oslo = 403;
    await h.provider.find({ name: 'Oslo' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(4);
    h.advance(119 * 60_000);
    await h.provider.find({ name: 'Madrid' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(4);
    h.advance(2 * 60_000);
    await h.provider.find({ name: 'Madrid' });
    expect(h.fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('switched off, or asked for nothing: no request at all', async () => {
    const off = harness({ Lyon: fixtureText('lyon') }, { enabled: false });
    expect(await off.provider.find({ name: 'Lyon' })).toEqual({ status: 'unavailable' });
    const on = harness({});
    expect(await on.provider.find({ name: '  ' })).toEqual({ status: 'unavailable' });
    expect(await on.provider.find({ name: ', France' })).toEqual({ status: 'unavailable' });
    expect(await on.provider.find({ name: '!!!' })).toEqual({ status: 'unavailable' });
    expect(off.fetchImpl).not.toHaveBeenCalled();
    expect(on.fetchImpl).not.toHaveBeenCalled();
  });

  it('sends requests a second apart, and turns a flood away without remembering it', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const started: number[] = [];
    const fetchImpl = vi.fn(async () => {
      started.push(Date.now() - NOW);
      return new Response('[]', { status: 200 });
    });
    const provider = new CityBoundaryProvider({
      enabled: true,
      baseUrl: 'https://nominatim.example.org',
      userAgent: 'WorldLens-test/1.0',
      fetchImpl,
    });
    const names = Array.from({ length: 12 }, (_, i) => `City ${i}`);
    const answers = Promise.all(names.map((name) => provider.find({ name })));
    await vi.advanceTimersByTimeAsync(20_000);
    const statuses = (await answers).map((a) => a.status);
    // Those whose turn comes within eight seconds wait for it; the rest are told at once.
    expect(statuses.filter((s) => s === 'none')).toHaveLength(8);
    expect(statuses.filter((s) => s === 'unavailable')).toHaveLength(4);
    expect(started).toHaveLength(8);
    for (let i = 1; i < started.length; i++)
      expect(started[i]! - started[i - 1]!).toBeGreaterThanOrEqual(1100);
    // …and are not remembered as failures: asked again, they are looked up.
    const again = provider.find({ name: 'City 11' });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await again).toEqual({ status: 'none' });
    expect(fetchImpl).toHaveBeenCalledTimes(9);
  });

  it('a lookup that hangs does not hold up the next one', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    // The first request is never answered (until it is given up on).
    const fetchImpl = vi.fn((input: string | Request, init?: RequestInit) => {
      const q = new URL(String(input)).searchParams.get('q');
      if (q !== 'Stuck') return Promise.resolve(new Response(fixtureText('lyon'), { status: 200 }));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    });
    const provider = new CityBoundaryProvider({
      enabled: true,
      baseUrl: 'https://nominatim.example.org',
      userAgent: 'WorldLens-test/1.0',
      fetchImpl,
    });
    const stuck = provider.find({ name: 'Stuck' });
    const lyon = provider.find({ name: 'Lyon' });
    await vi.advanceTimersByTimeAsync(1_500);
    // The second city went out in its own turn, a second later, and was answered.
    expect(await lyon).toMatchObject({ status: 'found' });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await stuck).toEqual({ status: 'unavailable' });
  });

  it('spends a budget: a burst, then a few a minute — however many are asked for', async () => {
    const h = harness({});
    const ask = async (from: number, n: number) => {
      const out: string[] = [];
      for (let i = from; i < from + n; i++)
        out.push((await h.provider.find({ name: `Town ${i}` })).status);
      return out;
    };
    // Twenty at once, the twenty-first not.
    expect((await ask(0, 21)).filter((s) => s === 'none')).toHaveLength(20);
    expect(h.fetchImpl).toHaveBeenCalledTimes(20);
    // A minute later: four more.
    h.advance(60_000);
    expect((await ask(100, 10)).filter((s) => s === 'none')).toHaveLength(4);
    expect(h.fetchImpl).toHaveBeenCalledTimes(24);
  });

  it('an answer too large to be a city’s is not read into memory as one', async () => {
    const huge = () =>
      new Response('[]', { status: 200, headers: { 'content-length': String(50_000_000) } });
    const h = harness({ Lyon: huge });
    expect(await h.provider.find({ name: 'Lyon' })).toEqual({ status: 'unavailable' });
  });
});

describe('after the review', () => {
  afterEach(() => vi.useRealTimers());

  it('requests waiting their turn are not sent once the server has refused; one refusal counts once', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const sent: string[] = [];
    const fetchImpl = vi.fn(async (input: string | Request) => {
      sent.push(new URL(String(input)).searchParams.get('q') ?? '');
      return new Response('slow down', { status: 429 });
    });
    const provider = new CityBoundaryProvider({
      enabled: true,
      baseUrl: 'https://nominatim.example.org',
      userAgent: 'WorldLens-test/1.0',
      fetchImpl,
    });
    // Five cities of one answer, a second apart; the first is refused.
    const answers = Promise.all(
      ['A', 'B', 'C', 'D', 'E'].map((name) => provider.find({ name: `City ${name}` })),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await answers).map((a) => a.status)).toEqual(Array(5).fill('unavailable'));
    expect(sent).toEqual(['City A']);
    // The pause is a minute (one refusal), not sixteen: a minute later the server is asked.
    await vi.advanceTimersByTimeAsync(55_000);
    const later = provider.find({ name: 'City F' });
    await vi.advanceTimersByTimeAsync(2_000);
    await later;
    expect(sent).toEqual(['City A', 'City F']);
  });

  it('a city found by name is the answer for its place as the browser asks for it', async () => {
    // Nominatim's point, a hair under a .005 boundary: 45.764996.
    const lyon = fixtureText('lyon').replace('"lat": "45.7578137"', '"lat": "45.764996"');
    const h = harness({ Lyon: lyon });
    const found = await h.provider.find({ name: 'Lyon' });
    expect(found).toMatchObject({ status: 'found', city: { lat: 45.764996 } });
    // The browser sends four decimals (45.7650): the same answer, no second request.
    const again = await h.provider.find({ name: 'Lyon', at: { lat: 45.765, lon: 4.832 } });
    expect(again).toBe(found);
    expect(h.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('a name with an ʻokina is a Latin name: "Nuku\'alofa" is Nukuʻalofa', () => {
    const tonga = result({
      name: 'Nukuʻalofa',
      addresstype: 'city',
      ...square(-175.2, -21.14, 0.05),
    });
    expect(chooseCity([tonga], { name: "Nuku'alofa" })).not.toBeNull();
    expect(
      chooseCity([tonga], { name: 'Nuku alofa', at: { lat: -21.14, lon: -175.2 } }),
    ).not.toBeNull();
    expect(norm('Līhuʻe')).toBe(norm("Lihu'e"));
  });

  it('a city cut at sea in two places still holds its own middle', () => {
    // A square outline, its limits far out at sea left out on two opposite sides: two open
    // pieces, in the outline's order.
    const pieces = [
      [
        [10, 6],
        [10, 10],
        [0, 10],
        [0, 6],
      ],
      [
        [0, 4],
        [0, 0],
        [10, 0],
        [10, 4],
      ],
    ] as [number, number][][];
    expect(limitsHold(pieces, 5, 5)).toBe(true);
    expect(limitsHold(pieces, 5, 15)).toBe(false);
    // Closed rings are each a part of their own.
    expect(limitsHold([circle(0, 0, 1, 12) as [number, number][]], 0, 0)).toBe(true);
    expect(limitsHold([circle(0, 0, 1, 12) as [number, number][]], 0, 3)).toBe(false);
  });
});
