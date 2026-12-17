import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  claimOrder,
  countryNames,
  giveWay,
  NAME_LEAVE,
  NAME_RETURN,
  SAME_SPOT_KM,
} from './countryNames';
import { activeOn, parseOhmIndex, polityLabels } from './ohm';

const at = (name: string, lon: number, lat: number, area: number) => ({ name, lon, lat, area });
const names = (list: Array<{ name: string }>) => list.map((c) => c.name);

describe('country names', () => {
  it('writes each name once, at its largest part, the largest countries first', () => {
    const picked = countryNames(
      [
        at('Chile', -70, -30, 300),
        at('Chile', -70, -53, 20),
        at('Peru', -75, -10, 150),
        at('Bolivia', -64, -17, 120),
        at('Speck', 0, 0, 1),
      ],
      2,
    );
    expect(picked).toEqual([at('Chile', -70, -30, 300), at('Peru', -75, -10, 150)]);
  });

  it('writes one name on a spot two polities share: the smaller, in the larger one’s place', () => {
    // An umbrella territory named on its largest colony, both on the colony's heart: one
    // smudge of two names. The colony's name stays (a click there opens the colony).
    const candidates = [
      at('British Western Pacific Territories', 160.04, -9.61, 9576),
      at('Territory of Papua', 147, -7, 300),
      at('British Solomon Islands Protectorate', 160.04, -9.61, 110),
    ];
    expect(names(countryNames(candidates, 1))).toEqual(['British Solomon Islands Protectorate']);
    expect(names(countryNames(candidates, 3))).toEqual([
      'British Solomon Islands Protectorate',
      'Territory of Papua',
    ]);
    // A state and its occupation zone, 9 km apart.
    expect(
      names(
        countryNames(
          [at('Denmark', 9.28, 56.38, 2593), at('German Occupation Zone-Denmark', 9.35, 56.45, 18)],
          5,
        ),
      ),
    ).toEqual(['German Occupation Zone-Denmark']);
  });

  it('keeps the first of two equal polities on one spot, and spots across ±180', () => {
    // The same land mapped twice under two names (Ashanti, 1901–1957).
    expect(
      names(
        countryNames(
          [at('Colony of Ashanti', -1.6, 6.9, 10), at('Ashanti Colony', -1.6, 6.9, 10)],
          5,
        ),
      ),
    ).toEqual(['Colony of Ashanti']);
    expect(
      names(countryNames([at('East', 179.95, -17, 30), at('West', -179.98, -17.05, 20)], 5)),
    ).toEqual(['West']);
  });

  it('names neighbours further apart than one spot, however small', () => {
    // About 60 km apart (a degree of longitude at 57°N is 60 km).
    const pair = [at('A', 10, 57, 8), at('B', 11, 57, 5)];
    expect(SAME_SPOT_KM).toBeLessThan(60);
    expect(names(countryNames(pair, 5))).toEqual(['A', 'B']);
    expect(countryNames(pair, 0)).toEqual([]);
  });
});

describe('country names on screen', () => {
  const box = (x: number, y: number, width = 100) => ({ x, y, width, height: 18 });
  const shown = (...boxes: ReturnType<typeof box>[]) =>
    boxes.map((b) => ({ box: b, covered: false }));
  const written = (list: Array<{ covered: boolean }>) => list.map((n) => !n.covered);

  it('writes a name that would run into a larger country’s, written first, no more', () => {
    // A phone over western Europe: "United Kingdom" (larger, first) and "Kingdom of the
    // Netherlands" on one line, 500 km apart — their boxes overlap.
    const list = shown(box(100, 300, 110), box(190, 302, 170), box(100, 400));
    giveWay(list, []);
    expect(written(list)).toEqual([true, false, true]);
    // A name that gave way does not stop a later one: only written names do.
    const chain = shown(box(0, 0), box(90, 0), box(185, 0));
    giveWay(chain, []);
    expect(written(chain)).toEqual([true, false, true]);
  });

  it('lets the name with more land claim its place first, whatever its bbox', () => {
    // The Kingdom of the Netherlands' bbox runs to Aruba, thirty times the United Kingdom's.
    const uk = { ...at('United Kingdom', -2, 54, 110), land: 240_000 };
    const nl = { ...at('Kingdom of the Netherlands', 5.5, 52.5, 3247), land: 36_000 };
    const named = countryNames([uk, nl], 5);
    expect(names(named)).toEqual(['Kingdom of the Netherlands', 'United Kingdom']);
    expect(names(claimOrder(named))).toEqual(['United Kingdom', 'Kingdom of the Netherlands']);
    // Modern borders give no land: their order, by each part's own area, stands.
    expect(names(claimOrder([at('A', 0, 0, 9), at('B', 5, 5, 3)]))).toEqual(['A', 'B']);
    // Islands too small for the land data (0) come after any land, before a name without one.
    const isles = { ...at('Isles', 0, 0, 50), land: 0 };
    expect(names(claimOrder([at('Old', 9, 9, 99), isles, uk]))).toEqual([
      'United Kingdom',
      'Isles',
      'Old',
    ]);
  });

  it('gives way to events’ markers and titles before anything else', () => {
    const list = shown(box(0, 0), box(300, 0));
    giveWay(list, [box(20, 5, 10)]);
    expect(written(list)).toEqual([false, true]);
  });

  it('needs more room to come back than to stay, so it does not flicker', () => {
    // 3 px apart: one written stays (it leaves within NAME_LEAVE), one that gave way stays
    // away until NAME_RETURN px are free.
    const gap = NAME_LEAVE + 2;
    expect(gap).toBeLessThan(NAME_RETURN);
    const stays = [{ box: box(0, 0), covered: false }];
    giveWay(stays, [box(100 + gap, 0)]);
    expect(stays[0]!.covered).toBe(false);
    const away = [{ box: box(0, 0), covered: true }];
    giveWay(away, [box(100 + gap, 0)]);
    expect(away[0]!.covered).toBe(true);
    giveWay(away, [box(100 + NAME_RETURN + 1, 0)]);
    expect(away[0]!.covered).toBe(false);
  });
});

describe('country names on the bundled OpenHistoricalMap borders', () => {
  const file = path.resolve(__dirname, '../../public/data/ohm/polities.json');
  const index = parseOhmIndex(JSON.parse(readFileSync(file, 'utf8')));
  const written = (day: string) =>
    new Set(names(countryNames(polityLabels(activeOn(index.polities, day)), 1000)));

  it('writes one name where two polities are named on one spot: the more specific', () => {
    const cases: Array<[string, string, string]> = [
      ['1942-08-07', 'British Solomon Islands Protectorate', 'British Western Pacific Territories'],
      ['1880-01-01', 'Colony of Fiji', 'British Western Pacific Territories'],
      ['1898-04-25', 'Spanish Philippines', 'Captaincy General of the Philippines'],
      ['1900-01-01', 'French Protectorate of Tonkin', 'Indochinese Union'],
      ['1944-06-06', 'German Occupation Zone-Denmark', 'Denmark'],
    ];
    for (const [day, kept, left] of cases) {
      const on = written(day);
      expect(on.has(kept), `${kept} on ${day}`).toBe(true);
      expect(on.has(left), `${left} on ${day}`).toBe(false);
    }
  });

  it('lets the United Kingdom’s name stand before the Netherlands’, whose bbox runs to Aruba', () => {
    // Where the two run into each other on screen (a phone over western Europe), the
    // Netherlands' name gives way.
    for (const day of ['1912-07-01', '1941-07-01', '1950-07-01', '1989-11-09']) {
      const order = names(
        claimOrder(countryNames(polityLabels(activeOn(index.polities, day)), 1000)),
      );
      const uk = order.findIndex((n) => n.startsWith('United Kingdom'));
      expect(uk, day).toBeGreaterThanOrEqual(0);
      expect(uk, day).toBeLessThan(order.indexOf('Kingdom of the Netherlands'));
    }
  });
});
