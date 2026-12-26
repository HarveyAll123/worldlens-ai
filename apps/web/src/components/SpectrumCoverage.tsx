import { useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { parseIso, type Article, type NewsSource } from '@worldlens/shared';
import { api } from '../lib/api';
import { safeExternalUrl } from '../lib/format';
import { ExternalLink, Spinner } from './ui';

function Headline({ article }: { article: Article }) {
  const href = article.isDemo ? null : safeExternalUrl(article.url);
  const excerpt = article.snippet?.trim();
  return (
    <li className="text-[12.5px] leading-snug text-white/95">
      {href ? (
        <ExternalLink href={href} className="underline decoration-white/30">
          <bdi>{article.headline}</bdi> <span aria-hidden>↗</span>
        </ExternalLink>
      ) : (
        <bdi>{article.headline}</bdi>
      )}
      {excerpt && excerpt !== article.headline && (
        <p dir="auto" className="mt-1 text-[11.5px] text-white/65">
          {excerpt}
        </p>
      )}
    </li>
  );
}

// The general source list is capped. Look up older reports only for a publisher
// the reader is looking at, starting after its articles in the preview.
function OlderHeadlines({
  eventId,
  publisher,
  preview,
  autoLoad,
}: {
  eventId: string;
  publisher: NewsSource;
  preview: Article[];
  autoLoad: boolean;
}) {
  const query = useInfiniteQuery({
    queryKey: ['publisher-articles', eventId, publisher.id, preview.length, preview.at(-1)?.id],
    initialPageParam: preview.length,
    queryFn: ({ pageParam, signal }) =>
      api.publisherArticles(eventId, publisher.id, pageParam, signal),
    getNextPageParam: (page, _, offset) =>
      page.hasMore && page.articles.length ? offset + page.articles.length : undefined,
    enabled: autoLoad,
    retry: false,
    staleTime: 60_000,
  });
  const seen = new Set(preview.map((a) => a.id));
  const older = (query.data?.pages ?? [])
    .flatMap((page) => page.articles)
    .filter((a) => {
      if (a.sourceId !== publisher.id || seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  return (
    <>
      {older.length > 0 && (
        <ul className="mt-2 space-y-2">
          {older.map((article) => (
            <Headline key={article.id} article={article} />
          ))}
        </ul>
      )}
      {query.isFetching ? (
        <Spinner label="Loading articles…" />
      ) : query.isError || !query.data || query.hasNextPage ? (
        <button
          type="button"
          className="py-1 text-left text-[11.5px] text-white/80 underline underline-offset-2"
          onClick={() => void query.fetchNextPage()}
        >
          {query.isError
            ? 'Retry loading articles'
            : query.data
              ? 'Show more articles'
              : preview.length
                ? 'Check for older articles'
                : 'Show articles'}
        </button>
      ) : (
        !older.length && (
          <p className="text-[11.5px] text-white/55">
            {preview.length ? 'No older articles.' : 'No article is available for this publisher.'}
          </p>
        )
      )}
    </>
  );
}

export function SpectrumCoverage({
  eventId,
  title,
  publishers,
  articles,
  truncated,
}: {
  eventId: string;
  title: string;
  publishers: NewsSource[];
  articles: Article[];
  truncated: boolean;
}) {
  // A count can be at the bottom of the card. Keep the first result in view
  // without scrolling to the bottom of a large set of matches.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.scrollIntoView?.({ block: 'nearest' });
  }, [title]);
  const reports = new Map<string, Article[]>();
  for (const a of articles) {
    const group = reports.get(a.sourceId);
    if (group) group.push(a);
    else reports.set(a.sourceId, [a]);
  }
  return (
    <div
      role="region"
      aria-label={title}
      data-testid="spectrum-coverage"
      className="mt-2 rounded-xl border border-white/10 bg-white/[0.045] px-3 py-2 [overflow-wrap:anywhere]"
    >
      <h4 ref={heading} className="scroll-mb-28 text-[11px] text-white/60">
        {title}
      </h4>
      <ul className="divide-y divide-white/10">
        {publishers.map((publisher, index) => {
          const items = reports.get(publisher.id) ?? [];
          items.sort((a, b) => parseIso(b.publishedAt) - parseIso(a.publishedAt));
          return (
            <li key={publisher.id} className="py-2 last:pb-1">
              <p className="mb-1 text-[12px] font-medium text-white">
                {publisher.name}
                {!truncated && items.length > 1 && (
                  <span className="font-normal text-white/55"> · {items.length} articles</span>
                )}
              </p>
              {items.length > 0 && (
                <ul className="space-y-2">
                  {items.map((article) => (
                    <Headline key={article.id} article={article} />
                  ))}
                </ul>
              )}
              {truncated ? (
                <OlderHeadlines
                  eventId={eventId}
                  publisher={publisher}
                  preview={items}
                  autoLoad={!items.length && index < 3}
                />
              ) : (
                !items.length && (
                  <p className="text-[11.5px] text-white/55">
                    No article is available for this publisher.
                  </p>
                )
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
