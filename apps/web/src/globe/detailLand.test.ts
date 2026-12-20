import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { decodeLand, LandSource, type TileLand } from './land';
import { decodeDetail, DetailLand } from './detailLand';
import { loadShore, shoreSections, shoreWindow } from './frontShore';

const read = (path: string) => readFileSync(resolve(__dirname, '../../public/data', path));
const json = (p: string) => JSON.parse(read(p + '.json').toString('utf8'));
const empty = { land: [], lakes: [] };
const mask = { level: 0, deg: 180, cols: 2, rows: 1, kinds: '22', scale: 1, sublevel: 1 };
const onLand = (value: TileLand, x: number, y: number) =>
  shoreSections(180, () => value)([x, y], [x, y])?.length === 1;

it('restores islets missing from the simplified shoreline on multiple continents', async () => {
  const source = new LandSource(
    decodeLand(json('land/low')),
    json('land/cells'),
    async (name) => json('land/' + name),
    new DetailLand(json('land-detail/cells'), async (name) =>
      gunzipSync(read('land-detail/' + name + '.bin')),
    ),
  );
  for (const [x, y] of [
    [14.26185, 67.40229], // Norway
    [-123.63661, 48.8827], // Canada
    [129.62517, 33.69975], // Japan
    [120.04653, -8.38647], // Indonesia
    [15.18864, 44.08508], // Croatia
    [151.31803, -33.55708], // Australia
    [-78.11037, 25.16147], // Bahamas
  ] as const) {
    expect(onLand(await source.forTile(x, y, 6), x, y)).toBe(false);
    for (const level of [8, 12, 16])
      expect(onLand(await source.forTile(x, y, level), x, y), String(x)).toBe(true);
  }
  const shore = await loadShore(source, shoreWindow('14.2,67.3,14.4,67.5', true)!);
  const spans = shore([14.24, 67.40229], [14.28, 67.40229])!;
  expect(spans.some(([s, e]) => s < 0.54625 && e > 0.54625)).toBe(true);
  expect(spans.some(([s, e]) => s === 0 && e === 1)).toBe(false);
  expect(shore([50, 50], [50.01, 50])).toBeUndefined();
});

it('uses the fine index even in former open sea and shares one request across neighbouring tiles', async () => {
  // SW sea, SE land, NW land, NE sea, repeated in the other hemisphere.
  const fetch = vi.fn(async () => Uint8Array.of(87, 76, 68, 49, 0, 1, 1, 0));
  const source = new LandSource(
    empty,
    { ...mask, kinds: '00' },
    async () => ({ scale: 1, land: [] }),
    new DetailLand(mask, fetch),
  );
  const tiles = await Promise.all([
    source.forTile(-180, -90, 1),
    source.forTile(-90, -90, 1),
    source.forTile(-180, 0, 1),
    source.forTile(-90, 0, 1),
  ]);
  expect(tiles).toEqual(['sea', 'land', 'land', 'sea']);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(source.forTile(-90, -90, 16)).toBe('land');
  const cut = await loadShore(source, shoreWindow('179.98,-1,-179.98,1', true)!);
  expect(cut([179.98, 0.01], [-179.98, 0.01])).toEqual([[expect.closeTo(0.5, 10), 1]]);
});

it('keeps lake islands and splits at the exact coast, even with both endpoints at sea', () => {
  const rectangle = (x: number, u: number) => ({
    flat: [x, 0, u, 0, u, 1, x, 1],
    bbox: [x, 0, u, 1] as [number, number, number, number],
  });
  const sections = shoreSections(180, () => ({
    land: [rectangle(0.005, 0.045)],
    lakes: [rectangle(0.01, 0.04), rectangle(0.02, 0.03)],
  }));
  const found = sections([0, 0.5], [0.05, 0.5])!;
  expect(found.map((pair) => pair.map((t) => +t.toFixed(5)))).toEqual([
    [0.1, 0.2],
    [0.4, 0.6],
    [0.8, 0.9],
  ]);
});

it('falls back on a broken group, retries and retains the separate lake mask on full land', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Uint8Array())
    .mockResolvedValue(Uint8Array.of(87, 76, 68, 49, 1, 1, 1, 1));
  const source = new LandSource(
    empty,
    mask,
    async () => ({ scale: 1, land: [], lakes: [[2, 2, 2, 0, 0, 2, -2, 0]] }),
    new DetailLand(mask, fetch),
  );
  expect(await source.forTile(0, 0, 1)).toHaveProperty('land', []);
  const land = await source.forTile(0, 0, 1);
  expect(onLand(land, 3, 3)).toBe(false);
  expect(onLand(land, 5, 3)).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(() => decodeDetail(Uint8Array.of(87, 76, 68, 49, 2, 3, 2), 1, 1)).toThrow();
});
