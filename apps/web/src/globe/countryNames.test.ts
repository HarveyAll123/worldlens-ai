import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { countryNames, SAME_SPOT_KM } from './countryNames';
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
});
