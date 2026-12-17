import type { WorldEvent } from '@worldlens/shared';

/**
 * Where "Learn more" on a history card leads: the record's Wikipedia article, else its first
 * reference, named after its publisher. A battle from Wikidata lists its Wikidata item first and
 * the article second, and some 600 battles have no English article; null without a reference.
 */
export function learnMoreLink(
  e: Pick<WorldEvent, 'references'>,
): { href: string; label: string } | null {
  const article = e.references.find((r) => r.publisher === 'Wikipedia');
  if (article) return { href: article.url, label: 'Read on Wikipedia' };
  const first = e.references[0];
  return first ? { href: first.url, label: `View on ${first.publisher}` } : null;
}

/**
 * The line under it, on where the record comes from: the curated dataset, or what its provider's
 * note says (a battle's Wikidata item and snapshot, and why WorldLens set its dates from
 * Wikipedia where it did). Null when a record says nothing about it.
 */
export function sourceLine(e: Pick<WorldEvent, 'provenance'>): string | null {
  if (e.provenance.provider === 'curated')
    return 'Dates and summaries are from the WorldLens curated dataset; Wikipedia is linked for further reading.';
  return e.provenance.note ?? null;
}
