/**
 * Builds the battle layer from Wikidata (CC0): every battle, siege, naval battle and offensive
 * since 1800 that Wikidata gives a coordinate and a date.
 *
 *   pnpm data:battles
 *   pnpm data:battles --offline  apply date corrections to the existing snapshot
 *
 * Output (committed; CC0): packages/shared/src/data/battles.json — one compact row per battle.
 * Wikidata changes daily, so re-running the script refreshes the snapshot; the output records
 * when it was generated. Battles already curated in historical-events.ts (same English
 * Wikipedia article) are skipped so the curated record wins, and the few whose statements
 * mislead the date rules keep the dates set by hand in DATE_OVERRIDES.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFLICTS } from '../packages/shared/src/data/conflicts';
import { HISTORICAL_EVENTS } from '../packages/shared/src/data/historical-events';
import type { Citation } from '../packages/shared/src/schemas';
import { frontDates } from './battle-dates-fronts';
import { earlyDates, earlyUnresolved } from './battle-dates-early';
import { middleDates, middleUnresolved } from './battle-dates-middle';
import { lateDates, lateUnresolved } from './battle-dates-late';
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
 * Battles that the rules above date wrongly from Wikidata's statements. Corrections come
 * from the linked article or the additional citation in 'source' (saved in dateSources).
 * Some have a range that takes in the battle's point
 * in time but is not the battle's own — the siege around a sortie, the campaign around a
 * battle, a range that runs on past the end — which the rules keep, so the battle was listed on
 * days it was not fought. Others have a date that is not the battle's at all: a typo in the
 * year (the Battle of the Frontiers' end, 1919 for 1914, would put it on more than 1,800 days),
 * another day, another battle's dates, or a day of the Julian calendar, which Russia, Greece,
 * Bulgaria and the Ottoman lands used into the 20th century, given as a Gregorian one — or a
 * Gregorian day marked as Julian, which the query service then moves (Großbeeren, fought on
 * 23 August 1813, was listed on 4 September). Either puts a battle 12 or 13 days off. The
 * timeline's calendar is the Gregorian one, so an article's Julian date is given here in it.
 *
 * In December 2026 the battles the rules had just re-dated were checked against their English
 * Wikipedia articles (for Kavkaria, the Greek one), then battles that a comparison of every
 * article's infobox with the records found listed a week or more away from its dates, or 12 or
 * 13 days away in the lands of the Julian calendar. Those found wrong are here, with the dates
 * of the article's infobox unless the reason says otherwise; where the article's text tells of
 * fighting only a few days past its infobox's dates, the infobox's are kept (Delville Wood,
 * Ingavi). Left as Wikidata gives them: ranges a few days off, as sources differ; those the
 * article's own text bears out (fighting before or after the dates in its infobox); battles
 * with no such article; and those the comparison found that are not checked yet. Dates are
 * written as Wikidata states them, a day, a month or a year at each end (`statedDate`), and the
 * record says where they come from (battles.json `dateOverrides`). Where Wikidata's
 * description repeats the wrong date other than as its first word (a wrong first year is left
 * out of the summary anyway: `withoutStrayYear` in battles.ts), the entry gives the record's
 * description too. The build names any entry Wikidata has come to agree with, so it can go.
 */
export const DATE_OVERRIDES: Record<
  string,
  { start: string; end?: string; why: string; description?: string; source?: Citation }
> = {
  ...frontDates,
  ...earlyDates,
  ...middleDates,
  ...lateDates,
  // The city marker records the occupation, after the approach to Santa Fe.
  Q5037059: {
    start: '1846-08-18',
    why: 'Kearny entered Santa Fe on 18 August. The earlier dates describe the advance toward the city.',
    source: {
      title: 'New Mexico – Fort Marcy Ruins',
      url: 'https://www.nps.gov/articles/000/new-mexico-fort-marcy-ruins.htm',
      publisher: 'US National Park Service',
      kind: 'government',
    },
  },
  Q541958: {
    start: '1914-08-07',
    end: '1914-08-26',
    why: 'Two phases of fighting, 7–10 and 14–26 August, were reduced to the final day. The city marker separates the two phases.',
  },
  Q662961: {
    start: '1918-10-24',
    end: '1918-11-04',
    why: 'The Vittorio Veneto offensive began on 24 October. Wikidata gives only the last day.',
  },
  Q2032683: {
    start: '1937-02-03',
    end: '1937-02-08',
    why: 'The battle for Málaga continued through the fall of the city on 8 February.',
  },
  Q269207: {
    start: '1940-05-12',
    end: '1940-05-15',
    why: 'The Meuse crossing on 13 May was one part of the breakthrough at Sedan. The article dates the main action to 12–15 May in its opening paragraph.',
  },
  Q2237269: {
    start: '1940-05-27',
    end: '1940-06-04',
    why: 'The Allied counterattacks against the Abbeville bridgehead began on 27 May. Only the last day was listed.',
  },
  Q4871210: {
    start: '1941-05-20',
    end: '1941-05-30',
    why: 'The landings on 20 May opened the battle at Heraklion. The article includes the evacuation and its aftermath through 30 May.',
  },
  Q4872174: {
    start: '1941-05-20',
    end: '1941-05-29',
    why: 'The defenders at Rethymno fought from 20 through 29 May. Wikidata gives only the first day.',
  },
  Q2890419: {
    start: '1942-04-16',
    end: '1942-04-19',
    why: 'The fighting around the Yenangyaung oilfields began on 16 April. Only its final day was listed.',
  },
  Q3951255: {
    start: '1943-11-01',
    end: '1943-11-03',
    why: 'The Cape Torokina landings began on 1 November, two days before the listed end of the action.',
  },
  Q23751276: {
    start: '1944-03-06',
    end: '1944-03-09',
    why: 'The landing opened the Talasea operation on 6 March. Only the last day was listed.',
  },
  Q4271928: {
    start: '1945-07-01',
    end: '1945-07-21',
    why: 'The landing on 1 July opened the battle. The wider Balikpapan operation continued through 21 July.',
  },
  Q23965844: {
    start: '1942-01-09',
    end: '1942-02-06',
    why: 'The Toropets–Kholm offensive began on 9 January. Only its final day was listed.',
  },
  Q3937377: {
    start: '1942-01-18',
    end: '1942-01-31',
    why: 'The Barvenkovo–Lozovaya offensive began on 18 January. Only its final day was listed.',
  },
  Q4315653: {
    start: '1943-10-06',
    end: '1943-12-16',
    why: 'The Nevel operation began on 6 October and continued in the region until about 16 December. Only the latter date was listed.',
  },
  Q2670873: {
    start: '1943-11-20',
    end: '1943-11-23',
    why: 'The landings on Makin began on 20 November. The garrison reported the atoll taken on 23 November.',
  },
  Q1789376: {
    start: '1944-01-31',
    end: '1944-02-04',
    why: 'Fighting on Kwajalein Island continued into 4 February, a day beyond the earlier end date.',
    source: {
      title: 'Operation FLINTLOCK, the Invasion of the Marshall Islands',
      url: 'https://www.army.mil/article/273394/operation_flintlock_the_invasion_of_the_marshall_islands_january_february_1944',
      publisher: 'US Army',
      kind: 'government',
    },
  },
  Q2653174: {
    start: '1944-06-23',
    end: '1944-06-29',
    why: 'The Bobruysk offensive opened on 23 June. The article describes street fighting and liberation on 29 June, a day after its infobox ends.',
  },
  Q2661048: {
    start: '1944-07-05',
    end: '1944-07-13',
    why: 'The Vilnius offensive ran from 5 to 13 July. The snapshot gives only the month.',
  },
  Q3077958: {
    start: '1944-07-05',
    end: '1944-08-29',
    why: 'The Šiauliai offensive continued until 29 August. Wikidata gives only its opening day.',
  },
  Q2237217: {
    start: '1944-07-07',
    end: '1944-07-19',
    why: 'Fighting for Saint-Lô ran from 7 to 19 July. The single date of 24 July is after the battle.',
  },
  Q696900: {
    start: '1944-07-21',
    end: '1944-08-10',
    why: 'The recapture of Guam began with the landings on 21 July. Only the last day was listed.',
  },
  Q15769736: {
    start: '1944-08-20',
    end: '1944-08-26',
    why: 'The urban battle in Toulon ran from 20 to 26 August. The single date of 28 August is after the fighting in the city.',
  },
  Q609030: {
    start: '1944-09-15',
    end: '1944-11-27',
    why: 'The battle on Peleliu began on 15 September. Only the last day was listed.',
  },
  Q23747405: {
    start: '1944-10-21',
    end: '1944-10-25',
    why: 'The battle continued through the capture of Carei on 25 October. Only the first day was listed.',
  },
  Q2338734: {
    start: '1944-11-11',
    end: '1944-11-29',
    why: 'The battle of Batina began on 11 November. Only the last day was listed.',
  },
  Q4870763: {
    start: '1944-12-16',
    end: '1944-12-18',
    why: 'Fighting at Clervaux began on 16 December. Only the last day was listed.',
  },
  Q714298: {
    start: '1944-12-16',
    end: '1944-12-21',
    why: 'The battle for St. Vith began on 16 December and the town fell on 21 December.',
  },
  Q155103: {
    start: '1944-12-26',
    end: '1945-02-13',
    why: 'The siege proper lasted from the encirclement of Budapest on 26 December to the fall of Buda on 13 February. The October offensive was a wider operation.',
  },
  Q708253: {
    start: '1945-01-20',
    end: '1945-02-09',
    why: 'The offensive against the Colmar Pocket began on 20 January. Only the last day was listed.',
  },
  Q664581: {
    start: '1945-02-13',
    end: '1945-05-06',
    why: 'Breslau was besieged from 13 February until its surrender on 6 May. The January start precedes the siege.',
  },
  Q13423520: {
    start: '1945-04-16',
    end: '1945-04-19',
    why: 'The battle on the Oder and Neisse ran from 16 to 19 April. The snapshot gives only the month.',
  },
  Q484494: {
    start: '1950-07-05',
    why: 'Task Force Smith fought at Osan on 5 July, one day later than the snapshot records.',
    source: {
      title: 'The Korean War',
      url: 'https://www.army.mil/koreanwar/',
      publisher: 'US Army',
      kind: 'government',
    },
  },
  Q6808488: {
    start: '1950-10-17',
    end: '1950-10-19',
    why: 'The article describes fighting from 17 to 19 October. UN forces entered Pyongyang on the 19th, before the single date in the snapshot.',
  },
  Q1538855: {
    start: '1944-09-17',
    end: '1944-10-22',
    why: 'The assault force landed on Angaur on 17 September, two days after the landings on Peleliu.',
    source: {
      title: 'The Approach to the Philippines',
      publisher: 'US Army Center of Military History',
      url: 'https://history.army.mil/portals/143/Images/Publications/catalog/5-8.pdf#page=547',
      kind: 'government',
    },
  },
  Q1330136: {
    start: '2004-11-07',
    end: '2004-12-23',
    why: 'The second battle of Fallujah began on 7 November. Only the last day was listed.',
  },
  Q1616794: {
    start: '2007-03-06',
    end: '2007-05-30',
    why: 'Operation Achilles began on 6 March. Only its final day was listed.',
  },
  Q199416: {
    start: '2012-09-11',
    end: '2012-09-12',
    why: 'The Benghazi attacks continued past midnight into 12 September.',
  },
  Q20984686: {
    start: '2012-09-23',
    end: '2015-09-09',
    why: 'The siege continued until the capture of Abu al-Duhur airbase in September 2015. Only the first day was listed.',
  },
  Q24205448: {
    start: '2016-05-22',
    end: '2016-06-26',
    why: 'The operation to retake Fallujah began on 22 May. The city was retaken on 26 June. The later attack on a departing convoy was outside the city.',
    source: {
      title: 'Report on Human Rights in Iraq, January to June 2016, p. 15',
      publisher: 'UNAMI and OHCHR',
      url: 'https://www.ecoi.net/en/file/local/1432489/1930_1526371767_unami-ohchr-report-on-human-rights-in-iraq-jan-to-june-2016-final-20nov2016.pdf#page=31',
      kind: 'primary',
    },
  },
  Q23701421: {
    start: '2016-05-31',
    end: '2016-08-27',
    why: 'The Manbij offensive began on 31 May. Operations in the surrounding region continued after the capture of the city.',
  },
  Q27915277: {
    start: '2016-11-06',
    end: '2017-02-23',
    why: 'The battle for al-Bab continued into February 2017. Only its opening day was listed.',
  },
  Q30041564: {
    start: '2017-05-23',
    end: '2017-10-23',
    why: 'The siege of Marawi began in May. Only its last day in October was listed.',
  },
  Q30140821: {
    start: '2017-06-06',
    end: '2017-10-17',
    why: 'Fighting inside Raqqa began in June. Only the last day of the battle was listed.',
  },
  Q101305942: {
    start: '2020-11-06',
    end: '2020-11-08',
    why: 'The battle for Shusha ran from 6 to 8 November. The snapshot gives only the month.',
  },
  Q123058059: {
    start: '2023-10-07',
    end: '2023-10-10',
    why: 'The battle at Sufa took place from 7 to 10 October. The snapshot gives only the month.',
  },
  Q123697491: {
    start: '2023-12-01',
    end: '2024-04-07',
    why: 'The siege of Khan Yunis continued until the April withdrawal. Only the first day was listed.',
  },
  Q131920479: {
    start: '2025-01-23',
    end: '2025-01-30',
    why: 'The Goma offensive began with the encirclement and continued through fighting on the outskirts. The single date of 25 January misses the capture.',
  },
  // Battle of Athos
  Q2659098: {
    start: '1807-07-01',
    end: '1807-07-02',
    why: '1–2 July 1807, 19–20 June in the Julian calendar Russia then used; Wikidata gives Julian days, 19–22 June, as Gregorian ones.',
  },
  // Battle of Castellón
  Q2888259: {
    start: '1809-01-01',
    why: 'an ambush on 1 January 1809; Wikidata also gives 25 December 1808 – 2 January 1809.',
  },
  // Battle of Batin
  Q4079386: {
    start: '1810-09-07',
    why: "7 September 1810, 26 August in the Julian calendar Russia then used, as the article's caption and the Russian article give it (the English infobox has 9 September); Wikidata gives the Julian date as a Gregorian one.",
  },
  // Battle of Calderón Bridge
  Q786657: {
    start: '1811-01-17',
    why: "17 January 1811; Wikidata's year, 2000, is a typo.",
  },
  // Battle of Großbeeren
  Q339052: {
    start: '1813-08-23',
    why: '23 August 1813; Wikidata marks that date as Julian, which moves it to 4 September.',
  },
  // Battle of El Roble
  Q4870957: {
    start: '1813-10-17',
    why: "17 October 1813; Wikidata's year, 1815, is wrong.",
  },
  // Battle of Bayonne
  Q3485838: {
    start: '1814-04-14',
    why: "a sortie from the besieged city on 14 April 1814; Wikidata's range, 27 February – 5 June 1814, is months wider.",
  },
  // Battle of Las Queseras del Medio
  Q3534866: {
    start: '1819-04-02',
    why: "2 April 1819; Wikidata's year, 1813, is wrong.",
  },
  // Battle of Valtetsi
  Q2579501: {
    start: '1821-05-24',
    why: '24 May 1821, 12 May in the Julian calendar Greece then used; Wikidata gives the Julian date as a Gregorian one.',
  },
  // Battle of Doliana
  Q2579514: {
    start: '1821-05-30',
    why: '30 May 1821, 18 May in the Julian calendar Greece then used; Wikidata gives the Julian date as a Gregorian one.',
  },
  // Battle of Skuleni
  Q2093780: {
    start: '1821-06-29',
    why: '29 June 1821; Wikidata gives 11 July, marked as Julian, which moves it to 23 July.',
  },
  // Battle of Maniaki
  Q3394852: {
    start: '1825-06-01',
    why: '20 May 1825, as the English and Greek articles give it: a day of the Julian calendar, in which the Greek articles on the war are dated (Valtetsi, Doliana, the Lerna Mills), so 1 June in the Gregorian calendar the timeline uses. Wikidata gives 13 June, marked as Julian, which moves it to 25 June.',
  },
  // Battle of the Lerna Mills
  Q3402827: {
    start: '1825-06-25',
    why: '25 June 1825, 13 June in the Julian calendar Greece then used; Wikidata gives 6 July, marked as Julian, which moves it to 18 July.',
  },
  // Battle of Kleisova
  Q16331889: {
    start: '1826-04-06',
    why: "25 March 1826 in the Julian calendar Greece then used (the article's date): 6 April in the Gregorian calendar the timeline uses, as the Greek article and the English one on the third siege of Missolonghi give it. Wikidata gives December 1825, when the siege was under way, months before the battle.",
  },
  // Battle of Kavkaria (no English article)
  Q12880443: {
    start: '1827-09-07',
    end: '1827-09-08',
    why: "fought on 26–27 August 1827 (Greek Wikipedia), Julian dates: 7–8 September in the Gregorian calendar the timeline uses. Wikidata gives both pairs of days, each marked as the other calendar's, so together they spanned 26 August – 20 September.",
  },
  // Battle of Akhalzic (Akhaltsikhe)
  Q3486072: {
    start: '1828-08-21',
    end: '1828-08-28',
    why: "21–28 August 1828, the battle under the walls and the storming of the fortress, 9–16 August in the Julian calendar Russia then used; Wikidata gives 9 August, the Julian date, as a Gregorian one. The article's other battle, the defence of March 1829, is left out: a record has one span.",
  },
  // Siege of Velyaminovsky
  Q113408026: {
    start: '1840-03-12',
    why: '12 March 1840, 29 February in the Julian calendar Russia then used; Wikidata gives the Julian date as a Gregorian one.',
  },
  // Battle of the Valerik River
  Q4438368: {
    start: '1840-07-23',
    why: '23 July 1840, 11 July in the Julian calendar Russia then used, as the Russian article gives it (the English one gives the Julian date, and both, as 11–23 July, in its infobox); Wikidata gives the Julian date as a Gregorian one.',
  },
  // Battle of Gur Amba
  Q2888652: {
    start: '1852-11-27',
    why: '27 November 1852; Wikidata gives 27 September.',
  },
  // Battle of Agra
  Q4087406: {
    start: '1857-10-10',
    why: '10 October 1857; Wikidata gives 2 August.',
  },
  // Battle of Grahovac
  Q3545065: {
    start: '1858-05-11',
    end: '1858-05-13',
    why: '11–13 May 1858; Wikidata gives Julian days, 28 April – 1 May, as Gregorian ones.',
  },
  // Second Battle of Fort Defiance
  Q7443087: {
    start: '1860-04-29',
    why: '29 April 1860; Wikidata gives 30 August, and so does its description, which the record gives without the date.',
    description: 'Navajo Wars battle',
  },
  // Ambush of the steamboat J. R. Williams
  Q18207868: {
    start: '1864-06-15',
    why: '15 June 1864; Wikidata gives 10 May.',
  },
  // Siege of Fort Alexandrovskogo
  Q48948726: {
    start: '1870-04-17',
    end: '1870-04-22',
    why: '17–22 April 1870, 5–10 April in the Julian calendar Russia then used; Wikidata gives Julian days, 5–9 April, as Gregorian ones.',
  },
  // Battle of Kızıl Tepe
  Q2888951: {
    start: '1877-08-25',
    why: "25 August 1877, as Wikidata's start time also gives; its point in time has June.",
  },
  // Battle of Aladzha
  Q2585958: {
    start: '1877-10-02',
    end: '1877-10-15',
    why: '2–15 October 1877, 20 September – 3 October in the Julian calendar Russia then used; Wikidata gives 15 December.',
  },
  // Relief of Ladysmith
  Q3237997: {
    start: '1899-12-15',
    end: '1900-02-27',
    why: '15 December 1899 – 27 February 1900; Wikidata gives one day, 28 October 1899, before the siege began.',
  },
  // Battle of Wolf Ravine
  Q3027801: {
    start: '1909-07-27',
    why: "27 July 1909; Wikidata's point in time has the year 1900.",
  },
  // Battle of Bulair
  Q842670: {
    start: '1913-02-08',
    why: '8 February 1913, 26 January in the Julian calendar Bulgaria then used; Wikidata gives the Julian date as a Gregorian one.',
  },
  // Battle of the Frontiers
  Q687572: {
    start: '1914-08-07',
    end: '1914-09-06',
    why: "7 August – 6 September 1914; Wikidata's end, 13 September 1919, has the wrong year.",
  },
  // First Battle of the Aisne
  Q2337526: {
    start: '1914-09-13',
    end: '1914-09-28',
    why: "13–28 September 1914; Wikidata's point in time, 28 September, is marked as Julian, which moves it to 11 October.",
  },
  // Battle of Kanzan
  Q12244195: {
    start: '1915-06',
    end: '1915-11',
    why: "from June 1915, for nearly six months, so to November or December, of which November is certain; Wikidata's end, November 1916, is that of the meeting at Basra that was to end the feud.",
  },
  // Battle of Delville Wood
  Q1096151: {
    start: '1916-07-15',
    end: '1916-09-03',
    why: "15 July – 3 September 1916; Wikidata's range, 14 July – 15 September, is wider.",
  },
  // Battle of Matamondo
  Q4871693: {
    start: '1916-08-10',
    end: '1916-08-11',
    why: '10–11 August 1916; Wikidata gives 11 November.',
  },
  // Battle of Transylvania
  Q2633083: {
    start: '1916-08-27',
    end: '1916-10-16',
    why: "27 August – 16 October 1916, by when the Romanian armies had been driven out of Transylvania; Wikidata's end, 26 November, is later.",
  },
  // Eleventh Battle of the Isonzo
  Q1187701: {
    start: '1917-08-18',
    end: '1917-09-12',
    why: '18 August – 12 September 1917, as Wikidata gave it when the snapshot was taken; it has since ended the battle on 31 August, before the fighting did.',
  },
  // Operation Albion
  Q871617: {
    start: '1917-10-12',
    end: '1917-10-20',
    why: "12–20 October 1917; Wikidata's start, 29 September, is the Julian date of the landings of 12 October.",
  },
  // Second Battle of the Marne
  Q876417: {
    start: '1918-07-15',
    end: '1918-08-06',
    why: "15 July – 6 August 1918, the German attack and the Allied counter-attack the article follows to 6 August, Wikidata's end; Wikidata's start, 27 May, is that of the Third Battle of the Aisne.",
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
  // Battle of Bielsa pocket
  Q2890569: {
    start: '1938-04-14',
    end: '1938-06-16',
    why: "14 April – 16 June 1938; Wikidata's date, 15 June 1939, is a year late.",
  },
  // Battle of Kuhmo
  Q751002: {
    start: '1940-01-28',
    end: '1940-03-13',
    why: "28 January – 13 March 1940; Wikidata's 4–7 January is before the battle.",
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
  // Battle of Iwo Jima
  Q180182: {
    start: '1945-02-19',
    end: '1945-03-26',
    why: "19 February – 26 March 1945; Wikidata's start, 8 February, is before the landing.",
  },
  // Siege of Skardu
  Q16258292: {
    start: '1948-02-11',
    end: '1948-08-14',
    why: '11 February – 14 August 1948; Wikidata gives November 1947.',
  },
  // Battle of Tabu-dong
  Q4872485: {
    start: '1950-09-01',
    end: '1950-09-15',
    why: "1–15 September 1950, as Wikidata's own description gives; its start and end times, 3–29 August, are before the battle.",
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
  // Operation Olive Branch (Turkish military operation in Afrin)
  Q47465940: {
    start: '2018-01-20',
    end: '2018-03-24',
    why: "20 January – 24 March 2018; Wikidata's point in time, 9 August 2019, is not the operation's.",
  },
  // Battle of Popasna
  Q111835493: {
    start: '2022-04-18',
    end: '2022-05-07',
    why: '18 April – 7 May 2022; Wikidata gives only a start, 18 March.',
  },
  // Battle of Lysychansk
  Q112114966: {
    start: '2022-06-25',
    end: '2022-07-03',
    why: "25 June – 3 July 2022; Wikidata's start, 26 February, is four months before the battle.",
  },
  // Battle of Bakhmut
  Q112114958: {
    start: '2022-07',
    end: '2023-05-20',
    why: "July 2022 – 20 May 2023; Wikidata's range, 9 August 2022 – 7 January 2024, runs seven months past the end.",
  },
  // Al-Shifa Hospital siege
  Q123422121: {
    start: '2023-11-11',
    end: '2023-11-24',
    why: "two sieges, 11–24 November 2023, the one the article and Wikidata's description begin with, and a raid of 18 March – 1 April 2024. A record has one span, and Wikidata's November 2023 – 1 April 2024 would list it on the months between, so it keeps the first.",
  },
  // Velyka Novosilka offensive
  Q113686825: {
    start: '2024-11-11',
    end: '2025-01-28',
    why: '11 November 2024 – 28 January 2025, the offensive the article is about; Wikidata gives only a start, 14 March 2022.',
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

/** These entries retain their recorded precision. Some sources date one action
 * within the event but do not establish the duration of the entire event. */
interface IncompleteDate {
  description?: string;
  start?: string;
  end?: string;
  reason: string;
  url: string;
  confirmed?: string | readonly string[];
}
export const INCOMPLETE_DATES: Record<string, IncompleteDate> = {
  ...earlyUnresolved,
  ...middleUnresolved,
  ...lateUnresolved,
};

// A better-supported month can replace a placeholder year even when the day
// remains unknown. Keep the same precision and attribution in both build modes.
for (const [id, review] of Object.entries(INCOMPLETE_DATES)) {
  if (!review.start) continue;
  DATE_OVERRIDES[id] = {
    start: review.start,
    ...(review.description ? { description: review.description } : {}),
    ...(review.end ? { end: review.end } : {}),
    why: review.reason,
    source: {
      title: 'Evidence for the date of ' + id,
      publisher: new URL(review.url).hostname,
      url: review.url,
      kind: 'other',
    },
  };
}

function dateNotes(rows: unknown[][]) {
  const dateOverrides: Record<string, string> = {};
  const dateSources: Record<string, Citation> = {};
  const dateReviews: Record<string, IncompleteDate> = {};
  for (const [id] of rows) {
    const review = INCOMPLETE_DATES[String(id)];
    if (review) dateReviews[String(id)] = review;
    const set = DATE_OVERRIDES[String(id)];
    if (!set) continue;
    dateOverrides[String(id)] = set.why;
    if (set.source) dateSources[String(id)] = set.source;
  }
  return { dateOverrides, dateSources, dateReviews };
}

const byStart = (a: unknown[], b: unknown[]) =>
  String(a[4]).localeCompare(String(b[4])) || String(a[0]).localeCompare(String(b[0]));

// Some parent items identify a particular campaign, or lack an enwiki link.
// Match full labels only, and apply the same date guard as for article titles.
const campaignParents: Record<string, string> = {
  'First Carlist War': 'first-carlist-war',
  'Mali War': 'mali-war',
  'War of the Sixth Coalition': 'napoleonic-wars',
  'War of 1812': 'war-of-1812',
  'War of the Second Coalition': 'war-second-coalition',
  'War of the Pacific': 'war-of-the-pacific',
  'Cambodian Civil War': 'cambodian-civil-war',
  'Syrian civil war': 'syrian-civil-war',
  'Iraqi Civil War of 2014–2017': 'war-in-iraq-2013',
  'War of the Third Coalition': 'napoleonic-wars',
  'War of the Fourth Coalition': 'napoleonic-wars',
  'Peninsular War': 'napoleonic-wars',
  'Crimean War': 'crimean-war',
  'Caucasian campaign of the Crimean War': 'crimean-war',
  'Anglo-Zulu War': 'anglo-zulu-war',
  'Russian Civil War': 'russian-civil-war',
  'Polish–Ukrainian War': 'polish-ukrainian-war',
  '1948 Palestine war': 'arab-israeli',
  '1948 Arab–Israeli War': 'arab-israeli',
  'Six-Day War': 'arab-israeli',
  'Suez Crisis': 'arab-israeli',
  'Yom Kippur War': 'arab-israeli',
  'Gulf War': 'gulf-war',
  '2003 invasion of Iraq': 'iraq-war',
  'Iraq War': 'iraq-war',
  'Libyan Civil War': 'libya-2011',
  'War in Iraq (2013–2017)': 'war-in-iraq-2013',
  'full-scale Russo-Ukrainian war': 'russo-ukrainian-war',
  'southern front of the Russo-Ukrainian war': 'russo-ukrainian-war',
};
const conflictByLabel = new Map(
  Object.entries(campaignParents).map(([k, v]) => [
    k,
    CONFLICTS.find((c) => c.id === 'conflict-' + v),
  ]),
);
// A battle links to a curated conflict only inside that conflict's years (±1): Wikidata's
// "part of" chains can climb into a later, broader dispute (e.g. 1920s battles of the Chinese
// Civil War → Cross-Strait relations, which starts in 1949).
const year = (iso: string) => Number(/^-?\d+/.exec(iso)?.[0]);
const withinConflict = (start: string, c: (typeof CONFLICTS)[number]) =>
  year(start) >= year(c.time.start) - 1 && (!c.time.end || year(start) <= year(c.time.end) + 1);

async function updateSnapshot() {
  const file = JSON.parse(await readFile(OUT, 'utf8')) as {
    rows: unknown[][];
    dateOverrides: Record<string, string>;
  };
  for (const id of Object.keys(file.dateOverrides))
    if (!DATE_OVERRIDES[id])
      throw new Error(`Restoring Wikidata's dates for ${id} requires a fresh download`);
  for (const row of file.rows) {
    // The bundled snapshot retains the immediate parent and nearest war.
    // Apply the same conflict labels when refreshing without a network fetch.
    for (const label of [row[11], row[12]]) {
      const match = conflictByLabel.get(String(label));
      if (match && withinConflict(String(row[4]), match)) {
        row[13] = match.id;
        break;
      }
    }
    const set = DATE_OVERRIDES[String(row[0])];
    if (!set) continue;
    const date = statedDate(set.start, set.end);
    if (set.description) row[2] = set.description;
    row.splice(4, 3, date.start, date.end, date.precision);
    row.length = 16;
    if (date.dateLabel) row.push(date.dateLabel);
  }
  file.rows.sort(byStart);
  await writeFile(OUT, JSON.stringify({ ...file, ...dateNotes(file.rows) }) + '\n');
}

async function main() {
  if (process.argv.includes('--offline')) return updateSnapshot();
  const battles = await fetchBattles();
  console.log(`battles with date + coordinates: ${battles.size}`);
  // A date set by hand can go once Wikidata gives it (and the description set with it, if
  // any), or the battle is gone.
  for (const [id, set] of Object.entries(DATE_OVERRIDES)) {
    const b = battles.get(id);
    if (!b) console.warn(`date set by hand for ${id}, which is not among the battles: drop it`);
    else if (
      sameDate(bestDate(b.dates), b.date) &&
      (set.description ?? b.description) === b.description
    )
      console.log(`date set by hand for ${id} (${b.label}) is now Wikidata's: drop it`);
    else if (set.description === b.description)
      console.log(`description set by hand for ${id} (${b.label}) is now Wikidata's: drop it`);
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
        const match =
          conflictByLabel.get(items.get(id)?.label ?? '') ??
          (article ? conflictByArticle.get(titleKey(article)) : undefined);
        if (match && withinConflict(b.date.start, match)) {
          conflictId = match.id;
          break;
        }
      }
      const d = details.get(b.qid);
      return [
        b.qid,
        b.label,
        // Wikidata's, unless the date set by hand comes with one (DATE_OVERRIDES).
        DATE_OVERRIDES[b.qid]?.description ?? b.description,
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
    .sort(byStart);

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
    ...dateNotes(rows),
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
