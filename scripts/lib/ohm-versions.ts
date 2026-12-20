/**
 * OHM often publishes successive outlines as independent relations. Normalise
 * their display intervals only where the same state occupies the same ground.
 * Never use the name alone as evidence that two separate territories coincide.
 */
import { insideRings, stitchOrder, stitchRings } from '../../packages/shared/src/rings';
import type { PolityRow } from './ohm-patches';

function idsOf(row: PolityRow) {
  let id = 0;
  return row[6].map((delta) => (id += delta));
}
const full = (s: string) => (s.length === 4 ? s + '-01-01' : s.length === 7 ? s + '-01' : s);

// The two sides use the same closed rings from 1950. Pakistan already
// has them in 1947. Restore that exact shared set on the other side,
// including the nested counter-enclaves. Per-ring land samples alone
// miss small islands of control and would fill in their inner holes.
// https://coochbehar.gov.in/brief-history/
// https://www.mea.gov.in/uploads/publicationdocs/24529_lba_mea_booklet_final.pdf#page=17
// https://mcrg.ac.in/statelessness/further_readings/stateless%20in%20south%20asia.pdf#page=4
export function reconcileBengal(rows: PolityRow[], coarse: number[][], log: string[]) {
  const independence = '1947-08-15',
    transfer = '1949-09-12',
    republic = '1950-01-26';
  const lasts = rows.filter(
    (p) => p[0] === 'Dominion of India' && p[1] >= independence && p[1] < republic,
  );
  const old = lasts.find((p) => p[1] === independence);
  const india = rows.find((p) => p[0] === 'India' && p[1] === republic);
  if (!old || !india || rows.some((p) => p[0] === 'Cooch Behar' && p[1] === independence)) return;
  const pakistan = rows
    .filter(
      (p) => p[0] === 'Dominion of Pakistan' && p[1] < republic && (!p[2] || p[2] > independence),
    )
    .map((p) => new Set(idsOf(p)));
  const original = new Set(idsOf(old));
  const missing = idsOf(india).filter(
    (id) =>
      !original.has(id) &&
      pakistan.length &&
      pakistan.every((ids) => ids.has(id)) &&
      coarse[id]!.every((v, k) => (k % 2 ? v > 25 && v < 27 : v > 88 && v < 90)),
  );
  if (!missing.length) return;
  if (
    missing.length !== 193 ||
    missing.some((id) => {
      const line = coarse[id]!;
      return line[0] !== line.at(-2) || line[1] !== line.at(-1);
    })
  )
    throw new Error('Review the shared Cooch Behar rings');
  const delta = (ids: number[]) =>
    ids.sort((a, b) => a - b).map((id, i, a) => (i ? id - a[i - 1]! : id));
  const mainland = stitchRings([...original].map((i) => coarse[i]!));
  const inside = missing.filter((id) => insideRings(mainland, coarse[id]![0]!, coarse[id]![1]!));
  const outside = missing.filter((id) => !inside.includes(id));
  const before = lasts.find((p) => p[1] < transfer && p[2] && p[2] > transfer);
  if (!before || inside.length !== 73) throw new Error('Review partition-era Bengal outlines');
  const after: PolityRow = [...before];
  after[1] = before[2] = transfer;
  rows.push(after);
  for (const row of [...lasts, after]) {
    const ids = idsOf(row);
    if (ids.some((id) => missing.includes(id))) throw new Error('Bengal enclave already present');
    row[6] = delta(ids.concat(row[1] < transfer ? inside : missing));
  }
  rows.push([
    'Cooch Behar',
    independence,
    transfer,
    null,
    [88.701, 26.223],
    [88, 25, 90, 27],
    delta(outside),
    2,
  ]);
  log.push(
    'Restore 193 common Bengal boundary rings, including nested enclaves. Transfer the Cooch Behar enclaves to India on 12 September 1949.',
  );
}

// The Italian outlines already exclude the ceded Alpine districts in
// 1945–46. France first includes them at signature, even though the
// Paris treaty came into force on 15 September 1947. Keep the unrelated
// Pyrenean corrections on their original date.
// https://history.state.gov/historicaldocuments/frus1946v04/d1
// https://www.christophe-terrier.fr/CT/Textes/gl2017_COG-2017-01-04-annexes-et-tableaux.pdf#page=75
export function reconcileAlps(rows: PolityRow[], coarse: number[][], log: string[]) {
  const at = (name: string, start: string) => rows.find((p) => p[0] === name && p[1] === start);
  const transfer = '1947-09-15';
  if (at('France', transfer)) return;
  const before = at('France', '1946-10-27'),
    after = at('France', '1947-02-10');
  const first = at('Italy', '1945-04-29'),
    second = at('Italy', '1946-06-02');
  if (!before || !after || !first || !second) return;
  const encode = (ids: number[]) =>
    ids.sort((a, b) => a - b).map((v, i, a) => (i ? v - a[i - 1]! : v));
  const xor = (a: number[], b: number[]) => {
    const ids = new Set(a);
    for (const i of b) if (!ids.delete(i)) ids.add(i);
    return [...ids];
  };
  const western = (id: number) =>
    coarse[id]!.every((v, i) => (i % 2 ? v > 43 && v < 46 : v > 6 && v < 8));
  const districts = xor(idsOf(before), idsOf(after)).filter(western);
  const pass = xor(idsOf(first), idsOf(second)).filter(western);
  // The pre-republic Italian outline already includes the Little St Bernard pass.
  if (
    districts.length !== 27 ||
    pass.length !== 2 ||
    !pass.every((id) => districts.includes(id)) ||
    stitchRings(districts.map((id) => coarse[id]!)).length !== 5
  )
    throw new Error('Recheck Franco-Italian border versions for the Paris treaty');
  rows.push(
    [after[0], transfer, after[2], after[3], after[4], after[5], after[6], after[7]],
    [second[0], transfer, second[2], second[3], second[4], second[5], second[6], second[7]],
  );
  after[2] = second[2] = transfer;
  after[6] = encode(xor(idsOf(after), districts));
  first[6] = encode(xor(idsOf(first), xor(districts, pass)));
  second[6] = encode(xor(idsOf(second), districts));
  log.push('Keep the five Alpine districts on the Italian side until 15 September 1947.');
}

// A country may have a closed exterior but a missing second ring, or a
// boundary that the fill algorithm would close with an imaginary chord.
// Reuse the opposite side of the same OHM border. Match exact junctions
// instead of unstable file offsets. Leave any changed source for review.
function repairOutlines(rows: PolityRow[], coarse: number[][], log: string[]) {
  const endpoints = (w: number) => [
    coarse[w]!.slice(0, 2).join(','),
    coarse[w]!.slice(-2).join(','),
  ];
  const between = (w: number, a: string, b: string) => {
    const [x, y] = endpoints(w);
    return (x === a && y === b) || (x === b && y === a);
  };
  for (const row of rows) {
    const [name, from] = row;
    const ids = idsOf(row);
    const odd = new Set<string>();
    for (const w of ids) for (const key of endpoints(w)) if (!odd.delete(key)) odd.add(key);
    if (!odd.size) continue;
    const first = ids.length;
    const addArc = (neighbour: string, ...nodes: string[]) => {
      if (!odd.has(nodes[0]!) || !odd.has(nodes.at(-1)!)) return;
      const candidates = rows.filter((r) => r[0] === neighbour).flatMap(idsOf);
      const path = nodes
        .slice(1)
        .map((key, i) => candidates.find((w) => between(w, nodes[i]!, key)));
      if (path.every((id): id is number => id !== undefined && !ids.includes(id)))
        ids.push(...path);
    };
    if (name === 'Free City of Cracow') {
      addArc('Kingdom of Poland', '19.5285,50.2145', '19.7243,50.1618');
      addArc('Austrian Empire', '19.8953,50.0377', '19.927,50.0536', '20.0033,50.0481');
    }
    if (
      ['Kingdom of Poland', 'General Government of Lublin', 'Regency Kingdom of Poland'].includes(
        name,
      )
    )
      addArc('Russian Empire', '24.1065,50.6347', '24.0982,50.6374');
    if (name === 'Military Frontier')
      addArc('Austrian Empire', '16.7124,45.3591', '16.7213,45.3622', '16.7193,45.3582');
    // A redundant coastal arc of Tidore duplicates the maritime boundary.
    // The Saxon spur belongs to Rudolstadt, meeting Sondershausen at one end.
    const remove = (a: string, b: string) => {
      if (!odd.has(a) || !odd.has(b)) return;
      const at = ids.findIndex(
        (w) => between(w, a, b) && coarse[w]![0] === Number(a.split(',')[0]),
      );
      if (at >= 0) ids.splice(at, 1);
    };
    if (name === 'Sultanate of Tidore') remove('127.8031,-0.3913', '128.071,-0.3212');
    if (name === 'Principality of Schwarzburg-Sondershausen' && from === '1806-08-06')
      remove('10.9871,51.3537', '10.9965,51.355');
    if (first === ids.length) continue;
    row[6] = ids.sort((a, b) => a - b).map((id, i) => id - (ids[i - 1] ?? 0));
    log.push(
      name +
        ' ' +
        from +
        ': ' +
        (first > ids.length
          ? 'removed a redundant boundary segment.'
          : 'joined the open outline using shared boundary segments.'),
    );
  }
}

export function reconcileVersions(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
) {
  repairOutlines(rows, coarse, log);
  // These are isolated lines, not additional versions of the countries.
  // The full outlines of the USA, the Dominion and the British Virgin
  // Islands already cover the same places and times.
  const fragments = new Set([
    'United States|1805-07-04',
    'Canada|1871-07-20',
    'United Kingdom|1960',
  ]);
  for (let i = rows.length - 1; i >= 0; i--) {
    const p = rows[i]!;
    if (
      fragments.has(p[0] + '|' + p[1]) &&
      p[6].length <= 2 &&
      !stitchRings(idsOf(p).map((w) => coarse[w]!)).length
    ) {
      rows.splice(i, 1);
      log.push(
        p[0] + ' ' + p[1] + ': discarded a non-polygon fragment alongside the full country.',
      );
      continue;
    }
    if (p[2] && full(p[2]) < full(p[1])) {
      rows.splice(i, 1);
      log.push(
        p[0] + ' ' + p[1] + ': discarded a reversed interval overlapping an existing outline.',
      );
      continue;
    }
    // The projection limit at about 85°S is not a land boundary. These
    // claim sectors close across Antarctica with long artificial chords.
    // Keep every other ring, including subantarctic islands. Article IV:
    // https://documents.ats.aq/cephandbook/Treaty_e.pdf#page=2
    if (p[5][1] < -84 && p[5][3] > -60) {
      const ids = idsOf(p),
        lines = ids.map((w) => coarse[w]!);
      const skip = new Set<number>();
      for (const ring of stitchOrder(lines)) {
        let south = 90,
          north = -90;
        for (const [k] of ring)
          for (let j = 1; j < lines[k]!.length; j += 2) {
            south = Math.min(south, lines[k]![j]!);
            north = Math.max(north, lines[k]![j]!);
          }
        if (south < -84 && north < -60) for (const [k] of ring) skip.add(k);
      }
      if (skip.size) {
        p[6] = ids.filter((_, k) => !skip.has(k)).map((id, k, a) => id - (a[k - 1] ?? 0));
        log.push(
          p[0] + ' ' + p[1] + ': omitted a projected Antarctic claim closing across the ice sheet.',
        );
      }
    }
  }

  const groups = new Map<string, PolityRow[]>();
  for (const row of rows) {
    const versions = groups.get(row[0]) ?? [];
    groups.set(row[0], versions);
    versions.push(row);
  }
  const remove = new Set<PolityRow>();
  for (const versions of groups.values()) {
    versions.sort(
      (a, b) =>
        full(a[1]).localeCompare(full(b[1])) || (a[2] ?? '9999').localeCompare(b[2] ?? '9999'),
    );
    for (let i = 1; i < versions.length; i++) {
      const p = versions[i - 1]!,
        q = versions[i]!;
      if (!p[2]) continue;
      const ends = full(p[2]),
        starts = full(q[1]);
      if (ends === starts) {
        settled.add(p);
        continue;
      }
      if (ends < starts) {
        // Some series use consecutive inclusive final days (e.g. the
        // Confederate states in January 1861, including one-day versions).
        if (
          p[2].length === 10 &&
          q[1].length === 10 &&
          Date.parse(starts) - Date.parse(ends) === 86400000
        ) {
          p[2] = q[1];
          settled.add(p);
          log.push(
            p[0] + ' ' + p[1] + ': include the last day before the next outline on ' + q[1] + '.',
          );
        }
        continue;
      }
      const ids = new Set(idsOf(p));
      const overlap = idsOf(q).filter((w) => ids.has(w)).length;
      if (overlap < Math.min(p[6].length, q[6].length) * 0.5) continue;
      if (full(p[1]) === starts) {
        if (p[2] === q[2] && overlap === p[6].length && overlap === q[6].length) {
          remove.add(p);
          log.push(p[0] + ' ' + p[1] + ': consolidated duplicate outlines.');
        } else if (q[2] && ends < full(q[2])) {
          q[1] = p[2];
          settled.add(p);
          log.push(
            p[0] + ': follow the initial short-lived version with the longer one on ' + q[1] + '.',
          );
        }
        continue;
      }
      if (q[2] && full(q[2]) < ends) {
        // A short-lived version inside a longer one. Resume the previous
        // outline at the end of the intervening interval.
        const resume: PolityRow = [...p];
        resume[1] = q[2];
        rows.push(resume);
        settled.add(resume);
        settled.add(q);
      }
      // Prefer an actual handover day to a placeholder year.
      if (q[1].length === 4 && p[2].startsWith(q[1]) && p[2].length === 10) q[1] = p[2];
      else p[2] = q[1];
      settled.add(p);
      log.push(p[0] + ' ' + p[1] + ': avoid painting both versions from ' + q[1] + '.');
    }
  }
  for (let i = rows.length - 1; i >= 0; i--) if (remove.has(rows[i]!)) rows.splice(i, 1);
}
