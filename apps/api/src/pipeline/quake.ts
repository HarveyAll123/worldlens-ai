/**
 * Earthquake reports name their quake by its magnitude. "Powerful Magnitude 6.8 Earthquake Rocks
 * Mexico", "M6.8 earthquake strikes near Julián Grajales, Mexico" and "6.8-magnitude earthquake
 * strikes southern Mexico" share few words yet tell one quake, while a news bot's "M5.2
 * earthquake strikes near KURIL ISLANDS" and "M5.4 earthquake strikes near El Palmarcito,
 * Mexico" share most of theirs and tell two. Word likeness alone split the first kind into a
 * story per wording (searching "earthquake mexico" listed the same quake six times) and merged
 * the second (one story held 24 bot reports of quakes in Chile, California and Alaska). So
 * clustering, story continuity and the tidy-up of stored copies ask here first whether two
 * reports that both give a magnitude tell the same quake.
 *
 * The magnitude names the quake; time and place tell namesakes apart:
 *   - an M5.2 and an M6.8 are two quakes, and so is an aftershock that gives its own magnitude
 *     (headlines that name the main shock's magnitude join its story). A big quake's reports may
 *     be a tenth off and still agree (USGS's M7.5 off Alaska became M7.4); a small one's must
 *     give the very magnitude. Agencies and first estimates of a big quake differ by more
 *     (Taiwan 2024: 7.2 by its weather agency, 7.4 by USGS; Kamchatka 2025: 8.0, then 8.7 and
 *     8.8): up to half a magnitude from 6, a whole one from 7 and one and a half from 8.5 (the
 *     first estimates of the largest saturate: Tōhoku 2011 was first 7.9, then 9.0), two
 *     reports cannot tell by their magnitudes, and their words decide;
 *   - a small quake (below 6) is news for hours, and comes by the dozen a day from bots: the
 *     reports must be within 12 hours and 150 km of each other (500 km when one names only a
 *     region), or both in one country when one is placed only by it, from magnitude 5;
 *   - a big one is news for days, from all over the country it hit and across its borders:
 *     within 72 hours and 1,000 km (3,000 km from magnitude 7, whose tsunami warnings make news
 *     an ocean away; one that big is rare enough that a report placed nowhere joins it too), or
 *     in one country when one is placed only by its country. A report placed only by another
 *     country is another quake when no part of that country is within that reach; one placed
 *     in a region of the same country may be further, as the region is wide (Alaska's Aleutians
 *     lie 2,000 km from its middle): those cannot tell.
 * A report's place is where it says the quake struck (locate.ts), not every country it names:
 * "Magnitude 6.0 earthquake strikes off Japan, US Geological Survey says" is no report from the
 * United States, and "Tsunami threat to Hawaii under evaluation after magnitude 7.4 earthquake
 * hits off Alaska" none from Hawaii (feltPlaces). A report that names no other place is placed
 * where it names: "Tsunami warning for Alaska after magnitude 8.0 quake" may be of a quake that
 * struck Alaska, and placed nowhere it would join any great quake of its magnitude.
 * When a report gives no place to compare, this cannot tell: then a big quake's reports join by
 * their words as before, and a small one's only when the headline is the same report again
 * (bots word reports of different quakes alike: "M3.0 earthquake strikes near Pica, Chile",
 * "… near Calama, Chile"). A headline that gives no magnitude, or several (a round-up), is no
 * report of one quake.
 */
import { foldDiacritics, haversineKm, type EventLocation } from '@worldlens/shared';
import { countryByIso3, resolvePlace } from '@worldlens/shared/geo-data';
import { isUsState } from './locate';

const HOUR = 3_600_000;
/** Magnitude 6.0, in tenths. */
const BIG = 60;
/** Magnitude 7.0: about fifteen a year, so two of one magnitude within days are rare. */
const GREAT = 70;
/** Magnitude 8.5: the first estimates of quakes this big fall short (Tōhoku 2011: 7.9, then 9.0). */
const HUGE = 85;

/** Words of a headline about earthquakes (the San Jose Earthquakes give no magnitude). */
export const QUAKE_TERMS = 'quake|temblor|tremor|seism|aftershock|sismo|terremoto';
const QUAKE_WORDS = new RegExp(QUAKE_TERMS);

/**
 * A number that is not part of another one, an amount, a date ("16.8", "$4.5m", "1,000") or a
 * version ("Android 4.5 earthquake alerts", "iOS 17.2", "ShakeAlert 2.0").
 */
const NOT_AFTER = String.raw`(?<![\d.,$€£])(?<!\b(?:android|ios|ipados|macos|windows|version|ver|v|firmware|pixel|galaxy|iphone|shakealert)[\s.-]?)`;
const ONE = String.raw`([1-9](?:[.,]\d)?)(?![.,]?\d)`;
const TENTHS = String.raw`([1-9][.,]\d)(?!\d)`;
const QUAKE_NOUN = String.raw`(?:earthquake|quake|temblor|tremor|aftershock)`;
/** People or money a quake leaves, as an amount of them may be: "survivors", "victims", "aid". */
const PEOPLE_OR_MONEY_WORD = String.raw`(?:survivors|victims|people|residents|homeless|displaced|evacuees|refugees|families|children|orphans|households|homes|houses|buildings|aid|relief|funds?|funding|appeal|donations?|damage|damages(?!\s+(?!(?:bill|claims?|payouts?|awards?|costs?|insurance|funds?)\b)[a-z])|loss(?:es)?|bill|budget|costs?|reconstruction|rebuilding|recovery|loans?|package|insurance|claims|payouts?|bonds?|grants?|reserves?)\b`;
/**
 * What an amount of people or money is for: "2.3m earthquake survivors", "1.5m quake victims",
 * "2.3m earthquake-affected people" (an "m" there is millions, not a magnitude: "6.8m quake
 * hits", "Aid flows to 7.8M quake-hit Turkey"). "Damages" followed by what is damaged is a verb:
 * "7.4M Earthquake Damages Buildings".
 */
const PEOPLE_OR_MONEY = String.raw`(?:s?[\s-]+(?:hit\s+)?${PEOPLE_OR_MONEY_WORD}|-(?:affected|hit|struck|stricken|ravaged|displaced)[\s-]+${PEOPLE_OR_MONEY_WORD})`;
/** How strong a quake is, between its magnitude and the word: "6.4 strong earthquake". */
const STRENGTH = String.raw`(?:strong|powerful|shallow|deep|major|massive|moderate|mild|light|huge|violent|big|large|minor|small|great|devastating|deadly|severe|intense)`;
/**
 * Words between a number and "quake" that make it an amount, not a magnitude: "2.3 million
 * earthquake victims", "4.5 billion earthquake bill", "1.5 percent after quake", "2.5 tonnes of
 * earthquake relief", "4.5 kilometres deep quake".
 */
const AMOUNT_WORDS = new Set(
  `million millions billion billions trillion trillions bn bln mn mln m k thousand thousands
  hundred hundreds lakh lakhs crore crores percent per pct cent tonnes tons tonne ton kg kilos
  kilograms kilometres kilometers kilometre kilometer km kms miles mile metres meters metre meter
  feet foot ft inches inch cm mm dollars dollar usd euros euro eur pounds pound gbp yen yuan rmb
  renminbi pesos peso rupees rupee rs lira liras won baht ringgit rupiah dirhams dirham riyals
  riyal francs franc rand naira shillings reais hryvnias roubles rubles rouble ruble cr crs lac
  lacs points point pts stars star goals goal degrees degree hours hour hrs days day weeks years
  year minutes seconds times`.split(/\s+/),
);
/** Amount words that are part of names too: "Christmas Day", "New Year", "Point Reyes", "Lone Star". */
const IN_NAMES = new Set(['day', 'year', 'point', 'star']);

/**
 * Whether the words between a number and "quake" are a place's or an event's name, not an
 * amount: capitalised, and no amount's unit unless one that names do take ("6.4 Christmas Day
 * earthquake", but "4.5 Day Quake"). A headline in lower case writes every word so: there only
 * a place the gazetteer knows, or a US state, is one ("7.4 alaska earthquake", not "nikkei down
 * 1.4 on quake fears").
 */
function aName(m: RegExpMatchArray): boolean {
  if (m.input === m.input!.toLowerCase()) return !!resolvePlace(m[2]!) || isUsState(m[2]!);
  const words = m[2]!.split(/\s+/);
  return words.every((w) => {
    const word = w.toLowerCase();
    if (!/^[A-Z]/.test(w)) return false;
    return !AMOUNT_WORDS.has(word) || (words.length > 1 && IN_NAMES.has(word));
  });
}

interface MagnitudeForm {
  re: string;
  /** Whether a match is a magnitude after all. */
  ok?: (m: RegExpMatchArray) => boolean;
}

/** How headlines write a magnitude; the number is the first group. */
const FORMS: MagnitudeForm[] = [
  // M6.8, Mw 6.8, ML 4.2
  { re: String.raw`\bm[wlbs]?\s?${TENTHS}` },
  // magnitude 6.8, magnitude-5, magnitude of nearly 5.0, Mag. 5.7, magnitud 6,8
  {
    re: String.raw`\bmag(?:nitude|nitud|\.)?(?:[\s-]+of)?(?:[\s-]+(?:about|around|nearly|almost|roughly|approximately|preliminary|over))?[\s:-]+${ONE}`,
  },
  // 6.8-magnitude, 5 magnitude, 7 on the Richter scale
  { re: String.raw`${NOT_AFTER}\b${ONE}[\s-]*(?:on\s+the\s+)?(?:magnitude|richter)\b` },
  // 6.8 earthquake, 5.0 quake, 4.5 aftershock
  { re: String.raw`${NOT_AFTER}\b${TENTHS}[\s-]?${QUAKE_NOUN}` },
  // 6.4 strong earthquake: one quake, not "1.5 major earthquakes a year" or "a 4.5 major quake
  // reserve"
  {
    re: String.raw`${NOT_AFTER}\b${TENTHS}[\s-]?(?:${STRENGTH}[\s-]+){1,2}${QUAKE_NOUN}(?!s\b)(?!${PEOPLE_OR_MONEY})`,
  },
  // 7.4M earthquake, 6.8 Mw quake; not 2.3m earthquake survivors
  {
    re: String.raw`${NOT_AFTER}\b${TENTHS}[\s-]?m[wl]?\b[\s-]*${QUAKE_NOUN}(?!${PEOPLE_OR_MONEY})`,
  },
  // 7.4 Alaska earthquake: a place's name between the number and the quake, not an amount
  { re: String.raw`${NOT_AFTER}\b${TENTHS}\s+([a-z]+(?:\s+[a-z]+)?)\s+${QUAKE_NOUN}`, ok: aName },
  // measuring 5.5, registering 6.1
  { re: String.raw`\b(?:measuring|registering)\s+${ONE}` },
];
const MAGNITUDES = FORMS.map(({ re, ok }) => ({ re: new RegExp(re, 'gi'), ok }));

/**
 * The magnitude a headline gives its earthquake, in tenths (68 for M6.8), or null: no
 * earthquake, no magnitude, or several ("7.4 quake in Alaska … 6.8 tremor rocks Mexico").
 */
export function quakeMagnitude(headline: string): number | null {
  const text = foldDiacritics(headline);
  if (!QUAKE_WORDS.test(text.toLowerCase())) return null;
  const found = new Set<number>();
  for (const { re, ok } of MAGNITUDES)
    for (const m of text.matchAll(re))
      if (!ok || ok(m)) found.add(Math.round(Number(m[1]!.replace(',', '.')) * 10));
  return found.size === 1 ? [...found][0]! : null;
}

/**
 * The magnitudes a story gives, in tenths: its title's and its articles' (one, or a big quake's
 * few as they were revised). Empty for a story that tells of no one quake.
 */
export function storyMagnitudes(title: string, headlines: readonly string[] = []): number[] {
  const out = new Set<number>();
  for (const h of [title, ...headlines]) {
    const m = quakeMagnitude(h);
    if (m !== null) out.add(m);
  }
  return [...out].sort((a, b) => a - b);
}

/** Before a place: it is where the quake was felt or warned of ("triggers alarm in", "felt in"). */
const FELT_BEFORE =
  /\b(?:felt|alarms?|alerts?|sirens?)(?:\s+[a-z]+){0,2}\s+(?:in|across|throughout|around|as\s+far\s+as)\s+(?:the\s+)?$/;
/** Before a place: where a tsunami is feared or arrives ("tsunami threat to", "tsunami waves hit"). */
const TSUNAMI_BEFORE =
  /\btsunamis?\s+(?:(?:threat|warnings?|alerts?|advisor(?:y|ies)|watch(?:es)?)\s+(?:to|for|in|on|along)|(?:waves?\s+)?(?:hits?|reach(?:es|ed)?|arrives?\s+in)|from\b[^,;:!?]*\breach(?:es|ed)?)\s+(?:the\s+)?$/;
/** After a place, in a headline naming a tsunami: it prepares ("Hawaii orders evacuations"). */
const TSUNAMI_AFTER = /^\s*(?:coast(?:line)?\s+)?(?:orders?\s+evacuations?|braces?\s+for)\b/;
/** After a place: its alarms, its metro ("Sets Off Mexico City Alarms", "…Mexico City Metro"). */
const FELT_AFTER = /^\s*(?:seismic\s+)?(?:alarms?|alerts?|sirens?|metro|subway)\b/;
/** A place that starts a clause and feels the quake: "Mexico City feels strong 7.1 quake…". */
const CLAUSE_START = /(?:^|[,;:.!?]\s*|\b(?:as|and|while)\s+)$/;
const FEELS = /^\s*(?:feels?|felt)\b/;

/** A headline as namedAs reads it: folded and in lower case. */
const folded = (headline: string) => foldDiacritics(headline).toLowerCase();
/** A place's name as a headline would write it: "Mexico City, Mexico" → "mexico city". */
const nameOf = (place: string) => folded(place.split(',')[0]!).trim();

/** Each name as a whole word, built once: clustering asks of the same few names again and again. */
const wordRes = new Map<string, RegExp>();
function asWord(name: string): RegExp {
  let re = wordRes.get(name);
  if (!re) {
    if (wordRes.size > 5000) wordRes.clear();
    re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
    wordRes.set(name, re);
  }
  return re;
}

/** How a headline (folded, lower case) words a place's name: see namedAs. */
function wording(text: string, name: string): 'felt' | 'struck' | null {
  const tsunami = /\btsunamis?\b/.test(text);
  let named: 'felt' | null = null;
  for (const m of text.matchAll(asWord(name))) {
    const before = text.slice(0, m.index);
    const after = text.slice(m.index + m[0].length);
    const felt =
      FELT_BEFORE.test(before) ||
      TSUNAMI_BEFORE.test(before) ||
      FELT_AFTER.test(after) ||
      (CLAUSE_START.test(before) && FEELS.test(after)) ||
      (tsunami && TSUNAMI_AFTER.test(after));
    if (!felt) return 'struck';
    named = 'felt';
  }
  return named;
}

/**
 * How a quake's report words a place: 'felt' when only as where the quake was felt or warned of
 * ("Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City", "…,
 * Temporarily Disrupting Mexico City Metro", "tremors felt in Guatemala City", "Tsunami threat
 * to Hawaii…"), 'struck' when anyhow else ("4.8 quake near Silver Springs felt widely"), null
 * when the headline does not name it (`place`: its name, "Mexico City, Mexico"). Whether the
 * quake was felt there, not where it struck, takes another place too (feltPlaces).
 */
export function namedAs(headline: string, place: string): 'felt' | 'struck' | null {
  const name = nameOf(place);
  return name ? wording(folded(headline), name) : null;
}

/**
 * A name in capitals after a quake strikes it, which the gazetteer may not know: "Chiapas" in
 * "Magnitude 6.8 Earthquake Rocks Chiapas, Sets Off Mexico City Alarms" (GDELT knows it).
 */
const STRUCK_NAME =
  /\b(?:[Hh]its?|[Ss]trikes?|[Ss]truck|[Rr]ocks?|[Jj]olts?|[Ss]hakes?|[Rr]attles?)\s+(?:(?:[Oo]ff|[Nn]ear)\s+)?(?:[Tt]he\s+)?(\p{Lu}[\p{L}'-]*(?:\s+\p{Lu}[\p{L}'-]*)*)/gu;
/** Words in capitals there that name no place: "Quake Rattles Residents", "Hits Remote Area". */
const NO_PLACE = new Set(
  `the a an of in on at off near to for from by after before as and with amid while area areas
  region regions coast coasts residents buildings homes city cities town towns capital country
  nation island islands remote parts several many again twice early late deep strong powerful
  quake earthquake tremor tsunami magnitude`.split(/\s+/),
);

/** Whether a headline says its quake struck a place it names in capitals other than `name`. */
function struckNamed(headline: string, name: string): boolean {
  for (const m of foldDiacritics(headline).matchAll(STRUCK_NAME)) {
    const words = m[1]!.toLowerCase().split(/\s+/);
    if (words.join(' ').includes(name)) continue;
    if (words.some((w) => !NO_PLACE.has(w))) return true;
  }
  return false;
}

/**
 * Of the places a quake's report names (`places`: their names, "Mexico City, Mexico"), those
 * it names only as where the quake was felt or its tsunami feared (namedAs) while it names
 * another as where the quake struck: Mexico City in "Magnitude 6.8 earthquake shakes southern
 * Mexico, triggers alarm in Mexico City", Hawaii in "Tsunami threat to Hawaii under evaluation
 * after magnitude 7.4 earthquake hits off Alaska", and in "Magnitude 6.8 Earthquake Rocks
 * Chiapas, Sets Off Mexico City Alarms" though the gazetteer knows no Chiapas. A place named so
 * with no other is where the quake struck as far as the report tells: a small quake is felt only
 * near it ("Tremors From 3.6-Magnitude Earthquake Felt in Gannavaram"), and a coast is warned of
 * a tsunami from a quake off it ("Tsunami warning for Kamchatka after magnitude 7.0 quake").
 */
export function feltPlaces(headline: string, places: readonly string[]): Set<string> {
  const out = new Set<string>();
  const text = folded(headline);
  const names = new Set(places.map(nameOf).filter(Boolean));
  for (const name of names) {
    if (wording(text, name) !== 'felt') continue;
    // The others where this one is not named: "Mexico" outside "Mexico City".
    const rest = text.replace(asWord(name), (m) => '_'.repeat(m.length));
    const other = [...names].some((o) => o !== name && wording(rest, o) === 'struck');
    if (other || struckNamed(headline, name))
      for (const p of places) if (nameOf(p) === name) out.add(p);
  }
  return out;
}

/**
 * A regular expression for the database (PostgreSQL's ~) that a title giving one of these
 * magnitudes matches, or a tenth off from 5.9 up: it narrows the stored stories worth comparing
 * (sameQuake decides). That is enough: only a quake sameQuake finds the same continues a story,
 * and the same quake's magnitudes are a tenth apart at most (from 6; below, the very one).
 * Further apart, sameQuake cannot tell, and a stored story is found by its articles or headline.
 * Null for none.
 */
export function magnitudePattern(magnitudes: Iterable<number>): string | null {
  const forms = new Set<string>();
  for (const given of magnitudes)
    for (const m of given >= BIG - 1 ? [given - 1, given, given + 1] : [given]) {
      const whole = Math.floor(m / 10);
      forms.add(`${whole}[.,]${m % 10}`);
      if (m % 10 === 0) forms.add(`${whole}`);
    }
  return forms.size ? `(^|[^0-9.,])(${[...forms].sort().join('|')})([^0-9]|$)` : null;
}

/** One report of a quake, or a story made of several. */
export interface QuakeReport {
  /** Magnitudes given, in tenths: one, or a story's few. */
  magnitudes: readonly number[];
  /**
   * Where it says the quake struck, and in which country (ISO3): not every country it names,
   * nor a place it names only as where the quake was felt (feltPlaces).
   */
  location:
    (Pick<EventLocation, 'lat' | 'lon' | 'precision'> & { countryCode?: string | null }) | null;
  /** First and last report. */
  startMs: number;
  endMs: number;
}

/** Whether reports of these magnitudes tell a quake below magnitude 6. */
export const smallQuake = (magnitudes: readonly number[]): boolean =>
  magnitudes.length > 0 && Math.max(...magnitudes) < BIG;

/** How long after its last report a quake is still news: 12 hours below magnitude 6, else 72. */
export const quakeNewsMs = (magnitudes: readonly number[]): number =>
  (smallQuake(magnitudes) ? 12 : 72) * HOUR;

/** How far apart (tenths) agencies and first estimates may put one quake of this magnitude. */
const revisedBy = (m: number) => (m >= HUGE ? 15 : m >= GREAT ? 10 : m >= BIG ? 5 : 0);

/**
 * Whether two reports' magnitudes are one quake's: 'same' when any two of them are a tenth
 * apart at most (the very magnitude below 6), 'revised' when they are only as far apart as a
 * big quake's estimates may be, else 'other'. Any two, so a story that took a 6.8 and a 6.7
 * still takes a 6.9, as it would have alone.
 */
function magnitudesMatch(a: readonly number[], b: readonly number[]): 'same' | 'revised' | 'other' {
  let found: 'revised' | 'other' = 'other';
  for (const x of a)
    for (const y of b) {
      const top = Math.max(x, y);
      const gap = Math.abs(x - y);
      if (gap <= (top >= BIG ? 1 : 0)) return 'same';
      if (gap <= revisedBy(top)) found = 'revised';
    }
  return found;
}

/** How far (km) from each other two reports of one quake may be placed. */
const reachKm = (top: number) => (top >= GREAT ? 3000 : 1000);
/** How far from its point a region placed only by it may reach (a US state, a province). */
const REGION_KM = 1000;
const countryReach = new Map<string, number>();

/**
 * How far from its point a report placed only by its country may be: to the furthest corner of
 * the country's box (Mexico's label point is 1,400 km from Chiapas). Zero when placed more
 * precisely.
 */
function reachOf(p: NonNullable<QuakeReport['location']>): number {
  if (p.precision !== 'country' || !p.countryCode) return 0;
  let km = countryReach.get(p.countryCode);
  if (km === undefined) {
    const c = countryByIso3(p.countryCode);
    km = 0;
    if (c) {
      const [w, s, e, n] = c.bbox;
      const [lon, lat] = c.label ?? [(w + e) / 2, (s + n) / 2];
      for (const [y, x] of [
        [s, w],
        [s, e],
        [n, w],
        [n, e],
      ] as const)
        km = Math.max(km, haversineKm(lat, lon, y, x));
    }
    countryReach.set(p.countryCode, km);
  }
  return km;
}

/**
 * Whether two reports of a quake this big (tenths) are placed where one quake's would be: true,
 * false, or null when their places cannot tell.
 */
function samePlace(
  p: QuakeReport['location'],
  q: QuakeReport['location'],
  top: number,
): boolean | null {
  if (!p || !q) return top >= GREAT ? true : null;
  const km = haversineKm(p.lat, p.lon, q.lat, q.lon);
  const oneCountry = !!p.countryCode && p.countryCode === q.countryCode;
  const byCountry = p.precision === 'country' || q.precision === 'country';
  if (top < BIG) {
    if (byCountry) return oneCountry ? (top >= 50 ? true : null) : false;
    return km <= (p.precision === 'region' || q.precision === 'region' ? 500 : 150);
  }
  const reach = reachKm(top);
  if (byCountry) {
    if (oneCountry) return true;
    return km - reachOf(p) - reachOf(q) <= reach ? null : false;
  }
  if (km <= reach) return true;
  const regions = Number(p.precision === 'region') + Number(q.precision === 'region');
  return top < GREAT && oneCountry && km - regions * REGION_KM <= reach ? null : false;
}

/**
 * Whether two reports tell the same quake: false when their magnitudes, times or places
 * disagree, true when they agree, null when they cannot tell — a big quake's magnitudes as far
 * apart as its estimates may be, no place to compare (a report the gazetteer cannot place), a
 * small quake placed only by the same country — or no magnitude.
 */
export function sameQuake(a: QuakeReport, b: QuakeReport): boolean | null {
  if (a.magnitudes.length === 0 || b.magnitudes.length === 0) return null;
  const magnitudes = magnitudesMatch(a.magnitudes, b.magnitudes);
  if (magnitudes === 'other') return false;
  const all = [...a.magnitudes, ...b.magnitudes];
  const gap = Math.max(a.startMs, b.startMs) - Math.min(a.endMs, b.endMs);
  if (gap > quakeNewsMs(all)) return false;
  const place = samePlace(a.location, b.location, Math.max(...all));
  if (place === false) return false;
  return magnitudes === 'same' ? place : null;
}
