/**
 * The UN lists the United Kingdom as administering power and records the
 * sovereignty dispute with Argentina. Preserve OHM's Argentine claim beneath
 * the smaller administration outline, using the same offshore ways for both.
 * https://digitallibrary.un.org/record/4009659/files/A_AC.109_2023_6-EN.pdf#page=3
 *
 * Britain took control on 3 January 1833. Argentina occupied the islands on
 * 2 April 1982 and surrendered at Stanley on 14 June, restoring British control.
 * https://www.argentina.gob.ar/ejercito/malvinas
 * https://wmr.iwm.org.uk/war/falklands-conflict-1982
 * https://assets.publishing.service.gov.uk/media/5a7ecbb9ed915d74e33f2774/20140428_Falklands_Statistical_Release-1982to2013.pdf#page=2
 */
import { stitchOrder } from '../../packages/shared/src/rings';
import type { Box, PolityRow } from './ohm-patches';

const NAME = 'British administration of the Falkland Islands (Islas Malvinas)';
const PERIODS = [
  ['1833-01-03', '1982-04-02'],
  ['1982-06-14', null],
] as const;

export function patchFalklands(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
): void {
  const argentina = rows.find(([name, , end]) => name === 'Argentina' && !end);
  if (!argentina) return;
  // Select entire island ways. Leave Tierra del Fuego, South Georgia and
  // South Sandwich Islands out of the administration change at Stanley.
  let acc = 0;
  const ids = argentina[6]
    .map((delta) => (acc += delta))
    .filter((id) => {
      const line = coarse[id];
      if (!line || line.length < 4) return false;
      for (let i = 0; i < line.length; i += 2) {
        const x = line[i]!;
        const y = line[i + 1]!;
        if (x < -62 || x > -57 || y < -53.5 || y > -50.5) return false;
      }
      return true;
    });
  if (!ids.length) return;
  const lines = ids.map((id) => coarse[id]!);
  const bounds: Box = [180, 90, -180, -90];
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 2) {
      bounds[0] = Math.min(bounds[0], line[i]!);
      bounds[1] = Math.min(bounds[1], line[i + 1]!);
      bounds[2] = Math.max(bounds[2], line[i]!);
      bounds[3] = Math.max(bounds[3], line[i + 1]!);
    }
  }
  if (bounds[0] > -60 || bounds[2] < -57.85 || stitchOrder(lines).flat().length !== ids.length)
    throw new Error('Check the OHM outlines of East and West Falkland before reusing them.');

  // During the intervening weeks the existing Argentine row alone covers the
  // islands. Keep the two end dates fixed when running the automatic gap repair.
  for (const [start, end] of PERIODS) {
    let row = rows.find((r) => r[0] === NAME && r[1] === start);
    if (!row) {
      const deltas = ids.map((id, i) => id - (ids[i - 1] ?? 0));
      row = [NAME, start, end, 'Q9648', [-57.85, -51.7], [...bounds], deltas, 2];
      rows.push(row);
      log.push(
        `${NAME} from ${start}${end ? ' until the Argentine landing on ' + end : ' following the Argentine surrender'}. Sovereignty is disputed by Argentina and the United Kingdom.`,
      );
    }
    settled.add(row);
  }
}
