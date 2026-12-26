import { useId, useState } from 'react';
import {
  countRatings,
  isPoliticallyRelevant,
  NEWS_POSITIONS as POSITIONS,
  type Article,
  type NewsSource,
  type PoliticalRatingValue,
  type WorldEvent,
} from '@worldlens/shared';
import { Section, Spinner } from './ui';
import { SpectrumCoverage } from './SpectrumCoverage';
import { FramingEstimate, needsReading, RATING_TEXT } from './NewsFraming';

function Distribution({
  eventId,
  publishers,
  articles,
  truncated,
}: {
  eventId: string;
  publishers: NewsSource[];
  articles: Article[];
  truncated: boolean;
}) {
  const [selected, setSelected] = useState<PoliticalRatingValue | null>(null);
  const panelId = useId();
  const counts = countRatings(publishers);
  const count = (value: PoliticalRatingValue) => counts[value] ?? 0;
  const max = Math.max(...POSITIONS.map(count));
  const rated = publishers.length - count('UNRATED');
  const label = (value: PoliticalRatingValue) =>
    RATING_TEXT[value] + ' · ' + count(value) + ' publisher' + (count(value) === 1 ? '' : 's');
  const disclosure = (value: PoliticalRatingValue) => ({
    'aria-label': label(value),
    'aria-expanded': selected === value && count(value) > 0,
    'aria-controls': panelId,
    disabled: !count(value),
    onClick: () => setSelected(selected === value ? null : value),
  });
  const controls =
    'rounded-md enabled:cursor-pointer enabled:hover:bg-white/10 enabled:hover:text-white aria-expanded:bg-white/15 aria-expanded:text-white aria-expanded:ring-1 aria-expanded:ring-white/45 disabled:opacity-55';
  return (
    <>
      <p className="tabular text-[12px] text-white/85">
        {rated} of {publishers.length} publisher{publishers.length === 1 ? '' : 's'} rated
        {publishers.some((s) => s.rating.illustrative) && ' · Illustrative (demo)'}
      </p>
      <p className="mt-1 text-[11.5px] text-white/65">
        Select a count to see publishers and articles.
      </p>
      <div role="group" aria-label="Publishers by political orientation" className="tabular mt-2">
        {max > 0 && (
          <div className="grid grid-cols-5 gap-1 text-center">
            {POSITIONS.map((value) => (
              <button
                type="button"
                key={value}
                {...disclosure(value)}
                className={controls + ' flex min-w-0 flex-col py-1 text-[12px] text-white/90'}
              >
                <span className="w-full">{count(value)}</span>
                <span
                  aria-hidden
                  className="mb-1 mt-0.5 flex h-7 w-full items-end rounded bg-white/[0.06]"
                >
                  {count(value) > 0 && (
                    <span
                      className="block min-h-0.5 w-full rounded bg-white/75"
                      style={{ height: String((count(value) / max) * 100) + '%' }}
                    />
                  )}
                </span>
                <span className="w-full text-[10px] leading-tight tracking-[-0.01em]">
                  {RATING_TEXT[value]}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-white/75">
          {(['MIXED', 'UNRATED'] as const).map((value) => (
            <button
              key={value}
              type="button"
              {...disclosure(value)}
              className={controls + ' min-h-8 border border-white/10 px-2.5'}
            >
              {RATING_TEXT[value]} {count(value)}
            </button>
          ))}
        </div>
      </div>
      <div id={panelId}>
        {selected && count(selected) > 0 && (
          <SpectrumCoverage
            eventId={eventId}
            title={label(selected)}
            publishers={publishers.filter((p) => p.rating.value === selected)}
            articles={articles}
            truncated={truncated}
          />
        )}
      </div>
      {rated ? (
        <p className="mt-1 text-[11px] leading-snug text-white/55">
          Each publisher counts once. Ratings describe outlets and may have changed since
          publication. See Perspectives for sources and dates.
        </p>
      ) : (
        <p className="mt-1 text-[11.5px] leading-snug text-white/60" data-testid="coverage-unrated">
          No documented left–right rating is available for{' '}
          {publishers.length === 1 ? 'this publisher' : 'these publishers'}.
        </p>
      )}
    </>
  );
}

export function PoliticalSpectrum({
  event,
  publishers,
  articles = [],
  loading,
  onRetry,
}: {
  event: WorldEvent;
  articles?: Article[];
  publishers: NewsSource[];
  loading?: boolean;
  onRetry?: () => void;
}) {
  if (!isPoliticallyRelevant(event)) return null;
  const references = [...new Set(event.references.map((ref) => ref.publisher))];
  return (
    <Section id="sec-spectrum" title="Political spectrum" testId="political-spectrum">
      {event.kind === 'news' &&
        !event.isDemo &&
        !loading &&
        needsReading(countRatings(publishers), event.sourceCount) && (
          <FramingEstimate event={event} articles={articles} publishers={publishers} />
        )}
      {loading ? (
        <Spinner label="Loading publishers" />
      ) : onRetry ? (
        <p role="alert" className="text-[12px] text-white/70">
          Publisher ratings could not be loaded.{' '}
          <button type="button" className="text-white/90 underline" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : publishers.length ? (
        <>
          <Distribution
            key={event.id}
            eventId={event.id}
            publishers={publishers}
            articles={articles}
            truncated={event.articleCount > articles.length}
          />
          {event.sourceCount > publishers.length && (
            <p className="mt-1 text-[11px] text-white/55">
              Partial coverage · {publishers.length} of {event.sourceCount} publishers available
            </p>
          )}
        </>
      ) : (
        <p className="text-[12px] leading-snug text-white/65">
          {event.sourceCount
            ? 'Publisher details are unavailable for this event.'
            : event.kind === 'historical'
              ? 'This historical record has no linked news coverage to rate.'
              : 'No news publishers are linked to this event.'}
          {references.length > 0 && (
            <span className="mt-1 block text-[11px] text-white/50">
              References · {references.join(', ')}
            </span>
          )}
        </p>
      )}
    </Section>
  );
}
