import { describe, expect, it } from 'vitest';
import { dateOfRow, finerDate, type Binding } from '../../../../scripts/build-battles';

/** A result row of the battle query: a date statement as Wikidata's query service gives it. */
const row = (time: string, prec: number, end?: string, endPrec?: number): Binding => ({
  time: { value: `${time}T00:00:00Z` },
  prec: { value: String(prec) },
  ...(end ? { end: { value: `${end}T00:00:00Z` }, endPrec: { value: String(endPrec) } } : {}),
});

describe('dating the battle layer (scripts/build-battles.ts)', () => {
  it('reads a point in time, or a start and an end, at the coarser precision', () => {
    expect(dateOfRow(row('1815-06-18', 11))).toEqual({
      start: '1815-06-18',
      end: null,
      precision: 'd',
    });
    expect(dateOfRow(row('1815-01-09', 11, '1815-01-18', 11))).toEqual({
      start: '1815-01-09',
      end: '1815-01-18',
      precision: 'd',
    });
    expect(dateOfRow(row('1801-05-02', 11, '1801-10-01', 10))).toEqual({
      start: '1801-05',
      end: '1801-10',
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

  it('keeps the most precise date an item gives, whatever the order of its rows', () => {
    // Siege of Fort St. Philip (Q7510025): "1815" as its point in time, 9–18 January 1815 as
    // its start and end. The year used to win when its row came first.
    const year = dateOfRow(row('1815-01-01', 9))!;
    const days = dateOfRow(row('1815-01-09', 11, '1815-01-18', 11))!;
    expect(finerDate(year, days)).toBe(days);
    expect(finerDate(days, year)).toBe(days);
    const month = dateOfRow(row('1815-01-01', 10))!;
    expect(finerDate(year, month)).toBe(month);
    expect(finerDate(month, days)).toBe(days);
    // A tie keeps the first.
    const other = dateOfRow(row('1815-01-10', 11))!;
    expect(finerDate(days, other)).toBe(days);
  });

  it('does not take a more precise date that contradicts the other', () => {
    // The 2014 battle of Sievierodonetsk (Q20073897) also carries the days of the 2022 battle.
    const year = dateOfRow(row('2014-01-01', 9))!;
    const otherBattle = dateOfRow(row('2022-05-22', 11, '2022-07-24', 11))!;
    expect(finerDate(year, otherBattle)).toBe(year);
    // A range that only starts the year before still agrees (Corregidor: 1942, and
    // 29 December 1941 – 6 May 1942).
    const corregidor = dateOfRow(row('1941-12-29', 11, '1942-05-06', 11))!;
    expect(finerDate(dateOfRow(row('1942-01-01', 9))!, corregidor)).toBe(corregidor);
  });
});
