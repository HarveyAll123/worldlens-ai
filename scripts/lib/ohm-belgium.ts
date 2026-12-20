/**
 * Eastern Belgium and Luxembourg. Use changes of administration for the
 * country outlines. The Western Front dates military control, including
 * the fighting in the Ardennes after the September 1944 liberation.
 *
 * Eupen, Malmedy and St Vith were annexed by decree on 18 May 1940.
 * The new frontier also included former Belgian municipalities around
 * Moresnet and Beho. Use the effective border of 1 June recorded by OHM.
 * https://www.belgiumwwii.be/belgique-en-guerre/articles/annexion-des-cantons-de-lest.html
 * https://orbilu.uni.lu/bitstream/10993/50449/1/GR-Atlas_26F.pdf#page=111
 * https://www.euro-support.be/people/terr/eumal/40.htm
 * The Vennbahn railway left five German enclaves on its Belgian side.
 * The Aachen district was assigned to the British zone after the war.
 * https://www.vennbahn.eu/wp-content/uploads/2019/09/Vennbahn-Stories_8_Kalterherberg_EN.pdf
 * https://www.cvce.eu/content/publication/1999/1/1/40dda3a5-d0d1-4496-848d-c0f84309ae8b/publishable_en.pdf#page=2
 *
 * Use the liberation of Eupen and Malmedy for the district's return.
 * https://eupenlives.be/images/broschueren/SightseeingGuide.pdf#page=5
 * https://brusselmuseum.be/sites/default/files/011belgiqueoccupee.pdf#page=41
 * In Luxembourg use the German civil administration from 2 August 1940
 * and the liberation of the capital on 10 September 1944.
 * https://open.ifz-muenchen.de/server/api/core/bitstreams/45045f6b-31ec-475b-acd5-14a469e8d506/content#page=55
 * https://sip.gouvernement.lu/dam-assets/publications/brochure-livre/minist-etat/sip/brochure/a-propos/A_propos_Histoire/a-propos-histoire-en.pdf#page=19
 */
import { stitchOrder } from '../../packages/shared/src/rings';
import type { PolityRow } from './ohm-patches';

const EUPEN = '1940-05-18';
const MORESNET_BEHO = '1940-06-01';
const LUXEMBOURG = '1940-08-02';
const RETURN_LUXEMBOURG = '1944-09-10';
const RETURN_EUPEN = '1944-09-11';

function ways(row: PolityRow) {
  let id = 0;
  return row[6].map((delta) => (id += delta));
}

// Cancel common ways to take the difference of two outlines, or transfer
// that difference across a shared border without redrawing either side.
function xor(...outlines: number[][]) {
  const ids = new Set<number>();
  for (const outline of outlines) for (const id of outline) if (!ids.delete(id)) ids.add(id);
  return [...ids].sort((a, b) => a - b);
}

function apply(row: PolityRow, region: number[]) {
  row[6] = xor(ways(row), region).map((id, i, ids) => id - (ids[i - 1] ?? 0));
}

export function patchBelgium(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
) {
  const at = (name: string, start: string) => rows.find((r) => r[0] === name && r[1] === start);
  const reich = (start: string) => at('German Reich', start);
  const belgium = at('Belgium', '1920-01-10');
  const restored = at('Belgium', '1944-09-03');
  const previous = reich('1939-03-22');
  const before = reich('1939-10-26');
  const may = reich(EUPEN);
  const june = reich(MORESNET_BEHO);
  const august = reich(LUXEMBOURG);
  const april = reich('1941-04-14');
  const retreat = reich('1944-07-27');
  if (!belgium || !previous || !before) return;

  // The October 1939 German revision dropped four Vennbahn enclaves and
  // the British zone missed the smallest, Rückschlag. Restore only loops
  // present as holes in Belgium and as territory in the earlier German row.
  const belgian = new Set(ways(belgium));
  const enclaves = ways(previous).filter((id) => {
    const line = coarse[id]!;
    return (
      belgian.has(id) &&
      line[0] === line.at(-2) &&
      line[1] === line.at(-1) &&
      line[0]! > 6.1 &&
      line[0]! < 6.4 &&
      line[1]! > 50.5 &&
      line[1]! < 50.7
    );
  });
  let repaired = 0;
  for (const row of rows) {
    if (row !== before && row[0] !== 'British occupation zone in Germany') continue;
    const ids = new Set(ways(row));
    const missing = enclaves.filter((id) => !ids.has(id));
    if (!missing.length) continue;
    apply(row, missing);
    repaired++;
  }
  if (repaired)
    log.push('Restore omitted Vennbahn enclaves in the interwar German and British zone outlines.');
  if (!restored || !may || !june || !august || !april || !retreat || at('Belgium', EUPEN)) return;

  // These two changes must consist solely of closed local boundaries. A
  // future change elsewhere in Germany cannot be transferred to Belgium.
  const local = (a: PolityRow, b: PolityRow) => {
    const ids = xor(ways(a), ways(b));
    const lines = ids.map((id) => coarse[id]!);
    if (
      !ids.length ||
      lines.some((line) =>
        line.some((v, i) => (i % 2 ? v < 50.1 || v > 50.8 : v < 5.85 || v > 6.5)),
      ) ||
      stitchOrder(lines).flat().length !== ids.length
    )
      throw new Error('Check the Eupen, Montzen and Beho boundary changes in OHM.');
    return ids;
  };
  const cantons = local(before, may);
  const communes = local(may, june);
  const district = xor(cantons, communes);
  const split = (row: PolityRow, date: string) => {
    const next: PolityRow = [...row];
    next[1] = row[2] = date;
    rows.push(next);
    settled.add(row);
    return next;
  };
  const reduced = split(belgium, EUPEN);
  apply(reduced, cantons);
  apply(split(reduced, MORESNET_BEHO), communes);

  // Both German versions mistakenly return to the May border while the
  // administration in Belgium continues to respect the June border.
  const oldWays = ways(may).filter((id) => communes.includes(id));
  for (const row of [august, april]) {
    const ids = new Set(ways(row));
    if (oldWays.length && oldWays.every((id) => ids.has(id))) apply(row, communes);
  }
  log.push(
    'Match both sides of the 18 May and 1 June 1940 transfers and retain the Montzen and Beho boundaries in 1940–41.',
  );

  // Keep Luxembourg and the shared river territory on the same schedule.
  // Their outlines on the two sides of the occupation are identical.
  const river = 'Germany-Luxembourg condominium';
  const grandDuchy = at('Luxembourg', '1840-09-12');
  const shared = at(river, '1816-08-07');
  const lux = at('Luxembourg', '1945');
  const rivers = at(river, '1945');
  let last = retreat;
  if (
    grandDuchy &&
    shared &&
    lux &&
    rivers &&
    !xor(ways(grandDuchy), ways(lux)).length &&
    !xor(ways(shared), ways(rivers)).length
  ) {
    grandDuchy[2] = shared[2] = LUXEMBOURG;
    settled.add(grandDuchy);
    settled.add(shared);
    lux[1] = rivers[1] = RETURN_LUXEMBOURG;
    last = split(retreat, RETURN_LUXEMBOURG);
    apply(last, xor(ways(lux), ways(rivers)));
    log.push('Restore Luxembourg and its shared river frontier on 10 September 1944.');
  }
  split(restored, RETURN_EUPEN);
  apply(restored, district);
  apply(split(last, RETURN_EUPEN), district);
  log.push('Restore the eastern Belgian frontier on 11 September 1944 with Eupen and Malmedy.');
}
