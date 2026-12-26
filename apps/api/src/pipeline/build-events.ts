/** Step 7: turn clusters into WorldLens events with attached source coverage. */
import {
  isPoliticallyRelevant,
  toIso,
  type Article,
  type NewsSource,
  type Participant,
  type WorldEvent,
} from '@worldlens/shared';
import { countryByIso3 } from '@worldlens/shared/geo-data';
import { fnv1a64 } from '../lib/cache';
import {
  clusterConfidence,
  representative,
  struckPlaces,
  type ArticleFeatures,
  type Cluster,
} from './cluster';
import { storyLocation } from './locate';

export interface BuiltEvent {
  event: WorldEvent;
  articles: Article[];
  sources: NewsSource[];
  /**
   * Where clustering placed the story, when it is shown somewhere more precise (storyLocation):
   * story continuity compares the run's stories by this place, as clustering did. A stored
   * story carries the place it is shown at, the only one the database keeps (continuity.ts).
   */
  clusterLocation?: WorldEvent['location'];
}

/**
 * An earthquake story's places without those named only as where the quake was felt: a place a
 * report names in "…shakes southern Mexico, triggers alarm in Mexico City" (its `struck`, from
 * feltPlaces in quake.ts), and one more of the reports giving its magnitude name that way than
 * otherwise. The M6.8 off Chiapas (30 Nov 2026) had 35 copies of "…shakes southern Mexico,
 * triggers alarm in Mexico City" and one of "…shakes Mexico city, tremors felt across southern
 * states". A report that names no other place keeps it: "Tsunami warning for Kamchatka after
 * magnitude 7.0 quake" is of a quake off Kamchatka. An article without the magnitude is read
 * the same way (struckPlaces): six of "Earthquake shakes southern Mexico, triggers alarm in
 * Mexico City" do not outvote three reports naming Chiapas.
 */
function struckAt(reports: readonly ArticleFeatures[]) {
  // Per place: reports naming it only where the quake was felt, less those naming it otherwise.
  const balance = new Map<string, number>();
  for (const m of reports) {
    const struck = new Set(m.struck.map((x) => x.key));
    for (const key of new Set(m.candidates.map((x) => x.key)))
      balance.set(key, (balance.get(key) ?? 0) + (struck.has(key) ? -1 : 1));
  }
  return (m: ArticleFeatures) => struckPlaces(m).filter((x) => (balance.get(x.key) ?? 0) <= 0);
}

/**
 * Where to show a cluster's story (locate.ts). Inside an earthquake's country, the place is the
 * one the reports that give its magnitude say it struck: other articles tell where it was felt
 * ("Earthquake rocks Mexico City" of a quake off Chiapas), and so do some reports (struckAt).
 * A story placed only where it was felt is shown where clustering placed it.
 */
function shownAt(c: Cluster): WorldEvent['location'] | null {
  const reports = c.members.filter((m) => m.magnitude !== null);
  if (reports.length === 0) return storyLocation(c.members.map((m) => m.candidates));
  const struck = struckAt(reports);
  return storyLocation(c.members.map(struck), reports.map(struck));
}

/** 1–5 from how many outlets reported a story: 1 → 2, 3 → 3, 7 → 4, 15 or more → 5. */
export function importanceFor(sourceCount: number): WorldEvent['importance'] {
  return Math.min(5, 1 + Math.floor(Math.log2(1 + sourceCount))) as WorldEvent['importance'];
}

export function buildEventFromCluster(c: Cluster, nowMs: number): BuiltEvent | null {
  if (!c.location) return null; // unlocated stories are not placed on the globe
  const location = shownAt(c) ?? c.location;
  const rep = representative(c);
  const earliest = c.members.reduce((a, b) =>
    a.article.publishedAtMs <= b.article.publishedAtMs ? a : b,
  );
  const id = `news-${fnv1a64(earliest.article.url).slice(0, 14)}`;
  const sources = new Map<string, NewsSource>();
  const articles: Article[] = c.members.map((m) => {
    sources.set(m.article.source.id, m.article.source);
    return {
      id: m.article.id,
      sourceId: m.article.source.id,
      headline: m.article.headline,
      url: m.article.url,
      publishedAt: toIso(m.article.publishedAtMs),
      language: m.article.language,
      sourceCountry: m.article.sourceCountry,
      origin: m.article.origin,
      ...(m.article.snippet ? { snippet: m.article.snippet } : {}),
      ...(m.article.imageUrl ? { imageUrl: m.article.imageUrl } : {}),
      isDemo: false,
    };
  });
  const participants: Participant[] = [];
  const seen = new Set<string>();
  for (const m of c.members) {
    for (const iso of m.entities.countries) {
      const name = countryByIso3(iso)?.name;
      if (name && !seen.has(name)) {
        seen.add(name);
        participants.push({ name, type: 'country', role: 'mentioned' });
      }
    }
    for (const org of m.entities.organizations) {
      if (!seen.has(org)) {
        seen.add(org);
        participants.push({ name: org, type: 'organization', role: 'mentioned' });
      }
    }
  }
  const confidence = Math.min(clusterConfidence(c), location.confidence + 0.2);
  const repSource = rep.article.source;
  const event: WorldEvent = {
    id,
    kind: 'news',
    isDemo: false,
    title: rep.article.headline,
    category: c.category,
    // Keep a direct policy angle from a secondary headline or a feed excerpt
    // available to search and the card even if the cluster has no summary.
    tags: articles.some((a) => isPoliticallyRelevant({ title: a.headline, summary: a.snippet }))
      ? ['politics']
      : [],
    time: {
      start: toIso(c.firstMs),
      ...(c.lastMs - c.firstMs > 3_600_000 ? { end: toIso(c.lastMs) } : {}),
      precision: 'hour',
      approximate: false,
    },
    location,
    extraLocations: [],
    participants: participants.slice(0, 12),
    ...(rep.article.imageUrl
      ? {
          image: {
            url: rep.article.imageUrl,
            sourcePageUrl: rep.article.url,
            credit: repSource.name,
            license: 'Publisher image — linked, not stored',
            source: repSource.domain,
            cachingPermitted: false,
          },
        }
      : {}),
    references: [],
    importance: importanceFor(sources.size),
    confidence: Math.round(confidence * 100) / 100,
    articleCount: articles.length,
    sourceCount: sources.size,
    hasTakeAction: false,
    provenance: {
      provider: 'gdelt',
      note: 'Discovered via the GDELT DOC 2.0 API; headline-level metadata only. Clustered automatically.',
      retrievedAt: toIso(nowMs),
    },
    updatedAt: toIso(c.lastMs),
  };
  const moved =
    location.lat !== c.location.lat ||
    location.lon !== c.location.lon ||
    location.precision !== c.location.precision;
  return {
    event,
    articles,
    sources: [...sources.values()],
    ...(moved ? { clusterLocation: c.location } : {}),
  };
}
