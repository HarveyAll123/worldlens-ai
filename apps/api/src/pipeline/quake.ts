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
 *     (headlines that name the main shock's magnitude join its story). A big quake's first
 *     reports may be a tenth off (USGS's M7.5 off Alaska became M7.4); a small one's must agree;
 *   - a small quake (below 6) is news for hours, and comes by the dozen a day from bots: the
 *     reports must be within 12 hours and 150 km of each other (500 km when one names only a
 *     region), or in the same country when one names only that, from magnitude 5;
 *   - a big one is news for days, from all over the country it hit and across its borders:
 *     within 72 hours, and in a country both name or within 1,000 km (3,000 km from
 *     magnitude 7, whose tsunami warnings make news an ocean away; one that big is rare enough
 *     that a report placed nowhere joins it too).
 * When a report gives no place to compare, this cannot tell: then a big quake's reports join by
 * their words as before, and a small one's only when the headline is the same report again
 * (bots word reports of different quakes alike: "M3.0 earthquake strikes near Pica, Chile",
 * "… near Calama, Chile"). A headline that gives no magnitude, or several (a round-up), is no
 * report of one quake.
 */
import { foldDiacritics, haversineKm, type EventLocation } from '@worldlens/shared';
import { extractEntities, type Entities } from './entities';

const HOUR = 3_600_000;
/** Magnitude 6.0, in tenths. */
const BIG = 60;
/** Magnitude 7.0: about fifteen a year, so two of one magnitude within days are rare. */
const GREAT = 70;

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
/**
 * What an amount of people or money is for: "2.3m earthquake survivors", "1.5m quake victims"
 * (an "m" there is millions, not a magnitude: "6.8m quake hits").
 */
const PEOPLE_OR_MONEY = String.raw`(?:s?[\s-]+(?:hit\s+)?(?:survivors|victims|people|residents|homeless|displaced|evacuees|refugees|families|children|orphans|households|homes|houses|buildings|aid|relief|funds?|funding|appeal|donations?|damages?|loss(?:es)?|bill|budget|costs?|reconstruction|rebuilding|recovery|loans?|package|insurance|claims|payouts?|bonds?|grants?)\b)`;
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
  riyal francs franc rand naira shillings reais hryvnias roubles rubles rouble ruble points
  point pts stars star goals goal degrees degree hours hour hrs days day weeks years year
  minutes seconds times`.split(/\s+/),
);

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
  // 7.4M earthquake, 6.8 Mw quake; not 2.3m earthquake survivors
  {
    re: String.raw`${NOT_AFTER}\b${TENTHS}[\s-]?m[wl]?\b[\s-]*${QUAKE_NOUN}(?!${PEOPLE_OR_MONEY})`,
  },
  // 7.4 Alaska earthquake: a place's name between the number and the quake, not an amount
  {
    re: String.raw`${NOT_AFTER}\b${TENTHS}\s+([a-z]+(?:\s+[a-z]+)?)\s+${QUAKE_NOUN}`,
    ok: (m) =>
      m[2]!.split(/\s+/).every((w) => /^[A-Z]/.test(w) && !AMOUNT_WORDS.has(w.toLowerCase())),
  },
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
 * few a tenth apart). Empty for a story that tells of no one quake.
 */
export function storyMagnitudes(title: string, headlines: readonly string[] = []): number[] {
  const out = new Set<number>();
  for (const h of [title, ...headlines]) {
    const m = quakeMagnitude(h);
    if (m !== null) out.add(m);
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * A regular expression for the database (PostgreSQL's ~) that a title giving one of these
 * magnitudes, or one a big quake's reports may differ by, matches: it narrows the stored
 * stories worth comparing (sameQuake decides). Null for none.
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

/** Countries a text names, by name, adjective or a town of theirs ("Chiapas, Mexico" → MEX). */
export function countriesNamed(e: Entities): string[] {
  return [...e.countries, ...e.demonyms, ...e.places.map((p) => p.iso3)].filter(
    (c) => c.length === 3,
  );
}

/** Countries these texts name (a title, a place's name), and the one a story is placed in. */
export function countriesIn(
  texts: readonly (string | null | undefined)[],
  placedIn?: string | null,
): Set<string> {
  const out = new Set<string>();
  for (const t of texts) if (t) for (const c of countriesNamed(extractEntities(t))) out.add(c);
  if (placedIn) out.add(placedIn);
  return out;
}

/** One report of a quake, or a story made of several. */
export interface QuakeReport {
  /** Magnitudes given, in tenths: one, or a story's few. */
  magnitudes: readonly number[];
  /** Countries it names or is placed in (ISO3). */
  countries: ReadonlySet<string>;
  location: Pick<EventLocation, 'lat' | 'lon' | 'precision'> | null;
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

/**
 * Whether two reports tell the same quake: false when their magnitudes, times or places
 * disagree, true when they agree, null when there is no place to compare (a report the
 * gazetteer cannot place, or a small quake placed only in the same country) or no magnitude.
 */
export function sameQuake(a: QuakeReport, b: QuakeReport): boolean | null {
  if (a.magnitudes.length === 0 || b.magnitudes.length === 0) return null;
  const all = [...a.magnitudes, ...b.magnitudes];
  const top = Math.max(...all);
  const big = top >= BIG;
  if (top - Math.min(...all) > (big ? 1 : 0)) return false;
  const gap = Math.max(a.startMs, b.startMs) - Math.min(a.endMs, b.endMs);
  if (gap > quakeNewsMs(all)) return false;
  const country = [...a.countries].some((c) => b.countries.has(c));
  if (big && country) return true;
  const [p, q] = [a.location, b.location];
  if (!p || !q) return top >= GREAT ? true : null;
  const km = haversineKm(p.lat, p.lon, q.lat, q.lon);
  if (big) return km <= (top >= GREAT ? 3000 : 1000);
  if (p.precision === 'country' || q.precision === 'country')
    return country ? (top >= 50 ? true : null) : false;
  return km <= (p.precision === 'region' || q.precision === 'region' ? 500 : 150);
}
