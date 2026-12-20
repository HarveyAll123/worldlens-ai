import { describe, expect, it } from 'vitest';
import { inlandHoles } from '../../../../scripts/lib/ohm-holes';
import type { PolityRow } from '../../../../scripts/lib/ohm-patches';

const land = () => true;
const outer = [-3, -3, 3, -3, 3, 3, -3, 3, -3, -3];
const inner = [-1, 0, 0, 1, 1, 0, 0, -1, -1, 0];
const row = (name: string, start: string, end: string | null, ids: number[]): PolityRow => [
  name,
  start,
  end,
  null,
  [0, 0],
  [-3, -3, 3, 3],
  ids.map((id, i) => id - (ids[i - 1] ?? 0)),
];
const surrounding = row('Surrounding state', '1780', null, [0, 1]);
const previous = row('Previous', '1790', '1900', [1]);
const next = row('Next', '1900-04', null, [1]);
const succession = [surrounding, previous, next];

describe('inland gaps in dated OHM outlines', () => {
  it('finds only the missing interval between two different holders', () => {
    const holes = inlandHoles(succession, [], [outer, inner], land);
    expect(holes).toHaveLength(1);
    expect(holes[0]).toMatchObject({
      start: '1900-01-01',
      end: '1900-04-01',
      before: ['Previous'],
      after: ['Next'],
      ways: [1],
      owners: ['Surrounding state'],
      bbox: [-1, -1, 1, 1],
    });
    expect(holes[0]!.area).toBeCloseTo(2 * 111.2 ** 2);
    expect(Math.abs(holes[0]!.lat) + Math.abs(holes[0]!.lon)).toBeLessThan(1);
  });

  it('splits the interval around an occupation or a carried fill and respects clipping', () => {
    const temp = row('Temporary', '1900-02', '1900-03', [1]);
    const carried = inlandHoles(succession, [temp], [outer, inner], land);
    expect(carried).toEqual(inlandHoles([...succession, temp], [], [outer, inner], land));
    expect(carried.map((h) => [h.start, h.end, h.before, h.after])).toEqual([
      ['1900-01-01', '1900-02-01', ['Previous'], ['Temporary']],
      ['1900-03-01', '1900-04-01', ['Temporary'], ['Next']],
    ]);
    temp[8] = [1.5, 1.5, 3, 3];
    expect(inlandHoles(succession, [temp], [outer, inner], land)).toEqual(
      inlandHoles(succession, [], [outer, inner], land),
    );
  });

  it('keeps the owner of each inland arc and skips the shared seams', () => {
    // Two half-countries meet north and south of a diamond-shaped hole.
    const coarse = [
      [0, -3, -3, -3, -3, 3, 0, 3],
      [0, -3, 3, -3, 3, 3, 0, 3],
      [0, -1, -1, 0, 0, 1],
      [0, -1, 1, 0, 0, 1],
      [0, -3, 0, -1],
      [0, 3, 0, 1],
    ];
    const west = row('West', '1790', null, [0, 2, 4, 5]);
    const east = row('East', '1790', null, [1, 3, 4, 5]);
    const found = inlandHoles([west, east], [], coarse, land);
    expect(found).toHaveLength(1);
    const hole = found[0]!;
    expect(hole.neighbors).toEqual(['East', 'West']);
    expect(hole.ways.map((id, i) => [id, hole.owners[i]]).sort()).toEqual([
      [2, 'West'],
      [3, 'East'],
    ]);
    expect(
      inlandHoles([west, east, row('Center', '1790', null, [2, 3])], [], coarse, land),
    ).toEqual([]);
  });

  it('rejects a partially occupied interior even when its centre is empty', () => {
    const strip = row('Sliver', '1790', null, [1]);
    strip[8] = [0.4, -1, 1, 1];
    expect(inlandHoles([surrounding], [strip], [outer, inner], land)).toEqual([]);
  });

  it('rejects sea, coastal edges and an open coarse arc even if its ends almost meet', () => {
    expect(inlandHoles(succession, [], [outer, inner], () => false, '22')).toEqual([]);
    for (const classes of ['20', '21'])
      expect(inlandHoles(succession, [], [outer, inner], land, classes)).toEqual([]);
    const open = [...inner.slice(0, -2), -1, 0.001];
    expect(inlandHoles(succession, [], [outer, open], land)).toEqual([]);
  });

  it('uses stable limits for present gaps and ignores future changes', () => {
    const future = row('Future', '2555', null, [1]);
    const holes = inlandHoles([surrounding, future], [], [outer, inner], land);
    expect(holes).toHaveLength(1);
    expect(holes[0]).toMatchObject({
      start: '1800-01-01',
      end: '9999-12-31',
      before: [],
      after: [],
    });
  });
});
