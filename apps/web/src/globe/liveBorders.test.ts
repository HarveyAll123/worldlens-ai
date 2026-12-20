import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { insideRings } from '@worldlens/shared';
import { LandSource } from './land';
import { liveFillScene, prepareLiveFills, type FillIndex } from './liveFills';
import {
  countryNearBorder,
  liveDetail,
  tilesForView,
  type BorderIndex,
  type BorderTile,
} from './liveBorders';

const read = <T>(key: string): T =>
  JSON.parse(
    readFileSync(resolve(__dirname, '../../public/data/live-borders', key + '.json'), 'utf8'),
  );
const index = read<BorderIndex>('index');
const detail = (box: string) =>
  liveDetail(
    index,
    tilesForView(index, box).map((key) => read<BorderTile>(key)),
    box,
  );

describe('close-up present-day borders', () => {
  it('covers the complete land-line extract and contains every encoded vertex in its tile and run', () => {
    let count = 0,
      disputed = 0;
    const countries = new Set<string>();
    for (const [key, [w, s, e, n]] of Object.entries(index.tiles)) {
      for (const [a, b, d, x, y, X, Y, pts] of read<BorderTile>(key)) {
        if (a === b || x < w || y < s || X > e || Y > n || pts.length < 4 || pts.length % 2)
          throw new Error('Bad run ' + key);
        countries.add(a);
        countries.add(b);
        let lon = 0,
          lat = 0;
        for (let i = 0; i < pts.length; i += 2) {
          lon += pts[i]!;
          lat += pts[i + 1]!;
          if (
            !(lon >= x && lon <= X && lat >= y && lat <= Y) ||
            (i > 0 && Math.abs(pts[i]!) > 180 * index.scale)
          )
            throw new Error('Bad vertex ' + key);
        }
        count += pts.length / 2 - 1;
        if (d) disputed += pts.length / 2 - 1;
      }
    }
    expect(countries).toEqual(new Set(Object.keys(index.countries)));
    expect(count).toBe(1410614);
    expect(disputed).toBe(20771);
  });
  it('uses the same high resolution line for positions on either side of a border', () => {
    const d = detail('-101,48.98,-100,49.02');
    expect(countryNearBorder(d, -100.5, 49.005, 'United States')).toBe('Canada');
    expect(countryNearBorder(d, -100.5, 48.995, 'Canada')).toBe('United States');
    expect(countryNearBorder(d, -100.5, 48.995, 'Mexico')).toBe('Mexico');
    expect(countryNearBorder(d, -100.5, 49.5, 'United States')).toBe('United States');
    const centralAsia = detail('55.95,44.9,56.05,45.1');
    expect(countryNearBorder(centralAsia, 55.99, 45, 'Uzbekistan')).toBe('Kazakhstan');
    expect(countryNearBorder(centralAsia, 56.01, 45, 'Kazakhstan')).toBe('Uzbekistan');
  });
  it('loads both sides of a wrapped view without bringing in other continents', () => {
    const stub: BorderIndex = {
      scale: 1,
      countries: {},
      tiles: {
        east: [175, 1, 179, 2],
        west: [-177, 1, -175, 2],
        europe: [0, 42, 5, 50],
        africa: [10, 1, 16, 4],
      },
    };
    expect(tilesForView(stub, '173,0,-173,3')).toEqual(['east', 'west']);
    expect(tilesForView(stub, '173,5,-173,8')).toEqual([]);
  });
  it('retains dispute styling, avoids domestic divisions and does not override disputed selections', () => {
    const d = detail('30,45,40,50');
    expect(d.lines.some((l) => l.properties.certainty === 'DISPUTED')).toBe(true);
    expect(detail('113.6,22.1,114.6,22.7').parts).toHaveLength(0);
    const disputed = liveDetail(
      index,
      [[['CAN', 'USA', 1, 0, 0, 1000000, 0, [0, 0, 1000000, 0]]]],
      '0,-1,1,1',
    );
    expect(countryNearBorder(disputed, 0.5, 0.001, 'United States')).toBe('United States');
  });
});

describe('present-day colour fills', () => {
  const raw = read<FillIndex>('fills');
  const base = prepareLiveFills(raw);
  const land = new LandSource({ land: [], lakes: [] }, null, async () => {
    throw new Error('Unexpected tile request');
  });
  it('connects both countries to every detailed line, without changing its endpoints', () => {
    const membership = new Uint8Array(raw.inland);
    for (const arcs of Object.values(raw.ways))
      for (const id of arcs) {
        if (id < raw.inland) membership[id]!++;
      }
    let count = 0;
    for (const key of Object.keys(index.tiles)) {
      for (const [i, [a, b, , , , , , deltas]] of read<BorderTile>(key).entries()) {
        const id = raw.offsets[key]! + i;
        const low = base.coarse[id]!;
        let x = 0,
          y = 0;
        for (let j = 0; j < deltas.length; j += 2) {
          x += deltas[j]!;
          y += deltas[j + 1]!;
        }
        if (
          membership[id] !== 2 ||
          !raw.ways[a]!.includes(id) ||
          !raw.ways[b]!.includes(id) ||
          low[0] !== deltas[0]! / index.scale ||
          low[1] !== deltas[1]! / index.scale ||
          low.at(-2) !== x / index.scale ||
          low.at(-1) !== y / index.scale
        )
          throw new Error('Unmatched fill arc ' + id + ' for ' + a + ' and ' + b);
        count++;
      }
    }
    expect(count).toBe(raw.inland);
  });

  it('builds a closed fill for every unit and follows the border through bends, enclaves and the date line', () => {
    const scene = liveFillScene(
      base,
      Object.keys(index.tiles).map((k) => [k, read<BorderTile>(k)]),
      land,
    );
    expect(scene.polities).toHaveLength(Object.keys(raw.ways).length);
    for (const p of scene.polities) {
      for (const r of p.fine?.rings ?? p.rings) {
        if (r.length < 8 || r[0] !== r.at(-2) || r[1] !== r.at(-1))
          throw new Error('Open fill for ' + p.name);
      }
    }
    for (const [x, y, owner] of [
      [106.4, 14.43, 'Cambodia'],
      [106.4, 14.49, 'Laos'],
      [106.79, 14.38, 'Laos'],
      [107.56, 14.61, 'Vietnam'],
      [105.07, 14.45, 'Thailand'],
      [55.99, 45, 'Kazakhstan'],
      [56.01, 45, 'Uzbekistan'],
      [-116, 49.001, 'Canada'],
      [-116, 48.999, 'United States'],
      [27.5, -29.6, 'Lesotho'],
      [12.45, 41.902, 'Vatican City'],
      [179.98, -16.88, 'Fiji'],
      [-179.98, -16.88, 'Fiji'],
    ] as const) {
      const names = scene.polities
        .filter((p) => insideRings(p.fine?.rings ?? p.rings, x, y))
        .map((p) => p.name);
      expect(names, owner).toEqual([owner]);
    }
  });
});
