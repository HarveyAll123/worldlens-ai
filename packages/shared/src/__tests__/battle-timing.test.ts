import { describe, expect, it } from 'vitest';
import {
  battleSiteWindows,
  battlesOnDay,
  isBattleMarker,
  battleContexts,
  battleAliases,
} from '../battle-timing';
import { BATTLE_EVENTS, HISTORICAL_EVENTS } from '../data';
import { BATTLE_DATE_REVIEWS } from '../data/battles';
import windows from '../data/fronts/battle-windows.json';
import { battleOnFront, reconstructedFrontlines } from '../data/fronts';
import { nearestKm } from '../battle-contact';
import { temporalSpan } from '../temporal';

const events = new Map([...BATTLE_EVENTS, ...HISTORICAL_EVENTS].map((e) => [e.id, e]));

describe('battle markers on the moving map', () => {
  it('does not run the nine Panjshir offensives through the truce', () => {
    const panjshir = events.get('wd-Q2382760')!;
    expect(battleSiteWindows(panjshir.id)).toHaveLength(9);
    expect(battlesOnDay(Date.parse('1983-06-15'))(panjshir)).toBe(false);
    expect(battlesOnDay(Date.parse('1985-07-16'))(panjshir)).toBe(true);
    expect(battlesOnDay(Date.parse('1985-07-17'))(panjshir)).toBe(false);
    expect(battlesOnDay(Date.parse('2001-11-10'))(events.get('wd-Q2889318')!)).toBe(false);
  });
  it('keeps dated battles outside a reconstructed campaign separate from ordinary history', () => {
    const ms = Date.parse('1864-10-09T12:00Z');
    const visible = battleOnFront(ms, reconstructedFrontlines(ms));
    const fujian = events.get('wd-Q5507369')!;
    expect(battlesOnDay(ms)(fujian)).toBe(true);
    expect(visible(fujian)).toBe(false);
    expect(visible({ id: 'hist-election', location: fujian.location })).toBe(true);
  });
  it('measures contact along the drawn segments, including the date line', () => {
    expect(
      nearestKm({ lat: 0, lon: 180 }, [
        [
          [179, 0],
          [-179, 0],
        ],
      ]),
    ).toBeCloseTo(0);
    expect(
      nearestKm({ lat: 0, lon: 0 }, [
        [
          [179, 0],
          [-179, 0],
        ],
      ]),
    ).toBe(Infinity);
    expect(
      nearestKm({ lat: 0, lon: 0 }, [
        [
          [-2, 0.1],
          [2, 0.1],
        ],
      ]),
    ).toBeCloseTo(11.12);
  });
  it('separates the air strike and prison revolt from city handovers', () => {
    for (const [id, date, visible] of [
      ['wd-Q12082703', '1918-11-22', true],
      ['wd-Q15233581', '2012-06-29', false],
      ['wd-Q3018708', '2013-01-17', true],
      ['wd-Q85760415', '1975-04-17', true],
      ['wd-Q4870995', '1990-08-03', true],
      ['wd-Q1402530', '1991-02-26', true],
      ['wd-Q42663589', '2017-09-21', true],
      ['wd-Q114565810', '2022-10-10', false],
      ['wd-Q131401087', '2024-12-08', true],
      ['wd-Q4871376', '2001-10-07', false],
      ['wd-Q3180637', '2001-11-25', false],
      ['wd-Q2889318', '2001-11-09', true],
      ['wd-Q2888881', '2001-12-07', true],
      ['wd-Q108102583', '2021-08-15', true],
      ['wd-Q130861', '1943-07-12', true],
      ['wd-Q21030182', '2015-09-29', true],
    ] as const) {
      const e = events.get(id)!;
      const ms = Date.parse(date + 'T12:00Z');
      expect(battlesOnDay(ms)(e), id).toBe(true);
      expect(battleOnFront(ms, reconstructedFrontlines(ms))(e), id).toBe(visible);
    }
  });
  it('keeps every local window inside the documented event and includes the entire final day', () => {
    for (const [id, sites] of Object.entries(windows)) {
      const e = events.get(id)!;
      expect(e, id).toBeDefined();
      expect(isBattleMarker(id)).toBe(true);
      const whole = temporalSpan(e.time);
      for (const site of sites) {
        const start = Date.parse(site.from);
        const end = Date.parse(site.through) + 86_400_000;
        expect(start, id).toBeGreaterThanOrEqual(whole.startMs);
        expect(end, id).toBeGreaterThan(start);
        expect(end, id).toBeLessThanOrEqual(whole.endMs);
        expect(battlesOnDay(start - 1)(e), id).toBe(false);
        expect(battlesOnDay(start)(e), id).toBe(true);
        expect(battlesOnDay(end - 1)(e), id).toBe(true);
        expect(battlesOnDay(end)(e), id).toBe(false);
      }
    }
  });

  it.each([
    ['wd-Q475544', '1800-05-05', '1800-05-05'],
    ['wd-Q3656242', '1813-01-13', '1813-01-13'],
    ['wd-Q159072', '1805-10-15', '1805-10-20'],
    ['wd-Q4871536', '1864-03-19', '1864-03-19'],
    ['wd-Q12082703', '1918-11-01', '1918-11-22'],
    ['wd-Q2776646', '1948-06-06', '1948-06-07'],
    ['wd-Q2776646', '1948-06-10', '1948-06-10'],
    ['wd-Q2896682', '1973-10-06', '1973-10-06'],
    ['wd-Q2896682', '1973-10-15', '1973-10-15'],
    ['wd-Q4870995', '1990-08-02', '1990-08-03'],
    ['wd-Q1402530', '1991-02-26', '1991-02-26'],
    ['wd-Q506595', '2011-03-15', '2011-03-17'],
    ['wd-Q506595', '2011-03-21', '2011-03-26'],
    ['wd-Q112132985', '2022-05-23', '2022-05-27'],
    ['wd-Q112132985', '2022-09-30', '2022-10-01'],
    ['wd-Q131392292', '2024-12-06', '2024-12-07'],
    ['wd-Q3756025', '1836-10-23', '1836-10-27'],
    ['wd-Q3756025', '1836-11-05', '1836-12-25'],
    ['wd-Q9101600', '2013-03-30', '2013-04-01'],
    ['wd-Q4474075', '2012-01-18', '2012-03-11'],
    ['wd-Q3018708', '2013-01-09', '2013-01-17'],
    ['wd-Q15233581', '2012-06-13', '2012-06-13'],
    ['wd-Q15233581', '2012-06-29', '2012-06-29'],
    ['wd-Q586801', '1813-01-18', '1813-01-18'],
    ['wd-Q586801', '1813-01-22', '1813-01-22'],
    ['wd-Q5507369', '1864-10-14', '1864-10-15'],
    ['wd-Q125740301', '1914-12-02', '1914-12-12'],
    ['wd-Q4871440', '1916-08-21', '1916-08-22'],
    ['wd-Q22115503', '1943-04-22', '1943-05-29'],
    ['wd-Q22115503', '1943-07-07', '1943-07-14'],
    ['wd-Q712505', '1943-11-18', '1943-12-09'],
    ['wd-Q111032428', '2022-02-26', '2022-03-03'],
    ['wd-Q111032428', '2022-09-06', '2022-09-08'],
    ['wd-Q5037059', '1846-08-18', '1846-08-18'],
    ['wd-Q862443', '1863-05-18', '1863-07-04'],
    ['wd-Q1066253', '1863-05-18', '1863-07-04'],
    ['wd-Q1377639', '1863-07-01', '1863-07-03'],
    ['wd-Q2744931', '1870-12-18', '1870-12-18'],
    ['wd-Q541958', '1914-08-07', '1914-08-10'],
    ['wd-Q541958', '1914-08-14', '1914-08-25'],
    ['hist-invasion-of-poland', '1939-09-01', '1939-09-07'],
    ['wd-Q4871210', '1941-05-20', '1941-05-29'],
    ['wd-Q151290', '1941-11-28', '1941-12-08'],
    ['wd-Q38789', '1942-08-23', '1943-02-02'],
    ['wd-Q700960', '1943-11-03', '1943-11-06'],
    ['wd-Q516202', '1944-06-22', '1944-06-27'],
    ['wd-Q155103', '1944-12-26', '1945-02-13'],
    ['hist-battle-of-berlin', '1945-04-21', '1945-05-02'],
    ['wd-Q484494', '1950-07-05', '1950-07-05'],
    ['hist-fall-of-saigon', '1975-04-30', '1975-04-30'],
    ['wd-Q24205448', '2016-05-22', '2016-06-26'],
    ['wd-Q131920479', '2025-01-23', '2025-01-30'],
  ])('%s is on the map from %s through %s', (id, from, to) => {
    const e = events.get(id)!;
    expect(isBattleMarker(id)).toBe(true);
    expect(battlesOnDay(Date.parse(from) - 1)(e)).toBe(false);
    expect(battlesOnDay(Date.parse(from))(e)).toBe(true);
    expect(battlesOnDay(Date.parse(to))(e)).toBe(true);
    expect(battlesOnDay(Date.parse(to) + 86_400_000)(e)).toBe(false);
  });

  it('keeps a multi-year campaign in the calendar without filling every intervening day', () => {
    const baltic = events.get('wd-Q2005006')!;
    expect(baltic.time).toMatchObject({ start: '1939-09-01', end: '1945-05-09', precision: 'day' });
    expect(battleSiteWindows(baltic.id)).toEqual([]);
    expect(battlesOnDay(Date.parse('1942-01-01'))(baltic)).toBe(false);
  });

  it('shows only the verified days for incompletely dated events', () => {
    for (const [id, review] of Object.entries(BATTLE_DATE_REVIEWS)) {
      const e = events.get('wd-' + id)!;
      const days = new Set([review.confirmed ?? []].flat());
      expect(review.reason.length, id).toBeGreaterThan(20);
      expect(
        e.references.some((r) => r.url === review.url),
        id,
      ).toBe(true);
      const span = temporalSpan(e.time);
      for (let ms = span.startMs; ms < span.endMs; ms += 86_400_000) {
        const date = new Date(ms).toISOString().slice(0, 10);
        if (battlesOnDay(ms)(e) !== days.has(date)) throw new Error(id + ' on ' + date);
        days.delete(date);
      }
      expect(days.size, id).toBe(0);
    }
  });

  it('keeps site corrections, aliases and review notes attached to real events', () => {
    for (const id of battleContexts.keys()) expect(events.has(id), id).toBe(true);
    for (const [id, canonical] of battleAliases) {
      expect(events.get(id)?.time, id).toEqual(events.get(canonical)!.time);
      expect(battleAliases.has(canonical)).toBe(false);
    }
    expect(events.get('wd-Q23058892')?.location.name).toContain('Arkansas');
    expect(events.get('wd-Q26757')?.location).toMatchObject({ lat: 37.949, lon: 125.409 });
    const sites = ['wd-Q22115500', 'wd-Q22115503', 'wd-Q22115504'].map(
      (id) => events.get(id)!.location,
    );
    expect(sites.every((p) => p.lon >= 147 && p.lon < 147.1)).toBe(true);
    expect(new Set(sites.map((p) => p.lat)).size).toBe(3);
    for (const id of [
      'Q709303',
      'Q717521',
      'Q712505',
      'Q4870689',
      'Q471955',
      'Q5251446',
      'Q700646',
    ])
      expect(events.get('wd-' + id)?.conflictId, id).toBe('conflict-second-sino-japanese-war');
  });

  it('keeps a siege through relief, and a naval battle away from any land front', () => {
    const siege = events.get('wd-Q151860')!;
    expect(battlesOnDay(Date.parse('1944-01-27'))(siege)).toBe(true);
    expect(battlesOnDay(Date.parse('1944-01-28'))(siege)).toBe(false);
    expect(battleSiteWindows(siege.id)).toBeUndefined();
    expect(battlesOnDay(Date.parse('1805-10-21'))(events.get('hist-battle-of-trafalgar')!)).toBe(
      true,
    );
  });
});
