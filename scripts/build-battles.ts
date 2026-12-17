/**
 * Builds the battle layer from Wikidata (CC0): every battle, siege, naval battle and offensive
 * since 1800 that Wikidata gives a coordinate and a date.
 *
 *   pnpm data:battles
 *
 * Output (committed; CC0): packages/shared/src/data/battles.json — one compact row per battle.
 * Wikidata changes daily, so re-running the script refreshes the snapshot; the output records
 * when it was generated. Battles already curated in historical-events.ts (same English
 * Wikipedia article) are skipped so the curated record wins, and the few whose statements
 * mislead the date rules keep the dates set by hand in DATE_OVERRIDES.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFLICTS } from '../packages/shared/src/data/conflicts';
import { HISTORICAL_EVENTS } from '../packages/shared/src/data/historical-events';
import {
  addUnits,
  formatAt,
  intersects,
  parseIso,
  periodAt,
  temporalSpan,
  toIso,
} from '../packages/shared/src/temporal';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const OUT = path.join(root, 'packages/shared/src/data/battles.json');

const ENDPOINT = 'https://query.wikidata.org/sparql';
// Wikimedia's User-Agent policy asks for a contact; override with WIKIDATA_USER_AGENT.
const USER_AGENT =
  process.env.WIKIDATA_USER_AGENT ??
  'WorldLens/0.1 (https://github.com/HarveyAll123/worldlens-ai; battle layer build)';

const TYPES: Record<string, 'battle' | 'siege' | 'naval' | 'offensive'> = {
  Q178561: 'battle',
  Q188055: 'siege',
  Q1261499: 'naval',
  Q2001676: 'offensive',
};

export type Binding = Record<string, { value: string } | undefined>;

async function sparql(query: string): Promise<Binding[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/sparql-results+json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: new URLSearchParams({ query }),
    });
    if (res.ok)
      return ((await res.json()) as { results: { bindings: Binding[] } }).results.bindings;
    if (attempt >= 3 || (res.status !== 429 && res.status < 500))
      throw new Error(
        `Wikidata query failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`,
      );
    await new Promise((r) => setTimeout(r, 5_000 * (attempt + 1)));
  }
}

const qid = (uri: string | undefined) => uri?.replace('http://www.wikidata.org/entity/', '') ?? '';
/** English Wikipedia title with spaces (as article URLs encode them as underscores). */
const wikiTitle = (url: string | undefined) =>
  url
    ? decodeURIComponent(url.replace('https://en.wikipedia.org/wiki/', '')).replace(/_/g, ' ')
    : null;

/** Wikidata time + precision (11 day, 10 month, 9 year) → partial ISO date. */
function isoAt(time: string, precision: number): string | null {
  const m = /^([+-]?\d{4,})-(\d{2})-(\d{2})T/.exec(time);
  if (!m) return null;
  const year = m[1]!.replace(/^\+/, '');
  if (precision >= 11) return `${year}-${m[2]}-${m[3]}`;
  if (precision === 10) return `${year}-${m[2]}`;
  if (precision === 9) return year;
  return null;
}

const PRECISION_CODE = { 11: 'd', 10: 'm', 9: 'y' } as const;
type PrecisionCode = (typeof PRECISION_CODE)[keyof typeof PRECISION_CODE];

/**
 * A battle's date: a day, a month or a year, or a range of them. `dateLabel` is set when the
 * two ends are known to different precisions ("23 Jan 1942 – Feb 1942"): the range is then the
 * part of the battle that is certain (`certainPart`) and the label gives the dates as known.
 * `pointInTime` marks the date of a point in time statement (P585), which bestDate starts from.
 */
export interface BattleDate {
  start: string;
  end: string | null;
  precision: PrecisionCode;
  dateLabel?: string;
  pointInTime?: true;
}

const FINENESS: Record<PrecisionCode, number> = { y: 0, m: 1, d: 2 };
const GRANULARITY = { d: 'day', m: 'month', y: 'year' } as const;

/** The start of a calendar unit → partial ISO date at that precision ("1942-02-01"). */
const isoOf = (ms: number, code: PrecisionCode) =>
  toIso(ms).slice(0, code === 'd' ? 10 : code === 'm' ? 7 : 4);

/**
 * The date one result row gives — a point in time (P585), or a start time (P580) with any end
 * time (P582); null when it has none to use. An end date coarser than a year (decade, century)
 * is ignored rather than coarsening the start, and one before the start is dropped. Ends known
 * to different precisions give the part that is certain (`certainPart`).
 */
export function dateOfRow(r: Binding): BattleDate | null {
  const prec = Number(r.prec?.value);
  if (!r.time || !(prec in PRECISION_CODE)) return null;
  const code = PRECISION_CODE[prec as keyof typeof PRECISION_CODE];
  const start = isoAt(r.time.value, prec);
  if (!start) return null;
  if (r.kind?.value === 'P585') return { start, end: null, precision: code, pointInTime: true };
  // An end to the hour or minute is an end to the day.
  const endPrec = Math.min(11, Number(r.endPrec?.value));
  const end = r.end && endPrec >= 9 ? isoAt(r.end.value, endPrec) : null;
  if (!end) return { start, end: null, precision: code };
  const endCode = PRECISION_CODE[endPrec as keyof typeof PRECISION_CODE];
  if (endCode === code) return { start, end: end > start ? end : null, precision: code };
  return certainPart(start, code, end, endCode);
}

/**
 * A range whose ends are known to different precisions, as the part of it that certainly
 * took place, at the finer precision: from the last unit of the start to the first unit of
 * the end. The battle of Rabaul began on 23 January 1942 and ended in February, so it was on
 * from 23 January to 1 February at least; a siege of "1822 – 23 June 1822" on 23 June. Stored
 * at the coarser precision instead ("Jan – Feb 1942"), it was on no day of the timeline, which
 * lists a range of months only on the days between them. The label keeps the dates as known,
 * and the end stays even where it is the start, so the card reads "date range", not an exact
 * day.
 */
function certainPart(
  start: string,
  startCode: PrecisionCode,
  end: string,
  endCode: PrecisionCode,
): BattleDate {
  const fine = FINENESS[startCode] > FINENESS[endCode] ? startCode : endCode;
  const first = periodAt(parseIso(start), GRANULARITY[startCode]);
  const last = periodAt(parseIso(end), GRANULARITY[endCode]);
  // An end before the start is a mistake: the start alone.
  if (last.endMs <= first.startMs) return { start, end: null, precision: startCode };
  let from = addUnits(first.endMs, GRANULARITY[fine], -1);
  let until = last.startMs;
  // A day inside the coarse unit at the other end ("26 May – May 1806"): that day alone.
  if (from > until) {
    if (fine === startCode) until = from;
    else from = until;
  }
  const said = (iso: string, code: PrecisionCode) =>
    formatAt(parseIso(iso), GRANULARITY[code], { upper: false });
  return {
    start: isoOf(from, fine),
    end: isoOf(until, fine),
    precision: fine,
    dateLabel: `${said(start, startCode)} – ${said(end, endCode)}`,
  };
}

const spanOf = (d: BattleDate) =>
  temporalSpan({
    start: d.start,
    ...(d.end ? { end: d.end } : {}),
    precision: GRANULARITY[d.precision],
    approximate: false,
  });

/** Whether date `a` takes in all of date `b`, and more. */
function covers(a: BattleDate, b: BattleDate): boolean {
  const x = spanOf(a);
  const y = spanOf(b);
  return x.startMs <= y.startMs && y.endMs <= x.endMs && x.endMs - x.startMs > y.endMs - y.startMs;
}

/**
 * Of two dates of one battle, the one that says more if they agree (the first otherwise): the
 * more precise, or of two as precise the one that takes in the other. Items often give a year
 * as the point in time and the days as start and end time — the siege of Fort St. Philip has
 * "1815" and 9–18 January 1815 — or a day or a month inside the range: the Dunkirk evacuation
 * has 4 June 1940 and 26 May – 4 June, the Ice Cruise of the Baltic Fleet March 1918 and
 * February – May. Keeping whichever row came first lost the more precise date of 327 battles in
 * the October 2026 snapshot, and the range around the point in time of 125 more: a year or a
 * month alone is on no day of the timeline, and one day of a battle is not all of it.
 * Dates that do not overlap are a mix-up in Wikidata (the 2014 battle of Sievierodonetsk also
 * carries the 2022 battle's days): the more precise is no better there.
 */
export function finerDate(a: BattleDate, b: BattleDate): BattleDate {
  if (!intersects(spanOf(a), spanOf(b))) return a;
  if (b.precision !== a.precision) return FINENESS[b.precision] > FINENESS[a.precision] ? b : a;
  return covers(b, a) ? b : a;
}

const order = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

/**
 * A battle's date from the dates of all its statements, folded with finerDate in a fixed
 * order: the point in time first — the date Wikidata gives the battle as a whole — then the
 * coarsest, then the earliest. A start and end time replace the point in time where they agree
 * with it and say more; where they disagree, it stays: it is often the last day of a battle
 * whose range Wikidata ends early or in the wrong month (the battle of Le Bourget: 30 October
 * 1870, and 27–30 September). Folded in the order the query service returns the rows, which is
 * not fixed, the same statements could give another date on the next run.
 */
export function bestDate(dates: BattleDate[]): BattleDate {
  const [first, ...rest] = [...dates].sort(
    (a, b) =>
      Number(!!b.pointInTime) - Number(!!a.pointInTime) ||
      FINENESS[a.precision] - FINENESS[b.precision] ||
      order(a.start, b.start) ||
      order(a.end ?? '', b.end ?? '') ||
      order(a.dateLabel ?? '', b.dateLabel ?? ''),
  );
  return rest.reduce((best, d) => finerDate(best, d), first!);
}

/**
 * Battles that the rules above date wrongly from Wikidata's statements, with the dates their
 * Wikipedia article gives instead and why. Most have a range that takes in the battle's point
 * in time but is not the battle's own — the siege around a sortie, the campaign around a
 * battle, a range that runs on past the end or has a typo in its year — which the rules keep,
 * so the battle was listed on days it was not fought (the typo in the Battle of the Frontiers'
 * end would put it on more than 1,800). In December 2026 each battle the rules had just
 * re-dated (to a range around its point in time, or to the certain part of a range whose ends
 * are known to different precisions) was checked against its English Wikipedia article (for
 * Kavkaria, the Greek one), and those listed a week or more beyond the article's dates are
 * here. Left as Wikidata gives them: ranges a few days off, as sources differ; those the
 * article's own text bears out (fighting before or after the dates in its infobox, a date in
 * the Julian calendar); and battles with no such article, all of them ranges the rules only
 * narrow to the part that is certain. Dates are written as Wikidata states them, a day, a month
 * or a year at each end (`statedDate`), and the record says where they come from (battles.json
 * `dateOverrides`). The build names any entry Wikidata has come to agree with, so it can go.
 */
export const DATE_OVERRIDES: Record<string, { start: string; end?: string; why: string }> = {
  // Battle of Castellón
  Q2888259: {
    start: '1809-01-01',
    why: 'an ambush on 1 January 1809; Wikidata also gives 25 December 1808 – 2 January 1809.',
  },
  // Battle of Bayonne
  Q3485838: {
    start: '1814-04-14',
    why: "a sortie from the besieged city on 14 April 1814; Wikidata's range, 27 February – 5 June 1814, is months wider.",
  },
  // Battle of Kavkaria (no English article)
  Q12880443: {
    start: '1827-09-07',
    end: '1827-09-08',
    why: "fought on 26–27 August 1827 (Greek Wikipedia), Julian dates: 7–8 September in the Gregorian calendar the timeline uses. Wikidata gives both pairs of days, each marked as the other calendar's, so together they spanned 26 August – 20 September.",
  },
  // Battle of the Frontiers
  Q687572: {
    start: '1914-08-07',
    end: '1914-09-06',
    why: "7 August – 6 September 1914; Wikidata's end, 13 September 1919, has the wrong year.",
  },
  // Battle of Delville Wood
  Q1096151: {
    start: '1916-07-15',
    end: '1916-09-03',
    why: "15 July – 3 September 1916; Wikidata's range, 14 July – 15 September, is wider.",
  },
  // Battle of Transylvania
  Q2633083: {
    start: '1916-08-27',
    end: '1916-10-16',
    why: "27 August – 16 October 1916, by when the Romanian armies had been driven out of Transylvania; Wikidata's end, 26 November, is later.",
  },
  // Battle of Drocourt-Quéant Line
  Q5308173: {
    start: '1918-09-01',
    end: '1918-09-03',
    why: '1–3 September 1918; Wikidata gives 1917 – 11 November 1918.',
  },
  // Battle of Daugavpils
  Q1135598: {
    start: '1920-01-03',
    end: '1920-01-05',
    why: "3–5 January 1920; Wikidata's end, 25 January, is later.",
  },
  // Battle of Kilometer 7
  Q4871442: {
    start: '1932-11-07',
    end: '1933-02',
    why: "7 November 1932 – February 1933; Wikidata's start, 7 November 1931, has the wrong year.",
  },
  // Battle of Ingavi (1935)
  Q2887982: {
    start: '1935-06-04',
    end: '1935-06-08',
    why: "4–8 June 1935; Wikidata's range, May – 12 June 1935, is wider.",
  },
  // Battle of Sidon (1941)
  Q29075700: {
    start: '1941-06-13',
    end: '1941-06-15',
    why: "13–15 June 1941; Wikidata's range, 8 June – 14 July 1941, is that of the Syria–Lebanon campaign.",
  },
  // Demyansk Pocket
  Q161033: {
    start: '1942-02-08',
    end: '1942-05-20',
    why: "8 February – 20 May 1942; Wikidata's start, 7 January, is that of the Soviet offensive that made the pocket.",
  },
  // Defense of the Adzhimushkay quarry
  Q1984212: {
    start: '1942-05-16',
    end: '1942-10-30',
    why: '16 May – 30 October 1942, the end Wikidata also gives as its point in time; its end time, 30 November, is a month later.',
  },
  // Kozara Offensive
  Q2985697: {
    start: '1942-06-10',
    end: '1942-07-17',
    why: '10 June – 17 July 1942; Wikidata gives August 1942 for its end and its point in time.',
  },
  // Case Blue
  Q158287: {
    start: '1942-06-28',
    end: '1942-11-24',
    why: "28 June – 24 November 1942; Wikidata's start, 1 June, is earlier.",
  },
  // Battle of the Green Islands
  Q4391729: {
    start: '1944-02-15',
    end: '1944-02-20',
    why: "15–20 February 1944; Wikidata's range, 29 January – 27 February, also takes in the reconnaissance of late January.",
  },
  // Battle of Chumb
  Q4870703: {
    start: '1971-12-03',
    end: '1971-12-11',
    why: '3–11 December 1971; Wikidata gives only months, November – December 1971.',
  },
  // Siege of Khost
  Q3080960: {
    start: '1980-01',
    end: '1991-03-31',
    why: "until 31 March 1991, when the city was taken; Wikidata's end, 11 April 1991, is later (its start, January 1980, is kept).",
  },
  // Al-Shifa Hospital siege
  Q123422121: {
    start: '2024-03-18',
    end: '2024-04-01',
    why: "two sieges, 11–24 November 2023 and 18 March – 1 April 2024. A record has one span, and Wikidata's November 2023 – 1 April 2024 would list it on the months between, so it keeps the second, which Wikidata gives to the day.",
  },
};

/**
 * A start and an end as Wikidata would state them — "1932-11-07" a day, "1933-02" a month,
 * "1933" a year — read as dateOfRow reads a statement, so a date set by hand is stored the way
 * the rules store Wikidata's (ends known to different precisions as the part that is certain).
 * A day that is not in the calendar ("1942-02-30") is refused: stored as written, it would be
 * read as a day of the next month, and the data test, comparing the record with this date,
 * would carry the same typo on both sides.
 */
export function statedDate(start: string, end?: string): BattleDate {
  const statement = (iso: string) => {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(iso);
    if (!m) throw new Error(`not a day, a month or a year: ${iso}`);
    const [year, month, day] = [Number(m[1]), Number(m[2] ?? 1), Number(m[3] ?? 1)];
    const at = new Date(Date.UTC(year, month - 1, day));
    if (at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day)
      throw new Error(`not a day of the calendar: ${iso}`);
    return {
      time: { value: `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}T00:00:00Z` },
      prec: { value: m[3] ? '11' : m[2] ? '10' : '9' },
    };
  };
  const from = statement(start);
  const until = end ? statement(end) : null;
  const date = dateOfRow({ ...from, ...(until ? { end: until.time, endPrec: until.prec } : {}) });
  if (!date || (end && !date.end)) throw new Error(`not a date: ${start} – ${end}`);
  return date;
}

/** A battle's date: the one set by hand (DATE_OVERRIDES), else the best of its statements'. */
export function battleDate(qid: string, dates: BattleDate[]): BattleDate {
  const set = DATE_OVERRIDES[qid];
  return set ? statedDate(set.start, set.end) : bestDate(dates);
}

const sameDate = (a: BattleDate, b: BattleDate) =>
  a.start === b.start &&
  a.end === b.end &&
  a.precision === b.precision &&
  a.dateLabel === b.dateLabel;

interface Battle {
  qid: string;
  label: string;
  description: string | null;
  type: (typeof TYPES)[string];
  /** Its date (battleDate), once every row is in. */
  date: BattleDate;
  /** The date of each of its statements. */
  dates: BattleDate[];
  lat: number;
  lon: number;
  sitelinks: number;
  article: string | null;
  parents: string[];
}

async function fetchBattles(): Promise<Map<string, Battle>> {
  // One row per date statement (deprecated ones, known to be wrong, left out): the best
  // date of each battle is chosen below.
  const rows = await sparql(`
    SELECT ?b ?type ?label ?desc ?coord ?kind ?time ?prec ?end ?endPrec ?sitelinks ?article ?part WHERE {
      VALUES ?type { ${Object.keys(TYPES)
        .map((t) => `wd:${t}`)
        .join(' ')} }
      ?b wdt:P31 ?type ; wdt:P625 ?coord ; wikibase:sitelinks ?sitelinks ; rdfs:label ?label .
      FILTER(LANG(?label) = "en")
      { ?b p:P585 ?date . ?date psv:P585 [ wikibase:timeValue ?time ; wikibase:timePrecision ?prec ] .
        BIND("P585" AS ?kind) }
      UNION
      { ?b p:P580 ?date . ?date psv:P580 [ wikibase:timeValue ?time ; wikibase:timePrecision ?prec ] .
        OPTIONAL { ?b p:P582 ?until . ?until psv:P582 [ wikibase:timeValue ?end ; wikibase:timePrecision ?endPrec ] .
                   FILTER NOT EXISTS { ?until wikibase:rank wikibase:DeprecatedRank } } }
      FILTER NOT EXISTS { ?date wikibase:rank wikibase:DeprecatedRank }
      FILTER(YEAR(?time) >= 1800 && ?time <= NOW())
      OPTIONAL { ?b schema:description ?desc . FILTER(LANG(?desc) = "en") }
      OPTIONAL { ?article schema:about ?b ; schema:isPartOf <https://en.wikipedia.org/> }
      OPTIONAL { ?b wdt:P361 ?part }
    }`);
  const out = new Map<string, Battle>();
  for (const r of rows) {
    const id = qid(r.b?.value);
    const date = dateOfRow(r);
    const coord = /^Point\(([-\d.eE]+) ([-\d.eE]+)\)$/.exec(r.coord?.value ?? '');
    if (!id || !date || !coord) continue;
    const lon = Number(coord[1]);
    const lat = Number(coord[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      continue;
    const existing = out.get(id);
    if (existing) {
      // Several statements → several rows: keep the first record, collect every date and
      // every "part of".
      const part = qid(r.part?.value);
      if (part && !existing.parents.includes(part)) existing.parents.push(part);
      existing.dates.push(date);
      continue;
    }
    const part = qid(r.part?.value);
    out.set(id, {
      qid: id,
      label: r.label!.value,
      description: r.desc?.value ?? null,
      type: TYPES[qid(r.type?.value)] ?? 'battle',
      date,
      dates: [date],
      lat: Math.round(lat * 1e4) / 1e4,
      lon: Math.round(lon * 1e4) / 1e4,
      sitelinks: Number(r.sitelinks?.value ?? 0),
      article: wikiTitle(r.article?.value),
      parents: part ? [part] : [],
    });
  }
  for (const b of out.values()) b.date = battleDate(b.qid, b.dates);
  return out;
}

interface Item {
  label: string | null;
  article: string | null;
  parents: string[];
}

/** Labels, Wikipedia titles and "part of" links for the given items (batched). */
async function fetchItems(ids: string[]): Promise<Map<string, Item>> {
  const out = new Map<string, Item>();
  for (let i = 0; i < ids.length; i += 400) {
    const values = ids
      .slice(i, i + 400)
      .map((id) => `wd:${id}`)
      .join(' ');
    const rows = await sparql(`
      SELECT ?x ?label ?article ?parent WHERE {
        VALUES ?x { ${values} }
        OPTIONAL { ?x rdfs:label ?label . FILTER(LANG(?label) = "en") }
        OPTIONAL { ?article schema:about ?x ; schema:isPartOf <https://en.wikipedia.org/> }
        OPTIONAL { ?x wdt:P361 ?parent }
      }`);
    for (const r of rows) {
      const id = qid(r.x?.value);
      const item = out.get(id) ?? {
        label: r.label?.value ?? null,
        article: wikiTitle(r.article?.value),
        parents: [],
      };
      const parent = qid(r.parent?.value);
      if (parent && !item.parents.includes(parent)) item.parents.push(parent);
      out.set(id, item);
    }
  }
  return out;
}

/** Participants (P710) and location (P276) labels, batched. */
async function fetchDetails(
  ids: string[],
): Promise<
  Map<string, { participants: Array<[string, 'person' | 'state' | 'other']>; place: string | null }>
> {
  const out = new Map<
    string,
    { participants: Array<[string, 'person' | 'state' | 'other']>; place: string | null }
  >();
  for (let i = 0; i < ids.length; i += 400) {
    const values = ids
      .slice(i, i + 400)
      .map((id) => `wd:${id}`)
      .join(' ');
    const rows = await sparql(`
      SELECT ?b ?pLabel ?human ?state ?placeLabel WHERE {
        VALUES ?b { ${values} }
        { ?b wdt:P710 ?p . ?p rdfs:label ?pLabel . FILTER(LANG(?pLabel) = "en")
          BIND(EXISTS { ?p wdt:P31 wd:Q5 } AS ?human)
          BIND(EXISTS { ?p wdt:P31/wdt:P279? ?k . VALUES ?k { wd:Q6256 wd:Q3024240 wd:Q7275 wd:Q3624078 } } AS ?state) }
        UNION
        { ?b wdt:P276 ?place . ?place rdfs:label ?placeLabel . FILTER(LANG(?placeLabel) = "en") }
      }`);
    for (const r of rows) {
      const id = qid(r.b?.value);
      const d = out.get(id) ?? { participants: [], place: null };
      const name = r.pLabel?.value;
      if (name && d.participants.length < 8 && !d.participants.some(([n]) => n === name))
        d.participants.push([
          name,
          r.human?.value === 'true' ? 'person' : r.state?.value === 'true' ? 'state' : 'other',
        ]);
      if (!d.place && r.placeLabel?.value) d.place = r.placeLabel.value;
      out.set(id, d);
    }
  }
  return out;
}

/** Notability proxy: how many Wikipedia language editions describe the battle. */
function importance(sitelinks: number): 1 | 2 | 3 | 4 {
  if (sitelinks >= 40) return 4;
  if (sitelinks >= 15) return 3;
  if (sitelinks >= 5) return 2;
  return 1;
}

async function main() {
  const battles = await fetchBattles();
  console.log(`battles with date + coordinates: ${battles.size}`);
  // A date set by hand can go once Wikidata gives it, or the battle is gone.
  for (const id of Object.keys(DATE_OVERRIDES)) {
    const b = battles.get(id);
    if (!b) console.warn(`date set by hand for ${id}, which is not among the battles: drop it`);
    else if (sameDate(bestDate(b.dates), b.date))
      console.log(`date set by hand for ${id} (${b.label}) is now Wikidata's: drop it`);
  }

  // Walk "part of" up to four levels to name the war and link curated conflicts.
  const items = new Map<string, Item>();
  let frontier = [...new Set([...battles.values()].flatMap((b) => b.parents))];
  for (let depth = 0; depth < 4 && frontier.length; depth++) {
    const fetched = await fetchItems(frontier.filter((id) => !items.has(id)));
    for (const [id, item] of fetched) items.set(id, item);
    frontier = [...new Set([...fetched.values()].flatMap((i) => i.parents))].filter(
      (id) => !items.has(id),
    );
  }
  // Case-insensitive: Wikipedia renames articles ("Russo-Ukrainian War" → "Russo-Ukrainian war").
  const titleKey = (t: string) => t.replace(/_/g, ' ').toLowerCase();
  const conflictByArticle = new Map(CONFLICTS.map((c) => [titleKey(c.wikipediaTitle), c]));
  // A battle links to a curated conflict only inside that conflict's years (±1): Wikidata's
  // "part of" chains can climb into a later, broader dispute (e.g. 1920s battles of the Chinese
  // Civil War → Cross-Strait relations, which starts in 1949).
  const year = (iso: string) => Number(/^-?\d+/.exec(iso)?.[0]);
  const withinConflict = (start: string, c: (typeof CONFLICTS)[number]) =>
    year(start) >= year(c.time.start) - 1 && (!c.time.end || year(start) <= year(c.time.end) + 1);
  const ancestry = (start: string[]): string[] => {
    const chain: string[] = [];
    let level = start;
    for (let depth = 0; depth < 4 && level.length; depth++) {
      const id = level[0]!;
      if (chain.includes(id)) break;
      chain.push(id);
      level = items.get(id)?.parents ?? [];
    }
    return chain;
  };

  const curated = new Set(
    HISTORICAL_EVENTS.map((e) => e.wikipediaTitle?.replace(/_/g, ' ')).filter(Boolean),
  );
  const kept = [...battles.values()].filter((b) => !(b.article && curated.has(b.article)));
  console.log(`skipped (already curated): ${battles.size - kept.length}`);

  const details = await fetchDetails(kept.map((b) => b.qid));
  const rows = kept
    .map((b) => {
      const chain = ancestry(b.parents);
      const parent = chain[0] ? (items.get(chain[0])?.label ?? null) : null;
      // The closest ancestor named as a war (the top of the chain is often a broad grouping
      // such as "post-Soviet conflicts").
      const warId = chain.find((id) => /\bwars?\b/i.test(items.get(id)?.label ?? ''));
      const war = warId ? (items.get(warId)?.label ?? null) : null;
      let conflictId: string | null = null;
      for (const id of chain) {
        const article = items.get(id)?.article;
        const match = article ? conflictByArticle.get(titleKey(article)) : undefined;
        if (match && withinConflict(b.date.start, match)) {
          conflictId = match.id;
          break;
        }
      }
      const d = details.get(b.qid);
      return [
        b.qid,
        b.label,
        b.description,
        b.type,
        b.date.start,
        b.date.end,
        b.date.precision,
        b.lat,
        b.lon,
        importance(b.sitelinks),
        b.article,
        parent,
        war && war !== parent ? war : null,
        conflictId,
        d?.place ?? null,
        d?.participants ?? [],
        // Only where the ends are known to different precisions (BattleDate.dateLabel).
        ...(b.date.dateLabel ? [b.date.dateLabel] : []),
      ];
    })
    .sort(
      (a, b) =>
        String(a[4]).localeCompare(String(b[4])) || String(a[0]).localeCompare(String(b[0])),
    );

  const file = {
    source: 'Wikidata (https://www.wikidata.org), CC0 1.0',
    generated: new Date().toISOString().slice(0, 10),
    columns: [
      'qid',
      'label',
      'description',
      'type',
      'start',
      'end',
      'precision',
      'lat',
      'lon',
      'importance',
      'enwiki',
      'partOf',
      'war',
      'conflictId',
      'place',
      'participants',
      'dateLabel',
    ],
    // Where a battle's dates come from its Wikipedia article instead, and why (DATE_OVERRIDES).
    dateOverrides: Object.fromEntries(
      rows.flatMap((r) => {
        const set = DATE_OVERRIDES[String(r[0])];
        return set ? [[r[0], set.why]] : [];
      }),
    ),
    rows,
  };
  await writeFile(OUT, JSON.stringify(file) + '\n');
  const byImportance = [1, 2, 3, 4].map((i) => rows.filter((r) => r[9] === i).length);
  console.log(
    `wrote ${rows.length} battles → ${path.relative(root, OUT)} (importance 1–4: ${byImportance.join(' / ')}; linked to curated conflicts: ${rows.filter((r) => r[13]).length})`,
  );
}

// Run as a script (pnpm data:battles); the date rules above are imported by tests.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
