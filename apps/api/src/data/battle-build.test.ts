import { describe, expect, it } from 'vitest';
import { inPeriod, periodAt, utcMs, type Temporal } from '@worldlens/shared';
import {
  bestDate,
  dateOfRow,
  finerDate,
  type BattleDate,
  type Binding,
} from '../../../../scripts/build-battles';

/** A result row of the battle query: a date statement as Wikidata's query service gives it. */
const row = (time: string, prec: number, end?: string, endPrec?: number): Binding => ({
  time: { value: `${time}T00:00:00Z` },
  prec: { value: String(prec) },
  ...(end ? { end: { value: `${end}T00:00:00Z` }, endPrec: { value: String(endPrec) } } : {}),
});
/** The row of a point in time statement (P585). */
const point = (time: string, prec: number): Binding => ({
  ...row(time, prec),
  kind: { value: 'P585' },
});

const GRANULARITY = { d: 'day', m: 'month', y: 'year' } as const;
/** The date as the battle layer stores it (packages/shared/src/data/battles.ts). */
const temporal = (d: BattleDate): Temporal => ({
  start: d.start,
  ...(d.end ? { end: d.end } : {}),
  precision: GRANULARITY[d.precision],
  approximate: false,
  ...(d.dateLabel ? { label: d.dateLabel } : {}),
});
const onDay = (d: BattleDate, y: number, m: number, day: number) =>
  inPeriod(temporal(d), periodAt(utcMs(y, m, day), 'day'), 'day');

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) =>
    permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]),
  );
}

describe('dating the battle layer (scripts/build-battles.ts)', () => {
  it('reads a point in time, or a start and an end', () => {
    expect(dateOfRow(point('1815-06-18', 11))).toEqual({
      start: '1815-06-18',
      end: null,
      precision: 'd',
      pointInTime: true,
    });
    expect(dateOfRow(row('1815-01-09', 11, '1815-01-18', 11))).toEqual({
      start: '1815-01-09',
      end: '1815-01-18',
      precision: 'd',
    });
    expect(dateOfRow(row('1918-02-01', 10, '1918-05-01', 10))).toEqual({
      start: '1918-02',
      end: '1918-05',
      precision: 'm',
    });
    // An end to the decade does not coarsen the start; an end before the start is dropped.
    expect(dateOfRow(row('1815-01-01', 9, '1810-01-01', 8))).toEqual({
      start: '1815',
      end: null,
      precision: 'y',
    });
    expect(dateOfRow(row('1815-01-09', 11, '1815-01-08', 11))?.end).toBeNull();
    // Hours and decades are not dates the layer takes.
    expect(dateOfRow(row('1815-06-18', 12))).toBeNull();
    expect(dateOfRow(row('1810-01-01', 8))).toBeNull();
  });

  it('keeps the part that is certain of a range whose ends are known to different precisions', () => {
    // Battle of Rabaul (Q1572785): from 23 January 1942 to some day of February. Stored as
    // January – February 1942, it was on no day of the timeline; it was on 23 January – 1
    // February at least, and the label keeps what is known.
    const rabaul = dateOfRow(row('1942-01-23', 11, '1942-02-01', 10))!;
    expect(rabaul).toEqual({
      start: '1942-01-23',
      end: '1942-02-01',
      precision: 'd',
      dateLabel: '23 Jan 1942 – Feb 1942',
    });
    expect(onDay(rabaul, 1942, 1, 22)).toBe(false);
    expect(onDay(rabaul, 1942, 1, 23)).toBe(true);
    expect(onDay(rabaul, 1942, 2, 1)).toBe(true);
    expect(onDay(rabaul, 1942, 2, 2)).toBe(false);
    // Siege of Patras (Q52481422): "1822 – 23 June 1822" is certain of the 23rd only. The end
    // stays where it is the start: a range, not an exact day.
    expect(dateOfRow(row('1822-01-01', 9, '1822-06-23', 11))).toEqual({
      start: '1822-06-23',
      end: '1822-06-23',
      precision: 'd',
      dateLabel: '1822 – 23 Jun 1822',
    });
    // A start day inside the month the battle ended in.
    expect(dateOfRow(row('1806-05-26', 11, '1806-05-01', 10))).toEqual({
      start: '1806-05-26',
      end: '1806-05-26',
      precision: 'd',
      dateLabel: '26 May 1806 – May 1806',
    });
    // A month and a year: from the start month to January of the end year.
    expect(dateOfRow(row('1992-04-01', 10, '1993-01-01', 9))).toEqual({
      start: '1992-04',
      end: '1993-01',
      precision: 'm',
      dateLabel: 'Apr 1992 – 1993',
    });
    // An end before the start is a mistake: the start alone.
    expect(dateOfRow(row('1806-06-15', 11, '1806-05-01', 10))).toEqual({
      start: '1806-06-15',
      end: null,
      precision: 'd',
    });
  });

  it('keeps the most precise date an item gives, or of two as precise the one that takes in the other', () => {
    // Siege of Fort St. Philip (Q7510025): "1815" as its point in time, 9–18 January 1815 as
    // its start and end. The year used to win when its row came first.
    const year = dateOfRow(point('1815-01-01', 9))!;
    const days = dateOfRow(row('1815-01-09', 11, '1815-01-18', 11))!;
    expect(finerDate(year, days)).toBe(days);
    expect(finerDate(days, year)).toBe(days);
    const month = dateOfRow(row('1815-01-01', 10))!;
    expect(finerDate(year, month)).toBe(month);
    expect(finerDate(month, days)).toBe(days);
    // Ice Cruise of the Baltic Fleet (Q673271): March 1918 as its point in time, February –
    // May 1918 as its start and end. The month alone, when its row came first, is on no day.
    const march = dateOfRow(point('1918-03-01', 10))!;
    const months = dateOfRow(row('1918-02-01', 10, '1918-05-01', 10))!;
    expect(finerDate(march, months)).toBe(months);
    expect(finerDate(months, march)).toBe(months);
    // A day of a battle inside its range of days: the range.
    const inside = dateOfRow(row('1815-01-10', 11))!;
    expect(finerDate(days, inside)).toBe(days);
    expect(finerDate(inside, days)).toBe(days);
    // Two ranges that overlap, neither taking in the other: the first.
    const later = dateOfRow(row('1815-01-15', 11, '1815-01-25', 11))!;
    expect(finerDate(days, later)).toBe(days);
    expect(finerDate(later, days)).toBe(later);
  });

  it('does not take a more precise date that contradicts the other', () => {
    // The 2014 battle of Sievierodonetsk (Q20073897) also carries the days of the 2022 battle.
    const year = dateOfRow(point('2014-01-01', 9))!;
    const otherBattle = dateOfRow(row('2022-05-22', 11, '2022-07-24', 11))!;
    expect(finerDate(year, otherBattle)).toBe(year);
    // A range that only starts the year before still agrees (Corregidor: 1942, and
    // 29 December 1941 – 6 May 1942).
    const corregidor = dateOfRow(row('1941-12-29', 11, '1942-05-06', 11))!;
    expect(finerDate(dateOfRow(point('1942-01-01', 9))!, corregidor)).toBe(corregidor);
  });

  it('chooses the same date whatever the order of the rows', () => {
    const best = (rows: Binding[]) => {
      const dates = rows.map((r) => dateOfRow(r)!);
      const found = new Set(permutations(dates).map((p) => JSON.stringify(bestDate(p))));
      expect(found.size).toBe(1);
      return JSON.parse([...found][0]!) as BattleDate;
    };
    // Siege of Mostar (Q3724348): April 1992 as its point in time, 3 April 1992 – December
    // 1993 as its start and end. Either could win before, and a month alone is on no day.
    expect(best([point('1992-04-01', 10), row('1992-04-03', 11, '1993-12-01', 10)])).toEqual({
      start: '1992-04-03',
      end: '1993-12-01',
      precision: 'd',
      dateLabel: '3 Apr 1992 – Dec 1993',
    });
    // Battle of Le Bourget (Q254797): 30 October 1870, and 27–30 September. Where the dates
    // disagree, the point in time stays.
    expect(best([point('1870-10-30', 11), row('1870-09-27', 11, '1870-09-30', 11)])).toEqual({
      start: '1870-10-30',
      end: null,
      precision: 'd',
      pointInTime: true,
    });
    // Operation Garlic (Q54945425): two points in time, 14 and 15 September 1943: the earlier.
    expect(best([point('1943-09-15', 11), point('1943-09-14', 11)]).start).toBe('1943-09-14');
    // Fort St. Philip and Sievierodonetsk, with a start time alone as well.
    expect(
      best([
        point('1815-01-01', 9),
        row('1815-01-09', 11, '1815-01-18', 11),
        row('1815-01-09', 11),
      ]),
    ).toEqual({ start: '1815-01-09', end: '1815-01-18', precision: 'd' });
    expect(
      best([point('2014-01-01', 9), row('2022-05-22', 11, '2022-07-24', 11), row('2014-06-01', 10)])
        .start,
    ).toBe('2014-06');
  });
});
