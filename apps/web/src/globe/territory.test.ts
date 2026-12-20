import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayNumber, dayToMs, insidePolygon, insideRings } from '@worldlens/shared';
import { FRONT_THEATRES, OCCUPATIONS, controlAt } from '@worldlens/shared/fronts-data';
import { activeOn, parseOhmIndex, type OhmPolity } from './ohm';
import { LandSource, decodeLand, type LandJson } from './land';
import {
  clipLine,
  clipRing,
  landOnTile,
  paintCountries,
  paintZones,
  polityShape,
  stitchRings,
  tileHasTerritory,
  territoryScene,
  warZone,
} from './territory';
import { POWER_COLORS, polityColor, sideColor } from './territoryColors';

const polity = (name: string, ways: number[], tier: 2 | 3 = 2): OhmPolity => ({
  name,
  start: '1900',
  end: null,
  wikidata: null,
  label: [0, 0],
  bbox: [0, 0, 0, 0],
  ways,
  tier,
});

describe('rings from boundary ways', () => {
  // A unit square in three ways, the middle one drawn backwards.
  const square = [
    [0, 0, 1, 0, 1, 1],
    [0, 1, 1, 1],
    [0, 1, 0, 0],
  ];
  it('joins ways end to end, whichever way each was drawn', () => {
    const rings = stitchRings(square);
    expect(rings).toHaveLength(1);
    const ring = rings[0]!;
    expect(ring.slice(0, 2)).toEqual(ring.slice(-2));
    expect(ring).toHaveLength(10);
  });

  it('leaves out ways that never close, and keeps separate rings apart', () => {
    expect(stitchRings([[0, 0, 1, 0, 1, 1]])).toEqual([]);
    const island = [[5, 5, 6, 5, 6, 6, 5, 6, 5, 5]];
    expect(stitchRings([...square, ...island, [9, 9, 10, 10]])).toHaveLength(2);
  });

  it('takes loose ends a few kilometres apart as one corner', () => {
    // The square again, its last side stopping 0.02° short of where the first began.
    const rings = stitchRings([
      [0, 0, 1, 0, 1, 1],
      [1, 1, 0, 1],
      [0, 1, 0.01, 0.02],
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0]!.slice(0, 2)).toEqual(rings[0]!.slice(-2));
  });

  it('closes a boundary left open along one stretch (a frontier not yet settled)', () => {
    // Three sides of a square: the gap (1°) is a quarter of the whole way round.
    const rings = stitchRings([[0, 0, 0, 1, 1, 1, 1, 0]]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toEqual([0, 0, 0, 1, 1, 1, 1, 0, 0, 0]);
    // A line that turns back on nothing is no country.
    expect(stitchRings([[0, 0, 1, 0, 2, 0.1]])).toEqual([]);
  });

  it('gives a country its shape, colour and extent — and runs a ring on past 180°', () => {
    const coarse = [...square, [179, 0, -179, 0, -179, 1, 179, 1, 179, 0]];
    const shape = polityShape(polity('French State', [0, 1, 2]), coarse)!;
    expect(shape.bbox).toEqual([0, 0, 1, 1]);
    expect(shape.area).toBeCloseTo(1);
    expect(shape.color).toBe(POWER_COLORS.france);
    const fiji = polityShape(polity('Fiji', [3]), coarse)!;
    expect(fiji.bbox[0]).toBe(179);
    expect(fiji.bbox[2]).toBe(181);
    expect(fiji.area).toBeCloseTo(2);
    expect(polityShape(polity('Nowhere', [99]), coarse)).toBeNull();
  });

  it('joins ways cut at opposite date-line longitudes without closing long gaps', () => {
    const ways = [
      [179, 1, 180, 1],
      [-180, 1, -179, 1, -179, 0, -180, 0],
      [180, 0, 179, 0, 179, 1],
    ];
    const shape = polityShape(polity('Date line', [0, 1, 2]), ways)!;
    expect(shape.rings).toHaveLength(1);
    expect(shape.bbox).toEqual([179, 0, 181, 1]);
    expect(shape.area).toBeCloseTo(2);
    // This open L is only 3° long. Counting a 358° edge would invent a triangle.
    expect(stitchRings([[179, 0, -179, 0, -179, 1]])).toEqual([]);
  });

  it('paints occupation regimes first, then states from the largest down', () => {
    const coarse = [
      [0, 0, 4, 0, 4, 4, 0, 4, 0, 0],
      [1, 1, 2, 1, 2, 2, 1, 2, 1, 1],
      [0, 0, 3, 0, 3, 3, 0, 3, 0, 0],
    ];
    const scene = territoryScene({
      active: [polity('Small', [1]), polity('Regime', [2], 3), polity('Large', [0])],
      coarse,
      zones: [],
      land: null,
      baseKey: 'k',
      zonesKey: 'z',
    });
    expect(scene.polities.map((p) => p.name)).toEqual(['Regime', 'Large', 'Small']);
    expect(scene.baseKey).toBe('k|');
    expect(scene.key).toBe('k||z');
  });

  it('knows where a country has a coast, and how far past it the colour may reach', () => {
    // A 4° square: its south side is coast ('1'), the rest inland ('2').
    const coarse = [
      [0, 0, 4, 0],
      [4, 0, 4, 4, 0, 4, 0, 0],
      [10, 10, 10.1, 10, 10.1, 10.1, 10, 10.1, 10, 10],
    ];
    const big = polityShape(polity('Coastland', [0, 1]), coarse, '121')!;
    expect(big.coast).toEqual([[0, 0, 4, 0]]);
    expect(big.reach).toBeCloseTo(0.2);
    // A city state reaches less far than a twelve-mile sea.
    const city = polityShape(polity('Port', [2]), coarse, '121')!;
    expect(city.coast).toHaveLength(1);
    expect(city.reach).toBeCloseTo(0.025);
    // Without the ways' classes nothing is known of coasts.
    expect(polityShape(polity('Unknown', [0, 1]), coarse)!.coast).toEqual([]);
  });

  it('redraws a country from the detailed ways as they load, keeping the coarse ones elsewhere', () => {
    const coarse = [
      [0, 0, 4, 0],
      [4, 0, 4, 4, 0, 4, 0, 0],
    ];
    const p = polity('Detailed', [0, 1]);
    const plain = polityShape(p, coarse, '12')!;
    expect(plain.fine).toBeNull();
    // The south side in detail: it dips to -0.5 half way.
    const fine = new Map([[0, [0, 0, 2, -0.5, 4, 0]]]);
    const shape = polityShape(p, coarse, '12', fine)!;
    expect(shape).not.toBe(plain);
    expect(shape.fine!.rings).toEqual([[0, 0, 2, -0.5, 4, 0, 4, 4, 0, 4, 0, 0]]);
    expect(shape.fine!.coast).toEqual([[0, 0, 2, -0.5, 4, 0]]);
    expect(shape.rings).toEqual(plain.rings);
    expect(shape.bbox).toEqual([0, -0.5, 4, 4]);
    expect(plain.bbox).toEqual([0, 0, 4, 4]);
    // The same detail again: the same object (what was drawn from it is kept).
    expect(polityShape(p, coarse, '12', new Map(fine))).toBe(shape);
    expect(polityShape(p, coarse, '12', new Map())).toBe(plain);
  });

  it('restores a ring that rounded to one point and includes it in tile searches', () => {
    const coarse = [
      [0, 0, 1, 0, 1, 1, 0, 1, 0, 0],
      [3, 3],
    ];
    const p = polity('Islands', [0, 1]);
    const island = [3, 3, 3.004, 3, 3.004, 3.004, 3, 3.004, 3, 3];
    const base = polityShape(p, coarse, '21')!;
    expect(base.rings).toHaveLength(1);
    const scene = territoryScene({
      active: [p],
      coarse,
      classes: '21',
      fine: new Map([[1, island]]),
      zones: [],
      land: null,
      baseKey: 'islands',
      zonesKey: '',
    });
    expect(scene.polities[0]!.fine!.rings).toEqual([coarse[0], island]);
    expect(scene.polities[0]!.fine!.coast).toEqual([island]);
    expect(tileHasTerritory(scene, { west: 3, south: 3, east: 3.01, north: 3.01 })).toBe(true);
  });

  it('distinguishes detail sets with equal counts and sums of indices', () => {
    const coarse = [
      [0, 0, 1, 0],
      [1, 0, 1, 1],
      [1, 1, 0, 1],
      [0, 1, 0, 0],
    ];
    const p = polity('Detail change', [0, 1, 2, 3]);
    const a = new Map([
      [0, [0, 0, 0.5, -0.1, 1, 0]],
      [3, coarse[3]!],
    ]);
    const b = new Map([
      [1, [1, 0, 1.1, 0.5, 1, 1]],
      [2, coarse[2]!],
    ]);
    expect(polityShape(p, coarse, '2222', a)!.bbox).toEqual([0, -0.1, 1, 1]);
    expect(polityShape(p, coarse, '2222', b)!.bbox).toEqual([0, 0, 1.1, 1]);
  });
});

describe('cutting shapes to a map cell', () => {
  const square = [0, 0, 4, 0, 4, 4, 0, 4, 0, 0];
  /** A ring's corners, whichever it starts from. */
  const corners = (ring: number[] | null) =>
    (ring ?? [])
      .reduce<string[]>((out, v, k) => (k % 2 ? out : [...out, `${v},${ring![k + 1]}`]), [])
      .sort();
  it('keeps the part of a ring inside the box', () => {
    expect(corners(clipRing(square, 0, [1, 1, 2, 2]))).toEqual(['1,1', '1,2', '2,1', '2,2']);
    expect(clipRing(square, 0, [-1, -1, 5, 5])).toEqual(square.slice(0, -2));
    expect(clipRing(square, 0, [5, 5, 6, 6])).toBeNull();
    // Moved a whole turn east, it is found at 360–364.
    expect(corners(clipRing(square, 360, [361, 1, 362, 2]))).toEqual([
      '361,1',
      '361,2',
      '362,1',
      '362,2',
    ]);
  });

  it('keeps the runs of a line that pass through the box, with a point to either side', () => {
    const line = [0, 0, 1, 0, 2, 0, 3, 0, 4, 0, 5, 0];
    expect(clipLine(line, 0, [1.5, -1, 2.5, 1])).toEqual([[1, 0, 2, 0, 3, 0]]);
    expect(clipLine(line, 0, [10, 10, 11, 11])).toEqual([]);
  });

  it('keeps a coast crossing the entire cell, including across the date line', () => {
    expect(clipLine([0, 1, 4, 1], 0, [1, 0, 2, 2])).toEqual([[0, 1, 4, 1]]);
    expect(clipLine([178, 2, 182, -2], -360, [-180, -1, -179, 1])).toEqual([[-182, 2, -178, -2]]);
    // The bounding boxes intersect but the diagonal misses the cell.
    expect(clipLine([0, 0, 5, 5], 0, [1, 3, 2, 4])).toEqual([]);
  });

  it('emits a boundary vertex once and ignores a ring touching only the cell edge', () => {
    expect(clipRing(square, 0, [4, 1, 6, 2])).toBeNull();
    const diamond = [0, 0, 1, 1, 0, 2, -1, 1, 0, 0];
    expect(corners(clipRing(diamond, 0, [0, -1, 2, 3]))).toEqual(['0,0', '0,2', '1,1']);
  });
});

describe('the land outline', () => {
  it('decodes rings stored as differences in fractions of a degree', () => {
    const land = decodeLand({ scale: 100, land: [[100, 200, 50, 0, 0, 50, -50, 0]] });
    expect(land.land[0]!.flat).toEqual([1, 2, 1.5, 2, 1.5, 2.5, 1, 2.5]);
    expect(land.land[0]!.bbox).toEqual([1, 2, 1.5, 2.5]);
    expect(land.lakes).toEqual([]);
  });

  it('gives far tiles the coarse world, close tiles their cell — fetched once', async () => {
    const low = decodeLand({ scale: 1, land: [[0, 0, 10, 0, 0, 10]] });
    const asked: string[] = [];
    // Four cells of 90° along the equator's northern side… as a 4 × 2 grid of 90° cells.
    const index = { level: 1, deg: 90, cols: 4, rows: 2, kinds: '0000' + '2100' };
    const source = new LandSource(low, index, (name): Promise<LandJson> => {
      asked.push(name);
      return Promise.resolve({ scale: 1, land: [[-170, 10, 20, 0, 0, 20]] });
    });
    expect(source.detailed(0)).toBe(false);
    expect(source.forTile(-180, -90, 0)).toBe(low);
    expect(source.detailed(1)).toBe(true);
    // Southern cells are sea; the cell from 90°W to the meridian, north, is all land.
    expect(source.forTile(-180, -90, 1)).toBe('sea');
    expect(source.forTile(-90, 0, 3)).toBe('land');
    const first = source.forTile(-180, 0, 1);
    expect(first).toBeInstanceOf(Promise);
    const shape = await first;
    expect(shape).not.toBe('sea');
    expect(source.forTile(-135, 45, 4)).toBe(shape);
    expect(asked).toEqual(['c0_1']);
  });

  it('falls back to the coarse world when a cell cannot be fetched', async () => {
    const low = decodeLand({ scale: 1, land: [[0, 0, 10, 0, 0, 10]] });
    const source = new LandSource(low, { level: 0, deg: 180, cols: 2, rows: 1, kinds: '22' }, () =>
      Promise.reject(new Error('offline')),
    );
    expect(await source.forTile(-180, -90, 2)).toBe(low);
  });

  it('gives a tile only the land that reaches it — and none at all is open sea', () => {
    // An island (9.9–10.1°) with a lake in it, and a far shore (20–21°), in one cell.
    const cell = decodeLand({
      scale: 100,
      land: [
        [990, 990, 20, 0, 0, 20, -20, 0],
        [2000, 2000, 100, 0, 0, 100, -100, 0],
      ],
      lakes: [[995, 995, 5, 0, 0, 5, -5, 0]],
    });
    const island = landOnTile(cell, { west: 9.75, south: 9.75, east: 10.25, north: 10.25 });
    expect(island).not.toBe('sea');
    if (typeof island === 'string') return;
    expect(island.land.map((r) => r.bbox)).toEqual([[9.9, 9.9, 10.1, 10.1]]);
    expect(island.lakes).toHaveLength(1);
    // The sea beside the island: none of the cell's land is on it.
    expect(landOnTile(cell, { west: 10.25, south: 10.25, east: 10.5, north: 10.5 })).toBe('sea');
    expect(landOnTile('land', { west: 0, south: 0, east: 1, north: 1 })).toBe('land');
    expect(landOnTile('sea', { west: 0, south: 0, east: 1, north: 1 })).toBe('sea');
  });
});

describe('painting a tile', () => {
  /** jsdom has no canvas: a path that only counts the figures in it… */
  class FakePath {
    figures = 0;
    moveTo() {
      this.figures++;
    }
    lineTo() {}
    closePath() {}
    addPath(other: FakePath) {
      this.figures += other.figures;
    }
  }
  /** … and a 2D context that writes down what it is asked to paint, and how. */
  const recorder = () => {
    const log: string[] = [];
    const ctx = {
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: '',
      lineCap: '',
      setTransform() {},
      clearRect() {
        log.push('clear');
      },
      fillRect() {
        log.push('base ' + this.fillStyle);
      },
      drawImage() {
        log.push(`draw ${this.globalCompositeOperation}`);
      },
      fill(p: FakePath) {
        log.push(`fill ${this.globalCompositeOperation} ${p.figures}`);
      },
      stroke(p: FakePath) {
        log.push(`stroke ${this.globalCompositeOperation} ${p.figures}`);
      },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, log };
  };
  beforeEach(() => {
    vi.stubGlobal('Path2D', FakePath);
    vi.stubGlobal('DOMMatrix', class {});
  });
  afterEach(() => vi.unstubAllGlobals());

  // An island country mapped with its waters (a 1° square round it), its edge at sea.
  const scene = territoryScene({
    active: [polity('Island', [0])],
    coarse: [[9.5, 9.5, 10.5, 9.5, 10.5, 10.5, 9.5, 10.5, 9.5, 9.5]],
    classes: '1',
    zones: [],
    land: null,
    baseKey: 'k',
    zonesKey: 'z',
  });
  const island = decodeLand({ scale: 100, land: [[990, 990, 20, 0, 0, 20, -20, 0]] });

  it('colours unmapped land under the countries without claiming it or painting the sea', () => {
    const empty = {
      ...scene,
      polities: [],
      land: new LandSource(island, null, async () => {
        throw Error('unused');
      }),
    };
    const rect = { west: 9.75, south: 9.75, east: 10.25, north: 10.25 };
    const { ctx, log } = recorder();
    expect(tileHasTerritory(empty, rect)).toBe(true);
    paintCountries(ctx, empty, rect, 256, island, null);
    expect(log).toEqual(['clear', 'base #b4b2a8', 'fill destination-in 1']);
    log.length = 0;
    paintCountries(ctx, empty, rect, 256, 'sea', null);
    paintCountries(ctx, { ...empty, live: true }, rect, 256, 'land', null);
    expect(log).toEqual(['clear', 'clear']);
  });

  it('keeps the colours of a tile with land on it to that land', () => {
    const { ctx, log } = recorder();
    const rect = { west: 9.75, south: 9.75, east: 10.25, north: 10.25 };
    paintCountries(ctx, scene, rect, 256, island, null);
    expect(log[0]).toBe('clear');
    expect(log).toContain('fill source-over 1');
    expect(log.at(-1)).toBe('fill destination-in 1');
  });

  it('leaves a tile of the sea beside an island empty, its waters and all', () => {
    // Chromium draws nothing for an empty path, so the colours must never be "kept" to one.
    const { ctx, log } = recorder();
    const rect = { west: 10.25, south: 10.25, east: 10.5, north: 10.5 };
    paintCountries(ctx, scene, rect, 256, island, null);
    expect(log).toEqual(['clear']);
  });

  it('uses the same coastal underpaint for occupied islands and culls distant control polygons', () => {
    const occupied = territoryScene({
      active: [polity('Island', [0])],
      coarse: [[9.5, 9.5, 10.5, 9.5, 10.5, 10.5, 9.5, 10.5, 9.5, 9.5]],
      classes: '1',
      zones: [
        {
          id: 'islands',
          colorA: sideColor('germany'),
          colorB: sideColor('uk'),
          politiesA: /^$/,
          politiesB: /Island/,
          a: [
            [
              [9, 9],
              [11, 9],
              [11, 11],
              [9, 11],
            ],
            [
              [90, 0],
              [91, 0],
              [90, 1],
            ],
          ],
          b: [],
          bbox: [9, 0, 91, 11],
        },
      ],
      land: null,
      baseKey: 'islands',
      zonesKey: 'occupied',
    });
    const rect = { west: 10.51, south: 9.9, east: 10.6, north: 10.1 };
    const cell = { key: 1, rect: [10.5, 9, 11, 11] as [number, number, number, number] };
    const base = recorder();
    const scratch = recorder();
    paintCountries(base.ctx, occupied, rect, 256, 'land', cell);
    paintZones(
      recorder().ctx,
      scratch.ctx,
      occupied,
      document.createElement('canvas'),
      rect,
      256,
      cell,
    );
    expect(base.log).toContain('stroke source-over 1');
    expect(scratch.log).toContain('stroke source-over 1');
    expect(scratch.log).toContain('fill destination-in 1');
    expect(scratch.ctx.strokeStyle).toBe(POWER_COLORS.germany);
  });

  it('preserves a neutral enclave inside overlapping, opposite-wound claims', () => {
    // As at Grodno, two German claims cover the same town, one clockwise and one
    // anticlockwise. Only within the first country's own rings should holes be cut.
    const occupied = territoryScene({
      active: [
        polity('German Reich', [0, 1]),
        polity('Bezirk Bialystok', [2], 3),
        polity('Neutral', [3]),
      ],
      coarse: [
        [0, 0, 4, 0, 4, 4, 0, 4, 0, 0],
        [3, 3, 3.5, 3, 3.5, 3.5, 3, 3.5, 3, 3],
        [1, 1, 1, 2, 2, 2, 2, 1, 1, 1],
        [1.1, 1.1, 1.1, 1.3, 1.3, 1.3, 1.3, 1.1, 1.1, 1.1],
      ],
      zones: [
        {
          id: 'eastern',
          colorA: sideColor('germany'),
          colorB: sideColor('ussr'),
          politiesA: /German Reich|Bezirk Bialystok/,
          politiesB: /Soviet Union/,
          a: [],
          b: [
            [
              [0, 0],
              [4, 0],
              [4, 4],
              [0, 4],
            ],
          ],
          bbox: [0, 0, 4, 4],
        },
      ],
      land: null,
      baseKey: 'k',
      zonesKey: 'z',
    });
    const rect = { west: 0, south: 0, east: 4, north: 4 };
    const detail = { key: 0, rect: [0, 0, 4, 4] as [number, number, number, number] };
    for (const cell of [null, detail]) {
      const { ctx, log } = recorder();
      const scratch = recorder();
      const fills = vi.spyOn(scratch.ctx, 'fill');
      paintZones(ctx, scratch.ctx, occupied, document.createElement('canvas'), rect, 256, cell);
      expect(scratch.ctx.fillStyle).toBe(POWER_COLORS.ussr);
      expect(fills).toHaveBeenNthCalledWith(1, expect.any(FakePath), 'evenodd');
      expect(fills).toHaveBeenNthCalledWith(2, expect.any(FakePath), 'evenodd');
      expect(scratch.log).toEqual([
        'clear',
        'fill source-over 1',
        'fill source-over 2',
        'fill destination-out 1',
        'fill destination-in 1',
        'draw destination-in',
      ]);
      expect(log).toEqual(['draw source-over']);
    }
  });
});

describe('colours', () => {
  it('assigns each bundled side a palette colour and distinguishes the opposing armies', () => {
    for (const { id, colorA, colorB } of FRONT_THEATRES) {
      expect(POWER_COLORS[colorA], id).toBeDefined();
      expect(POWER_COLORS[colorB], id).toBeDefined();
      expect(sideColor(colorA), id).not.toBe(sideColor(colorB));
    }
    for (const { id, color } of OCCUPATIONS) expect(POWER_COLORS[color], id).toBeDefined();
    expect(polityColor('Ethiopian Empire')).toBe(sideColor('ethiopia'));
    expect(polityColor('South Vietnam')).toBe(sideColor('south-vietnam'));
    expect(
      polityColor('Provisional Revolutionary Government of the Republic of South Vietnam'),
    ).toBe(sideColor('north-vietnam'));
  });

  it('keeps one colour for a power across its versions, colonies and occupation regimes', () => {
    for (const name of ['German Reich', 'Generalgouvernement', 'Reichskommissariat Ostland'])
      expect(polityColor(name), name).toBe(POWER_COLORS.germany);
    for (const name of ['French State', 'French Republic', 'France', 'French West Africa'])
      expect(polityColor(name), name).toBe(POWER_COLORS.france);
    expect(polityColor('Soviet Union')).toBe(POWER_COLORS.ussr);
    expect(polityColor('Russian Empire')).toBe(POWER_COLORS.russia);
    expect(polityColor('Empire of Japan')).toBe(POWER_COLORS.japan);
    expect(polityColor('Manchukuo')).toBe(POWER_COLORS.japan);
    expect(polityColor('British Raj')).toBe(POWER_COLORS.uk);
  });

  it('distinguishes adjacent states, including states with similar names', () => {
    for (const [a, b] of [
      ['Lithuania', 'Latvia'],
      ['Republic of the Congo', 'Democratic Republic of the Congo'],
      ['Republic of Haiti', 'Kingdom of Haiti'],
      ['Burkina Faso', 'Niger'],
      ['North Macedonia', 'Serbia'],
      ['Switzerland', 'Württemberg'],
      ['United States of Indonesia', 'United States'],
      ['North Korea', 'Soviet Union'],
      ['Bangladesh', 'Myanmar'],
    ] as const)
      expect(polityColor(a), a).not.toBe(polityColor(b));
    expect(polityColor('United States of Indonesia')).toBe(polityColor('Indonesia'));
    expect(polityColor('Turkey')).toBe(polityColor('Türkiye'));
  });

  it('gives any other country a stable colour, the same for its kingdom and its republic', () => {
    expect(polityColor('Kingdom of Hungary')).toBe(polityColor('Hungary'));
    expect(polityColor('Sweden')).toBe(polityColor('Sweden'));
    expect(polityColor('Sweden')).toMatch(/^hsl\(/);
    expect(sideColor('germany')).toBe(POWER_COLORS.germany);
    expect(sideColor('no-such-key')).toMatch(/^hsl\(/);
  });
});

describe('the bundled snapshot, with the corrections WorldLens makes', () => {
  const dir = path.resolve(__dirname, '../../public/data/ohm');
  const read = (f: string) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const index = parseOhmIndex(read('polities.json'));
  const coarse = (read('ways-coarse.json') as { ways: number[][] }).ways;
  const inside = (p: OhmPolity, lat: number, lon: number) => {
    const shape = polityShape(p, coarse);
    if (!shape) return false;
    let hit = false;
    for (const r of shape.rings)
      for (let k = 0; k + 3 < r.length; k += 2) {
        const [x1, y1, x2, y2] = [r[k]!, r[k + 1]!, r[k + 2]!, r[k + 3]!];
        if (y1 > lat !== y2 > lat && lon < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1)) hit = !hit;
      }
    return hit;
  };
  /** Who holds a point on a day: countries, and ground carried where nobody is mapped. */
  const holders = (day: string, lat: number, lon: number) => ({
    countries: activeOn(index.polities, day)
      .filter((p) => inside(p, lat, lon))
      .map((p) => p.name),
    carried: activeOn(index.carried, day)
      .filter((p) => inside(p, lat, lon))
      .map((p) => p.name),
  });

  it('keeps a country underneath every non-neutral campaign point for its entire date range', () => {
    // Check the union of dated outlines at each location. A change of control
    // can only be painted if there is a country or a background there first.
    const dated = [...index.polities, ...index.carried]
      .map((p) => ({
        p,
        from: dayNumber(Date.parse(p.start)),
        to: p.end ? dayNumber(Date.parse(p.end)) : Infinity,
      }))
      .sort((a, b) => a.from - b.from);
    const gaps: string[] = [];
    for (const t of FRONT_THEATRES) {
      const candidates = dated.filter((r) => r.from <= t.end && r.to > t.start);
      for (const { name, lon, lat, neutral } of t.places) {
        if (neutral) continue;
        let day = t.start;
        for (const { p, from, to } of candidates) {
          if (from > day || day > t.end) break;
          if (to <= day) continue;
          const [w, s, e, n] = p.clip ?? p.bbox;
          if (lat < s || lat > n || (e - w < 180 && (lon < w || lon > e))) continue;
          const shape = polityShape(p, coarse);
          if (shape && insideRings(shape.rings, lon, lat)) day = to;
        }
        if (day <= t.end)
          gaps.push(`${t.id}: ${name} ${new Date(dayToMs(day)).toISOString().slice(0, 10)}`);
      }
    }
    expect(gaps).toEqual([]);
  });

  describe('German occupation of Norway', () => {
    // Intersect the actual control polygons with the dated OHM country masks.
    // The broad occupation box alone also covers much of Sweden and Finland.
    function occupation(day: string) {
      const scene = territoryScene({
        active: activeOn(index.polities, day),
        coarse,
        zones: controlAt(Date.parse(day + 'T12:00Z'))
          .filter(({ theatre }) => theatre.id.includes('norway'))
          .map((z) => warZone(z.theatre, z)!),
        land: null,
        baseKey: day,
        zonesKey: day,
      });
      return (lon: number, lat: number, country = 'Norway') => {
        const shape = scene.polities.findLast((p) => insideRings(p.rings, lon, lat));
        expect(shape?.name, [day, lon, lat].join(' ')).toBe(country);
        return scene.zones.some(
          (z) =>
            z.colorA === sideColor('germany') &&
            z.paintA.includes(shape!) &&
            z.a.some((ring) => insidePolygon(lon, lat, [[...ring, ring[0]!]])),
        );
      };
    }

    it('fills the Norwegian side of the Nordland border without covering neighbours or Arctic islands', () => {
      const held = occupation('1942-07-15');
      // Two points in the former gap between the coastal campaign and Sweden.
      expect(held(14.8, 66.4)).toBe(true);
      expect(held(14.4, 66.1)).toBe(true);
      expect(held(15.267, 65.71, 'Sweden')).toBe(false);
      expect(held(25.73, 66.5, 'Finland')).toBe(false);
      expect(held(15.65, 78.2)).toBe(false); // Spitsbergen
      expect(held(19.04, 74.44)).toBe(false); // Bjørnøya
      expect(held(-8.15, 70.96)).toBe(false); // Jan Mayen
    });

    it('keeps the inland border covered as the Finnmark withdrawal begins', () => {
      const before = occupation('1944-10-17');
      const during = occupation('1944-10-18');
      const after = occupation('1944-12-02');
      for (const [x, y] of [
        [22.5, 68.76],
        [22.8, 68.78],
        [22.96, 68.75],
      ] as const) {
        expect(before(x, y)).toBe(true);
        expect(during(x, y)).toBe(true);
        expect(after(x, y)).toBe(false);
      }
    });

    it('preserves the Allied retaking of Narvik before the general capitulation', () => {
      expect(occupation('1940-05-27')(17.43, 68.44)).toBe(true);
      expect(occupation('1940-05-28')(17.43, 68.44)).toBe(false);
      expect(occupation('1940-06-07')(17.43, 68.44)).toBe(false);
      expect(occupation('1940-06-08')(17.43, 68.44)).toBe(true);
    });

    it.each([
      ['Kirkenes', 30.05, 69.73, '1944-10-24', '1944-10-25'],
      ['Vadsø', 29.75, 70.07, '1944-10-27', '1944-10-28'],
      ['Vardø', 31.11, 70.37, '1944-10-30', '1944-10-31'],
      ['Hammerfest', 23.68, 70.66, '1945-02-09', '1945-02-10'],
    ] as const)(
      'ends German control at %s while the rest of Norway remains occupied',
      (_, lon, lat, before, after) => {
        expect(occupation(before)(lon, lat)).toBe(true);
        const held = occupation(after);
        expect(held(lon, lat)).toBe(false);
        expect(held(14.8, 66.4)).toBe(true);
      },
    );

    it('clears both the moving front and the broad occupation on 8 May 1945', () => {
      const before = occupation('1945-05-07');
      const after = occupation('1945-05-08');
      expect(before(23.27, 69.97)).toBe(false); // Alta had already been liberated.
      for (const [lon, lat] of [
        [14.8, 66.4],
        [10.75, 59.91],
        [17.43, 68.44],
      ] as const) {
        expect(before(lon, lat)).toBe(true);
        expect(after(lon, lat)).toBe(false);
      }
    });
  });

  it('distinguishes both sides when an administrative fill matches the opposing army', () => {
    const masks = (day: string, id: string) => {
      const control = controlAt(Date.parse(day)).find((z) => z.theatre.id === id)!;
      const zone = territoryScene({
        active: activeOn(index.polities, day),
        coarse,
        zones: [warZone(control.theatre, control)!],
        land: null,
        baseKey: day,
        zonesKey: id,
      }).zones[0]!;
      return { a: zone.paintA.map((p) => p.name), b: zone.paintB.map((p) => p.name) };
    };
    const china = masks('1949-10-14', 'chinese-civil-war');
    expect(china.a).not.toContain("People's Republic of China");
    expect(china.a).toContain('Republic of China');
    expect(china.b).toContain("People's Republic of China");
    const west = masks('1944-09-02', 'ww2-western-front');
    expect(west.a).toContain('Reichskommissariat Belgien-Nordfrankreich');
    expect(west.b).toContain('Reichskommissariat Belgien-Nordfrankreich');
    // France keeps its own blue on liberation. The front must never tint Switzerland.
    expect(west.a).toContain('France');
    expect(west.b).not.toContain('France');
    expect([...west.a, ...west.b]).not.toContain('Switzerland');
  });

  it('fills countries whose outline the source left open (Poland, 1920)', () => {
    const poland = activeOn(index.polities, '1920-06-01').find((p) => p.name === 'Poland')!;
    expect(polityShape(poland, coarse)!.rings.length).toBeGreaterThan(0);
    expect(inside(poland, 52.23, 21.01)).toBe(true);
  });

  it('retains Vatican City at both resolutions', () => {
    const city = activeOn(index.polities, '2020-01-01').find((p) => p.name === 'Vatican City')!;
    expect(polityShape(city, coarse)!.area).toBeGreaterThan(0);
    const tile = read('ways-6_4.json') as { ways: Record<number, number[]> };
    const fine = new Map(city.ways.map((i) => [i, tile.ways[i]!]));
    const shape = polityShape(city, coarse, undefined, fine)!;
    expect(shape.area).toBeGreaterThan(0);
    expect(shape.bbox[0]).toBeLessThan(12.453);
    expect(shape.bbox[2]).toBeGreaterThan(12.453);
  });

  it('removes predecessor outlines when successor administrations appear', () => {
    for (const [day, holder] of [
      ['1803-11-29', 'Viceroyalty of New Spain'],
      ['1803-11-30', 'French Louisiana'],
      ['1803-12-19', 'French Louisiana'],
      ['1803-12-20', 'United States'],
    ] as const)
      expect(holders(day, 29.95, -90.08).countries, day).toEqual([holder]);
    expect(holders('1820-01-01', 50.06, 19.94).countries).toEqual(['Free City of Cracow']);
    for (const [lat, lon, name] of [
      [52.23, 21.01, 'Poland'],
      [54.9, 23.903, 'Lithuania'],
      [54.55, 23.3, 'Lithuania'],
      [56.95, 24.1, 'Latvia'],
      [47.5, 19.04, 'Hungary'],
      [53.9, 27.56, "Belarusian People's Republic"],
      [46.77, 23.59, 'Kingdom of Romania'],
    ] as const)
      expect(holders('1918-12-01', lat, lon).countries).toEqual([name]);
    expect(holders('1918-11-30', 44.8, 20.45).countries).toEqual(['Kingdom of Serbia']);
    expect(holders('1918-12-01', 44.8, 20.45).countries).toEqual([
      'Kingdom of Serbs, Croats and Slovenes',
    ]);
    expect(holders('1919-07-18', 49.84, 24.03).countries).toEqual(['Eastern Galicia']);
    expect(holders('1919-07-19', 49.84, 24.03).countries).toEqual(['Poland']);
  });

  it('changes the Bessarabia, Transnistria and Galicia outlines independently', () => {
    const romania = 'Kingdom of Romania',
      soviet = 'Soviet Union';
    for (const [day, holder] of [
      ['1940-06-27', romania],
      ['1940-06-28', soviet],
      ['1941-07-25', soviet],
      ['1941-07-26', romania],
      ['1944-08-25', romania],
      ['1944-08-26', soviet],
    ] as const)
      expect(holders(day, 45.35, 28.84).countries, day).toEqual([holder]);
    expect(holders('1942-08-01', 47.01, 28.835).countries).toEqual([romania]);
    expect(holders('1942-08-01', 46.45, 30.72).countries).toEqual([
      'Romanian administration of Transnistria',
    ]);
    expect(holders('1944-04-01', 46.45, 30.72).countries).toEqual([soviet]);
    expect(holders('1944-07-26', 49.84, 24.03).countries).toContain('Generalgouvernement');
    expect(holders('1944-07-27', 49.84, 24.03).countries).toEqual([soviet]);
  });

  it('has the countries the source lacks for years on end', () => {
    expect(holders('1900-06-01', 30.05, 31.25).countries).toContain('Khedivate of Egypt');
    expect(holders('1890-06-01', 15.6, 32.5).countries).toContain('Mahdist State');
    expect(holders('1947-06-01', 51.34, 12.37).countries).toContain(
      'Soviet occupation zone in Germany',
    );
    expect(holders('1955-06-01', 2.05, 45.3).countries).toContain('Trust Territory of Somaliland');
    expect(holders('1950-06-01', 64.2, -51.7).countries).toContain('Greenland');
    // … and has lost the row that was a boundary, and the name that was wrong.
    expect(index.polities.some((p) => /^Boundary\s/.test(p.name))).toBe(false);
    expect(
      index.polities.some((p) => p.name === 'British Guiana' && p.wikidata === 'Q1796551'),
    ).toBe(false);
  });

  it('carries ground where nobody is mapped, under the countries and inside its box', () => {
    // Chad in 1925, Martinique in 1900, the Faroes today, the French zone of Germany in 1947.
    expect(holders('1925-06-01', 12.1, 15.05).carried).toContain('French Equatorial Africa');
    expect(holders('1900-06-01', 14.65, -61.0).carried).toContain('Colony of Martinique');
    expect(holders('2020-06-01', 62.0, -6.85).carried).toContain('Denmark');
    expect(holders('1947-06-01', 47.99, 7.85).carried).toContain(
      'French occupation zone in Germany',
    );
    // Carried Martinique is cut from all of France: none of it reaches Paris.
    expect(holders('1900-06-01', 48.86, 2.35).carried).not.toContain('Colony of Martinique');
    for (const p of index.carried) {
      const shape = polityShape(p, coarse);
      if (!shape || !p.clip) continue;
      const [w, s, e, n] = p.clip;
      expect(shape.bbox[0], p.name).toBeGreaterThanOrEqual(w - 1e-6);
      expect(shape.bbox[1], p.name).toBeGreaterThanOrEqual(s - 1e-6);
      expect(shape.bbox[2], p.name).toBeLessThanOrEqual(e + 1e-6);
      expect(shape.bbox[3], p.name).toBeLessThanOrEqual(n + 1e-6);
    }
  });

  it('paints carried ground first, so whoever is mapped there covers it', () => {
    const day = '1947-06-01';
    const scene = territoryScene({
      active: activeOn(index.polities, day),
      carried: activeOn(index.carried, day),
      coarse,
      zones: [],
      land: null,
      baseKey: 'k',
      zonesKey: 'z',
    });
    const names = scene.polities.map((p) => p.name);
    const zone = names.indexOf('French occupation zone in Germany');
    expect(zone).toBeGreaterThanOrEqual(0);
    expect(zone).toBeLessThan(names.indexOf('American occupation zone in Germany'));
  });
});
