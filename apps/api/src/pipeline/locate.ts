/**
 * Step 4: resolve one location per article/cluster from extracted entities, with confidence.
 * Publisher country is deliberately NOT used — where a story is published says nothing
 * reliable about where it happened. Unresolvable stories stay unlocated (not on the globe).
 */
import type { EventLocation } from '@worldlens/shared';
import {
  COUNTRIES,
  countryByIso3,
  findCountry,
  normalizeName,
  resolvePlace,
} from '@worldlens/shared/geo-data';
import type { PlaceHint } from '../providers/gdelt';
import { INSTITUTION_PLACES, type Entities } from './entities';

export interface LocationCandidate {
  key: string;
  location: EventLocation;
  score: number;
}

/** Rough distance in km (equirectangular; fine for "is this the same place"). */
function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(x, b.lat - a.lat) * 111.2;
}

type Country = (typeof COUNTRIES)[number];

const inBox = (c: Country, lat: number, lon: number) => {
  const [w, s, e, n] = c.bbox;
  return lon >= w && lon <= e && lat >= s && lat <= n;
};

/** The country whose box contains a point, nearest label first (no outlines are bundled). */
function countryNear(lat: number, lon: number) {
  let best: Country | null = null;
  let bestD = Infinity;
  for (const c of COUNTRIES) {
    if (!inBox(c, lat, lon)) continue;
    const [w, s, e, n] = c.bbox;
    const [lx, ly] = c.label ?? [(w + e) / 2, (s + n) / 2];
    const d = distanceKm({ lat, lon }, { lat: ly, lon: lx });
    if (d < bestD) [best, bestD] = [c, d];
  }
  return best;
}

/**
 * The country a hinted place is in: the one GDELT names last ("Chiapas, Chiapas, Mexico"), else
 * the box lookup above. Boxes overlap near borders, so that lookup alone put GDELT's point for
 * Chiapas (16.5, -91.75) in Guatemala and Jal, New Mexico in Mexico (nearer their labels).
 */
function hintCountry(h: PlaceHint) {
  const parts = h.name.split(',');
  return (parts.length > 1 && findCountry(parts[parts.length - 1]!)) || countryNear(h.lat, h.lon);
}

/**
 * The country a country hint is: the one it names, when that country's box holds GDELT's point
 * for it. The box lookup alone put the point GDELT gives for Chile (-30, -71) in Argentina,
 * whose box holds it too and whose label is nearer. A name whose country's box does not hold
 * the point is left to the box lookup: the point is GDELT's own, the reading of the name ours.
 */
function hintedCountry(h: PlaceHint) {
  const named = findCountry(h.name);
  return named && inBox(named, h.lat, h.lon) ? named : countryNear(h.lat, h.lon);
}

/**
 * "Place, Country" from GDELT's "Place, Province, Country": its provinces outside the US are
 * sometimes wrong ("Turbat, Punjab, Pakistan" — Turbat is in Balochistan), US states are
 * reliable ("Kasilof, Alaska"). Repeats and "(General)" parts are dropped.
 */
function cleanName(name: string): string {
  const parts = [...new Set(name.split(',').map((p) => p.trim()))].filter(
    (p) => p && !p.endsWith('(General)'),
  );
  if (parts.length <= 2) return parts.join(', ');
  const country = parts[parts.length - 1]!;
  return country === 'United States' ? `${parts[0]}, ${parts[1]}` : `${parts[0]}, ${country}`;
}

/**
 * Candidates from places the provider geocoded and the headline names (GDELT GKG), next to
 * those recognised in the headline (`known`). Towns and regions the headline lookup already
 * found keep its (curated) naming; others score just above them, so "New Mexico" beats the
 * country "Mexico". A country hint ("German" → Germany) votes for our own country entry.
 */
export function hintCandidates(
  hints: PlaceHint[] | undefined,
  known: LocationCandidate[],
): LocationCandidate[] {
  const out: LocationCandidate[] = [];
  for (const h of hints ?? []) {
    if (h.precision === 'country') {
      const c = hintedCountry(h);
      if (!c) continue;
      const [lon, lat] = c.label ?? [(c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2];
      out.push({
        key: `country:${c.iso3}`,
        score: 0.6,
        location: {
          name: c.name,
          lat,
          lon,
          precision: 'country',
          countryCode: c.iso3,
          confidence: 0.6,
        },
      });
      continue;
    }
    const same = known.some(
      (k) => k.location.precision !== 'country' && distanceKm(k.location, h) < 75,
    );
    if (same) continue;
    const name = cleanName(h.name);
    out.push({
      key: `${h.precision === 'city' ? 'place' : 'region'}:${normalizeName(name.split(',')[0]!)}`,
      score: 0.85,
      location: {
        name,
        lat: h.lat,
        lon: h.lon,
        precision: h.precision,
        countryCode: hintCountry(h)?.iso3,
        confidence: 0.8,
      },
    });
  }
  return out;
}

/**
 * Headline candidates plus hint candidates, without headline matches that are only part of a
 * longer hinted name ("Mexico" in "New Mexico", "Guinea" in "Papua New Guinea"), and without
 * hints for names the headline uses for something else: geocoders place "Jim Jordan" in Jordan
 * and "Nancy Pelosi" in Nancy, France (`headline`: its entities). The country or place an
 * agency is named after ("Japan Meteorological Agency") is one only when no other candidate
 * places the text (entities.ts): "Magnitude 6.0 earthquake strikes off Japan, US Geological
 * Survey says" is no news from the United States, "Japan Meteorological Agency issues tsunami
 * advisory after quake off Kamchatka" none from Japan. Nor is it when GDELT places the text in a
 * country the bundled borders leave out (Samoa, Tonga): then it is nowhere the globe can show.
 */
export function withHints(
  hints: PlaceHint[] | undefined,
  fromHeadline: LocationCandidate[],
  headline?: Pick<Entities, 'notPlaces' | 'notCountries' | 'agencyCountries' | 'agencyPlaces'>,
): LocationCandidate[] {
  const usable = (hints ?? []).filter((h) => {
    if (!headline) return true;
    if (headline.notPlaces.includes(normalizeName(h.name.split(',')[0]!))) return false;
    if (h.precision !== 'country') return true;
    const c = hintedCountry(h);
    return !c || !headline.notCountries.includes(c.iso3);
  });
  const longer = usable.map((h) => ` ${normalizeName(h.name.split(',')[0]!)} `);
  const kept = fromHeadline.filter((c) => {
    const own = normalizeName(c.location.name.split(',')[0]!);
    return !longer.some((l) => l !== ` ${own} ` && l.includes(` ${own} `));
  });
  const all = [...hintCandidates(usable, kept), ...kept];
  if (!headline) return all;
  const agency = ({ location: l }: LocationCandidate) =>
    (l.precision === 'country' && headline.agencyCountries.includes(l.countryCode ?? '')) ||
    headline.agencyPlaces.includes(normalizeName(l.name.split(',')[0]!));
  const elsewhere = all.filter((c) => !agency(c));
  const unbundled = usable.some((h) => h.precision === 'country' && !countryNear(h.lat, h.lon));
  return elsewhere.length > 0 || unbundled ? elsewhere : all;
}

export function locationCandidates(e: Entities): LocationCandidate[] {
  const out: LocationCandidate[] = [];
  for (const p of e.places) {
    out.push({
      key: `place:${normalizeName(p.name)}`,
      score: 0.8 - Math.min(0.2, p.rank * 0.02),
      location: {
        name: p.country ? `${p.name}, ${p.country}` : p.name,
        lat: p.lat,
        lon: p.lon,
        precision: 'city',
        countryCode: p.iso3.length === 3 ? p.iso3 : undefined,
        confidence: 0.75,
      },
    });
  }
  for (const r of e.regions) {
    out.push({
      key: `region:${normalizeName(r.name)}`,
      score: 0.7,
      location: { name: r.name, lat: r.lat, lon: r.lon, precision: 'region', confidence: 0.65 },
    });
  }
  for (const iso3 of e.countries) {
    const c = countryByIso3(iso3);
    if (!c) continue;
    const [lon, lat] = c.label ?? [(c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2];
    out.push({
      key: `country:${iso3}`,
      score: 0.55,
      location: {
        name: c.name,
        lat,
        lon,
        precision: 'country',
        countryCode: iso3,
        confidence: 0.55,
      },
    });
  }
  if (out.length === 0) {
    for (const org of e.organizations) {
      const inst = INSTITUTION_PLACES[org];
      if (inst)
        out.push({
          key: `inst:${org}`,
          score: 0.4,
          location: {
            name: inst.name,
            lat: inst.lat,
            lon: inst.lon,
            precision: 'city',
            confidence: 0.4,
          },
        });
    }
  }
  return out;
}

/**
 * The places a text's own words name (`e`: its entities): its candidates without the country an
 * agency's name gives a text that names no other (entities.ts), which places it but names no
 * place: "Tremors felt in Gannavaram, says India Meteorological Department".
 */
export const namedPlaces = (e: Entities): LocationCandidate[] =>
  locationCandidates(e).filter(
    ({ location: l }) =>
      l.precision !== 'country' || !e.agencyCountries.includes(l.countryCode ?? ''),
  );

/** A confidence from a place's own and the share of the votes or articles behind it. */
export const placeConfidence = (own: number, share: number): number =>
  Math.round(Math.max(0.2, Math.min(0.95, own * (0.6 + 0.4 * share))) * 100) / 100;

/**
 * Vote across one or more articles' candidates. A place inside a mentioned country
 * reinforces that country (and vice versa) so "Kharkiv, Ukraine" resolves to Kharkiv.
 */
export function resolveLocation(candidateSets: LocationCandidate[][]): EventLocation | null {
  const votes = new Map<string, { c: LocationCandidate; total: number; count: number }>();
  for (const set of candidateSets) {
    for (const c of set) {
      const v = votes.get(c.key) ?? { c, total: 0, count: 0 };
      v.total += c.score;
      v.count += 1;
      votes.set(c.key, v);
    }
  }
  if (votes.size === 0) return null;
  // Specific places inherit support from their containing country.
  for (const v of votes.values()) {
    if (v.c.location.precision === 'city' && v.c.location.countryCode) {
      const parent = votes.get(`country:${v.c.location.countryCode}`);
      if (parent) v.total += parent.total * 0.5;
    }
  }
  const ranked = [...votes.values()].sort((a, b) => b.total - a.total);
  const best = ranked[0]!;
  const totalVotes = ranked.reduce((s, v) => s + v.total, 0);
  const share = best.total / totalVotes;
  return { ...best.c.location, confidence: placeConfidence(best.c.location.confidence, share) };
}

/**
 * Where to show a story. A country its articles place it in is only the container: when more
 * of them name one place inside it than any other, the story is shown there. Five copies of
 * "Powerful Magnitude 6.8 Earthquake Rocks Mexico" do not contradict "…rocks Chiapas in
 * southern Mexico", they agree with it — yet counted against it, they kept the story on
 * Mexico's label point, 1,400 km from Chiapas. A tie (Karachi and Lahore in a story of
 * Pakistan's floods) leaves it in the country. The place's confidence is its own: the share of
 * the articles that name it. `naming`: the articles whose places count, when not all do (an
 * earthquake's reports that give its magnitude, build-events.ts).
 *
 * Only for showing: clustering and story continuity keep resolveLocation's place, so a story's
 * place does not change which articles and stories join it.
 */
export function storyLocation(
  candidateSets: LocationCandidate[][],
  naming: LocationCandidate[][] = candidateSets,
): EventLocation | null {
  const found = resolveLocation(candidateSets);
  const country = found?.precision === 'country' ? found.countryCode : null;
  if (!country) return found;
  const places = new Map<string, { c: LocationCandidate; articles: number }>();
  let placed = 0;
  for (const set of naming) {
    if (set.length > 0) placed++;
    const counted = new Set<string>();
    for (const c of set) {
      if (c.location.precision === 'country' || c.location.countryCode !== country) continue;
      if (counted.has(c.key)) continue;
      counted.add(c.key);
      const v = places.get(c.key) ?? { c, articles: 0 };
      v.articles++;
      places.set(c.key, v);
    }
  }
  const [first, second] = [...places.values()].sort((a, b) => b.articles - a.articles);
  if (!first || (second && second.articles === first.articles)) return found;
  const { location } = first.c;
  return { ...location, confidence: placeConfidence(location.confidence, first.articles / placed) };
}

/** The states a US place's name ends with: cleanName drops "United States" after them. */
const STATE_NAMES =
  `Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware,
  Florida, Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine,
  Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana, Nebraska, Nevada,
  New Hampshire, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma,
  Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah,
  Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming, District of Columbia, D.C.`
    .split(',')
    .map((s) => s.trim());
const US_STATES = new Set(STATE_NAMES.map(normalizeName));
/** Whether a name is a US state's ("alaska", "New Mexico"). */
export const isUsState = (name: string): boolean => US_STATES.has(normalizeName(name));
/** States the gazetteer does not read as something else (Georgia, New York, Washington). */
const STATES_UNREAD = STATE_NAMES.filter((s) => !resolvePlace(s) && s !== 'D.C.');

/**
 * The US states a headline names, as places somewhere in the United States (its label point):
 * the gazetteer knows none, and GDELT's hints, which name them, are not stored with a story.
 * For reading where a stored title says a quake struck: "Tsunami threat to Hawaii under
 * evaluation after magnitude 7.4 earthquake hits off Alaska" (continuity.ts). Any place the
 * gazetteer finds outvotes them: "…quake rocks Mexico days after earthquakes in Alaska and
 * California" is of a quake in Mexico.
 */
export function stateCandidates(headline: string): LocationCandidate[] {
  const words = ` ${normalizeName(headline)} `;
  const usa = countryByIso3('USA');
  if (!usa?.label) return [];
  const [lon, lat] = usa.label;
  return STATES_UNREAD.filter((s) => words.includes(` ${normalizeName(s)} `)).map((name) => ({
    key: `state:${normalizeName(name)}`,
    score: 0.25,
    location: { name, lat, lon, precision: 'country', countryCode: 'USA', confidence: 0.5 },
  }));
}

/** Whether one of a country's names has `name` as a word of it: "Dem. Rep. Congo" has "Congo". */
const answersTo = (c: Country, name: string) =>
  [c.name, c.nameLong, c.formal].some(
    (n) => !!n && ` ${normalizeName(n)} `.includes(` ${normalizeName(name)} `),
  );

/**
 * The country a place's stored name ends with: "Chiapas, Mexico" → MEX, "Okinawa, Japan" → JPN,
 * and a US state's places are in the United States ("Rat Islands, Alaska"). Georgia is both:
 * the country when its box holds the place. Stories stored before hintCountry carry the box
 * lookup's country (`stored`): Guatemala for Chiapas, Mexico for Texas, Canada for Washington's
 * coast, China for Okinawa (outside Japan's box) and Russia, whose box spans the globe, for the
 * Aleutians west of 180°. Outside the named country's box, a stored country that answers to
 * the name as well stands: the live site's "Congo Basin, Congo" lies at (0, 20), in the
 * Democratic Republic of the Congo it was stored in, east of the Republic of the Congo's box;
 * "Juba, Sudan" would be in South Sudan.
 */
export function countryInName(
  name: string | undefined,
  lat: number,
  lon: number,
  stored?: string | null,
): string | null {
  const parts = (name ?? '').split(',');
  if (parts.length < 2) return null;
  const last = parts[parts.length - 1]!;
  const c = findCountry(last);
  if (c && inBox(c, lat, lon)) return c.iso3;
  if (US_STATES.has(normalizeName(last))) return 'USA';
  if (!c) return null;
  const other = stored && stored !== c.iso3 ? countryByIso3(stored) : null;
  return other && answersTo(other, last) ? other.iso3 : c.iso3;
}
