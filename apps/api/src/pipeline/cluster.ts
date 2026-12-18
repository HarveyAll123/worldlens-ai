/**
 * Step 6: cluster articles into events using several signals together:
 *   lexical/semantic similarity (TF-IDF cosine over headline terms + synonyms),
 *   headline near-duplication (character shingles),
 *   named-entity overlap (places/regions/organisations weigh more than countries),
 *   geographic distance, temporal distance and event category.
 *
 * Hard constraints keep distinct incidents apart even when they involve the same countries:
 *   - two different, specific places more than 150 km apart never merge;
 *   - articles more than 72 h apart never merge;
 *   - confidently incompatible categories (e.g. an earthquake vs. a trade talk) never merge.
 *
 * Earthquake reports that give a magnitude are matched by it instead (quake.ts): the same
 * magnitude at the same time and place joins whatever the wording, another one never does, and
 * clusters left telling the same quake are merged at the end.
 *
 * Embeddings can be added as one more signal later; they are intentionally not required.
 */
import {
  cosine,
  haversineKm,
  headlineSimilarity,
  jaccard,
  tfidf,
  termVector,
  tokenize,
  type EventCategory,
  type EventLocation,
  type TermVector,
} from '@worldlens/shared';
import { categorize, categoryAffinity } from './categorize';
import { entityKeys, extractEntities, type Entities } from './entities';
import {
  locationCandidates,
  namedPlaces,
  resolveLocation,
  withHints,
  type LocationCandidate,
} from './locate';
import type { NormalizedArticle } from './normalize';
import {
  feltPlaces,
  quakeMagnitude,
  quakeNewsMs,
  sameQuake,
  smallQuake,
  type QuakeReport,
} from './quake';

const SYNONYMS: Record<string, string> = {
  quake: 'earthquake',
  temblor: 'earthquake',
  tremor: 'earthquake',
  blaze: 'wildfire',
  bushfire: 'wildfire',
  inferno: 'wildfire',
  deluge: 'flood',
  flooding: 'flood',
  floodwater: 'flood',
  airstrike: 'strike',
  'air-strike': 'strike',
  exercise: 'drill',
  wargame: 'drill',
  manoeuvre: 'drill',
  maneuver: 'drill',
  dead: 'killed',
  death: 'killed',
  toll: 'killed',
  talk: 'talks',
  negotiation: 'talks',
  protester: 'protest',
  demonstrator: 'protest',
  demonstration: 'protest',
};

export function clusterTokens(text: string): string[] {
  return tokenize(text).map((t) => SYNONYMS[t] ?? t);
}

export interface ArticleFeatures {
  article: NormalizedArticle;
  tokens: string[];
  vector: TermVector;
  entities: Entities;
  specific: Set<string>;
  broad: Set<string>;
  candidates: LocationCandidate[];
  /**
   * The candidates of a quake's report without the places it names only as where the quake was
   * felt (feltPlaces in quake.ts): where it says the quake struck. Its candidates otherwise.
   */
  struck: LocationCandidate[];
  location: EventLocation | null;
  /**
   * For a quake's report placed nowhere, where GDELT puts the place it names (a country the map
   * lacks, as Tonga): compared with other quakes' places, never shown.
   */
  unmapped: QuakeReport['location'];
  category: EventCategory;
  categoryConfidence: number;
  /** The magnitude the headline gives an earthquake, in tenths (quake.ts), or null. */
  magnitude: number | null;
}

export interface Cluster {
  members: ArticleFeatures[];
  centroid: TermVector;
  specific: Set<string>;
  broad: Set<string>;
  location: EventLocation | null;
  category: EventCategory;
  categoryConfidence: number;
  firstMs: number;
  lastMs: number;
  linkScores: number[];
  /** Earthquake magnitudes its articles give (tenths); empty when they give none. */
  magnitudes: number[];
  /** Where its articles say a quake struck (their `struck`): `location` when none says felt. */
  struckLocation: EventLocation | null;
}

export interface ClusterOptions {
  threshold: number;
  maxHoursApart: number;
  maxPlaceDistanceKm: number;
}

export const DEFAULT_CLUSTER_OPTIONS: ClusterOptions = {
  threshold: 0.42,
  maxHoursApart: 72,
  maxPlaceDistanceKm: 150,
};

export function buildFeatures(articles: NormalizedArticle[]): ArticleFeatures[] {
  const tokenLists = articles.map((a) => clusterTokens(a.headline));
  const df = new Map<string, number>();
  for (const toks of tokenLists) for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);
  return articles.map((article, i) => {
    const tokens = tokenLists[i]!;
    const entities = extractEntities(article.headline);
    const { specific, broad } = entityKeys(entities);
    const candidates = withHints(article.placeHints, locationCandidates(entities), entities);
    const { category, confidence } = categorize(article.headline);
    const magnitude = quakeMagnitude(article.headline);
    const location = resolveLocation([candidates]);
    return {
      article,
      tokens,
      vector: tfidf(termVector(tokens), df, articles.length),
      entities,
      specific,
      broad,
      candidates,
      struck:
        magnitude === null
          ? candidates
          : struckCandidates(article.headline, candidates, namedPlaces(entities)),
      location,
      unmapped: magnitude === null || location ? null : unmappedPlace(article.placeHints),
      category,
      categoryConfidence: confidence,
      magnitude,
    };
  });
}

/**
 * Where GDELT puts the first place it found that the map cannot show. A great quake's report
 * placed nowhere would join any other of its magnitude (sameQuake): "USGS reports magnitude 7.1
 * earthquake near Tonga" the story of an M7.0 off Kamchatka.
 */
function unmappedPlace(hints: NormalizedArticle['placeHints']): QuakeReport['location'] {
  const h = hints?.[0];
  return h ? { lat: h.lat, lon: h.lon, precision: h.precision, countryCode: null } : null;
}

/**
 * A quake's report's candidates without the places it names only as where the quake was felt
 * (feltPlaces), and then with every other place its words name (`named`): GDELT's "Mexico City"
 * leaves out the "southern Mexico" of "…shakes southern Mexico, triggers alarm in Mexico City"
 * (withHints), which is where it says the quake struck.
 */
function struckCandidates(
  headline: string,
  candidates: LocationCandidate[],
  named: LocationCandidate[],
): LocationCandidate[] {
  const all = [...candidates, ...named.filter((n) => !candidates.some((c) => c.key === n.key))];
  const felt = feltPlaces(
    headline,
    all.map((c) => c.location.name),
  );
  return felt.size ? all.filter((c) => !felt.has(c.location.name)) : candidates;
}

/**
 * Where an article of a quake's story says the quake struck, to show the story there
 * (build-events.ts): a report's `struck`, and an article without a magnitude read the same way.
 * "Earthquake shakes southern Mexico, triggers alarm in Mexico City" of the M6.8 off Chiapas does
 * not vote for Mexico City. Clustering compares the reports alone, by their own `struck`.
 */
export const struckPlaces = (a: ArticleFeatures): LocationCandidate[] =>
  a.magnitude !== null
    ? a.struck
    : struckCandidates(a.article.headline, a.candidates, namedPlaces(a.entities));

/**
 * Where an article says its quake struck: its place, without those it names only as felt. Its
 * place when it says so of a place the gazetteer does not know ("Rocks Chiapas"): a great quake's
 * report placed nowhere would join any other of its magnitude (sameQuake).
 */
const struckLocation = (a: ArticleFeatures) =>
  a.struck === a.candidates ? a.location : (resolveLocation([a.struck]) ?? a.location);

/** An article as a report of an earthquake, for sameQuake: its magnitude, place and time. */
const articleQuake = (a: ArticleFeatures): QuakeReport => ({
  magnitudes: a.magnitude === null ? [] : [a.magnitude],
  location: struckLocation(a) ?? a.unmapped,
  startMs: a.article.publishedAtMs,
  endMs: a.article.publishedAtMs,
});

/**
 * A cluster as the story of an earthquake: the magnitudes and times of the articles that give
 * one (others may have joined it by their words), and where they say it struck (else where
 * GDELT puts a place of theirs the map lacks).
 */
function clusterQuake(c: Cluster): QuakeReport {
  let startMs = Infinity;
  let endMs = -Infinity;
  for (const m of c.members)
    if (m.magnitude !== null) {
      startMs = Math.min(startMs, m.article.publishedAtMs);
      endMs = Math.max(endMs, m.article.publishedAtMs);
    }
  const location = c.struckLocation ?? c.members.find((m) => m.unmapped)?.unmapped ?? null;
  return { magnitudes: c.magnitudes, location, startMs, endMs };
}

/** Headlines this alike are the same report again (syndicated, or a bot's repeat). */
const SAME_REPORT = 0.8;

/**
 * A small quake's report that sameQuake cannot place joins only the same report: bots word
 * reports of different small quakes alike ("M3.0 earthquake strikes near Pica, Chile" and "…
 * near Calama, Chile"), so their words cannot tell them apart.
 */
const sameReportIn = (a: ArticleFeatures, c: Cluster) =>
  c.members.some(
    (m) =>
      m.magnitude !== null &&
      headlineSimilarity(a.article.headline, m.article.headline) >= SAME_REPORT,
  );

function weightedEntityOverlap(a: ArticleFeatures, c: Cluster): number {
  let inter = 0;
  let union = 0;
  for (const k of new Set([...a.specific, ...c.specific])) {
    union += 1;
    if (a.specific.has(k) && c.specific.has(k)) inter += 1;
  }
  for (const k of new Set([...a.broad, ...c.broad])) {
    union += 0.4;
    if (a.broad.has(k) && c.broad.has(k)) inter += 0.4;
  }
  return union === 0 ? 0 : inter / union;
}

function specificPlaces(loc: EventLocation | null): boolean {
  return !!loc && (loc.precision === 'city' || loc.precision === 'exact');
}

/** Score linking an article to a cluster, or null if a hard constraint blocks it. */
export function linkScore(a: ArticleFeatures, c: Cluster, opts: ClusterOptions): number | null {
  const t = a.article.publishedAtMs;
  const hoursApart = Math.max(Math.abs(t - c.firstMs), Math.abs(t - c.lastMs)) / 3_600_000;
  if (hoursApart > opts.maxHoursApart) return null;

  // An earthquake's magnitude names it better than words do: the same quake joins however it
  // is worded, another one never does. Null: not two reports of a magnitude, or no place to
  // compare them by — the words decide (for a small quake, only the same report again).
  const reports = a.magnitude !== null && c.magnitudes.length > 0;
  const quake = reports ? sameQuake(articleQuake(a), clusterQuake(c)) : null;
  if (quake === false) return null;
  if (
    reports &&
    quake === null &&
    smallQuake([a.magnitude!, ...c.magnitudes]) &&
    !sameReportIn(a, c)
  )
    return null;
  // Other articles join a quake's story while the quake is news, not a bot's M4.0 report from
  // the day before a bigger one.
  if (a.magnitude === null && c.magnitudes.length > 0) {
    const q = clusterQuake(c);
    if (Math.max(t - q.endMs, q.startMs - t) > quakeNewsMs(c.magnitudes)) return null;
  }

  let geo = 0.4;
  if (a.location && c.location) {
    const d = haversineKm(a.location.lat, a.location.lon, c.location.lat, c.location.lon);
    if (
      !quake &&
      specificPlaces(a.location) &&
      specificPlaces(c.location) &&
      d > opts.maxPlaceDistanceKm
    )
      return null;
    const coarse = a.location.precision === 'country' || c.location.precision === 'country';
    geo = d <= 100 ? 1 : d <= 400 ? 0.6 : d <= 900 ? 0.25 : 0;
    if (coarse) geo = Math.min(geo, 0.5);
  }

  const affinity = categoryAffinity(a.category, c.category);
  if (!quake && affinity < 0 && a.categoryConfidence >= 0.6 && c.categoryConfidence >= 0.6)
    return null;

  const cos = cosine(a.vector, c.centroid);
  let head = 0;
  let jac = 0;
  const aTokens = new Set(a.tokens);
  for (const m of c.members.slice(-5)) {
    head = Math.max(head, headlineSimilarity(a.article.headline, m.article.headline));
    jac = Math.max(jac, jaccard(aTokens, new Set(m.tokens)));
  }
  const lexical = quake ? 1 : Math.max(cos, jac);
  const ent = weightedEntityOverlap(a, c);
  const sharesSpecific = [...a.specific].some((k) => c.specific.has(k));
  const time = hoursApart <= 6 ? 1 : hoursApart <= 24 ? 0.7 : hoursApart <= 48 ? 0.4 : 0.1;

  // Require a textual connection — or, failing that, agreement on a specific entity,
  // the same place and the same category (short headlines often share few words).
  const corroborated = sharesSpecific && geo >= 0.6 && affinity === 1;
  if (lexical < 0.2 && head < 0.35 && !corroborated) return null;
  if (ent === 0 && lexical < 0.45) return null;

  const score =
    0.35 * lexical +
    0.15 * head +
    0.2 * ent +
    0.15 * geo +
    0.1 * time +
    0.05 * Math.max(0, affinity);
  return quake ? Math.max(score, opts.threshold) : score;
}

function addToCluster(c: Cluster, a: ArticleFeatures, score: number): void {
  c.members.push(a);
  c.linkScores.push(score);
  for (const [k, w] of a.vector) c.centroid.set(k, (c.centroid.get(k) ?? 0) + w);
  for (const k of a.specific) c.specific.add(k);
  for (const k of a.broad) c.broad.add(k);
  c.firstMs = Math.min(c.firstMs, a.article.publishedAtMs);
  c.lastMs = Math.max(c.lastMs, a.article.publishedAtMs);
  if (a.magnitude !== null && !c.magnitudes.includes(a.magnitude)) c.magnitudes.push(a.magnitude);
  c.location = resolveLocation(c.members.map((m) => m.candidates));
  c.struckLocation = c.members.some((m) => m.struck !== m.candidates)
    ? (resolveLocation(c.members.map((m) => m.struck)) ?? c.location)
    : c.location;
  const cats = new Map<EventCategory, number>();
  for (const m of c.members)
    cats.set(m.category, (cats.get(m.category) ?? 0) + m.categoryConfidence);
  const [best] = [...cats.entries()].sort((x, y) => y[1] - x[1]);
  if (best) {
    c.category = best[0];
    c.categoryConfidence = Math.min(0.95, best[1] / c.members.length);
  }
}

function newCluster(a: ArticleFeatures): Cluster {
  return {
    members: [a],
    centroid: new Map(a.vector),
    specific: new Set(a.specific),
    broad: new Set(a.broad),
    location: a.location,
    category: a.category,
    categoryConfidence: a.categoryConfidence,
    firstMs: a.article.publishedAtMs,
    lastMs: a.article.publishedAtMs,
    linkScores: [],
    magnitudes: a.magnitude === null ? [] : [a.magnitude],
    struckLocation: struckLocation(a),
  };
}

const byTime = (x: ArticleFeatures, y: ArticleFeatures) =>
  x.article.publishedAtMs - y.article.publishedAtMs || x.article.url.localeCompare(y.article.url);

/**
 * Clusters that tell the same earthquake become one. An article joins one cluster, so the same
 * quake can still end up in two: one began with reports that gave no magnitude, or the reports
 * that tie two together came after both had started.
 */
function mergeSameQuakes(clusters: Cluster[], opts: ClusterOptions): Cluster[] {
  const quakes = clusters.filter((c) => c.magnitudes.length > 0);
  const gone = new Set<Cluster>();
  for (let changed = true; changed;) {
    changed = false;
    for (const c of quakes) {
      if (gone.has(c)) continue;
      for (const o of quakes) {
        if (o === c || gone.has(o) || sameQuake(clusterQuake(c), clusterQuake(o)) !== true)
          continue;
        o.members.forEach((m, i) =>
          addToCluster(c, m, i === 0 ? opts.threshold : o.linkScores[i - 1]!),
        );
        c.members.sort(byTime);
        gone.add(o);
        changed = true;
      }
    }
  }
  return gone.size ? clusters.filter((c) => !gone.has(c)) : clusters;
}

/**
 * Greedy single-pass clustering in time order (deterministic for a given input), then clusters
 * telling the same earthquake merged.
 */
export function clusterArticles(
  articles: NormalizedArticle[],
  opts: ClusterOptions = DEFAULT_CLUSTER_OPTIONS,
): Cluster[] {
  const features = buildFeatures(
    [...articles].sort((x, y) => x.publishedAtMs - y.publishedAtMs || x.url.localeCompare(y.url)),
  );
  const clusters: Cluster[] = [];
  for (const f of features) {
    let best: Cluster | null = null;
    let bestScore = -1;
    for (const c of clusters) {
      const s = linkScore(f, c, opts);
      if (s !== null && s > bestScore) {
        best = c;
        bestScore = s;
      }
    }
    if (best && bestScore >= opts.threshold) addToCluster(best, f, bestScore);
    else clusters.push(newCluster(f));
  }
  return mergeSameQuakes(clusters, opts);
}

/** Cluster confidence: mean link strength (singletons get a neutral prior). */
export function clusterConfidence(c: Cluster): number {
  if (c.linkScores.length === 0) return 0.5;
  const mean = c.linkScores.reduce((s, x) => s + x, 0) / c.linkScores.length;
  return Math.round(Math.min(0.95, 0.4 + mean) * 100) / 100;
}

/** The member most similar to the others — used for the event headline and image. */
export function representative(c: Cluster): ArticleFeatures {
  if (c.members.length <= 2) return c.members[0]!;
  let best = c.members[0]!;
  let bestScore = -1;
  for (const m of c.members) {
    let s = 0;
    for (const o of c.members) if (o !== m) s += cosine(m.vector, o.vector);
    if (s > bestScore) {
      bestScore = s;
      best = m;
    }
  }
  return best;
}
