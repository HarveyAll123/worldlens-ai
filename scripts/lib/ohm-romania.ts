/**
 * The OHM Soviet outline of July 1941 still runs along the Prut and the San.
 * Keeping it under the occupation governments draws the old borders twice
 * and lets the German advance overwrite Romanian administration on the map.
 *
 * District and country outlines describe administration. The Eastern Front
 * layer still dates local changes, including the siege of Odesa and the Soviet
 * return to Chernivtsi months before the fall of southern Bessarabia.
 *
 * Bessarabia and northern Bukovina, 28 June 1940 and 26 July 1941.
 * Southern Bessarabia reverted to Soviet control with Izmail, 26 August 1944.
 * https://encyclopedia.ushmm.org/content/en/article/1940-key-dates
 * https://mecc.gov.md/sites/default/files/istoria-xii_24_05_24_compressed.pdf#page=123
 * https://izmail-mr.od.gov.ua/pro-misto/istorychna-dovidka/
 * Transnistria between Dniester and Southern Bug remained an occupation.
 * Use the Romanian decree and final handover, including military administration.
 * https://mecc.gov.md/sites/default/files/istoria-xii_24_05_24_compressed.pdf#page=127
 * https://encyclopedia.ushmm.org/content/en/article/transnistria-governorate
 * https://en.wikipedia.org/wiki/Transnistria_Governorate
 * Galicia joined the General Government on 1 August 1941. Use the Soviet
 * capture of its district capital, Lviv, for the return of its eastern border.
 * https://encyclopedia.ushmm.org/content/en/article/german-administration-of-poland
 * https://ww2.uinp.gov.ua/1944r/
 */
import { stitchRings } from '../../packages/shared/src/rings';
import type { Box, PolityRow } from './ohm-patches';

const ROMANIA = 'Kingdom of Romania';
const TRANSNISTRIA = 'Romanian administration of Transnistria';
const BESSARABIA_FROM = '1941-07-26';
const BESSARABIA_UNTIL = '1944-08-26';
const GALICIA_FROM = '1941-08-01';
const GALICIA_UNTIL = '1944-07-27';
const TRANSNISTRIA_FROM = '1941-08-19';
const TRANSNISTRIA_UNTIL = '1944-04-01';

function ways(row: PolityRow): number[] {
  let n = 0;
  return row[6].map((delta) => (n += delta));
}

// A shared way appears once on each side of the line. Cancelling pairs
// leaves the boundary of the combined area, using OHM's own detailed ways.
function xor(...outlines: number[][]): number[] {
  const ids = new Set<number>();
  for (const outline of outlines) for (const id of outline) if (!ids.delete(id)) ids.add(id);
  return [...ids].sort((a, b) => a - b);
}

const deltas = (ids: number[]) => ids.map((id, i) => id - (ids[i - 1] ?? 0));

export function patchRomania(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
): void {
  const at = (name: string, start: string) => rows.find((r) => r[0] === name && r[1] === start);
  const interwar = at(ROMANIA, '1921');
  const ceded = at(ROMANIA, '1940-06-28');
  if (!interwar || !ceded) return;
  const bounds = (ids: number[]): Box => {
    let west = 180,
      south = 90,
      east = -180,
      north = -90;
    for (const id of ids) {
      const line = coarse[id]!;
      for (let i = 0; i < line.length; i += 2) {
        west = Math.min(west, line[i]!);
        south = Math.min(south, line[i + 1]!);
        east = Math.max(east, line[i]!);
        north = Math.max(north, line[i + 1]!);
      }
    }
    return [west, south, east, north];
  };
  // Check the shared ways in case a future OHM version also changes
  // territory outside the region or no longer produces a closed boundary.
  const region = (...outlines: number[][]) => {
    const ids = xor(...outlines);
    const [w, s, e, n] = bounds(ids);
    if (
      w < 22 ||
      s < 45 ||
      e > 32.2 ||
      n > 51 ||
      stitchRings(ids.map((id) => coarse[id]!)).length !== 1
    )
      throw new Error('OHM wartime Romania or Galicia outlines changed. Check their shared ways.');
    return ids;
  };

  // Use the June 1940 change alone. The August and September cessions
  // to Hungary and Bulgaria must stay out of the recovered territory.
  const bessarabia = region(ways(interwar), ways(ceded));
  const march = at('Soviet Union', '1940-03-12');
  const june = at('Soviet Union', '1940-06-28');
  if (march && june && !xor(ways(march), ways(june)).length) {
    march[6] = deltas(xor(ways(march), bessarabia));
    log.push(
      'Soviet Union retained the Dniester border until Romania ceded Bessarabia and northern Bukovina on 28 June 1940.',
    );
  }

  if (at(TRANSNISTRIA, TRANSNISTRIA_FROM)) return;
  const reduced = at(ROMANIA, '1940-09-07');
  const expanded = at(ROMANIA, TRANSNISTRIA_FROM);
  const soviet = at('Soviet Union', '1941-07-17');
  const general = at('Generalgouvernement', '1939-10-26');
  const extended = at('Generalgouvernement', GALICIA_FROM);
  const reich = at('German Reich', GALICIA_FROM);
  if (!reduced || !expanded || !soviet || !general || !extended || !reich) return;
  const restored = xor(ways(reduced), bessarabia);
  const transnistria = region(ways(expanded), restored);
  const galicia = region(ways(general), ways(extended));

  // Older snapshots already have the April 1944 gap filler. New builds
  // supply the same reduced outline from August through ADDITIONS.
  const legacy = at(ROMANIA, TRANSNISTRIA_UNTIL);
  if (legacy) {
    if (at(ROMANIA, BESSARABIA_UNTIL)) rows.splice(rows.indexOf(legacy), 1);
    else legacy[1] = BESSARABIA_UNTIL;
  }
  reduced[2] = expanded[1] = BESSARABIA_FROM;
  expanded[2] = BESSARABIA_UNTIL;
  expanded[5] = bounds(restored);
  expanded[6] = deltas(restored);
  const occupation: PolityRow = [
    TRANSNISTRIA,
    TRANSNISTRIA_FROM,
    TRANSNISTRIA_UNTIL,
    'Q167641',
    [30.21, 47.45],
    bounds(transnistria),
    deltas(transnistria),
    3,
  ];
  rows.push(occupation);
  settled.add(reduced);
  settled.add(expanded);
  settled.add(occupation);
  log.push(
    'Romania held Bessarabia and northern Bukovina from July 1941, with southern Bessarabia held until 26 August 1944. Separate the occupation of Transnistria (19 August 1941 to 1 April 1944) from the Kingdom.',
  );

  // OHM includes Galicia in both the Reich and its General Government.
  for (const row of [extended, reich]) {
    const after: PolityRow = [...row];
    after[1] = row[2] = GALICIA_UNTIL;
    const outline = xor(ways(row), galicia);
    after[5] = bounds(outline);
    after[6] = deltas(outline);
    if (row === extended) after[4] = general[4];
    settled.add(row);
    rows.push(after);
  }
  log.push(
    'Galicia removed from both German outlines when the Red Army took Lviv on 27 July 1944.',
  );

  const original = ways(soviet);
  const periods: [string, number[][]][] = [
    [BESSARABIA_FROM, [bessarabia]],
    [GALICIA_FROM, [bessarabia, galicia]],
    [TRANSNISTRIA_FROM, [bessarabia, galicia, transnistria]],
    [TRANSNISTRIA_UNTIL, [bessarabia, galicia]],
    [GALICIA_UNTIL, [bessarabia]],
    [BESSARABIA_UNTIL, []],
  ];
  let previous = soviet;
  for (const [start, excluded] of periods) {
    const next: PolityRow = [...previous];
    next[1] = previous[2] = start;
    next[6] = deltas(xor(original, ...excluded));
    settled.add(previous);
    rows.push(next);
    previous = next;
  }
  log.push(
    'Soviet Union, 1941–44. Use the same ways as the adjoining Romanian and Galician administrations to avoid overlapping claims and obsolete borders.',
  );
}
