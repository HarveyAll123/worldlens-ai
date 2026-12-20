import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { insideRings, type Frontline, type LonLat } from '@worldlens/shared';
import {
  controlAt,
  FRONT_THEATRES,
  frontView,
  reconstructedFrontlines,
} from '@worldlens/shared/fronts-data';
import { activeOn, parseOhmIndex, type OhmWays } from './ohm';
import { territoryScene, warZone, type WarZone } from './territory';
import { decodeLand } from './land';
import { shoreSections } from './frontShore';
import { visibleFronts } from './visibleFronts';

const sample = reconstructedFrontlines(Date.parse('1939-09-27'))[0]!;
const path = (line: LonLat[]): Frontline => ({
  ...sample,
  id: 'front-advance',
  geometry: { type: 'LineString', coordinates: line },
});
const zone: WarZone = {
  id: 'advance',
  colorA: '#123',
  colorB: '#456',
  politiesA: /^$/,
  politiesB: /^Country$/,
  a: [],
  b: [],
  bbox: [0, 0, 5, 5],
};
const box = (w: number, e: number): LonLat[] => [
  [w, 0],
  [e, 0],
  [e, 5],
  [w, 5],
  [w, 0],
];
const scene = (zones: WarZone[], neutral = false) =>
  territoryScene({
    active: [
      { name: 'Country', tier: 2, ways: [0] },
      ...(neutral ? [{ name: 'Enclave', tier: 2 as const, ways: [1] }] : []),
    ],
    coarse: [box(0, 5).flat(), box(2.12, 2.14).flat()],
    zones,
    land: null,
    baseKey: 'test',
    zonesKey: 'test',
  });

describe('visible fronts', () => {
  it('removes an isolated projection outside all painted countries and keeps connected shore ends', () => {
    const map = scene([{ ...zone, a: [box(0, 5)] }]);
    expect(
      visibleFronts(
        [
          path([
            [8, 2],
            [9, 2],
          ]),
        ],
        map,
      ),
    ).toEqual([]);
    const coast = path([
      [4, 2],
      [5, 2],
      [5.02, 2],
    ]);
    expect(visibleFronts([coast], map)[0]?.geometry.coordinates).toEqual([
      coast.geometry.coordinates,
    ]);
  });
  it('cuts at both sides of a neutral enclave narrower than the stroke samples', () => {
    const line = path([
      [1, 2],
      [3, 2],
    ]);
    const [result] = visibleFronts([line], scene([zone], true));
    expect(result?.geometry.coordinates).toEqual([
      [
        [1, 2],
        [2.12, 2],
      ],
      [
        [2.14, 2],
        [3, 2],
      ],
    ]);
    expect(line.geometry.coordinates).toEqual([
      [1, 2],
      [3, 2],
    ]);
  });
  it('keeps a hidden advance from crossing a later, overlapping control area', () => {
    const other = { ...zone, id: 'other', a: [box(2, 4)] };
    const line = path([
      [1, 1],
      [3, 1],
      [5, 1],
    ]);
    const [result] = visibleFronts([line], scene([zone, other]));
    expect(result?.geometry.coordinates).toEqual([
      [
        [1, 1],
        [2, 1],
      ],
      [
        [4, 1],
        [5, 1],
      ],
    ]);
    expect(
      visibleFronts(
        [
          path([
            [2.5, 1],
            [3, 1],
          ]),
        ],
        scene([zone, other]),
      ),
    ).toEqual([]);
    expect(visibleFronts([line], scene([other, zone]))[0]?.geometry.coordinates).toEqual([
      line.geometry.coordinates,
    ]);
  });
  it('keeps closed pockets joined across their first vertex and preserves maritime perimeters', () => {
    const pocket = path([
      [1, 1],
      [3, 1],
      [3, 2],
      [1, 2],
      [1, 1],
    ]);
    expect(visibleFronts([pocket], scene([zone], true))[0]?.geometry.coordinates).toHaveLength(2);
    expect(visibleFronts([pocket], scene([{ ...zone, maritime: true }], true))[0]).toBe(pocket);
  });
  it('retains the complete contour up to a neutral strip on both sides', () => {
    const line = path([
      [0.5, 1],
      [1, 1],
      [2, 2],
      [3, 1],
      [4, 1],
    ]);
    const [whole] = visibleFronts([line], scene([zone]));
    expect(whole?.geometry.coordinates).toEqual([line.geometry.coordinates]);
    const [cut] = visibleFronts([line], scene([zone], true));
    expect(cut?.geometry.coordinates).toEqual([
      [
        [0.5, 1],
        [1, 1],
        [2, 2],
        [2.12, 1.88],
      ],
      [
        [2.14, expect.closeTo(1.86, 12)],
        [3, 1],
        [4, 1],
      ],
    ]);
  });
  it('cuts at a boundary across the date line without drawing a segment across the world', () => {
    const s = scene([zone]);
    s.polities.push({
      ...s.polities[0]!,
      name: 'Other',
      rings: [box(-180, -179).flat()],
      bbox: [-180, 0, -179, 5],
    });
    const [v] = visibleFronts(
      [
        path([
          [179.8, 1],
          [-179.7, 1],
        ]),
      ],
      s,
    );
    expect(v?.geometry.coordinates).toEqual([
      [
        [179.8, 1],
        [180, 1],
      ],
    ]);
  });
});

const read = (name: string) =>
  JSON.parse(readFileSync(resolve(__dirname, '../../public/data/ohm', name + '.json'), 'utf8'));
const index = parseOhmIndex(read('polities'));
const coarse = read('ways-coarse') as OhmWays;
function mapped(ms: number) {
  const day = new Date(ms).toISOString().slice(0, 10);
  return territoryScene({
    active: activeOn(index.polities, day),
    carried: activeOn(index.carried, day),
    coarse: coarse.ways,
    classes: coarse.classes,
    zones: controlAt(ms)
      .map((c) => warZone(c.theatre, c))
      .filter((z): z is WarZone => !!z),
    land: null,
    baseKey: day,
    zonesKey: day,
  });
}
it('follows the contact past Gjøvik all the way to the Swedish border on 20 April 1940', () => {
  const ms = Date.parse('1940-04-20T00:00Z');
  const s = mapped(ms);
  const f = visibleFronts(reconstructedFrontlines(ms, undefined, {}), s).find(
    (x) => x.id === 'front-ww2-norway',
  );
  if (f?.geometry.type !== 'MultiLineString') throw Error('Missing Norwegian front');
  const south = f.geometry.coordinates.find((l) =>
    l.some(([x, y]) => x > 10 && x < 11 && y > 60.9 && y < 61.1),
  )!;
  const [x, y] = [south[0]!, south.at(-1)!].sort((a, b) => b[0] - a[0])[0]!;
  const side = (lon: number) => s.polities.findLast((p) => insideRings(p.rings, lon, y))?.name;
  expect(side(x - 0.00001)).toBe('Norway');
  expect(side(x + 0.00001)).toBe('Sweden');
  expect(Math.min(...south.map((p) => p[0]))).toBeLessThan(5);
});
it('draws each 6 May front continuously across the fjords up to neutral Sweden', () => {
  const ms = Date.parse('1940-05-06T00:00Z');
  const overview = decodeLand(read('../land/low'));
  const shore = shoreSections(180, () => overview);
  const scene = mapped(ms);
  const f = visibleFronts(reconstructedFrontlines(ms, undefined, { shore }), scene).find(
    (x) => x.id === 'front-ww2-norway',
  );
  if (f?.geometry.type !== 'MultiLineString') throw Error('Missing contact');
  const lines = f.geometry.coordinates;
  expect(lines).toHaveLength(2);
  const ends = lines
    .map((l) => [l[0]!, l.at(-1)!].sort((a, b) => a[0] - b[0]))
    .sort((a, b) => a[0]![1] - b[0]![1]);
  const near = (lon: number, lat: number) => [expect.closeTo(lon, 2), expect.closeTo(lat, 2)];
  expect(ends[0]![0]![0]).toBeLessThan(11.2);
  expect(ends[0]![1]).toEqual(near(14.121, 64.419));
  expect(ends[1]).toEqual([near(18.119, 68.328), near(18.229, 68.553)]);
});

it('preserves visible colour changes even when no core line survived hull clipping', () => {
  const ms = Date.parse('1944-11-11T12:00Z');
  const f = visibleFronts(reconstructedFrontlines(ms, undefined, {}), mapped(ms)).find(
    (x) => x.id === 'front-ww2-norway',
  );
  if (f?.geometry.type !== 'MultiLineString') throw Error('Missing coastal contact');
  expect(
    f.geometry.coordinates.flat().some(([x, y]) => Math.hypot(x - 26.882, y - 70.151) < 0.04),
  ).toBe(true);
});

it('keeps the 27 September lines inside prewar Poland and honours the northern occupation', () => {
  const ms = Date.parse('1939-09-27T12:00Z'),
    s = mapped(ms);
  const top = (x: number, y: number) => s.polities.findLast((p) => insideRings(p.rings, x, y));
  const fronts = visibleFronts(reconstructedFrontlines(ms, undefined, {}), s).filter((f) =>
    f.id.endsWith('poland'),
  );
  expect(fronts).toHaveLength(2);
  const soviet = s.zones.find((z) => z.id === 'ww2-soviet-invasion-of-poland')!;
  const occupied = (x: number, y: number) =>
    soviet.paintA.includes(top(x, y)!) &&
    soviet.a.some((poly) => insideRings([[...poly.flat(), ...poly[0]!]], x, y));
  expect(occupied(26.75, 55.75)).toBe(false); // Latvian side
  expect(occupied(26.32, 55.52)).toBe(true); // Dūkštas
  expect(occupied(27.03, 55.64)).toBe(true); // Brasław
  expect(occupied(22.93, 54.1)).toBe(true); // Suwałki
  for (const f of fronts) {
    if (f.geometry.type !== 'MultiLineString') throw Error('Missing parts');
    for (const part of f.geometry.coordinates)
      for (let i = 1; i < part.length; i++) {
        const x = (part[i - 1]![0] + part[i]![0]) / 2,
          y = (part[i - 1]![1] + part[i]![1]) / 2;
        expect(top(x, y)?.name).toBe('Poland');
        if (f.id === 'front-ww2-invasion-of-poland') expect(occupied(x, y)).toBe(false);
      }
  }
});
it('retains visible contact at the selected date of every campaign', () => {
  for (const t of FRONT_THEATRES) {
    const { ms } = frontView(t.id)!;
    const f = visibleFronts(reconstructedFrontlines(ms, t.conflictId, {}), mapped(ms)).find(
      (f) => f.id === 'front-' + t.id,
    );
    expect(f?.geometry.coordinates.length, t.id).toBeGreaterThan(0);
  }
});

it.each([
  ['first-carlist-war-north', '1836-10-23', -1.422, 43.145],
  ['ww1-western-front', '1914-08-30', 7.431, 47.495],
  ['yom-kippur-1973-golan', '1973-10-07', 35.907, 32.725],
  ['afghanistan-2021', '2021-07-09', 61.745, 31.337],
  ['syria-2024', '2024-12-06', 36.391, 32.386],
] as const)('reaches the mapped boundary in %s', (id, day, x, y) => {
  const ms = Date.parse(day + 'T12:00Z');
  const f = visibleFronts(reconstructedFrontlines(ms, undefined, {}), mapped(ms)).find(
    (f) => f.id === 'front-' + id,
  );
  if (f?.geometry.type !== 'MultiLineString') throw Error('No line for ' + id);
  const ends = f.geometry.coordinates.flatMap((l) => [l[0]!, l.at(-1)!]);
  expect(ends.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.001)).toBe(true);
});
