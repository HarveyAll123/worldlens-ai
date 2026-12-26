/** One reading of the language used to cover a story. It never updates a publisher profile. */
export const NEWS_POSITIONS = ['LEFT', 'CENTER-LEFT', 'CENTER', 'CENTER-RIGHT', 'RIGHT'] as const;
export const NEWS_BATCH_SIZE = 8;

export interface NewsReading {
  method: 'ai' | 'local';
  model?: string;
  position: (typeof NEWS_POSITIONS)[number];
  confidence: 'low' | 'medium';
  reason: string;
  quote: string;
  basis: 'headline' | 'snippet' | 'archive' | 'citation' | 'title';
  articleId?: string;
  /** How much text was available to the model. */
  textCount: number;
  /** Distinct sources sampled. A headline and its excerpt are one source. */
  sourceCount: number;
  fallback?: 'disabled' | 'budget' | 'busy' | 'network' | 'unavailable' | 'unverified';
}

export type NewsPassage = Pick<NewsReading, 'basis' | 'articleId'> & { text: string };

/** A deliberately narrow offline rule. No direction from merely mentioning a party or issue. */
export function localReading(
  passages: readonly NewsPassage[],
  fallback: NonNullable<NewsReading['fallback']>,
): NewsReading {
  const editorial = passages.find(
    (p) =>
      /^(?:opinion|editorial|commentary)\s*[:—-]/i.test(p.text) &&
      !/["“”?]|\b(?:not|never|against|opposes?|rejects?)\b/i.test(p.text),
  );
  const text = editorial?.text ?? '';
  const left =
    /\b(?:we must|we should|time to|the case for)\s+(?:raise the minimum wage|expand public health(?:care| care)|tax the rich|strengthen unions)\b/i.exec(
      text,
    );
  const right =
    /\b(?:we must|we should|time to|the case for)\s+(?:cut (?:income |corporate )?taxes|shrink government|privatize public services|deregulate business)\b/i.exec(
      text,
    );
  const match = left && !right ? left : right && !left ? right : null;
  const p = match ? editorial! : passages[0]!;
  return {
    method: 'local',
    fallback,
    confidence: 'low',
    basis: p.basis,
    articleId: p.articleId,
    sourceCount: new Set(passages.map((p) => p.articleId)).size,
    textCount: passages.length,
    quote: match?.[0] ?? p.text.slice(0, 100),
    position: match ? (left ? 'CENTER-LEFT' : 'CENTER-RIGHT') : 'CENTER',
    reason: match
      ? 'The text labels itself as opinion and calls for this policy. The local estimate uses that phrase alone.'
      : 'The local check found no explicit advocacy phrase it recognizes. The midpoint means the direction is unclear.',
  };
}
