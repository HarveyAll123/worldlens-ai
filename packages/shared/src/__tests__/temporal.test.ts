import { describe, expect, it } from 'vitest';
import {
  TEMPORAL_CONFIG,
  addUnits,
  allowedResolutions,
  clampToNavigable,
  floorTo,
  formatAt,
  formatLiveClock,
  formatTemporal,
  inPeriod,
  isBeforeNavigable,
  listedSpan,
  minNavigableMs,
  parseIso,
  periodAt,
  precisionLabel,
  RESOLUTIONS,
  temporalSpan,
  toIso,
  trackSpan,
  utcMs,
  yearOf,
  type Resolution,
  type Temporal,
} from '../temporal';

const NOW = utcMs(2026, 10, 14, 11, 25, 42);

describe('temporal model', () => {
  it('builds UTC timestamps for years below 100 without Date.UTC quirks', () => {
    expect(yearOf(utcMs(45))).toBe(45);
    expect(yearOf(utcMs(-500))).toBe(-500);
    expect(toIso(utcMs(-500))).toBe('-000500-01-01T00:00:00Z');
  });

  it('parses partial and extended ISO dates', () => {
    expect(parseIso('1815')).toBe(utcMs(1815));
    expect(parseIso('1815-06')).toBe(utcMs(1815, 6));
    expect(parseIso('1815-06-18')).toBe(utcMs(1815, 6, 18));
    expect(parseIso('2026-10-14T11:25:42Z')).toBe(NOW);
    expect(parseIso('2026-10-14T18:25:42+07:00')).toBe(NOW);
    expect(parseIso('+001815-06-18')).toBe(utcMs(1815, 6, 18));
    expect(() => parseIso('June 1815')).toThrow();
  });

  it('enforces the 1800 navigable minimum without baking it into the data model', () => {
    expect(TEMPORAL_CONFIG.minNavigableYear).toBe(1800);
    expect(minNavigableMs()).toBe(utcMs(1800));
    expect(clampToNavigable(utcMs(1700), NOW)).toBe(utcMs(1800));
    expect(clampToNavigable(utcMs(2030), NOW)).toBe(NOW);
    expect(isBeforeNavigable(utcMs(1799, 12, 31))).toBe(true);
    expect(isBeforeNavigable(utcMs(1800))).toBe(false);
    // Earlier dates remain representable for a future release.
    expect(parseIso('-000500')).toBeLessThan(minNavigableMs());
    expect(TEMPORAL_CONFIG.comingSoonLabel).toBe('Before 1800 — Coming Soon');
  });

  it('computes calendar periods and unit arithmetic', () => {
    const t = utcMs(1815, 6, 18, 14);
    expect(floorTo(t, 'century')).toBe(utcMs(1800));
    expect(floorTo(t, 'decade')).toBe(utcMs(1810));
    expect(periodAt(t, 'year')).toEqual({ startMs: utcMs(1815), endMs: utcMs(1816) });
    expect(addUnits(utcMs(2024, 1, 31), 'month', 1)).toBe(utcMs(2024, 2, 29));
    expect(addUnits(utcMs(1815, 6, 18), 'day', 2)).toBe(utcMs(1815, 6, 20));
  });

  it('never formats more precision than the record has', () => {
    expect(formatTemporal({ start: '1815-06-18', precision: 'day', approximate: false })).toBe(
      '18 Jun 1815',
    );
    expect(formatTemporal({ start: '1815-04', precision: 'month', approximate: false })).toBe(
      'Apr 1815',
    );
    expect(formatTemporal({ start: '1880', precision: 'year', approximate: true })).toBe('c. 1880');
    expect(
      formatTemporal({
        start: '1914-07-28',
        end: '1918-11-11',
        precision: 'day',
        approximate: false,
      }),
    ).toBe('28 Jul 1914 – 11 Nov 1918');
    expect(precisionLabel({ start: '1815-04', precision: 'month', approximate: false })).toBe(
      'unknown-day',
    );
    expect(precisionLabel({ start: '1880', precision: 'year', approximate: true })).toBe(
      'approximate',
    );
    expect(
      precisionLabel({ start: '1914', end: '1918', precision: 'year', approximate: false }),
    ).toBe('range');
  });

  it('spans records over their whole precision unit', () => {
    const span = temporalSpan({ start: '1815-04', precision: 'month', approximate: false });
    expect(span).toEqual({ startMs: utcMs(1815, 4), endMs: utcMs(1815, 5) });
  });

  describe('which records a period of the timeline lists', () => {
    const shown = (t: Omit<Temporal, 'approximate'>, ms: number, res: Resolution) =>
      inPeriod({ approximate: false, ...t }, periodAt(ms, res), res);
    const waterlooDay = utcMs(1815, 6, 18);

    it('a record dated to the year is in that year, on no month or day of it', () => {
      // The siege of Fort St. Philip as Wikidata's year gave it: listed on the day of Waterloo.
      const siege = { start: '1815', precision: 'year' } as const;
      expect(shown(siege, waterlooDay, 'year')).toBe(true);
      expect(shown(siege, waterlooDay, 'decade')).toBe(true);
      expect(shown(siege, waterlooDay, 'month')).toBe(false);
      expect(shown(siege, waterlooDay, 'day')).toBe(false);
      expect(shown(siege, utcMs(1816, 6, 18), 'year')).toBe(false);
    });

    it('a record dated to the month is in that month, on none of its days', () => {
      const eruption = { start: '1815-04', precision: 'month' } as const;
      expect(shown(eruption, utcMs(1815, 4, 10), 'month')).toBe(true);
      expect(shown(eruption, utcMs(1815, 4, 10), 'year')).toBe(true);
      expect(shown(eruption, utcMs(1815, 4, 10), 'day')).toBe(false);
      expect(shown(eruption, utcMs(1815, 4, 10, 12), 'hour')).toBe(false);
    });

    it('a range of months or years is on the days between its first and last unit', () => {
      const congress = { start: '1814-09', end: '1815-06', precision: 'month' } as const;
      // Over by 18 June 1815 (it closed on the 9th): the month alone cannot say so.
      expect(shown(congress, waterlooDay, 'day')).toBe(false);
      expect(shown(congress, utcMs(1814, 9, 2), 'day')).toBe(false);
      expect(shown(congress, utcMs(1814, 10, 1), 'day')).toBe(true);
      expect(shown(congress, utcMs(1815, 5, 31), 'day')).toBe(true);
      expect(shown(congress, waterlooDay, 'month')).toBe(true);
      expect(shown(congress, utcMs(1814, 9), 'month')).toBe(true);
      expect(shown(congress, utcMs(1815, 7), 'month')).toBe(false);
      // A long war still shows on every day it certainly covers.
      const war = { start: '1812', end: '1815', precision: 'year' } as const;
      expect(shown(war, utcMs(1813, 6, 18), 'day')).toBe(true);
      expect(shown(war, utcMs(1814, 12, 31), 'day')).toBe(true);
      expect(shown(war, utcMs(1814, 2), 'month')).toBe(true);
      expect(shown(war, waterlooDay, 'day')).toBe(false);
      expect(shown(war, waterlooDay, 'year')).toBe(true);
    });

    it('a record dated to the day is on its days, and in every hour of them', () => {
      const waterloo = { start: '1815-06-18', precision: 'day' } as const;
      expect(shown(waterloo, waterlooDay, 'day')).toBe(true);
      expect(shown(waterloo, utcMs(1815, 6, 18, 14), 'hour')).toBe(true);
      expect(shown(waterloo, utcMs(1815, 6, 19), 'day')).toBe(false);
      expect(shown(waterloo, waterlooDay, 'month')).toBe(true);
      const siege = { start: '1815-05-28', end: '1815-08-08', precision: 'day' } as const;
      expect(shown(siege, waterlooDay, 'day')).toBe(true);
      expect(shown(siege, utcMs(1815, 5, 28), 'day')).toBe(true);
      expect(shown(siege, utcMs(1815, 8, 8, 23), 'hour')).toBe(true);
      expect(shown(siege, utcMs(1815, 8, 9), 'day')).toBe(false);
      const news = { start: '2026-10-14T11:25:42Z', precision: 'hour' } as const;
      expect(shown(news, utcMs(2026, 10, 14, 11), 'hour')).toBe(true);
      expect(shown(news, utcMs(2026, 10, 14, 12), 'hour')).toBe(false);
    });

    it('a record is listed from where its listed span begins (the density bars count it there)', () => {
      const listed = (t: Omit<Temporal, 'approximate'>, res: Resolution) =>
        listedSpan({ approximate: false, ...t }, res);
      // A siege known only as "1815": in its year, in no month or day of it.
      const siege = { start: '1815', precision: 'year' } as const;
      expect(listed(siege, 'year')?.startMs).toBe(utcMs(1815));
      expect(listed(siege, 'decade')?.startMs).toBe(utcMs(1815));
      expect(listed(siege, 'month')).toBeNull();
      expect(listed(siege, 'day')).toBeNull();
      // October 1965 to March 1966: in October's month, but on days from 1 November only.
      const killings = { start: '1965-10', end: '1966-03', precision: 'month' } as const;
      expect(listed(killings, 'month')).toEqual({
        startMs: utcMs(1965, 10),
        endMs: utcMs(1966, 4),
      });
      expect(listed(killings, 'day')).toEqual({ startMs: utcMs(1965, 11), endMs: utcMs(1966, 3) });
      const war = { start: '1812', end: '1815', precision: 'year' } as const;
      expect(listed(war, 'day')).toEqual({ startMs: utcMs(1813), endMs: utcMs(1815) });
      const waterloo = { start: '1815-06-18', precision: 'day' } as const;
      expect(listed(waterloo, 'hour')).toEqual({ startMs: waterlooDay, endMs: utcMs(1815, 6, 19) });
      // The periods at either end of it list the record.
      for (const t of [siege, killings, war, waterloo])
        for (const res of RESOLUTIONS) {
          const span = listed(t, res);
          if (!span) continue;
          expect(shown(t, span.startMs, res)).toBe(true);
          expect(shown(t, span.endMs - 1, res)).toBe(true);
        }
    });
  });

  it('formats the LIVE clock in UTC', () => {
    expect(formatLiveClock(NOW)).toEqual({ date: '14 OCT 2026', time: '11:25:42 UTC' });
    expect(formatAt(utcMs(1815), 'decade')).toBe('1810s');
  });

  it('only offers resolutions the data supports', () => {
    expect(allowedResolutions(utcMs(1815, 6, 18), NOW, 'day')).toEqual([
      'century',
      'decade',
      'year',
      'month',
      'day',
    ]);
    // Borders are dated to the day, so day resolution exists even without day-precise events.
    expect(allowedResolutions(utcMs(1815), NOW, null)).toEqual([
      'century',
      'decade',
      'year',
      'month',
      'day',
    ]);
    expect(allowedResolutions(NOW - 3_600_000, NOW, 'hour')).toContain('hour');
    expect(allowedResolutions(NOW - 3_600_000, NOW, 'day')).not.toContain('hour');
  });

  it('keeps the navigator track inside [1800, now]', () => {
    const s = trackSpan(utcMs(1802), 'year', NOW);
    expect(s.startMs).toBe(utcMs(1800));
    expect(s.endMs).toBeLessThanOrEqual(NOW);
    const live = trackSpan(NOW, 'day', NOW);
    expect(live.endMs).toBe(NOW);
  });
});
