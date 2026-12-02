/**
 * Place names on the globe (Natural Earth, scripts/build-place-names.ts): cities, oceans and
 * seas, lakes, rivers, mountain ranges and peaks, deserts and other landforms. Shared by the web
 * app (labels, marking a place) and the API (the assistant's highlight_place finds them by name).
 */

/** C capital · c city · o ocean · s sea, gulf, bay or strait · l lake · r river · m range · p peak · d desert · f landform · i island */
export type PlaceKindCode = 'C' | 'c' | 'o' | 's' | 'l' | 'r' | 'm' | 'p' | 'd' | 'f' | 'i';

/** The kinds the assistant names ("river", "mountain"), each covering one or more codes. */
export const PLACE_GROUPS = [
  'city',
  'river',
  'lake',
  'sea',
  'ocean',
  'mountain',
  'desert',
  'landform',
  'island',
] as const;
export type PlaceGroup = (typeof PLACE_GROUPS)[number];

export const PLACE_KIND: Record<PlaceKindCode, { label: string; group: PlaceGroup }> = {
  C: { label: 'capital city', group: 'city' },
  c: { label: 'city', group: 'city' },
  o: { label: 'ocean', group: 'ocean' },
  s: { label: 'sea', group: 'sea' },
  l: { label: 'lake', group: 'lake' },
  r: { label: 'river', group: 'river' },
  m: { label: 'mountain range', group: 'mountain' },
  p: { label: 'mountain', group: 'mountain' },
  d: { label: 'desert', group: 'desert' },
  f: { label: 'landform', group: 'landform' },
  i: { label: 'island', group: 'island' },
};

export type PlaceNameRaw = [
  id: string,
  name: string,
  lat: number,
  lon: number,
  minZoom: number,
  kind: PlaceKindCode,
  alt?: string,
];

export interface PlaceName {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Web-map zoom from which Natural Earth labels it (lower: more prominent). */
  minZoom: number;
  kind: PlaceKindCode;
  /** Another name it goes by ("Nyanza" for Lake Victoria). */
  alt?: string;
}

export function decodePlaceNames(raw: { places: PlaceNameRaw[] }): PlaceName[] {
  return raw.places.map(([id, name, lat, lon, minZoom, kind, alt]) => ({
    id,
    name,
    lat,
    lon,
    minZoom,
    kind,
    ...(alt ? { alt } : {}),
  }));
}

/** The shape a place is drawn with when marked: rivers share theirs across label points. */
export const placeShapeId = (id: string) => id.split('.')[0]!;

/** Letters that are no letter with an accent, so do not come apart: written as they are read. */
const FOLDED: Record<string, string> = {
  ø: 'o',
  Ø: 'O',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'Th',
  ß: 'ss',
  æ: 'ae',
  Æ: 'Ae',
  œ: 'oe',
  Œ: 'Oe',
  ı: 'i',
  ə: 'e',
  Ə: 'E',
};

/** "Río Grande" → "rio grande", "Tromsø" → "tromso". */
export function normalizePlaceName(s: string): string {
  return s
    .replace(/[øØłŁđĐðÐþÞßæÆœŒıəƏ]/g, (ch) => FOLDED[ch] ?? ch)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Words that say what a place is, not which: "the Nile River" is the Nile. */
const GENERIC =
  /\b(the|river|rio|r|lake|lac|loch|mount|mt|mountains|mts|mountain|range|sea|ocean|gulf|bay|desert|city|island|islands)\b/g;
const core = (s: string) => normalizePlaceName(s).replace(GENERIC, ' ').replace(/\s+/g, ' ').trim();

/**
 * How a name matches a place: it is the place's name (or another it goes by) — as written
 * ("exact"), or without words like "river" or "mount" ("core") — or only how that name begins
 * ("prefix": "Amazon" is the Amazonas, but "Bath" is not Bathurst).
 */
export type PlaceNameMatch = 'exact' | 'core' | 'prefix';

/** A place's names: its own and the others it goes by ("Sankt Peterburg|Saint Petersburg"). */
const namesOf = (p: PlaceName) => (p.alt ? [p.name, ...p.alt.split('|')] : [p.name]);

/** Best first. `q`: the name normalised; `qc`: the same without the words that say what it is. */
const MATCH_TIERS: {
  match: PlaceNameMatch;
  test: (names: string[], q: string, qc: string) => boolean;
}[] = [
  { match: 'exact', test: (names, q) => names.some((n) => normalizePlaceName(n) === q) },
  // "the Nile River" is the Nile itself before it is the "Mountain Nile".
  {
    match: 'core',
    test: (names, _q, qc) => !!qc && names.some((n) => normalizePlaceName(n) === qc),
  },
  { match: 'core', test: (names, _q, qc) => !!qc && names.some((n) => core(n) === qc) },
  {
    match: 'prefix',
    test: (names, _q, qc) => qc.length >= 3 && names.some((n) => core(n).startsWith(qc)),
  },
];

/** How `query` matches this place, if it does (see PlaceNameMatch). */
export function placeNameMatch(place: PlaceName, query: string): PlaceNameMatch | null {
  const q = normalizePlaceName(query);
  if (!q) return null;
  const qc = core(query);
  const names = namesOf(place);
  return MATCH_TIERS.find((t) => t.test(names, q, qc))?.match ?? null;
}

/**
 * Places a name may mean, best first: the exact name (or another it goes by), then the same
 * without words like "river" or "mount", then names starting with it ("Amazon" → "Amazonas");
 * within each, the most prominent (Natural Earth labels it first) leads.
 */
export function findPlaceNames(
  places: PlaceName[],
  query: string,
  group: PlaceGroup | 'any' = 'any',
): PlaceName[] {
  const q = normalizePlaceName(query);
  const qc = core(query);
  if (!q) return [];
  const pool = group === 'any' ? places : places.filter((p) => PLACE_KIND[p.kind].group === group);
  for (const tier of MATCH_TIERS) {
    const hits = pool.filter((p) => tier.test(namesOf(p), q, qc));
    if (hits.length)
      return hits.sort(
        (a, b) => a.minZoom - b.minZoom || (a.kind === 'C' ? -1 : 0) - (b.kind === 'C' ? -1 : 0),
      );
  }
  return [];
}
