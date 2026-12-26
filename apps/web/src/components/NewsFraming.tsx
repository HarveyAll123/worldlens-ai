import {
  NEWS_POSITIONS,
  isPoliticallyRelevant,
  localReading,
  type Article,
  type NewsReading,
  type NewsSource,
  type PoliticalRatingValue,
  type PublisherSpectrum,
  type WorldEvent,
} from '@worldlens/shared';
import { useNewsFraming, useVisibleNewsFraming } from '../hooks/useNewsFraming';
import { safeExternalUrl } from '../lib/format';
import { ExternalLink, Spinner } from './ui';

export const RATING_TEXT: Record<PoliticalRatingValue, string> = {
  LEFT: 'Left',
  'CENTER-LEFT': 'Center-left',
  CENTER: 'Center',
  'CENTER-RIGHT': 'Center-right',
  RIGHT: 'Right',
  MIXED: 'Mixed',
  UNRATED: 'Unrated',
};

type NewsItem = Pick<WorldEvent, 'id' | 'isDemo'> &
  Parameters<typeof isPoliticallyRelevant>[0] & {
    sourceCount?: number;
    publisherSpectrum?: PublisherSpectrum;
  };

export function needsReading(counts: PublisherSpectrum = {}, total = 0) {
  const directional = NEWS_POSITIONS.reduce((sum, key) => sum + (counts[key] ?? 0), 0);
  return (
    !directional ||
    directional < total ||
    !!counts.UNRATED ||
    !!counts.MIXED ||
    NEWS_POSITIONS.filter((key) => counts[key]).length > 1
  );
}

const basisLabel: Record<NewsReading['basis'], string> = {
  headline: 'Headline',
  snippet: 'Article excerpt',
  archive: 'Wikipedia event summary',
  citation: 'Headline cited by Wikipedia',
  title: 'Story title',
};
const fallbackLabel: Record<NonNullable<NewsReading['fallback']>, string> = {
  disabled: 'AI is not configured.',
  busy: 'AI request limit reached.',
  budget: 'The daily AI budget has been reached.',
  network: 'The story could not be checked on the server. Only the displayed title was available.',
  unavailable: 'The AI provider is unavailable.',
  unverified: 'The AI response could not be verified.',
};

function displayedReading(query: ReturnType<typeof useNewsFraming>, title: string) {
  return (
    query.data ??
    (query.isError ? localReading([{ basis: 'title', text: title }], 'network') : undefined)
  );
}

function PositionMark({ positions }: { positions: readonly string[] }) {
  return (
    <span aria-hidden className="inline-flex h-2 shrink-0 items-center gap-[2px]">
      {NEWS_POSITIONS.map((p) => (
        <span
          key={p}
          className={`w-1.5 rounded-full ${positions.includes(p) ? 'h-1.5 bg-white/85' : 'h-[3px] bg-white/20'}`}
        />
      ))}
    </span>
  );
}

/** Gate all list, cluster and search rows before subscribing to the framing queue. */
export function NewsSpectrumRow({ item }: { item: NewsItem }) {
  return isPoliticallyRelevant(item) ? <SpectrumLabel item={item} /> : null;
}

/** One small, non-interactive line so the whole event remains a single button or search option. */
function SpectrumLabel({ item }: { item: NewsItem }) {
  const counts = item.publisherSpectrum ?? {};
  const estimate = !item.isDemo && needsReading(counts, item.sourceCount);
  const { ref, query } = useVisibleNewsFraming(item.id, item.title, estimate);
  const reading = estimate ? displayedReading(query, item.title) : undefined;
  const rated = NEWS_POSITIONS.filter((p) => counts[p]);
  const positions = reading ? [reading.position] : rated;
  const summary =
    positions.length > 1
      ? RATING_TEXT[positions[0]!] + ' to ' + RATING_TEXT[positions.at(-1)!]
      : positions.length
        ? RATING_TEXT[positions[0]!]
        : 'Mixed';
  const known = rated.length
    ? 'Rated publishers · ' + rated.map((p) => RATING_TEXT[p]).join(', ')
    : '';
  const label = reading
    ? (reading.method === 'ai' ? 'AI framing' : 'Local framing') +
      ' · ' +
      summary +
      ' · ' +
      reading.confidence +
      ' confidence'
    : estimate && !positions.length
      ? 'Reading political framing…'
      : (item.isDemo ? 'Demo publishers' : 'Publishers') + ' · ' + summary;
  return (
    <span
      ref={ref}
      data-testid="news-spectrum-row"
      className="mt-1 flex min-w-0 items-center gap-2 text-[10.5px] text-white/65"
      title={
        reading
          ? [basisLabel[reading.basis] + ' “' + reading.quote + '” — ' + reading.reason, known]
              .filter(Boolean)
              .join('\n')
          : label
      }
    >
      <PositionMark positions={positions} />
      <span className="truncate">{label}</span>
    </span>
  );
}

function extent(reading: NewsReading) {
  if (reading.sourceCount > 1) return reading.sourceCount + ' sources sampled.';
  if (reading.textCount > 1) return 'Only one source supplied the headline and excerpt.';
  if (reading.basis === 'archive') return 'Only the Wikipedia summary was available.';
  if (reading.basis === 'title') return 'Only the story title was available.';
  return 'Only one headline was available.';
}

export function FramingEstimate({
  event,
  articles,
  publishers,
}: {
  event: Pick<WorldEvent, 'id' | 'title'>;
  articles: Article[];
  publishers: NewsSource[];
}) {
  const query = useNewsFraming(event.id, event.title, true);
  const reading = displayedReading(query, event.title);
  if (!reading)
    return (
      <div className="mb-3">
        <Spinner label="Reading political framing…" />
      </div>
    );
  const article = articles.find((a) => a.id === reading.articleId);
  const site = publishers.find((p) => p.id === article?.sourceId)?.name;
  const href = safeExternalUrl(article?.url);
  const source = [basisLabel[reading.basis], site].filter(Boolean).join(' · ');
  return (
    <div className="mb-3 border-b border-white/[0.08] pb-3" data-testid="framing-estimate">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="text-[12px] text-white/85">
          {reading.method === 'ai' ? 'AI framing' : 'Local framing'} ·{' '}
          <strong className="font-medium text-white">{RATING_TEXT[reading.position]}</strong>
        </span>
        <span className="text-[11px] text-white/60">
          {reading.confidence === 'low' ? 'Low' : 'Medium'} confidence
        </span>
      </div>
      <div
        aria-hidden
        className="mt-2 grid grid-cols-5 gap-1 text-center text-[10px] leading-tight"
      >
        {NEWS_POSITIONS.map((p) => (
          <span key={p} className={reading.position === p ? 'text-white/95' : 'text-white/50'}>
            <span
              className={`mb-1 block h-1 rounded-full ${reading.position === p ? 'bg-white/90' : 'bg-white/15'}`}
            />
            {RATING_TEXT[p]}
          </span>
        ))}
      </div>
      <p className="mt-2.5 text-[12px] leading-snug text-white/80">{reading.reason}</p>
      <blockquote className="my-2 border-l-2 border-white/20 pl-2 text-[11.5px] leading-snug text-white/70 [overflow-wrap:anywhere]">
        <span dir="auto">“{reading.quote}”</span>
        <footer className="mt-1 text-[10.5px] text-white/50">
          {href ? <ExternalLink href={href}>{source}</ExternalLink> : source}
        </footer>
      </blockquote>
      <p className="text-[10.5px] leading-snug text-white/55">
        {reading.method === 'ai' ? (
          <>
            {reading.model} · {extent(reading)}{' '}
          </>
        ) : (
          <>
            {reading.fallback && fallbackLabel[reading.fallback]} Rule-based estimate.{' '}
            {reading.fallback !== 'disabled' && (
              <button
                type="button"
                disabled={query.isFetching}
                className="underline"
                onClick={() => void query.refetch()}
              >
                {query.isFetching ? 'Retrying…' : 'Retry AI'}
              </button>
            )}{' '}
          </>
        )}
        This estimates the wording of this story. Publisher ratings are separate.
        {reading.position === 'CENTER' &&
          reading.method === 'ai' &&
          ' Center can also mean the wording gives no clear direction.'}
      </p>
    </div>
  );
}
