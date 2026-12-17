import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  activeOn,
  borderLines,
  flagFor,
  flagForPolity,
  followCountry,
  joinEnds,
  labelLand,
  landBorders,
  parseOhmIndex,
  polityAt,
  polityLabels,
  tilesInView,
  type OhmPolity,
  type Succession,
} from './ohm';

const polity = (name: string, start: string, end: string | null, ways: number[]): OhmPolity => ({
  name,
  start,
  end,
  wikidata: null,
  label: [0, 0],
  bbox: [0, 0, 1, 1],
  ways,
  tier: 2,
});

describe('OpenHistoricalMap dated borders', () => {
  // Ways: 1 Austria–Germany, 2 Austria–Switzerland, 3 Germany–Switzerland, 4 German coast.
  const austria = polity('Austria', '1922-10-01', '1938-03-13', [1, 2]);
  const reich36 = polity('German Reich', '1936-07-03', '1938-03-13', [1, 3, 4]);
  const reich38 = polity('German Reich', '1938-03-13', '1938-11-21', [2, 3, 4]);
  const swiss = polity('Switzerland', '1848', null, [2, 3]);
  const all = [austria, reich36, reich38, swiss];

  it('uses start ≤ day < end, with partial dates', () => {
    expect(activeOn(all, '1938-03-12').map((p) => p.name)).toEqual([
      'Austria',
      'German Reich',
      'Switzerland',
    ]);
    expect(activeOn(all, '1938-03-13')).toEqual([reich38, swiss]);
    expect(activeOn([polity('X', '1938', '1939', [])], '1938-01-01')).toHaveLength(1);
    expect(activeOn([polity('X', '1938', '1939', [])], '1939-01-01')).toHaveLength(0);
  });

  it('draws land borders only (shared by two active polities), not coastlines', () => {
    expect(landBorders(activeOn(all, '1938-03-12'))).toEqual([1, 2, 3]);
    // After the Anschluss the Austria–Germany border (1) is gone; 2 is now German–Swiss.
    expect(landBorders(activeOn(all, '1938-03-13'))).toEqual([2, 3]);
  });

  it('draws inland one-sided borders, never coastlines or lines at sea, and one copy of a doubled border', () => {
    // 0 shared (land), 1 shared at sea, 2 one-sided coastline, 3 one-sided inland (neighbour
    // missing), 4 and 5: the same border mapped separately by A and B.
    const coarse = [
      [0, 0, 0, 1],
      [5, 0, 5, 1],
      [9, 0, 9, 1],
      [20, 0, 20, 1],
      [30, 0, 30, 0.5, 30, 1],
      [30.01, 0, 30.01, 0.5, 30.01, 1],
    ];
    const classes = '201222';
    const a = polity('A', '1900', null, [0, 1, 2, 3, 4]);
    const b = polity('B', '1900', null, [0, 1, 5]);
    expect(landBorders([a, b], coarse, classes)).toEqual([0, 3, 4]);
    expect(landBorders([a, b])).toEqual([0, 1]); // without classes: shared ways only
  });

  it('decodes delta-encoded way lists', () => {
    const idx = parseOhmIndex({
      retrieved: '2026-10-15',
      tileDeg: 30,
      tiles: ['6_4'],
      polities: [['A', '1900', null, 'Q1', [1, 2], [0, 0, 3, 3], [5, 2, 10]]],
    });
    expect(idx.polities[0]!.ways).toEqual([5, 7, 17]);
    expect(idx.tiles.has('6_4')).toBe(true);
  });

  it('prefers detailed geometry and culls lines far from the view', () => {
    const coarse = [
      [0, 0, 1, 1],
      [100, 10, 101, 11],
    ];
    const fine = new Map([[0, [0, 0, 0.5, 0.6, 1, 1]]]);
    const lines = borderLines([0, 1], coarse, fine);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.geometry.coordinates).toHaveLength(3);
    expect(borderLines([0, 1], coarse, fine, '-1,-1,2,2')).toHaveLength(1);
  });

  it('joins lines that meet end to end into one, but not where three meet', () => {
    // a, b (drawn the other way) and c run on from each other; d, e and f meet at (5, 5).
    const a = [0, 0, 1, 0];
    const b = [2, 0, 1, 0];
    const c = [2, 0, 3, 0, 3, 1];
    const d = [5, 5, 6, 5];
    const e = [5, 5, 5, 6];
    const f = [4, 5, 5, 5];
    expect(joinEnds([a, b, c, d, e, f])).toEqual([[0, 0, 1, 0, 2, 0, 3, 0, 3, 1], d, e, f]);
    // Round a loop, each line once; a line closed on itself stays as it is.
    expect(
      joinEnds([
        [10, 0, 11, 0],
        [11, 0, 11, 1],
        [11, 1, 10, 0],
      ]),
    ).toEqual([[11, 0, 11, 1, 10, 0, 11, 0]]);
    expect(joinEnds([[0, 0, 1, 0, 1, 1, 0, 0]])).toEqual([[0, 0, 1, 0, 1, 1, 0, 0]]);
    const lines = borderLines([0, 1], [a, b], new Map());
    expect(lines.map((l) => l.geometry.coordinates)).toEqual([
      [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
    ]);
  });

  it('finds detail tiles in view, across the antimeridian too', () => {
    const idx = parseOhmIndex({
      retrieved: '',
      tileDeg: 30,
      tiles: ['6_4', '7_4', '0_4', '11_4'],
      polities: [],
    });
    expect(tilesInView('5,45,25,55', idx).sort()).toEqual(['6_4']);
    expect(tilesInView('170,40,-170,50', idx).sort()).toEqual(['0_4', '11_4']);
    expect(tilesInView(null, idx)).toEqual([]);
  });

  it('labels the polities in view, largest first', () => {
    const big = {
      ...polity('Big', '1900', null, []),
      label: [10, 50] as [number, number],
      bbox: [0, 40, 20, 60] as [number, number, number, number],
    };
    const small = {
      ...polity('Small', '1900', null, []),
      label: [12, 48] as [number, number],
      bbox: [11, 47, 13, 49] as [number, number, number, number],
    };
    const away = { ...polity('Away', '1900', null, []), label: [120, 30] as [number, number] };
    expect(polityLabels([small, big, away], '0,40,30,60').map((l) => l.name)).toEqual([
      'Big',
      'Small',
    ]);
  });

  it('gives each name the land it is written on, where the index records it', () => {
    // A third number after the label point (scripts/lib/ohm-labels.ts).
    const isles = { ...polity('Isles', '1900', null, []), label: [10, 50, 0] };
    const land = { ...polity('Land', '1900', null, []), label: [12, 48, 36_000] };
    const old = polity('Old', '1900', null, []);
    for (const p of [isles, land, old]) p.bbox = [0, 40, 20, 60];
    const all = [isles, land, old] as OhmPolity[];
    expect(polityLabels(all).map((l) => [l.name, l.land])).toEqual([
      ['Isles', 0],
      ['Land', 36_000],
      ['Old', undefined],
    ]);
    expect(labelLand(old)).toBeUndefined();
  });
});

describe('flags follow their own dates', () => {
  const p = { start: '1800', end: null };
  const reich: Array<[string, string | null, string | null, boolean]> = [
    ['imperial.svg', '1871-04-16', '1919-04-11', true],
    ['weimar.svg', '1919-04-11', '1933-03-12', false],
    ['interim.svg', '1933-03-12', '1935-09-15', false],
    ['nazi.svg', '1935-09-15', '1945-09-20', false],
  ];
  it('picks the flag in use on the day', () => {
    expect(flagFor(reich, p, '1900-01-01')?.file).toBe('imperial.svg');
    expect(flagFor(reich, p, '1934-06-01')?.file).toBe('interim.svg');
    expect(flagFor(reich, p, '1941-07-01')?.file).toBe('nazi.svg');
  });
  it('never shows an undated (current) flag for an era before the dated ones end', () => {
    const flags: Array<[string, string | null, string | null, boolean]> = [
      ['old.svg', '1924', '1960', false],
      ['current.svg', null, null, true],
    ];
    expect(flagFor(flags, p, '1950-01-01')?.file).toBe('old.svg');
    expect(flagFor(flags, p, '1990-01-01')?.file).toBe('current.svg');
    expect(flagFor(flags, p, '1850-01-01')).toBeNull();
  });
  it('falls back to the nearest flag within five years, marked as such', () => {
    const f = flagFor([['later.svg', '1903', null, false]], p, '1900-01-01');
    expect(f).toMatchObject({ file: 'later.svg', nearest: true });
    expect(flagFor([['much-later.svg', '1920', null, false]], p, '1900-01-01')).toBeNull();
  });
  it('uses a related state when a period item lists no flag, naming whose flag it is', () => {
    const items = {
      Q1: { label: 'Fascist Italy', flags: [], related: ['Q2'] },
      Q2: {
        label: 'Kingdom of Italy',
        flags: [['italy.svg', '1861', '1947', false]] as Array<
          [string, string | null, string | null, boolean]
        >,
      },
    };
    expect(flagForPolity(items, 'Q1', p, '1941-07-01')).toMatchObject({
      file: 'italy.svg',
      owner: 'Kingdom of Italy',
    });
    expect(flagForPolity(items, 'Q1', p, '1960-01-01')).toBeNull();
  });
});

describe('the bundled OpenHistoricalMap snapshot', () => {
  // Vitest provides __dirname in test modules.
  const file = path.resolve(__dirname, '../../public/data/ohm/polities.json');
  const index = parseOhmIndex(JSON.parse(readFileSync(file, 'utf8')));
  const names = (day: string) => new Set(activeOn(index.polities, day).map((p) => p.name));

  it('changes on the exact day: the Anschluss, 13 March 1938', () => {
    expect(names('1938-03-12').has('Austria')).toBe(true);
    expect(names('1938-03-13').has('Austria')).toBe(false);
    expect(names('1938-03-13').has('German Reich')).toBe(true);
  });

  it('covers wars beyond Europe and the present day', () => {
    expect(names('1968-01-01').has('Biafra')).toBe(true);
    expect(names('1970-02-01').has('Biafra')).toBe(false);
    expect(names('1940-01-01').has('Manchukuo')).toBe(true);
    expect(activeOn(index.polities, '2026-01-01').length).toBeGreaterThan(150);
    expect(landBorders(activeOn(index.polities, '1941-07-01')).length).toBeGreaterThan(1000);
  });

  it('draws a day’s thousands of border pieces as a few hundred lines, every piece once', () => {
    const coarse = JSON.parse(
      readFileSync(path.resolve(__dirname, '../../public/data/ohm/ways-coarse.json'), 'utf8'),
    ) as { ways: number[][]; classes: string };
    const ways = landBorders(activeOn(index.polities, '1815-06-18'), coarse.ways, coarse.classes);
    const lines = borderLines(ways, coarse.ways, new Map());
    // Each line costs the globe a material, every frame: thousands made phones stutter.
    expect(ways.length).toBeGreaterThan(5000);
    expect(lines.length).toBeLessThan(ways.length / 4);
    // The same segments, either way round, as many times each.
    const segments = (all: number[][][]) => {
      const out: string[] = [];
      for (const l of all)
        for (let i = 1; i < l.length; i++) {
          const [p, q] = [String(l[i - 1]), String(l[i])];
          if (p !== q) out.push(p < q ? `${p} ${q}` : `${q} ${p}`);
        }
      return out.sort();
    };
    const pieces = ways
      .map((w) => coarse.ways[w]!)
      .filter((flat) => flat.length >= 4)
      .map((flat) => flat.flatMap((v, i) => (i % 2 ? [] : [[v, flat[i + 1]!]])));
    // borderLines draws LineStrings only.
    const drawn = lines.map((l) => l.geometry.coordinates as number[][]);
    expect(segments(drawn)).toEqual(segments(pieces));
  });
});

describe('country names on the bundled snapshot', () => {
  const dir = path.resolve(__dirname, '../../public/data/ohm');
  const read = (f: string) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const index = parseOhmIndex(read('polities.json'));
  const coarse = (read('ways-coarse.json') as { ways: number[][] }).ways;
  const label = (name: string, day: string) => {
    const p = activeOn(index.polities, day).find((q) => q.name === name);
    if (!p) throw new Error(`${name} not in force on ${day}`);
    return p.label;
  };
  const within = ([lon, lat]: [number, number], [w, s, e, n]: number[]) =>
    lon >= w! && lon <= e! && lat >= s! && lat <= n!;

  it('records the land of every name written from an area', () => {
    // The few without one keep the mean of their vertices (ways that enclose nothing).
    const without = index.polities.filter((p) => labelLand(p) === undefined);
    expect(without.length).toBeLessThanOrEqual(7);
    expect(
      labelLand(activeOn(index.polities, '2020-01-01').find((p) => p.name === 'Maldives')!),
    ).toBe(0);
  });

  it("puts every country's name inside its own borders", () => {
    // By the app's own test (clicks, a selected country following the timeline). Left: specks
    // whose rounded bbox misses their own ways (Gibraltar, Couto Misto, concessions in Tianjin,
    // Milan 1848 …) and ways that enclose no area (Vatican City, a lone boundary line).
    const outside = index.polities.filter(
      (p) => polityAt([p], coarse, p.label[0], p.label[1]) !== p,
    );
    expect(outside.length).toBeLessThanOrEqual(13);
    for (const p of outside)
      expect(p.bbox[2] - p.bbox[0] < 0.2 || p.bbox[3] - p.bbox[1] < 0.2, p.name).toBe(true);
  });

  it('writes the Kingdom of the Netherlands over the Netherlands, not the Bay of Biscay', () => {
    // Its Caribbean islands (and Suriname and New Guinea, larger than the Netherlands) pulled
    // the mean of its vertices into the Atlantic: on the 1989 globe, over the Bay of Biscay.
    const netherlands = [3.3, 50.7, 7.3, 53.6];
    for (const day of ['1914-07-01', '1938-07-01', '1955-01-01', '1970-01-01', '1989-11-09'])
      expect(within(label('Kingdom of the Netherlands', day), netherlands), day).toBe(true);
  });

  it('labels other scattered states on their main land', () => {
    const france = [-1.5, 43.5, 6.5, 49.5];
    expect(within(label('French Republic', '1914-07-01'), france)).toBe(true);
    expect(within(label('France', '1958-01-01'), france)).toBe(true);
    expect(within(label('France', '1989-11-09'), france)).toBe(true);
    const portugal = [-9.5, 37, -6.2, 42.2];
    expect(within(label('Portugal', '1960-01-01'), portugal)).toBe(true);
    expect(within(label('Portugal', '1989-11-09'), portugal)).toBe(true);
    expect(within(label('Denmark', '1914-07-01'), [8, 54.5, 12.7, 57.8])).toBe(true);
    expect(within(label('Norway', '1989-11-09'), [4.5, 57.9, 31.5, 71.2])).toBe(true);
    // Across ±180, and away from the islands of a 200-mile claim (the Galápagos).
    expect(within(label('Fiji', '1989-11-09'), [176.8, -19.3, 180, -16])).toBe(true);
    expect(within(label('New Zealand', '1989-11-09'), [166, -47.5, 178.6, -34])).toBe(true);
    expect(within(label('Ecuador', '1989-11-09'), [-81, -5, -75.2, 1.5])).toBe(true);
    expect(within(label('Chile', '1960-01-01'), [-76, -56, -66.4, -17.5])).toBe(true);
    // Not on a colony that outlasted the home under the same name (scripts/lib/ohm-labels.ts).
    expect(within(label('French State', '1941-06-01'), france)).toBe(true);
    expect(within(label('Denmark–Norway', '1800-01-01'), [4.5, 54.5, 31.5, 71.2])).toBe(true);
    // On Mexico, not on Cuba — nor, while its mainland part ran to Louisiana (1795–1803), on
    // the Comanche lands OpenHistoricalMap maps over it.
    const mexico = [-117.2, 14.5, -86.7, 32.8];
    expect(within(label('Viceroyalty of New Spain', '1800-01-01'), mexico)).toBe(true);
    expect(within(label('Viceroyalty of New Spain', '1810-01-01'), mexico)).toBe(true);
  });

  it('writes a name where a click opens that country, not a smaller one mapped over it', () => {
    // OpenHistoricalMap maps claims over each other, and a click opens the smallest polity
    // holding the point (polityAt): New Spain's and Texas's names were on Comancheria,
    // Bolivia's on Paraguay's Chaco.
    const cases: Array<[string, string]> = [
      ['Viceroyalty of New Spain', '1800-01-01'],
      ['Republic of Texas', '1840-01-01'],
      ['Bolivia', '1830-01-01'],
      ['United Provinces of the Río de la Plata', '1822-01-01'],
      ['Viceroyalty of Peru', '1816-01-01'],
      ['Democratic Federal Yugoslavia', '1945-01-01'],
    ];
    for (const [name, day] of cases) {
      const active = activeOn(index.polities, day);
      const [lon, lat] = label(name, day);
      expect(polityAt(active, coarse, lon, lat)?.name, `${name} ${day}`).toBe(name);
    }
  });

  it('names no country on Antarctica, nor on a far island it was not ruled from', () => {
    // Only a territory lying wholly south of 60°S is named there. Here the claims are parts of
    // a colony (Madagascar's Adélie Land) or of Australia.
    const onIce = index.polities.filter((p) => p.label[1] < -60 && p.bbox[3] >= -60);
    expect(onIce.map((p) => `${p.name} ${p.start}`)).toEqual([]);
    const madagascar = [43, -25.7, 50.6, -11.9];
    expect(within(label('Colony of Madagascar and Dependencies', '1930-01-01'), madagascar)).toBe(
      true,
    );
    expect(within(label('Colony of Madagascar', '1957-06-01'), madagascar)).toBe(true);
    // On Saint Helena (Jamestown), not on Tristan da Cunha's larger waters.
    const stHelena = [-5.9, -16.1, -5.5, -15.8];
    expect(
      within(label('Saint Helena, Ascension and Tristan da Cunha', '2026-01-01'), stHelena),
    ).toBe(true);
    // Territories of small islands on the island holding their capital, not on the atoll or
    // chain with the widest waters (Penrhyn, Aldabra, the Amirantes, the Tuamotus …).
    const ruledFrom: Array<[string, string, number[]]> = [
      ['Cook Islands', '1950-01-01', [-159.9, -21.3, -159.7, -21.1]], // Rarotonga
      ['Cook Islands', '2020-01-01', [-159.9, -21.3, -159.7, -21.1]],
      ['Seychelles', '1976-10-01', [55.3, -4.9, 55.6, -4.5]], // Mahé
      ['Seychelles', '2020-01-01', [55.3, -4.9, 55.9, -4.2]], // Mahé, Praslin, La Digue
      ['Micronesia', '2020-01-01', [158.1, 6.7, 158.4, 7.1]], // Pohnpei
      ['French Polynesia', '2020-01-01', [-149.7, -17.9, -149.1, -17.4]], // Tahiti
      ['French Establishments in Oceania', '1930-01-01', [-149.7, -17.9, -149.1, -17.4]],
      ['Italian Islands of the Aegean', '1930-01-01', [27.6, 35.8, 28.3, 36.5]], // Rhodes
      ['Marshall Islands', '1980-01-01', [171, 7, 171.5, 7.3]], // Majuro
      ['British Windward Islands', '1850-01-01', [-59.7, 13, -59.4, 13.4]], // Barbados
      ['British Windward Islands', '1900-01-01', [-61.85, 11.95, -61.55, 12.3]], // Grenada
      ['Saint Christopher–Nevis–Anguilla–Virgin Islands', '1820-01-01', [-62.9, 17, -62.5, 17.5]],
    ];
    for (const [name, day, island] of ruledFrom)
      expect(within(label(name, day), island), `${name} ${day}`).toBe(true);
  });

  it('names a state on the part it was ruled from', () => {
    // Sardinia: from Turin again after 1814 (Piedmont, then the Italy it united); from Cagliari
    // while France held Piedmont.
    const piedmont = [6.6, 43.8, 9.3, 46.5];
    expect(within(label('Kingdom of Sardinia', '1816-06-01'), piedmont)).toBe(true);
    expect(within(label('Kingdom of Sardinia', '1848-03-24'), piedmont)).toBe(true);
    expect(within(label('Kingdom of Sardinia', '1860-01-01'), piedmont)).toBe(true);
    expect(within(label('Kingdom of Sardinia', '1861-01-01'), [6.6, 37.9, 18.6, 46.6])).toBe(true);
    expect(within(label('Kingdom of Sardinia', '1805-01-01'), [8.1, 38.8, 9.9, 41.3])).toBe(true);
    // Portugal–Brazil: from Rio de Janeiro until 1821; Portugal alone kept the name to 1825.
    const kingdom = 'United Kingdom of Portugal, Brazil and the Algarves';
    expect(within(label(kingdom, '1818-01-01'), [-74, -34, -34.8, 5.3])).toBe(true);
    expect(within(label(kingdom, '1823-01-01'), [-9.6, 36.9, -6.2, 42.2])).toBe(true);
  });
});

describe('a selected country follows the timeline', () => {
  const dir = path.resolve(__dirname, '../../public/data/ohm');
  const read = (f: string) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  const index = parseOhmIndex(read('polities.json'));
  const succession = read('succession.json').items as Succession;
  const coarse = (read('ways-coarse.json') as { ways: number[][] }).ways;
  const at = (name: string, day: string) => {
    const p = activeOn(index.polities, day).find((q) => q.name === name);
    if (!p) throw new Error(`${name} not in force on ${day}`);
    return p;
  };
  const follow = (name: string, from: string, to: string) =>
    followCountry(at(name, from), index.polities, succession, to, coarse);
  const lands = (r: ReturnType<typeof follow>) =>
    r.kind === 'switch' ? `${r.polity.name} ${r.polity.start}` : r.kind;

  it('stays while the selected borders are in force', () => {
    expect(follow('German Reich', '1941-09-01', '1943-01-01').kind).toBe('keep');
  });

  it('moves to the same country’s borders of the day (Nazi Germany → Weimar Republic)', () => {
    const r = follow('German Reich', '1941-09-01', '1930-06-01');
    expect(r).toMatchObject({ kind: 'switch', how: 'same' });
    expect(lands(r)).toBe('German Reich 1922-06-20');
    // The German Empire (another Wikidata id) is the same country in Wikidata's terms.
    expect(lands(follow('German Reich', '1930-06-01', '1910-01-01'))).toBe(
      'German Reich 1890-07-01',
    );
  });

  it('moves to a successor going forward, a predecessor going back', () => {
    const zone = follow('German Reich', '1941-09-01', '1946-06-01');
    expect(zone).toMatchObject({ kind: 'switch', how: 'successor' });
    expect(lands(zone)).toMatch(/occupation zone in Germany/);
    expect(
      lands(follow('American occupation zone in Germany', '1947-01-01', '1951-01-01')),
    ).toMatch(/^West Germany/);
    expect(lands(follow('Soviet Union', '1980-01-01', '1995-01-01'))).toMatch(/^Russia/);
    const back = follow('West Germany', '1950-01-01', '1947-06-01');
    expect(back).toMatchObject({ kind: 'switch', how: 'predecessor' });
  });

  it('keeps the selection over a short hole in the data', () => {
    // Kingdom of Prussia: no version between 20 Sep and 1 Oct 1866.
    expect(follow('Kingdom of Prussia', '1866-06-01', '1866-09-25').kind).toBe('keep');
  });

  it('closes when nothing continues the country', () => {
    const island = (name: string, start: string, end: string | null, ways: number[]) => ({
      ...polity(name, start, end, ways),
      wikidata: name,
    });
    const gone = island('Q1', '1900', '1910', [1, 2]);
    const other = {
      ...island('Q2', '1905', null, [3, 4]),
      bbox: [5, 5, 6, 6] as OhmPolity['bbox'],
    };
    expect(followCountry(gone, [gone, other], {}, '1920-01-01').kind).toBe('close');
    // …but a neighbour that took over most of its border continues it.
    const heir = island('Q3', '1910', null, [1, 2, 5]);
    expect(followCountry(gone, [gone, heir], {}, '1920-01-01')).toMatchObject({
      kind: 'switch',
      how: 'border',
    });
  });
});
