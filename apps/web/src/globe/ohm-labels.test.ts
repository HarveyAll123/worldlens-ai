import { describe, expect, it } from 'vitest';
import { haversineKm, insidePolygon, type LonLat, type Poly } from '@worldlens/shared';
import {
  joinRings,
  landFrom,
  polityLabelPlaces,
  polityLabelPoints,
  polygonsFromRings,
  seatsFrom,
  type LabelledPolity,
  type PlaceRow,
} from '../../../../scripts/lib/ohm-labels';
import { polityAt, type OhmPolity } from './ohm';

/** A closed ring from corners. */
const ring = (...pts: LonLat[]): LonLat[] => [...pts, pts[0]!];
const box = (w: number, s: number, e: number, n: number): LonLat[] =>
  ring([w, s], [e, s], [e, n], [w, n]);

/** Coarse ways (flat [lon, lat …]) and polities over them, as polities.json has them. */
function world() {
  const coarse: number[][] = [];
  const way = (pts: LonLat[]) => coarse.push(pts.flat()) - 1;
  const polity = (name: string, start: string, end: string | null, ways: number[]) => {
    const xs = ways.flatMap((w) => coarse[w]!.filter((_, k) => k % 2 === 0));
    const ys = ways.flatMap((w) => coarse[w]!.filter((_, k) => k % 2 === 1));
    const bbox: [number, number, number, number] = [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ];
    return { name, start, end, ways, bbox } satisfies LabelledPolity;
  };
  return { coarse, way, polity };
}

/** The app's own test for "this point is in that polity" (clicks, following a country). */
const appSaysInside = (p: LabelledPolity, coarse: number[][], [lon, lat]: LonLat) => {
  const o = { ...p, wikidata: null, label: [0, 0], tier: 2 } as unknown as OhmPolity;
  return polityAt([o], coarse, lon, lat) === o;
};

describe('OpenHistoricalMap label points', () => {
  it('joins boundary ways end to end, whichever way round, into closed rings', () => {
    const rings = joinRings([
      [
        [2, 0],
        [2, 2],
      ],
      [
        [0, 0],
        [2, 0],
      ],
      [
        [0, 2],
        [2, 2],
      ], // reversed
      [
        [0, 2],
        [0, 0],
      ],
      box(5, 5, 6, 6), // already closed
    ]);
    expect(rings).toHaveLength(2);
    for (const r of rings) expect(r[0]).toEqual(r[r.length - 1]);
    expect(rings.map((r) => r.length).sort()).toEqual([5, 5]);
  });

  it('nests rings: a lake is a hole, an island in the lake is land again', () => {
    const polys = polygonsFromRings([box(2, 2, 8, 8), box(4, 4, 6, 6), box(0, 0, 10, 10)]);
    expect(polys).toHaveLength(2);
    const outer = polys.find((p) => p.length === 2)!;
    expect(insidePolygon(1, 1, outer)).toBe(true);
    expect(insidePolygon(3, 3, outer)).toBe(false);
    expect(polys.some((p) => p.length === 1 && insidePolygon(5, 5, p))).toBe(true);
  });

  it('labels a state on its home, not on a larger colony it held for part of the time', () => {
    // The Netherlands (small) held Suriname (larger) from 1848 to 1975 under the same name:
    // the label stays in Europe all along. The mean of all vertices was in the Atlantic.
    const w = world();
    const home = w.way(box(4, 51, 7, 53.5));
    const colony = w.way(box(-58, 2, -54, 6));
    const islands = w.way(box(-70, 12, -69.5, 12.5));
    const states = [
      w.polity('Kingdom', '1815', '1848', [home]),
      w.polity('Kingdom', '1848', '1975', [home, colony, islands]),
      w.polity('Kingdom', '1975', null, [home, islands]),
    ];
    const labels = polityLabelPoints(states, w.coarse, '2026-01-01');
    for (const at of labels)
      expect(insidePolygon(at![0], at![1], [box(4, 51, 7, 53.5)])).toBe(true);
    states.forEach((s, i) => expect(appSaysInside(s, w.coarse, labels[i]!)).toBe(true));
  });

  it('keeps the largest part when another was only held about as long', () => {
    // A one-year version whose largest part was a small outer island must not pull the
    // label of the next 50 years off the main island.
    const w = world();
    const main = w.way(box(0, 0, 4, 4));
    const outer = w.way(box(10, 0, 11, 1));
    const mainBefore = w.way(box(0, 0, 0.5, 0.5));
    const states = [
      w.polity('Islands', '1976', '1977', [outer, mainBefore]),
      w.polity('Islands', '1977', null, [main, outer]),
    ];
    const [, now] = polityLabelPoints(states, w.coarse, '2026-01-01');
    expect(insidePolygon(now![0], now![1], [box(0, 0, 4, 4)])).toBe(true);
  });

  it('labels the largest part when the state has a single version', () => {
    const w = world();
    const states = [
      w.polity('Empire', '1890', '1940', [w.way(box(0, 40, 4, 44)), w.way(box(-4, 20, 6, 30))]),
    ];
    const [at] = polityLabelPoints(states, w.coarse, '2026-01-01');
    expect(insidePolygon(at![0], at![1], [box(-4, 20, 6, 30)])).toBe(true);
  });

  it('never makes a wedge of Antarctica a colony’s home, but labels a territory lying only there', () => {
    // Madagascar 1955–1960 with Adélie Land, which has more land in the data than Madagascar:
    // the name goes on the island. A territory with nothing but its wedge is named on it.
    const w = world();
    const island = w.way(box(43, -25, 50, -12));
    const wedge = w.way(box(136, -85, 155, -66));
    const colony = w.polity('Colony', '1955', '1960', [island, wedge]);
    const territory = w.polity('Territory', '1955', null, [wedge]);
    const land = landFrom([
      [box(43.5, -24.5, 49.5, -12.5)] as Poly,
      [box(136, -85, 155, -66.5)] as Poly,
    ]);
    const [onColony, onTerritory] = polityLabelPoints(
      [colony, territory],
      w.coarse,
      '2026-01-01',
      land,
    );
    expect(insidePolygon(onColony![0], onColony![1], [box(43, -25, 50, -12)])).toBe(true);
    expect(onTerritory![1]).toBeLessThan(-66.5);
    expect(land.depth(onTerritory![0], onTerritory![1])).toBeGreaterThan(0);
  });

  it('labels the Kingdom of Sardinia on Piedmont once the court is back in Turin', () => {
    // OpenHistoricalMap's version of 1796–1815 holds only the island; the island, held
    // throughout, would keep the name after 1815 by the rule. Turin's part is named while it
    // holds Turin.
    const w = world();
    const island = w.way(box(8.1, 38.9, 9.8, 41.3));
    const piedmont = w.way(box(6.6, 43.8, 9.2, 46.4));
    const versions = [
      w.polity('Kingdom of Sardinia', '1796-05-15', '1815-06-09', [island]),
      w.polity('Kingdom of Sardinia', '1815-06-09', '1861-03-17', [island, piedmont]),
    ];
    const [before, after] = polityLabelPoints(versions, w.coarse, '2026-01-01');
    expect(insidePolygon(before![0], before![1], [box(8.1, 38.9, 9.8, 41.3)])).toBe(true);
    expect(insidePolygon(after![0], after![1], [box(6.6, 43.8, 9.2, 46.4)])).toBe(true);
    // The same shapes under another name follow the rule: the island.
    const other = versions.map((v) => ({ ...v, name: 'Kingdom' }));
    const [, ruled] = polityLabelPoints(other, w.coarse, '2026-01-01');
    expect(insidePolygon(ruled![0], ruled![1], [box(8.1, 38.9, 9.8, 41.3)])).toBe(true);
  });

  it('labels a territory of small islands on the island it was ruled from', () => {
    // Islands too small for the land data are ranked by area, which is mostly their waters: the
    // Cook Islands' largest are Penrhyn's, 1,371 km from Avarua. A capital in it decides.
    const w = world();
    const atoll = box(-158.3, -9.3, -157.7, -8.7);
    const rarotonga = box(-160, -21.4, -159.6, -21);
    const islands = w.polity('Islands', '1901', null, [w.way(atoll), w.way(rarotonga)]);
    const avarua: LonLat = [-159.78, -21.21];
    const another: LonLat = [151.21, -33.87]; // a city of the capital's name elsewhere
    const land = landFrom([[box(0, 0, 1, 1)] as Poly]); // none near these islands
    const at = (p: LabelledPolity, l = land) => polityLabelPoints([p], w.coarse, '2026', l)[0]!;
    const bySize = at(islands);
    expect(insidePolygon(bySize[0], bySize[1], [atoll])).toBe(true);
    const bySeat = at({ ...islands, seats: [another, avarua] });
    expect(insidePolygon(bySeat[0], bySeat[1], [rarotonga])).toBe(true);
    // Where the land data has a part's land, the land decides, as for any state.
    const landed = at(
      { ...islands, seats: [avarua] },
      landFrom([[box(-158.2, -9.2, -158, -9)] as Poly]),
    );
    expect(insidePolygon(landed[0], landed[1], [atoll])).toBe(true);
  });

  it('writes a name off a smaller polity mapped over its land, where it has room', () => {
    // OpenHistoricalMap maps claims over each other: New Spain's Comancheria. A click there
    // opens the smaller polity (polityAt), whose own name is written beside.
    const w = world();
    const claim = w.polity('Claim', '1795', '1803', [w.way(box(0, 0, 20, 10))]);
    const tribe = w.polity('Tribe', '1790', '1860', [w.way(box(4, 1, 12, 9))]);
    const land = landFrom([[box(-1, -1, 21, 11)] as Poly]);
    const label = (...ps: LabelledPolity[]) => polityLabelPoints(ps, w.coarse, '2026', land)[0]!;
    const inTribe = (at: LonLat) => appSaysInside(tribe, w.coarse, at);
    // Alone, the name is at the heart of the land, in the tribe's.
    expect(inTribe(label(claim))).toBe(true);
    const moved = label(claim, tribe);
    expect(inTribe(moved)).toBe(false);
    expect(appSaysInside(claim, w.coarse, moved)).toBe(true);
    expect(moved[0]).toBeGreaterThan(12);
    // A polity mapped over it for less than half its time does not move it.
    const brief = { ...tribe, start: '1801', end: '1803' };
    expect(inTribe(label(claim, brief))).toBe(true);
    // Nor does one covering all but a strip of it: an umbrella over its colony (the British
    // Western Pacific Territories over the Solomon Islands) shares the colony's spot.
    const colony = w.polity('Colony', '1790', '1860', [w.way(box(0.3, 0.3, 19.7, 9.7))]);
    expect(appSaysInside(colony, w.coarse, label(claim, colony))).toBe(true);
  });

  it('keeps a name set by its seat near the seat when it moves off another’s land', () => {
    // New Spain 1795–1803: its mainland part ran to Louisiana and the Comanche lands. Off
    // Comancheria, the widest land left was in Arizona; the name goes back towards Mexico City.
    const w = world();
    const mainland = w.way(box(-118, 17, -88, 42));
    const comancheria = w.polity('Comancheria', '1790', '1860', [w.way(box(-112, 21, -92, 37))]);
    const land = landFrom([[box(-119, 16, -87, 43)] as Poly]);
    const mexico: LonLat = [-99.13, 19.43];
    const km = (at: LonLat) => haversineKm(at[1], at[0], mexico[1], mexico[0]);
    const label = (name: string) =>
      polityLabelPoints(
        [w.polity(name, '1795', '1803', [mainland]), comancheria],
        w.coarse,
        '2026',
        land,
      )[0]!;
    const free = label('Viceroyalty');
    expect(appSaysInside(comancheria, w.coarse, free)).toBe(false);
    expect(km(free)).toBeGreaterThan(1000);
    const seated = label('Viceroyalty of New Spain');
    expect(appSaysInside(comancheria, w.coarse, seated)).toBe(false);
    expect(km(seated)).toBeLessThan(1000);
  });

  it('gives the land each name is written on, none for islands too small for the land data', () => {
    const w = world();
    const state = w.polity('State', '1900', null, [w.way(box(0, 0, 2, 2))]);
    const islands = w.polity('Islands', '1900', null, [w.way(box(10, 10, 11, 11))]);
    const land = landFrom([[box(0, 0, 1, 2)] as Poly]); // the state's western half
    const [onState, onIslands] = polityLabelPlaces([state, islands], w.coarse, '2026', land);
    // 1° × 2° at the equator: about 24,700 km², two significant figures.
    expect(onState!.land).toBeGreaterThan(22_000);
    expect(onState!.land).toBeLessThan(27_000);
    expect(String(onState!.land)).toMatch(/^\d\d0+$/);
    expect(onIslands!.land).toBe(0);
  });

  it('finds a capital among the place names however either source spells it', () => {
    const places: PlaceRow[] = [
      ['C1', 'Victoria', -4.617, 55.45, 5, 'C'],
      ['c2', 'Victoria', 48.433, -123.35, 5, 'c'],
      ['r3', 'Victoria', -16.162, 131.134, 8, 'r'], // a river
      ['C4', "Saint George's", 12.053, -61.742, 5.1, 'C'],
      ['C5', "Nuku'alofa", -21.139, -175.221, 5, 'C'],
      ['i6', 'Rhodes', 36.133, 27.875, 5.4, 'i'], // an island, named like its town
    ];
    const seats = seatsFrom(
      {
        seychelles: { capitals: ['Victoria'] },
        windward: { capitals: ['Bridgetown', "St. George's"] },
        tonga: { capitals: ['Nukuʻalofa'] },
        aegean: { capitals: ['Rhodes'] },
        none: {},
      },
      places,
    );
    expect(seats('seychelles')).toEqual([
      [55.45, -4.617],
      [-123.35, 48.433],
    ]);
    expect(seats('windward')).toEqual([[-61.742, 12.053]]);
    expect(seats('tonga')).toEqual([[-175.221, -21.139]]);
    expect(seats('aegean')).toEqual([[27.875, 36.133]]);
    expect(seats('none')).toEqual([]);
    expect(seats(null)).toEqual([]);
  });

  it('puts the label on land when the boundary is drawn out to sea', () => {
    // A coastal state whose border runs 200 nautical miles out (Ecuador 1966–2012, Chile
    // 1952–1986): the widest place of the shape is at sea; with land known, the label is not.
    const w = world();
    const claim = w.polity('Coast', '1966', '2012', [w.way(box(-10, 0, 0, 6))]);
    // Land: the eastern 3° only.
    const land = landFrom([[box(-3, -1, 5, 7)] as Poly]);
    const [plain] = polityLabelPoints([claim], w.coarse, '2026-01-01');
    expect(land.depth(plain![0], plain![1])).toBeLessThan(0);
    const [at] = polityLabelPoints([claim], w.coarse, '2026-01-01', land);
    expect(land.depth(at![0], at![1])).toBeGreaterThan(0);
    expect(at![0]).toBeGreaterThan(-3);
    expect(appSaysInside(claim, w.coarse, at!)).toBe(true);
  });

  it('ranks parts by their land, so an empty sea zone does not win', () => {
    // An island group's large 200-mile zone (no land in the data) and the mainland's smaller
    // one with land in it: the label goes on the mainland.
    const w = world();
    const zone = w.way(box(-92, -3, -86, 3));
    const mainland = w.way(box(-81, -4, -76, 1));
    const state = w.polity('Coast', '1966', '2012', [zone, mainland]);
    const land = landFrom([[box(-80, -4.5, -70, 2)] as Poly]);
    const [at] = polityLabelPoints([state], w.coarse, '2026-01-01', land);
    expect(at![0]).toBeGreaterThan(-80);
    expect(at![0]).toBeLessThan(-76);
  });

  it('passes the app’s own inside test across ±180, and rounds to about a kilometre', () => {
    const w = world();
    const state = w.polity('Across', '1900', null, [
      w.way([
        [175, 60],
        [180, 60],
      ]),
      w.way([
        [-180, 60],
        [-170, 60],
        [-170, 70],
        [-180, 70],
      ]),
      w.way([
        [180, 70],
        [175, 70],
        [175, 60],
      ]),
    ]);
    const [at] = polityLabelPoints([state], w.coarse, '2026-01-01');
    expect(appSaysInside(state, w.coarse, at!)).toBe(true);
    expect(at![1]).toBeGreaterThan(60);
    expect(at![1]).toBeLessThan(70);
    for (const v of at!) expect(Math.round(v * 100) / 100).toBe(v);
  });

  it('gives no point for ways that enclose nothing', () => {
    const w = world();
    const line = w.polity('Line', '1900', null, [
      w.way([
        [0, 0],
        [1, 1],
      ]),
    ]);
    expect(polityLabelPoints([line], w.coarse, '2026-01-01')).toEqual([null]);
  });
});
