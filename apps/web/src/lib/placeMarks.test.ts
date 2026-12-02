import { describe, expect, it } from 'vitest';
import type { PlaceName } from '@worldlens/shared';
import { markDraw, marksView, markShapeIds } from './placeMarks';

const names: PlaceName[] = [
  { id: 'r1', name: 'Yangtze', lat: 30, lon: 108, minZoom: 3, kind: 'r' },
  { id: 'r1.1', name: 'Yangtze', lat: 31, lon: 117, minZoom: 4, kind: 'r' },
  { id: 'r2', name: 'Yangtze', lat: 27, lon: 101, minZoom: 3, kind: 'r' },
  { id: 'r9', name: 'Red River', lat: 33, lon: -97, minZoom: 4, kind: 'r' },
  { id: 'r8', name: 'Red River', lat: 21, lon: 105, minZoom: 4, kind: 'r' },
  {
    id: 'o1',
    name: 'North Pacific Ocean',
    lat: 20,
    lon: -135,
    minZoom: 1,
    kind: 'o',
    alt: 'Pacific Ocean',
  },
  {
    id: 'o2',
    name: 'South Pacific Ocean',
    lat: -30,
    lon: -106,
    minZoom: 1,
    kind: 'o',
    alt: 'Pacific Ocean',
  },
  { id: 'C1', name: 'Paris', lat: 48.87, lon: 2.33, minZoom: 1.7, kind: 'C' },
];
const mark = (id: string) => {
  const n = names.find((x) => x.id === id)!;
  return { id, name: n.name, kind: n.kind, lat: n.lat, lon: n.lon };
};

describe('marking a place', () => {
  it('a river is all its stretches of that name nearby — not a namesake abroad', () => {
    expect(markShapeIds(mark('r1'), names).sort()).toEqual(['r1', 'r2']);
    expect(markShapeIds(mark('r9'), names)).toEqual(['r9']);
    expect(markShapeIds(mark('o1'), names).sort()).toEqual(['o1', 'o2']);
  });

  it('frames the whole shape; a city is ringed and flown to closely', () => {
    const shapes = {
      r1: [
        [
          [100, 26],
          [110, 30],
        ],
      ],
      r2: [
        [
          [110, 30],
          [121, 31.5],
        ],
      ],
    };
    const { draw, view } = markDraw(mark('r1'), names, shapes);
    expect(draw).toMatchObject({ closed: false, point: false, name: 'Yangtze' });
    expect(draw.lines).toHaveLength(2);
    expect(view.lon).toBeCloseTo(110.5, 1);
    expect(view.altitudeKm).toBeGreaterThan(1500);
    const paris = markDraw(mark('C1'), names, shapes);
    expect(paris.draw).toMatchObject({ point: true, lines: [] });
    expect(paris.view).toMatchObject({ lat: 48.87, lon: 2.33, altitudeKm: 350 });
  });

  it('a city is a pin — and with its limits, drawn by them and framed by them', () => {
    // No limits (yet, or none in OpenStreetMap): a pin, seen from a set height.
    const pin = markDraw(mark('C1'), names, {});
    expect(pin.draw).toMatchObject({ id: 'C1', pin: true, boundary: null });
    expect(markDraw(mark('C1'), names, {}, null).draw.boundary).toBeNull();
    expect(markDraw(mark('C1'), names, {}, []).draw.boundary).toBeNull();
    // Paris proper: about 18 km across.
    const limits = [
      [
        [2.22, 48.82],
        [2.47, 48.82],
        [2.47, 48.9],
        [2.22, 48.9],
        [2.22, 48.82],
      ],
    ];
    const framed = markDraw(mark('C1'), names, {}, limits);
    expect(framed.draw).toMatchObject({ pin: true, boundary: limits, lines: [] });
    expect(framed.bounds).toEqual([2.22, 48.82, 2.47, 48.9]);
    expect(framed.view.lat).toBeCloseTo(48.86, 2);
    expect(framed.view.lon).toBeCloseTo(2.345, 3);
    // Close enough for limits 18 km wide to fill the view: far below the 300 km of a sea.
    expect(framed.view.altitudeKm).toBeGreaterThan(20);
    expect(framed.view.altitudeKm).toBeLessThan(45);
    // A village's limits: no closer than a few kilometres.
    const hamlet = [
      [
        [2.33, 48.87],
        [2.331, 48.87],
        [2.331, 48.871],
        [2.33, 48.87],
      ],
    ];
    expect(markDraw(mark('C1'), names, {}, hamlet).view.altitudeKm).toBe(5);
    // Limits are a city's: a river is drawn by its course whatever is passed.
    expect(markDraw(mark('r9'), names, {}, limits).draw.boundary).toBeUndefined();
  });

  it('neighbouring cities are framed together from close by', () => {
    const bogor = { id: 'osm-r1', name: 'Bogor', kind: 'c' as const, lat: -6.59, lon: 106.79 };
    const depok = { id: 'osm-r2', name: 'Depok', kind: 'c' as const, lat: -6.4, lon: 106.82 };
    const square = (lon: number, lat: number) => [
      [
        [lon - 0.08, lat - 0.08],
        [lon + 0.08, lat - 0.08],
        [lon + 0.08, lat + 0.08],
        [lon - 0.08, lat + 0.08],
        [lon - 0.08, lat - 0.08],
      ],
    ];
    const view = marksView(
      [bogor, depok],
      [],
      {},
      {
        'osm-r1': square(106.79, -6.59),
        'osm-r2': square(106.82, -6.4),
      },
    )!;
    expect(view.lat).toBeCloseTo(-6.495, 2);
    expect(view.altitudeKm).toBeGreaterThan(50);
    expect(view.altitudeKm).toBeLessThan(120);
    // Without limits: both pins in one view, still closer than a sea is framed from.
    expect(marksView([bogor, depok], [], {})!.altitudeKm).toBeLessThan(120);
  });

  it('several marks in one answer are framed together', () => {
    const lake = { id: 'l1', name: 'Lake Victoria', kind: 'l' as const, lat: -1, lon: 33 };
    const desert = { id: 'd1', name: 'Sahara', kind: 'd' as const, lat: 23, lon: 13 };
    const shapes = {
      l1: [
        [
          [31.5, -3],
          [34, -3],
          [34, 0.5],
          [31.5, 0.5],
        ],
      ],
      d1: [
        [
          [-15, 15],
          [35, 15],
          [35, 32],
          [-15, 32],
        ],
      ],
    };
    const view = marksView([lake, desert], [], shapes)!;
    // Between them, far enough out for both.
    expect(view.lat).toBeGreaterThan(5);
    expect(view.lat).toBeLessThan(20);
    expect(view.altitudeKm).toBeGreaterThan(5000);
    expect(marksView([], [], shapes)).toBeNull();
  });
});
