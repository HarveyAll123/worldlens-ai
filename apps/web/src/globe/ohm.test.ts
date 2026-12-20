import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACES } from '@worldlens/shared/geo-data';
import {
  activeOn,
  borderLines,
  detailBounds,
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
  type OhmWays,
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

  it('keeps the landward pieces of maritime limits and shared coastal rivers', () => {
    const a = polity('A', '1900', null, [0, 1, 2]);
    const b = polity('B', '1900', null, [0, 1]);
    expect(landBorders([a, b], undefined, '011222', { 0: [3], 1: [4], 2: [5] })).toEqual([1, 3, 5]);
    expect(landBorders([a], undefined, '011222', { 0: [3], 1: [4], 2: [5] })).toEqual([3, 4, 5]);
  });

  it('preserves a short branch at a junction and a neighbouring line with a distinct end', () => {
    const a = polity('A', '1900', null, [0]);
    const b = polity('B', '1900', null, [1, 2]);
    const lines = [
      [0, 0, 1, 0],
      [0, 0, 0.85, 0, 1, 0.09],
      [0.4, 0, 0.4, 0.004],
    ];
    expect(landBorders([a, b], lines, '222')).toEqual([0, 1, 2]);
  });

  it('picks either side of a date-line island, ignoring a stray open line', () => {
    const island = polity('Island', '1900', null, [0, 1]);
    island.bbox = [-179, -1, 179, 1];
    const lines = [
      [179, -1, -179, -1, -179, 1, 179, 1, 179, -1],
      [5, -1, 5, 1],
    ];
    for (const x of [-179.5, 179.5]) expect(polityAt([island], lines, x, 0)).toBe(island);
    expect(polityAt([island], lines, 0, 0)).toBeNull();
  });

  it('picks and draws a bend outside the simplified outline once the fine tile arrives', () => {
    const country = polity('Coast', '1900', null, [0]);
    country.bbox = [0, 0, 1, 1];
    const coarse = [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0]];
    const fine = new Map([[0, [0, 0, 1, 0, 1.015, 0.5, 1, 1, 0, 1, 0, 0]]]);
    expect(polityAt([country], coarse, 1.01, 0.5)).toBeNull();
    expect(polityAt([country], coarse, 1.01, 0.5, fine)).toBe(country);
    expect(borderLines([0], coarse, fine, '1.009,0.49,1.02,0.51')).toHaveLength(1);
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

  it('reuses nearby views while keeping both sides of the date line in detail', () => {
    const view = detailBounds('179.13,2.14,-179.27,3.26');
    expect(view).toBe('179,2,-179.25,3.5');
    expect(detailBounds('179.15,2.16,-179.28,3.28')).toBe(view);
    const ways = [
      [179.5, 2, 179.6, 3],
      [-179.5, 2, -179.6, 3],
      [0, 2, 0, 3],
    ];
    expect(borderLines([0, 1, 2], ways, new Map(), view)).toHaveLength(2);
    expect(detailBounds(null)).toBeNull();
    expect(detailBounds('-180,-90,180,90')).toBe('-180,-90,180,90');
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
    expect(tilesInView('27,47,28,48', idx, { '7_4': [[27.5, 47, 32, 50]] }).sort()).toEqual([
      '6_4',
      '7_4',
    ]);
    expect(tilesInView('10,47,11,48', idx, { '7_4': [[27.5, 47, 32, 50]] })).toEqual(['6_4']);
    expect(tilesInView('177,48,-178,49', idx, { '7_4': [[-179, 46, -173, 49]] }).sort()).toEqual([
      '0_4',
      '11_4',
      '7_4',
    ]);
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
  it('hands the Sinai outline over without leaving a one-day gap', () => {
    const data: OhmWays = JSON.parse(
      readFileSync(path.resolve(__dirname, '../../public/data/ohm/ways-coarse.json'), 'utf8'),
    );
    expect(polityAt(activeOn(index.polities, '1982-04-25'), data.ways, 33.3, 30.6)?.name).toBe(
      'Egypt',
    );
    for (const day of ['1819-01-29', '1819-01-30'])
      expect(
        activeOn(index.polities, day).filter((p) => p.name === 'Red River Colony'),
      ).toHaveLength(1);
  });
  it('omits the Korean prewar division only while drawing the war front', () => {
    const data: OhmWays = JSON.parse(
      readFileSync(path.resolve(__dirname, '../../public/data/ohm/ways-coarse.json'), 'utf8'),
    );
    const line = (day: string, war: boolean) =>
      landBorders(
        activeOn(index.polities, day).filter((p) => /^(North|South) Korea$/.test(p.name)),
        data.ways,
        undefined,
        undefined,
        war,
      );
    expect(line('1950-09-16', false).length).toBeGreaterThan(0);
    expect(line('1950-09-16', true)).toHaveLength(0);
    expect(line('1953-07-27', false).length).toBeGreaterThan(10);
  });

  it.each([
    ['1910-04-01', 'Russian Empire'],
    ['1942-07-01', 'Soviet Union'],
    ['1980-04-23', 'Soviet Union'],
    ['2005-04-01', 'Kazakhstan'],
    ['2026-01-01', 'Kazakhstan'],
  ])('does not trace the former Caspian shore as an inland border on %s', (day, country) => {
    const data = JSON.parse(
      readFileSync(path.resolve(__dirname, '../../public/data/ohm/ways-coarse.json'), 'utf8'),
    );
    const active = activeOn(index.polities, day);
    expect(polityAt(active, data.ways, 53.74, 45.45)?.name).toBe(country);
    const ways = landBorders(active, data.ways, data.classes, data.borderParts);
    expect(
      borderLines(ways, data.ways, new Map(), '52.8,44.8,54.8,46.6')
        .flatMap((l) =>
          l.geometry.type === 'LineString' ? l.geometry.coordinates : l.geometry.coordinates.flat(),
        )
        .filter(([x, y]) => x! > 52.8 && x! < 54.8 && y! > 44.8 && y! < 46.6),
    ).toEqual([]);
  });

  it('does not draw two governments on an identical perimeter on the same day', () => {
    const groups = new Map<string, OhmPolity[]>();
    const day = (s: string) => (s + '-01-01').slice(0, 10);
    const overlaps: string[] = [];
    for (const p of index.polities) {
      const key = p.ways.join(',');
      const earlier = groups.get(key) ?? [];
      for (const prev of earlier)
        if (!prev.end || day(prev.end) > day(p.start))
          overlaps.push(prev.name + ' / ' + p.name + ' ' + p.start);
      earlier.push(p);
      groups.set(key, earlier);
    }
    expect(overlaps).toEqual([]);
  });

  it.each([
    ['1934-02-16', 'Dominion of Newfoundland', 'Commission Government of Newfoundland'],
    ['1942-01-23', 'Commonwealth of the Philippines', 'Philippine Executive Commission'],
    ['1946-05-25', 'Emirate of Transjordan', 'Transjordan'],
    ['1957-03-06', 'Colony of Ashanti', 'Ghana'],
    ['1960-06-26', 'Colony of Madagascar', 'Malagasy Republic'],
    ['1971-08-15', 'Protectorate of Bahrain', 'Bahrain'],
    ['1971-09-03', 'Protectorate of Qatar', 'Qatar'],
    ['1973-07-17', 'Kingdom of Afghanistan', 'Republic of Afghanistan'],
  ])('changes administrations on %s from %s to %s', (day, before, after) => {
    const prev = names(new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10));
    expect(prev.has(before)).toBe(true);
    expect(prev.has(after)).toBe(false);
    expect(names(day).has(before)).toBe(false);
    expect(names(day).has(after)).toBe(true);
  });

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
  it('uses the 1821 treaty date for both sides of the Florida transfer', () => {
    const pensacola = (day: string) =>
      activeOn(index.polities, day)
        .filter((p) => polityAt([p], coarse, -87.22, 30.42))
        .map((p) => p.name);
    expect(pensacola('1819-02-22')).toEqual(['Viceroyalty of New Spain']);
    expect(pensacola('1821-02-21')).toEqual(['Viceroyalty of New Spain']);
    expect(pensacola('1821-02-22')).toEqual(['United States']);
  });

  it('uses the US and French occupations before the separate Saar outline', () => {
    const saarbruecken = (day: string) =>
      polityAt(activeOn([...index.carried, ...index.polities], day), coarse, 7, 49.23)?.name;
    for (const day of ['1945-05-08', '1945-07-09'])
      expect(saarbruecken(day)).toBe('American occupation zone in Germany');
    for (const day of ['1945-07-10', '1946-07-31'])
      expect(saarbruecken(day)).toBe('French occupation zone in Germany');
    expect(saarbruecken('1946-08-01')).toBe('Saar Protectorate');
  });

  it('applies inland transfers to dated outlines and keeps disputed gaps unassigned', () => {
    const who = (d: string, x: number, y: number) =>
      polityAt(activeOn(index.polities, d), coarse, x, y)?.name;
    expect(who('1810-07-01', 82.231, 28.853)).toBe('Nepal');
    expect(who('1883-06-28', 96.96, 21.28)).toBe('Kingdom of Burma');
    expect(who('1925-01-01', 6.991, 49.328)).toBe('Territory of the Saar Basin');
    expect(who('1935-03-01', 6.991, 49.328)).toBe('German Reich');
    expect(who('1947-09-14', 7.59, 44.09)).toBe('Italy');
    expect(who('1947-09-15', 7.59, 44.09)).toBe('France');
    expect(who('1949-09-11', 88.701, 26.223)).toBe('Cooch Behar');
    expect(who('1949-09-12', 88.701, 26.223)).toBe('Dominion of India');
    expect(who('1970-01-01', 118.868, 47.647)).toBe("Mongolian People's Republic");
    expect(who('2026-01-01', 31.559, 52.477)).toBe('Russia');
    expect(who('2026-01-01', 33.631, 21.985)).toBeUndefined();
    expect(who('2026-01-01', 34.973, 4.634)).toBeUndefined();
  });

  it('assigns every reviewed inland addition throughout its active interval', () => {
    const additions = read('polities.json').inland as Array<
      [string, string, string | null, unknown, [number, number]]
    >;
    expect(additions.length).toBeGreaterThan(0);
    for (const [name, start, end, , [x, y]] of additions) {
      const dates = new Set([start]);
      for (const p of index.polities) {
        if (p.name !== name) continue;
        for (const at of [p.start, p.end]) {
          if (!at) continue;
          const d = (at + '-01-01').slice(0, 10);
          if (d > start && (!end || d < end)) dates.add(d);
        }
      }
      for (const day of dates) {
        const rows = activeOn(index.polities, day).filter((p) => p.name === name);
        expect(polityAt(rows, coarse, x, y)?.name, day + ' ' + name).toBe(name);
      }
    }
  });

  it('uses the common Bengal rings on both sides, including the counter-enclaves', () => {
    const ways = (day: string, name: string) =>
      activeOn(index.polities, day).find((p) => p.name === name)?.ways ?? [];
    const shared = ways('1950-01-26', 'India').filter(
      (w) =>
        ways('1950-01-26', 'Dominion of Pakistan').includes(w) &&
        coarse[w]!.every((v, i) => (i % 2 ? v > 25 && v < 27 : v > 88 && v < 90)),
    );
    expect(shared.length).toBeGreaterThanOrEqual(193);
    for (const d of ['1947-08-15', '1948-01-01', '1949-09-11', '1949-09-12', '1950-01-25']) {
      const west = ways(d, 'Dominion of India').concat(ways(d, 'Cooch Behar'));
      const east = ways(d, 'Dominion of Pakistan');
      expect(
        shared.filter((w) => !west.includes(w) || !east.includes(w)),
        d,
      ).toEqual([]);
      expect(west.length, d).toBe(new Set(west).size);
    }
  });

  it('keeps the Montzen and Beho sectors closed in both Belgian border resolutions', () => {
    const detail = read('ways-6_4.json') as { ways: Record<string, number[]> };
    const tile = new Map(Object.entries(detail.ways).map(([id, line]) => [Number(id), line]));
    for (const fine of [undefined, tile]) {
      const owners = (day: string, lon: number, lat: number) =>
        activeOn(index.polities, day)
          .filter((p) => polityAt([p], coarse, lon, lat, fine))
          .map((p) => p.name);
      // The Vennbahn separates German territory from the rest of Germany.
      expect(owners('1939-10-26', 6.209, 50.563)).toEqual(['German Reich']);
      expect(owners('1945-05-08', 6.2471, 50.59747)).toEqual([
        'British occupation zone in Germany',
      ]);
      expect(owners('1940-05-17', 6.033, 50.628)).toEqual(['Belgium']);
      expect(owners('1940-05-18', 6.033, 50.628)).toEqual(['German Reich']);
      for (const [lon, lat] of [
        [5.96, 50.7],
        [5.998, 50.22],
      ] as const) {
        expect(owners('1940-05-31', lon, lat)).toEqual(['Belgium']);
        for (const day of [
          '1940-06-01',
          '1940-06-25',
          '1940-08-02',
          '1940-08-07',
          '1941-04-14',
          '1941-07-31',
          '1941-08-01',
          '1944-09-10',
        ])
          expect(owners(day, lon, lat), day).toEqual(['German Reich']);
        for (const day of ['1944-09-11', '1945-01-01', '1945-05-08', '2026-01-01'])
          expect(owners(day, lon, lat), day).toEqual(['Belgium']);
      }
      expect(owners('1940-08-07', 5.995, 50.77)).toEqual(['Kingdom of the Netherlands']);
      expect(owners('1940-08-01', 6.13, 49.611)).toEqual(['Luxembourg']);
      expect(owners('1940-08-02', 6.13, 49.611)).toEqual(['German Reich']);
      expect(owners('1944-09-10', 6.13, 49.611)).toEqual(['Luxembourg']);
    }
  });

  it('keeps the left bank south of Daugavpils in Latvia across the partition of Poland', () => {
    const owners = (day: string, lon: number, lat: number) =>
      activeOn(index.polities, day)
        .filter((p) => polityAt([p], coarse, lon, lat))
        .map((p) => p.name);
    // The old gap filler sampled this cell near Silene. Check each polygon
    // individually so that a second claim underneath Latvia also fails.
    const leftBank = (day: string) => owners(day, 26.75, 55.75);
    expect(leftBank('1920-07-04')).not.toContain('Latvia');
    for (const day of [
      '1920-07-05',
      '1920-10-18',
      '1922-04-18',
      '1939-09-27',
      '1939-10-06',
      '1939-10-13',
      '1939-10-28',
      '1940-03-12',
      '1940-06-28',
      '1940-07-20',
    ]) {
      expect(leftBank(day), day).toEqual(['Latvia']);
      expect(activeOn(index.carried, day).some((p) => p.name.startsWith('Latvian Soviet'))).toBe(
        false,
      );
    }
    expect(leftBank('1940-07-21')).toEqual(['Latvian Soviet Socialist Republic']);
    expect(leftBank('1940-08-05')).toEqual(['Soviet Union']);
    // Dūkštas followed the Vilnius district, while Braslav remained Soviet.
    expect(owners('1939-09-27', 26.32, 55.52)).toEqual(['Poland']);
    expect(owners('1939-10-13', 26.32, 55.52)).toEqual(['Soviet Union']);
    expect(owners('1939-10-28', 26.32, 55.52)).toEqual(['Lithuania']);
    expect(owners('1939-10-28', 27.03, 55.64)).toEqual(['Soviet Union']);
  });

  it('has ordered intervals, complete shapes and usable bounding boxes for all periods', () => {
    const full = (d: string) => (d + '-01-01').slice(0, 10);
    const faults: string[] = [];
    for (const p of [...index.polities, ...index.carried]) {
      const [w, s, e, n] = p.bbox;
      if (
        (p.end && full(p.end) <= full(p.start)) ||
        !p.ways.length ||
        new Set(p.ways).size !== p.ways.length ||
        p.ways.some((id) => {
          const line = coarse[id];
          return (
            !line?.length ||
            line.length % 2 ||
            line.some((v, i) => !Number.isFinite(v) || (i % 2 ? v < s || v > n : v < w || v > e))
          );
        })
      )
        faults.push(p.name + ' ' + p.start);
    }
    expect(faults).toEqual([]);
  });

  it('resolves every modern capital and keeps tiny countries selectable', () => {
    const active = activeOn(index.polities, '2026-12-20');
    const capitals = PLACES.filter((p) => p.capital);
    expect(capitals.length).toBeGreaterThan(190);
    const missing = capitals.filter((p) => !polityAt(active, coarse, p.lon, p.lat));
    expect(missing.map((p) => p.name)).toEqual([]);
    for (const name of ['Monaco', 'Vatican City']) {
      const place = capitals.find((p) => p.name === name)!;
      expect(polityAt(active, coarse, place.lon, place.lat)?.name).toBe(name);
    }
  });

  it('preserves the Argentine claim during the Falkland Islands administration changes', () => {
    for (const day of ['1982-04-01', '1982-04-02', '1982-06-13', '1982-06-14']) {
      const active = activeOn(index.polities, day);
      const local = active.filter((p) => polityAt([p], coarse, -57.85, -51.69));
      expect(local.map((p) => p.name)).toContain('Argentina');
      const occupation = day >= '1982-04-02' && day < '1982-06-14';
      expect(polityAt(active, coarse, -57.85, -51.69)?.name).toBe(
        occupation
          ? 'Argentina'
          : 'British administration of the Falkland Islands (Islas Malvinas)',
      );
    }
  });

  it('keeps every landward stroke usable after a data rebuild', () => {
    const data = read('ways-coarse.json') as OhmWays;
    const parts = Object.values(data.borderParts ?? {}).flat();
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every((id) => coarse[id]!.length >= 4 && data.classes[id] === '2')).toBe(true);
  });

  it.each([10, 50, 110])('validates the 1 to %i million LIVE border lines', (scale) => {
    const { features } = read('../borders-' + scale + 'm.json') as {
      features: Array<{ geometry: { type: string; coordinates: number[][][] | number[][] } }>;
    };
    const lines = features.flatMap(({ geometry: g }) =>
      g.type === 'LineString' ? [g.coordinates as number[][]] : (g.coordinates as number[][][]),
    );
    expect(lines.length).toBeGreaterThan(300);
    expect(
      lines.every(
        (line) =>
          line.length >= 2 && line.every(([x, y]) => Math.abs(x!) <= 180 && Math.abs(y!) <= 90),
      ),
    ).toBe(true);
  });
  const label = (name: string, day: string) => {
    const p = activeOn(index.polities, day).find((q) => q.name === name);
    if (!p) throw new Error(`${name} not in force on ${day}`);
    return p.label;
  };
  const within = ([lon, lat]: [number, number], [w, s, e, n]: number[]) =>
    lon >= w! && lon <= e! && lat >= s! && lat <= n!;

  it('records the land of every name written from an area', () => {
    const without = index.polities.filter((p) => labelLand(p) === undefined);
    expect(without.map((p) => p.name)).toEqual([]);
    expect(
      labelLand(activeOn(index.polities, '2020-01-01').find((p) => p.name === 'Maldives')!),
    ).toBe(0);
  });

  it("puts every country's name inside its own borders", () => {
    const outside = index.polities.filter(
      (p) => polityAt([p], coarse, p.label[0], p.label[1]) !== p,
    );
    expect(outside.map((p) => p.name + ' ' + p.start)).toEqual([]);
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

  it('follows the Prussian outline when it acquires the Hessian districts', () => {
    const r = follow('Kingdom of Prussia', '1866-06-01', '1866-09-25');
    expect(r).toMatchObject({ kind: 'switch', how: 'same' });
    expect(lands(r)).toBe('Kingdom of Prussia 1866-09-03');
  });

  it('keeps the selection over a short hole in the data', () => {
    const prior = at('Kingdom of Prussia', '1866-06-01');
    const next = at('Kingdom of Prussia', '1866-10-01');
    expect(followCountry(prior, [prior, next], succession, '1866-09-25', coarse).kind).toBe('keep');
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
