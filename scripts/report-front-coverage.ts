/**
 * Rerun after data:audit-battles --write. Keep the original set of reports
 * fixed even if a site drops outside a newer theatre's footprint.
 */
import { format } from 'prettier';
import { readFileSync, writeFileSync } from 'node:fs';
import { BATTLE_EVENTS, BATTLE_DATE_REVIEWS } from '../packages/shared/src/data/battles';
import { HISTORICAL_EVENTS } from '../packages/shared/src/data/historical-events';
import {
  isBattleMarker,
  battleAliases,
  battleContexts,
  battleSiteWindows,
} from '../packages/shared/src/battle-timing';
import {
  FRONT_THEATRES,
  frontView,
  battleOnFront,
  reconstructedFrontlines,
} from '../packages/shared/src/data/fronts';
import { listedSpan } from '../packages/shared/src/temporal';
import { dayNumber, dayToMs, theatreActive } from '../packages/shared/src/fronts';
import links from '../packages/shared/src/data/fronts/battle-theatres.json';
import { CONTACT_KM, type TheatreLinks } from '../packages/shared/src/battle-contact';

const data: TheatreLinks = links;
const baseline = readFileSync('BATTLE_MARKER_REVIEW.md', 'utf8')
  .split(/\r?\n/)
  .map((line) => line.split('|').map((c) => c.trim()))
  .filter((r) => r[7] === 'Other site');
if (baseline.length !== 192) throw new Error('Expected the original 192 markers');
const events = [...BATTLE_EVENTS, ...HISTORICAL_EVENTS.filter((e) => isBattleMarker(e.id))];
const byId = new Map(events.map((e) => [e.id, e]));
const day = (d: number) => new Date(dayToMs(d)).toISOString().slice(0, 10);
const byDay = new Map<number, Set<string>>();
const ids = baseline.map((r) => r[1]!);
for (const id of ids) {
  const e = byId.get(id)!;
  for (const t of battleSiteWindows(id) ?? [e.time]) {
    const span = listedSpan(t, 'day');
    if (!span) continue;
    for (let d = dayNumber(span.startMs); d < dayNumber(span.endMs); d++) {
      if (!byDay.has(d)) byDay.set(d, new Set());
      byDay.get(d)!.add(id);
    }
  }
}
const hit = new Map<string, string>();
const inMesh = new Set<string>();
for (const [d, list] of [...byDay].sort((a, b) => a[0] - b[0])) {
  const ms = dayToMs(d + 0.5);
  const active = new Set(FRONT_THEATRES.filter((t) => theatreActive(t, d)).map((t) => t.id));
  const visible = battleOnFront(ms, reconstructedFrontlines(ms));
  for (const id of list) {
    if (!data.links[id]?.some((k) => active.has(k))) continue;
    inMesh.add(id);
    if (!hit.has(id) && visible(byId.get(id)!)) hit.set(id, day(d));
  }
}
const rows: string[] = [];
const totals = new Map<string, number>();
for (const id of ids) {
  const e = byId.get(id)!;
  const kind = battleContexts.get(id)?.kind;
  const state = battleAliases.has(id)
    ? 'Duplicate'
    : hit.has(id)
      ? 'Front or handover'
      : !inMesh.has(id)
        ? 'Outside coverage'
        : kind === 'water' || kind === 'air' || kind === 'separate'
          ? 'Separate action'
          : 'Other site';
  totals.set(state, 1 + (totals.get(state) ?? 0));
  rows.push(
    '| ' +
      [
        id,
        e.title,
        kind ?? 'local',
        data.links[id]?.join(', ') ?? '—',
        state,
        hit.get(id) ?? '—',
      ].join(' | ') +
      ' |',
  );
}
const unknown = Object.entries(BATTLE_DATE_REVIEWS).filter(
  ([k, r]) => !r.confirmed && byId.get('wd-' + k)?.time.precision !== 'day',
);
const coverage = FRONT_THEATRES.map((t) => {
  if (!frontView(t.id)) throw new Error('No playable line in ' + t.id);
  return (
    '| ' +
    [
      t.name,
      day(t.start),
      day(t.end),
      t.places.length,
      Object.values(data.links).filter((ids) => ids.includes(t.id)).length,
    ].join(' | ') +
    ' |'
  );
});
const description: [string, string][] = [
  ['Front or handover', 'match a mapped front or documented handover'],
  ['Separate action', 'are separate air, naval or other actions'],
  ['Other site', 'are other battle sites'],
  ['Outside coverage', 'fall outside the reconstruction'],
  ['Duplicate', 'are duplicate records'],
];
const summary = new Intl.ListFormat('en').format(
  description.flatMap(([label, result]) =>
    totals.has(label) ? [totals.get(label) + ' ' + result] : [],
  ),
);
const mapped = Object.keys(data.links).length;
// A label inventory is a triage aid. Parent labels can describe coalitions,
// theatres, overlapping wars or aliases. Do not count them as distinct wars.
const source = JSON.parse(readFileSync('packages/shared/src/data/battles.json', 'utf8')) as {
  rows: unknown[][];
};
const groups = new Map<string, { count: number; mapped: number; first: string; last: string }>();
for (const row of source.rows) {
  const label = String(row[12] ?? row[11] ?? '');
  if (!/\b(?:wars?|invasion|rebellion|revolution|insurgency|uprising)\b/i.test(label)) continue;
  const year = String(row[4]).slice(0, 4);
  const g = groups.get(label) ?? { count: 0, mapped: 0, first: year, last: year };
  g.count++;
  g.last = year;
  if (data.links['wd-' + String(row[0])]) g.mapped++;
  groups.set(label, g);
}
const gaps = [...groups]
  .filter(([, g]) => g.mapped === 0)
  .sort(([a, x], [b, y]) => y.count - x.count || a.localeCompare(b, 'en'));
const report = [
  '# Frontline coverage and battle sites',
  '',
  'The map has ' +
    coverage.length +
    ' reconstructed theatres and ' +
    FRONT_THEATRES.reduce((n, t) => n + t.places.length, 0) +
    ' control positions, including neutral and unnamed positions. ' +
    mapped +
    ' of ' +
    events.length +
    ' battle records intersect at least one reconstruction by location and date. A spatial match does not establish contact. Unmatched records include sea battles, missing wars, outlying sites and actions without an exact day.',
  '',
  'The counts describe this catalogue. There is no complete inventory of every war since 1800 here. The front between control points is estimated. Country borders, ceasefire lines and military control are distinct layers. See [campaign sources](scripts/fronts) for dates and limitations.',
  '',
  'The [ground audit](scripts/audit-fronts.ts) samples areas of control using the same geometry. Run `pnpm data:audit-fronts` to locate estimates over 70 km from the nearest supporting position where a position of the other side is closer. See [areas flagged in the 69-campaign review](FRONTLINE_AUDIT.md#ground-estimates-in-the-69-campaign-update) for examples. The battle marker test below measures distance to the drawn line, so passing it does not verify the line itself.',
  '',
  '| Theatre | From | Through | Positions | Overlapping records |',
  '| --- | --- | --- | ---: | ---: |',
  ...coverage,
  '',
  '## Recheck of the 192 markers',
  '',
  'The [previous review](BATTLE_MARKER_REVIEW.md) identifies these 192 records. At noon UTC on the dates of local action, ' +
    summary +
    '. Contact requires a distance of at most ' +
    CONTACT_KM +
    ' km from a line for the relevant campaign or a documented change of control on that day. A handover may remove the line on the day of capture. Other sites include raids and resistance as well as gaps in the reconstruction. A site outside coverage cannot be checked against a mapped front. The last column shows the first eligible noon in a covered theatre. The map uses the displayed hour. With Frontlines enabled, turn on **Layers → Other battle sites** to see separate actions, other sites and battles outside coverage in amber.',
  '',
  '| ID | Battle | Context | Intersecting theatres | Result | First eligible day |',
  '| --- | --- | --- | --- | --- | --- |',
  ...rows,
  '',
  '## ' + unknown.length + ' records without a verified day',
  '',
  'The calendar retains the available evidence. No daily marker is inferred from a month, an alternative date, or a report received after an event. See the [early](scripts/lib/research-early.md), [middle](scripts/lib/research-middle.md) and [late](scripts/lib/research-late.md) research notes. The separate Baltic campaign has a date range but no verified day at its offshore point.',
  '',
  ...unknown.map(
    ([id, r]) => '- [' + byId.get('wd-' + id)!.title + '](' + r.url + ') (' + id + '). ' + r.reason,
  ),
  '',
  '## Conflict labels with no overlapping markers',
  '',
  'This list checks ' +
    groups.size +
    ' war, invasion, rebellion, revolution, insurgency or uprising labels in the bundled Wikidata records. For each entry below, none of its events matched a reconstruction by date, position and conflict. The years describe the events in the catalogue. They are not complete war dates. Labels overlap and may include alternative names, battles at sea or civil unrest. Even a match in another group does not mean that a whole war is covered.',
  '',
  '| Source label | Records | Earliest start | Latest start |',
  '| --- | ---: | --- | --- |',
  ...gaps.map(
    ([label, g]) =>
      '| ' + [label.replaceAll('|', '/'), g.count, g.first, g.last].join(' | ') + ' |',
  ),
  '',
].join('\n');
writeFileSync('FRONT_COVERAGE.md', await format(report, { parser: 'markdown', printWidth: 100 }));
console.log(
  coverage.length,
  'theatres,',
  mapped,
  'overlapping records,',
  unknown.length,
  'unresolved days.',
  summary,
);
