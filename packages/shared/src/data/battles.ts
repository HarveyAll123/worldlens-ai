/**
 * Battles, sieges, naval battles and offensives since 1800 from Wikidata (CC0), built by
 * `pnpm data:battles` (scripts/build-battles.ts). The underlying records come from Wikidata.
 * BATTLE_POSITIONS and battleConflict apply reviewed corrections at read time. The events
 * retain `provenance.provider = 'wikidata'` and the Wikidata item as a
 * reference. Battles also curated in historical-events.ts are excluded at build time.
 * DATE_OVERRIDES records corrections from the linked article or an additional cited
 * source. The provenance note gives the reason for each correction.
 *
 * Importance (level-of-detail) is derived from how many Wikipedia language editions describe
 * the battle: ≥40 → 4, ≥15 → 3, ≥5 → 2, else 1. Curated events keep the 5 tier for themselves.
 */
import type { Citation, Participant, WorldEvent } from '../schemas';
import type { Granularity } from '../temporal';
import battlesJson from './battles.json';
import { BATTLE_POSITIONS, battleConflict } from './battle-positions';

type Row = [
  qid: string,
  label: string,
  description: string | null,
  type: 'battle' | 'siege' | 'naval' | 'offensive',
  start: string,
  end: string | null,
  precision: 'd' | 'm' | 'y',
  lat: number,
  lon: number,
  importance: 1 | 2 | 3 | 4,
  enwiki: string | null,
  partOf: string | null,
  war: string | null,
  conflictId: string | null,
  place: string | null,
  participants: Array<[string, 'person' | 'state' | 'other']>,
  /**
   * Only where the two ends are known to different precisions ("23 Jan 1942 – Feb 1942"):
   * start and end are then the part of the battle that is certain, and this says what is known.
   */
  dateLabel?: string,
];

const data = battlesJson as unknown as {
  generated: string;
  rows: Row[];
  /** Corrections and any sources beyond the linked article, by item. */
  dateOverrides?: Record<string, string>;
  dateSources?: Record<string, Citation>;
  dateReviews?: Record<string, { reason: string; url: string; confirmed?: string | string[] }>;
};

/** Independently dated actions inside a broader event of uncertain duration. */
export const BATTLE_DATE_REVIEWS = data.dateReviews ?? {};

/** Date the Wikidata snapshot was taken. */
export const BATTLES_GENERATED = data.generated;

const PRECISION: Record<Row[6], Granularity> = { d: 'day', m: 'month', y: 'year' };
const TYPE_TAG: Record<Row[3], string> = {
  battle: 'battle',
  siege: 'siege',
  naval: 'naval-battle',
  offensive: 'offensive',
};

/**
 * A Wikidata description without the year it starts with when that year is not one of the
 * record's own: "1816 Austrian-French engagement" for a battle of 6 September 1813 becomes
 * "Austrian-French engagement". Most descriptions start with the battle's year, and a typo or
 * vandalism there ("2026 battle" for Bomboná, 1822) would contradict the date the card gives
 * above it. A year within the record's years stays, and so do ranges and decades ("1992 - 1995
 * siege", "1847–1848 siege", "2010s offensive"), which are not a single year and a word.
 */
export function withoutStrayYear(description: string, start: string, end: string | null): string {
  const m = /^(\d{4}) (?=\p{L})/u.exec(description);
  if (!m) return description;
  const year = Number(m[1]);
  const within = year >= Number(start.slice(0, 4)) && year <= Number((end ?? start).slice(0, 4));
  return within ? description : description.slice(m[0].length);
}

function summaryOf(r: Row): string | undefined {
  const [, , stated, , start, end, , , , , , partOf, war] = r;
  const description = stated && withoutStrayYear(stated, start, end);
  const parts: string[] = [];
  if (description) parts.push(`${description.charAt(0).toUpperCase()}${description.slice(1)}.`);
  const lower = (description ?? '').toLowerCase();
  if (partOf && !lower.includes(partOf.toLowerCase())) {
    const context = war && !lower.includes(war.toLowerCase()) ? ` (${war})` : '';
    parts.push(`Part of: ${partOf}${context}.`);
  }
  return parts.length ? parts.join(' ').slice(0, 1200) : undefined;
}

function build(r: Row): WorldEvent {
  const [
    qid,
    label,
    ,
    type,
    start,
    end,
    precision,
    lat,
    lon,
    importance,
    article,
    ,
    war,
    originalConflict,
    place,
    participants,
    dateLabel,
  ] = r;
  // The old link for Goumakoura leads to the 7–8 February attack at Tinzaouaten.
  const enwiki = qid === 'Q15231233' ? 'Battle of Goumakoura' : article;
  const description = summaryOf(r);
  const dateSource = data.dateSources?.[qid];
  const review = BATTLE_DATE_REVIEWS[qid];
  // Explain the best supported date in the card, including conflicting days.
  // The calendar retains the source precision. No possible date triggers a pin.
  const uncertain = review && !review.confirmed && qid !== 'Q2005006';
  const summary = uncertain
    ? [description, review.reason].filter(Boolean).join(' ').slice(0, 1200)
    : description;
  const position = BATTLE_POSITIONS[qid];
  const conflictId = battleConflict(qid, originalConflict);
  const edited = position || conflictId !== originalConflict;
  return {
    id: `wd-${qid}`,
    kind: 'historical',
    isDemo: false,
    title:
      qid === 'Q19799151'
        ? 'First Battle of Baiji'
        : qid === 'Q17621839'
          ? 'Second Battle of Baiji'
          : label.slice(0, 300),
    ...(summary ? { summary } : {}),
    category: 'conflict',
    tags: ['battle-layer', TYPE_TAG[type], ...(war ? [war.slice(0, 60)] : [])],
    time: {
      start,
      ...(end ? { end } : {}),
      precision: PRECISION[precision],
      approximate: false,
      ...(dateLabel ? { label: dateLabel } : {}),
    },
    location: {
      name: (position?.name ?? place ?? label).slice(0, 200),
      lat: position?.lat ?? lat,
      lon: position?.lon ?? lon,
      precision: position?.region ? 'region' : position ? 'approximate' : 'city',
      confidence: position?.region ? 0.5 : 0.85,
    },
    extraLocations: [],
    participants: participants.map(([name, kind]): Participant => ({
      name: name.slice(0, 200),
      type: kind === 'other' ? 'other' : kind,
    })),
    ...(enwiki ? { wikipediaTitle: enwiki.replace(/ /g, '_') } : {}),
    references: [
      {
        title: `${label} — Wikidata`.slice(0, 300),
        url: `https://www.wikidata.org/wiki/${qid}`,
        publisher: 'Wikidata',
        kind: 'dataset',
        license: 'CC0 1.0',
      },
      ...(enwiki
        ? [
            {
              title: `${enwiki} — Wikipedia`.slice(0, 300),
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(enwiki.replace(/ /g, '_'))}`,
              publisher: 'Wikipedia',
              kind: 'encyclopedia' as const,
              license: 'CC BY-SA 4.0',
            },
          ]
        : []),
      ...(dateSource ? [dateSource] : []),
      ...(position?.source ? [position.source] : []),
      ...(review && !dateSource
        ? [
            {
              title: 'Date evidence for ' + label.slice(0, 260),
              url: review.url,
              publisher: new URL(review.url).hostname,
              kind: 'other' as const,
            },
          ]
        : []),
    ],
    importance,
    confidence: 0.85,
    ...(conflictId ? { conflictId } : {}),
    articleCount: 0,
    sourceCount: 0,
    hasTakeAction: false,
    provenance: {
      provider: 'wikidata',
      note: `Wikidata item ${qid} (CC0), snapshot ${data.generated}. ${
        data.dateOverrides?.[qid]
          ? `Dates set by WorldLens from ${dateSource?.publisher ?? 'Wikipedia'}: ${data.dateOverrides[qid]}`
          : (review?.reason ?? (edited ? '' : 'Not curated by WorldLens.'))
      }${position ? ' WorldLens placed this marker using ' + (position.source?.publisher ?? 'the linked article') + '.' : ''}${conflictId !== originalConflict ? ' Conflict association reviewed against the campaign dates and location.' : ''}`.trim(),
      retrievedAt: data.generated,
    },
  };
}

export const BATTLE_EVENTS: WorldEvent[] = data.rows.map(build);

/** True for records of the Wikidata battle layer (toggled separately from curated history). */
export function isBattleLayerEvent(e: { tags?: string[] }): boolean {
  return e.tags?.includes('battle-layer') ?? false;
}
