import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  battleSiteWindows,
  battleContexts,
  coveragePublishers,
  isPoliticallyRelevant,
  parseIso,
  relationLabel,
  resolutionFor,
  toIso,
  type ActionOption,
  type Framing,
  type NewsSource,
  type WorldEvent,
} from '@worldlens/shared';
import { api, type PublisherPlace, type SourcesResponse } from '../lib/api';
import { eventPrompts } from '../lib/askPrompts';
import { flyToCountry } from '../lib/countries';
import {
  datedCountries,
  participantCountry,
  type ParticipantTarget,
} from '../lib/participantCountries';
import {
  LIVE_WINDOW_MS,
  relativeTime,
  safeExternalUrl,
  temporalWithPrecision,
} from '../lib/format';
import { learnMoreLink, sourceLine } from '../lib/learnMore';
import { scrollToSection } from '../lib/sectionScroll';
import {
  useEventDetail,
  useOhmIndex,
  useRelated,
  useSources,
  useWikipedia,
} from '../hooks/useData';
import { useAppStore } from '../state/store';
import { PoliticalSpectrum } from './PoliticalSpectrum';
import { NewsSpectrumRow, RATING_TEXT } from './NewsFraming';
import { Badge, ExternalLink, Icon, Notice, Section, Spinner } from './ui';

// The question waits in the store with its event (shown above the question in the chat, and
// told to the model): the chat sends it once shown — at once when docked beside the card,
// otherwise after it takes over the shared card or the phone sheet.
function askAi(text: string, e: WorldEvent) {
  const s = useAppStore.getState();
  s.setPendingQuestion({ text, about: { eventId: e.id, title: e.title } });
  if (window.matchMedia('(max-width: 767px)').matches) s.setSheet('assistant', true);
  else s.setAssistantOpen(true);
}

function ImageBlock({ image, alt }: { image: NonNullable<WorldEvent['image']>; alt: string }) {
  const url = safeExternalUrl(image.url);
  if (!url) return null;
  const page = safeExternalUrl(image.sourcePageUrl);
  return (
    <figure className="m-0">
      <img
        src={url}
        alt={image.alt ?? alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-44 w-full object-cover"
        onError={(e) => ((e.target as HTMLElement).style.display = 'none')}
      />
      <figcaption className="px-4 pt-1 text-[10.5px] text-white/35">
        {image.credit} · {image.license}
        {page && (
          <>
            {' · '}
            <ExternalLink href={page}>source</ExternalLink>
          </>
        )}
      </figcaption>
    </figure>
  );
}

function Header({ e }: { e: WorldEvent }) {
  const t = temporalWithPrecision(e.time);
  const frontDay = useAppStore((s) => s.layers.frontlines || s.layers.territories);
  const sites = frontDay ? battleSiteWindows(e.id) : undefined;
  const context = frontDay ? battleContexts.get(e.id) : undefined;
  return (
    <div className="px-4 pb-3 pt-3">
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <Badge tone={e.kind === 'news' ? 'news' : 'history'}>
          {e.kind !== 'news'
            ? 'History'
            : Date.now() - Date.parse(e.time.end ?? e.time.start) < 72 * 3_600_000
              ? 'Current event'
              : 'News'}
        </Badge>
        <Badge>{e.category}</Badge>
        {e.isDemo && <Badge tone="demo">DEMO</Badge>}
      </div>
      <h2
        className="text-[17px] font-normal leading-snug tracking-[-0.01em] text-white"
        data-testid="event-title"
      >
        {e.title}
      </h2>
      <p className="mt-1 text-[12.5px] text-white/70">
        <span>{e.location.name}</span>
        {e.location.precision !== 'city' && e.location.precision !== 'exact' && (
          <span className="text-white/35"> (location {e.location.precision})</span>
        )}
      </p>
      <p className="text-[12.5px] text-white/50">
        <time dateTime={e.time.start}>{t.label}</time>
        <span className="text-white/35"> · {t.precision}</span>
        {e.kind === 'news' && (
          <span className="text-white/35"> · {relativeTime(e.updatedAt ?? e.time.start)}</span>
        )}
      </p>
      {sites?.length === 0 && (
        <p className="mt-1 text-[11.5px] text-white/60">
          No confirmed day at this location. This event is available in the full calendar.
        </p>
      )}
      {sites?.map((site) => (
        <p key={site.start} className="mt-1 text-[11.5px] text-white/60">
          {site.approximate ? 'Map marker near ' + site.place : 'Confirmed action'} ·{' '}
          {temporalWithPrecision(site).label}
        </p>
      ))}
      {context && <p className="mt-1 text-[11.5px] text-white/60">{context.note}</p>}
    </div>
  );
}

export function Participants({ e }: { e: WorldEvent }) {
  const day = useAppStore((s) => (s.mode === 'historical' ? toIso(s.timeMs).slice(0, 10) : null));
  const pinned = useAppStore((s) => s.highlightPolity ?? s.highlightIso3);
  const preview = useAppStore((s) => s.previewParticipant);
  const index = useOhmIndex(
    !!day && e.participants.some((p) => p.type === 'country' || p.type === 'state'),
  );
  const dated = useMemo(
    () => (day && index.data ? datedCountries(index.data.polities, day) : null),
    [index.data, day],
  );
  useEffect(() => () => preview(null), [e.id, day, preview]);
  if (!e.participants.length) return null;
  return (
    <Section
      id="sec-participants"
      title={
        e.kind === 'news' && e.participants.some((p) => p.role === 'mentioned')
          ? 'Participants (mentioned)'
          : 'Participants'
      }
    >
      <ul className="flex flex-wrap gap-1.5">
        {e.participants.map((p) => {
          const target = participantCountry(p, dated, e.kind === 'news');
          const active = target && pinned === target.mark;
          return (
            <li key={p.name} className="flex items-center text-[12px]">
              {target ? (
                <button
                  type="button"
                  data-testid="participant-country"
                  aria-pressed={!!active}
                  title={active ? 'Clear the country outline' : 'Show this country on the globe'}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') preview(target.mark);
                  }}
                  onPointerLeave={() => preview(null)}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) preview(target.mark);
                  }}
                  onBlur={() => preview(null)}
                  onClick={() => showPlace(target)}
                  className={`flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-left transition-colors ${
                    active
                      ? 'border-transparent bg-[var(--active-bg)] text-[var(--active-fg)]'
                      : 'border-white/12 bg-white/[0.05] text-white/85 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Icon name="pin" className="h-3.5 w-3.5 shrink-0" />
                  {p.name}
                </button>
              ) : (
                <span className="rounded-full border border-white/[0.08] bg-white/[0.05] px-2 py-0.5 text-white/85">
                  {p.name}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function SourceCoverage({
  data,
  articleCount,
  showRatings,
}: {
  data: SourcesResponse;
  articleCount: number;
  showRatings: boolean;
}) {
  const byId = new Map(data.sources.map((s) => [s.id, s]));
  const shown = data.articles.length;
  return (
    <Section
      id="sec-sources"
      title={`Source coverage (${shown < articleCount ? `${shown} of ${articleCount}` : shown})`}
      testId="source-coverage"
    >
      {data.isDemo && (
        <p className="mb-2 text-[11.5px] text-white/80">
          Fictional outlets and articles (DEMO) — no external pages.
        </p>
      )}
      <ul className="space-y-2">
        {[...data.articles]
          .sort((a, b) => parseIso(b.publishedAt) - parseIso(a.publishedAt))
          .map((a) => {
            const src = byId.get(a.sourceId);
            const href = a.isDemo ? null : safeExternalUrl(a.url);
            return (
              <li key={a.id} className="text-[13px] leading-snug">
                <span className="text-[11px] text-white/50">
                  {src?.name ?? a.sourceId}
                  {showRatings && (
                    <>
                      {' · '}
                      {src?.rating.value && src.rating.value !== 'UNRATED'
                        ? RATING_TEXT[src.rating.value]
                        : 'Publisher unrated'}
                    </>
                  )}
                  {(src?.nationalPerspective ?? data.places?.[a.sourceId]?.name) && (
                    <span className="text-white/35">
                      {' '}
                      · {src?.nationalPerspective ?? data.places?.[a.sourceId]?.name}
                    </span>
                  )}
                  {a.origin && (
                    <span className="text-white/35">
                      {' '}
                      · via{' '}
                      {a.origin === 'rss'
                        ? 'RSS'
                        : a.origin === 'wikipedia-citation'
                          ? 'Wikipedia citation'
                          : 'GDELT'}
                    </span>
                  )}{' '}
                  · {relativeTime(a.publishedAt)}
                </span>
                <span className="block text-white/90">
                  {href ? (
                    <ExternalLink href={href} className="text-white/90">
                      {a.headline}
                    </ExternalLink>
                  ) : (
                    a.headline
                  )}
                </span>
              </li>
            );
          })}
      </ul>
      <p className="mt-2 text-[10.5px] text-white/35">
        Headlines link to the original publishers. WorldLens does not republish articles.
      </p>
    </Section>
  );
}

const SOURCE_TYPE: Record<NewsSource['sourceType'], string> = {
  'wire-agency': 'News agency',
  'public-broadcaster': 'Public broadcaster',
  'state-media': 'State media',
  commercial: 'Commercial',
  nonprofit: 'Nonprofit',
  'reader-funded': 'Reader-funded',
  local: 'Local outlet',
  government: 'Government',
  'demo-fictional': 'Fictional (demo)',
  unknown: 'Type unknown',
};

/** How many publishers the list shows before "Show all". */
const PUBLISHERS_SHOWN = 5;

/**
 * A participant or publisher's country outlined and the camera over it (on a
 * phone the sheet steps down so the globe shows). Again on the outlined country: the outline goes.
 */
function showPlace(p: PublisherPlace | ParticipantTarget) {
  const s = useAppStore.getState();
  const mark = 'mark' in p ? p.mark : p.iso3;
  if (mark && (s.highlightPolity ?? s.highlightIso3) === mark) return s.setHighlight(null);
  if ('mark' in p) {
    flyToCountry(p);
  } else {
    if (p.lat === undefined || p.lon === undefined) return;
    s.flyTo({ lat: p.lat, lon: p.lon, altitudeKm: p.altitudeKm ?? 1500, label: p.name });
  }
  s.setHighlight(mark);
  if (window.matchMedia('(max-width: 767px)').matches) s.setSheetExpanded(false);
  s.announce(`Showing ${p.name}`);
}

function PublisherRow({
  s,
  place,
  articles,
  showRatings,
}: {
  s: NewsSource;
  place: PublisherPlace | undefined;
  articles: number;
  showRatings: boolean;
}) {
  const site = s.isDemo || !s.domain ? null : safeExternalUrl(`https://${s.domain}`);
  const rated = showRatings && s.rating.value !== 'UNRATED';
  const where = place?.name ?? s.nationalPerspective ?? 'Country unknown';
  // An outlet outside the registry is known by its site: the name is the link.
  const bare = s.name === s.domain;
  // Its kind (Wikidata: "TV station") and its type, once each.
  const kinds = [s.format, s.sourceType === 'unknown' ? null : SOURCE_TYPE[s.sourceType]].filter(
    (k, i, all): k is string =>
      !!k && all.findIndex((x) => x?.toLowerCase() === k.toLowerCase()) === i,
  );
  const facts = [...kinds, where, `${articles} article${articles === 1 ? '' : 's'} shown`];
  const ratingLink = s.rating.sourceUrl ? safeExternalUrl(s.rating.sourceUrl) : null;
  const wikipedia = s.rating.source === 'Wikipedia contributors (CC BY-SA 4.0)';
  const crosswire = s.rating.source === 'Crosswire (crosswire.online)';
  const community = wikipedia || s.rating.source?.startsWith('Wikidata');
  return (
    <li className="min-w-0 px-3 py-2.5" data-testid="coverage-publisher">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] text-white/90">
          {bare && site ? (
            <ExternalLink href={site} className="text-white/90">
              {s.name}
            </ExternalLink>
          ) : (
            s.name
          )}
        </span>
        {showRatings && (
          <span className={`shrink-0 text-[11px] ${rated ? 'text-white/80' : 'text-white/55'}`}>
            {RATING_TEXT[s.rating.value]}
          </span>
        )}
      </div>
      <p className="truncate text-[11px] text-white/50">{facts.join(' · ')}</p>
      {s.ownership && (
        <p className="truncate text-[11px] text-white/35" title={s.ownership}>
          Owner: {s.ownership}
        </p>
      )}
      {site && !bare && (
        <ExternalLink href={site} className="text-[11px] text-white/40">
          {s.domain}
        </ExternalLink>
      )}
      {rated && (
        <p
          className="mt-0.5 text-[10.5px] leading-snug text-white/55"
          data-testid="coverage-rating"
        >
          {s.rating.illustrative ? 'Illustrative rating (demo) · ' : ''}
          {crosswire && 'Approximate · '}
          {s.rating.statement ? `“${s.rating.statement}” · ` : ''}
          {ratingLink ? (
            <>
              <ExternalLink href={ratingLink} className="text-white/75">
                {wikipedia ? 'Wikipedia contributors' : s.rating.source}
              </ExternalLink>
              {wikipedia && (
                <>
                  {' · '}
                  <ExternalLink href="https://creativecommons.org/licenses/by-sa/4.0/">
                    CC BY-SA 4.0
                  </ExternalLink>
                </>
              )}
              {crosswire && (
                <>
                  {' · '}
                  <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">
                    CC BY 4.0
                  </ExternalLink>
                </>
              )}
            </>
          ) : (
            s.rating.source
          )}
          {community ? ', community-edited' : ''} · {s.rating.confidence} confidence ·{' '}
          {community || crosswire ? 'checked' : 'reviewed'} {s.rating.lastReviewed}
        </p>
      )}
      {rated && s.rating.methodology && (
        <details className="mt-1 text-[11px] text-white/60">
          <summary className="cursor-pointer hover:text-white/90">Rating method</summary>
          <p className="mt-1 leading-snug">{s.rating.methodology}</p>
          {crosswire && (
            <ExternalLink href="https://crosswire.online/methodology">
              Crosswire methodology
            </ExternalLink>
          )}
        </details>
      )}
    </li>
  );
}

/**
 * Who reported the event and where they are based: the countries (shown on the globe on a tap),
 * each publisher with its type, owner and site, and its left–right rating only where a
 * documented rating is loaded — never guessed.
 */
function CoveragePerspectives({
  data,
  showRatings,
}: {
  data: SourcesResponse;
  showRatings: boolean;
}) {
  const places = data.places ?? {};
  const highlight = useAppStore((s) => s.highlightIso3);
  const [all, setAll] = useState(false);
  const perSource = new Map<string, number>();
  for (const a of data.articles) perSource.set(a.sourceId, (perSource.get(a.sourceId) ?? 0) + 1);
  // Prioritize rated outlets in ties only when the ratings are relevant to this story.
  const rank = (s: NewsSource) =>
    (showRatings && s.rating.value === 'UNRATED' ? 2 : 0) +
    (s.sourceType === 'unknown' && !s.wikidata ? 1 : 0);
  const publishers = [...data.sources].sort(
    (a, b) =>
      (perSource.get(b.id) ?? 0) - (perSource.get(a.id) ?? 0) ||
      rank(a) - rank(b) ||
      a.name.localeCompare(b.name),
  );
  // Countries, most publishers first; publishers with no known country are counted apart.
  const countries = new Map<string, { place: PublisherPlace; n: number }>();
  let unplaced = 0;
  for (const s of publishers) {
    const p = places[s.id];
    if (!p) {
      unplaced++;
      continue;
    }
    const key = p.iso3 ?? p.name;
    const c = countries.get(key);
    if (c) c.n++;
    else countries.set(key, { place: p, n: 1 });
  }
  const byCountry = [...countries.values()].sort((a, b) => b.n - a.n);
  const shown = all ? publishers : publishers.slice(0, PUBLISHERS_SHOWN);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return (
    <Section id="sec-perspectives" title="Coverage perspectives" testId="coverage-perspectives">
      <p className="text-[11.5px] leading-snug text-white/50">
        Who reported this and where they are based.
        {showRatings && ' Ratings describe the publishers.'}
      </p>
      <p className="tabular mt-1 text-[11px] text-white/35">
        {plural(publishers.length, 'publisher')} ·{' '}
        {byCountry.length === 1 ? '1 country' : `${byCountry.length} countries`}
      </p>

      {byCountry.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[10.5px] text-white/40">Based in — show it on the globe</p>
          <ul className="flex flex-wrap gap-1.5">
            {byCountry.map(({ place, n }) => {
              const active = !!place.iso3 && highlight === place.iso3;
              // A country the map does not know is named only.
              if (place.lat === undefined)
                return (
                  <li
                    key={place.name}
                    className="flex h-8 max-w-[15rem] items-center gap-1.5 rounded-full border border-white/[0.06] px-3 text-[12px] text-white/55"
                  >
                    <span className="truncate">{place.name}</span>
                    <span className="tabular shrink-0 opacity-70">{n}</span>
                  </li>
                );
              return (
                <li key={place.iso3 ?? place.name}>
                  <button
                    type="button"
                    onClick={() => showPlace(place)}
                    aria-pressed={place.iso3 ? active : undefined}
                    title={
                      active
                        ? `Hide the outline of ${place.name}`
                        : `Show ${place.name} on the globe`
                    }
                    className={`flex h-8 max-w-[15rem] items-center gap-1.5 rounded-full border px-3 text-[12px] transition-colors duration-150 ease-out ${
                      active
                        ? 'border-transparent bg-[var(--active-bg)] text-[var(--active-fg)]'
                        : 'border-white/12 text-white/80 hover:bg-white/[0.08] hover:text-white'
                    }`}
                    data-testid="coverage-country"
                  >
                    <Icon name="pin" className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{place.name}</span>
                    <span className="tabular shrink-0 opacity-55">{n}</span>
                  </button>
                </li>
              );
            })}
            {unplaced > 0 && (
              <li className="flex h-8 items-center rounded-full border border-white/[0.06] px-3 text-[12px] text-white/40">
                Unknown <span className="tabular ml-1.5 opacity-70">{unplaced}</span>
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="mt-3">
        <p className="mb-1.5 text-[10.5px] text-white/40">Publishers</p>
        <ul className="divide-y divide-white/[0.06] rounded-[14px] border border-white/[0.07] bg-white/[0.02]">
          {shown.map((s) => (
            <PublisherRow
              key={s.id}
              s={s}
              place={places[s.id]}
              articles={perSource.get(s.id) ?? 0}
              showRatings={showRatings}
            />
          ))}
        </ul>
        {publishers.length > PUBLISHERS_SHOWN && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="mt-1.5 h-8 rounded-full px-3 text-[11.5px] text-white/55 transition-colors duration-150 ease-out hover:bg-white/[0.06] hover:text-white/85"
            data-testid="coverage-show-all"
          >
            {all ? 'Show fewer' : `Show all ${publishers.length} publishers`}
          </button>
        )}
      </div>

      {publishers.some(
        (s) => places[s.id]?.basis === 'gdelt-list' || places[s.id]?.basis === 'wikidata',
      ) && (
        <p className="mt-2 text-[10.5px] leading-snug text-white/35">
          Outlets outside WorldLens's publisher list are described from Wikidata where it knows
          their website, and placed by it or by GDELT's list of news outlets by country (2018),
          which can be out of date.
        </p>
      )}
    </Section>
  );
}

const KIND_TONE = {
  fact: 'ok',
  claim: 'neutral',
  allegation: 'warn',
  assessment: 'history',
} as const;

function SourceFraming({ eventId, sources }: { eventId: string; sources: NewsSource[] }) {
  const m = useMutation({ mutationFn: () => api.framing(eventId) });
  const name = (id: string) => sources.find((s) => s.id === id)?.name ?? id;
  const f: Framing | null | undefined = m.data?.framing;
  return (
    <Section
      id="sec-framing"
      title="How sources frame this event"
      testId="source-framing"
      actions={
        !f && (
          <button
            type="button"
            onClick={() => m.mutate()}
            disabled={m.isPending}
            className="rounded-md border border-white/12 px-2 py-0.5 text-[11.5px] text-white/90 hover:bg-white/10"
            data-testid="compare-framing"
          >
            {m.isPending ? 'Comparing…' : 'Compare'}
          </button>
        )
      }
    >
      {!f && !m.isPending && !m.data?.message && (
        <p className="text-[12px] text-white/50">
          Compare what outlets agree on, where they differ, and how they frame it.
        </p>
      )}
      {m.isPending && <Spinner label="Comparing coverage" />}
      {m.isError && <Notice tone="danger">Comparison unavailable right now.</Notice>}
      {m.data?.message && <p className="text-[12px] text-white/50">{m.data.message}</p>}
      {f && (
        <div className="space-y-3 text-[12.5px]">
          <p className="text-[11px] text-white/35">
            Method:{' '}
            {f.method === 'ai' ? `AI-assisted (${f.model ?? 'model'})` : 'automated heuristic'} ·
            labels distinguish fact, claim, allegation and assessment.
          </p>
          {f.sharedTopics && f.sharedTopics.length > 0 && (
            <p className="text-white/70">
              <span className="text-white/50">Topics shared across outlets:</span>{' '}
              {f.sharedTopics.join(', ')}
            </p>
          )}
          <div>
            <h4 className="mb-1 font-medium text-white/85">Commonly reported</h4>
            <ul className="space-y-1.5">
              {f.commonlyReported.length === 0 && (
                <li className="text-white/50">
                  No statement is corroborated strongly enough to list as commonly reported.
                </li>
              )}
              {f.commonlyReported.map((c, i) => (
                <li key={i} className="flex gap-2">
                  <Badge tone={KIND_TONE[c.kind]}>{c.kind}</Badge>
                  <span className="text-white/85">
                    {c.text}{' '}
                    <span className="text-white/35">— {c.sourceIds.map(name).join(', ')}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {f.disagreements.length > 0 && (
            <div>
              <h4 className="mb-1 font-medium text-white/85">Points of disagreement</h4>
              {f.disagreements.map((d, i) => (
                <div key={i} className="mb-1.5">
                  <p className="text-white/70">{d.topic}</p>
                  <ul className="ml-3 list-disc text-white/50">
                    {d.positions.map((p, j) => (
                      <li key={j}>{p.text}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <div>
            <h4 className="mb-1 font-medium text-white/85">Differences in framing</h4>
            <ul className="space-y-1 text-white/70">
              {f.framingDifferences.map((d) => (
                <li key={d.sourceId}>
                  <span className="text-white/50">{name(d.sourceId)}:</span> {d.framing}
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-0.5 text-[11px] text-white/35">
            {f.caveats.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function HistoricalContext({ id }: { id: string }) {
  const q = useRelated(id);
  const related = q.data?.related ?? [];
  if (q.isLoading) return null;
  return (
    <Section id="sec-context" title="Historical context · Then ↔ Now" testId="historical-context">
      {related.length === 0 ? (
        <p className="text-[12px] text-white/50">No linked context in WorldLens yet.</p>
      ) : (
        <ol className="space-y-1">
          {related.map((r) => (
            <li key={`${r.relation.fromId}-${r.relation.toId}-${r.relation.type}`}>
              <button
                type="button"
                className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.06]"
                onClick={() => {
                  const s = useAppStore.getState();
                  if (
                    r.event.kind === 'news' &&
                    !r.event.id.startsWith('wnews-') &&
                    Date.now() - parseIso(r.event.time.start) <= LIVE_WINDOW_MS
                  )
                    s.returnToLive();
                  else {
                    const site =
                      s.layers.frontlines || s.layers.territories
                        ? battleSiteWindows(r.event.id)?.[0]
                        : undefined;
                    s.setTime(
                      parseIso(site?.start ?? r.event.time.start),
                      site ? 'day' : resolutionFor(r.event.time),
                    );
                  }
                  s.selectEvent(r.event.id);
                  s.flyTo({
                    lat: r.event.location.lat,
                    lon: r.event.location.lon,
                    altitudeKm: 1200,
                  });
                }}
                data-testid="context-item"
              >
                {/* The label reads from this card's side: a link into this event reads the
                    other way round. A line too long for a phone wraps between its parts. */}
                <span className="text-[11px] text-white/35">
                  <span className="whitespace-nowrap">
                    {temporalWithPrecision(r.event.time).label}
                  </span>{' '}
                  ·{' '}
                  <span className="whitespace-nowrap">
                    {relationLabel(r.relation.type, r.direction)}
                  </span>{' '}
                  ·{' '}
                  <span className="whitespace-nowrap">
                    confidence {Math.round(r.relation.confidence * 100)}%
                  </span>
                </span>
                <span className="block text-[13px] text-white/90">
                  {r.event.title} {r.event.isDemo && <Badge tone="demo">DEMO</Badge>}
                </span>
                {r.event.kind === 'news' && <NewsSpectrumRow item={r.event} />}
                {r.relation.notes && (
                  <span className="block text-[11.5px] text-white/50">{r.relation.notes}</span>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-1 text-[10.5px] text-white/35">
        Links show relevant context, not proven causation.
      </p>
    </Section>
  );
}

function TakeActionSection({ e, actions }: { e: WorldEvent; actions: ActionOption[] }) {
  const open = useAppStore((s) => s.openTakeAction);
  if (!actions.length) return null;
  return (
    <Section id="sec-action" title="Take action" testId="take-action">
      <div className="sandbox-banner mb-2 rounded-md border border-sandbox/40 px-2 py-1 text-center text-[11px] font-normal tracking-wider text-sandbox">
        SANDBOX DEMO — NO REAL MONEY TRANSFERRED
      </div>
      <ul className="space-y-2">
        {actions.map((a) => (
          <li key={a.id} className="rounded-lg border border-white/[0.08] p-3">
            <p className="text-[13.5px] font-medium text-white/90">{a.title}</p>
            <p className="mt-0.5 text-[12px] text-white/50">{a.description}</p>
            <button
              type="button"
              onClick={() => open({ eventId: e.id, optionId: a.id })}
              className="mt-2 rounded-full bg-[var(--active-bg)] px-3.5 py-1.5 text-[12px] text-[var(--active-fg)] transition-colors hover:bg-white"
              data-testid="review-action"
            >
              Review &amp; continue
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Suggested questions, a downloadable brief or a custom question about this event.
 * Rendered with key={e.id}, so another event in the card starts with the button again.
 */
function AskAi({ e }: { e: WorldEvent }) {
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const canAsk = text.trim().length > 0;
  const close = () => {
    setWriting(false);
    setText('');
  };
  return (
    <Section id="sec-ask" title="Ask AI">
      <div className="flex flex-wrap gap-1.5">
        {eventPrompts(e).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => askAi(p, e)}
            className="rounded-full border border-white/12 px-2.5 py-1 text-[12px] text-white/85 transition-colors hover:bg-white/[0.06]"
            data-testid="ask-ai-prompt"
          >
            {p}
          </button>
        ))}
      </div>
      {writing ? (
        <form
          className="mt-2 flex items-center gap-1.5 rounded-full bg-white/[0.05] py-1 pl-3 pr-1 transition-colors focus-within:bg-white/[0.09]"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!canAsk) return;
            askAi(text.trim(), e);
            close();
          }}
          data-testid="ask-ai-custom-form"
        >
          <input
            autoFocus
            value={text}
            maxLength={1000}
            onChange={(ev) => setText(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape') {
                ev.stopPropagation();
                close();
              }
            }}
            // Leaving it empty puts the button back.
            onBlur={() => {
              if (!canAsk) close();
            }}
            placeholder="Your question about this event"
            aria-label={`Your question about “${e.title}”`}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white/90 placeholder:text-white/35"
            data-testid="ask-ai-custom-input"
          />
          <button
            type="submit"
            disabled={!canAsk}
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${
              canAsk
                ? 'bg-[var(--active-bg)] text-[var(--active-fg)] hover:bg-white'
                : 'text-white/30'
            }`}
            aria-label="Ask"
            data-testid="ask-ai-custom-send"
          >
            <Icon name="chevron-right" className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-[12px] text-white/65">
          <button
            type="button"
            onClick={() => setWriting(true)}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 transition-colors hover:bg-white/[0.06] hover:text-white"
            data-testid="ask-ai-custom"
          >
            <Icon name="pencil" className="h-3.5 w-3.5" />
            Custom question
          </button>
          <button
            type="button"
            onClick={() => askAi('Prepare a PDF brief about this event with sources.', e)}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 transition-colors hover:bg-white/[0.06] hover:text-white"
            title="Ask WorldLens for a brief to download as PDF or Word"
            data-testid="ask-ai-brief"
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            Create brief
          </button>
        </div>
      )}
    </Section>
  );
}

function EventCoverage({ e }: { e: WorldEvent }) {
  // Historical references alone don't imply a set of reporting outlets.
  const query = useSources(e.id, e.kind === 'news' || e.articleCount > 0 || e.sourceCount > 0);
  const showRatings = isPoliticallyRelevant(e);
  const publishers = query.data ? coveragePublishers(query.data) : [];
  const data = query.data && { ...query.data, sources: publishers };
  // Stories without a spectrum still need loading feedback and a way to retry the source list.
  if (!showRatings && !data && (query.isLoading || query.isError)) {
    return (
      <Section id="sec-sources" title="Source coverage" testId="source-coverage">
        {query.isLoading ? (
          <Spinner label="Loading sources" />
        ) : (
          <p role="alert" className="text-[12px] text-white/70">
            Sources could not be loaded.{' '}
            <button
              type="button"
              className="text-white/90 underline"
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </p>
        )}
      </Section>
    );
  }
  return (
    <>
      <PoliticalSpectrum
        event={e}
        articles={data?.articles}
        publishers={publishers}
        loading={query.isLoading}
        onRetry={query.isError && !data ? () => void query.refetch() : undefined}
      />
      {data && data.articles.length > 0 && (
        <SourceCoverage data={data} articleCount={e.articleCount} showRatings={showRatings} />
      )}
      {data && publishers.length > 0 && (
        <CoveragePerspectives data={data} showRatings={showRatings} />
      )}
      {data &&
        data.articles.some(
          (a) => !e.id.startsWith('wnews-') || a.origin === 'wikipedia-citation',
        ) && <SourceFraming eventId={e.id} sources={publishers} />}
    </>
  );
}

function NewsBody({ e, actions }: { e: WorldEvent; actions: ActionOption[] }) {
  return (
    <>
      <Section id="sec-summary" title="Summary">
        {e.summary ? (
          <p className="text-[13.5px] leading-relaxed text-white/85">{e.summary}</p>
        ) : (
          <p className="text-[12.5px] text-white/50">
            Reported by {e.sourceCount} outlet(s). A summary is not available; see the source
            coverage below.
          </p>
        )}
        <p className="mt-1.5 text-[11px] text-white/35">
          {e.provenance.provider === 'gdelt'
            ? `Discovered via GDELT · clustered automatically from ${e.articleCount} article(s) · confidence ${Math.round(e.confidence * 100)}%`
            : e.provenance.note}
        </p>
      </Section>
      {e.whyItMatters && (
        <Section id="sec-why" title="Why it matters">
          <p className="text-[13px] leading-relaxed text-white/70">{e.whyItMatters}</p>
        </Section>
      )}
      <Participants e={e} />
      <EventCoverage key={`coverage-${e.id}`} e={e} />
      <HistoricalContext id={e.id} />
      <AskAi key={e.id} e={e} />
      <TakeActionSection e={e} actions={actions} />
    </>
  );
}

function HistoryBody({ e }: { e: WorldEvent }) {
  const wiki = useWikipedia(e.wikipediaTitle);
  const link = learnMoreLink(e);
  const source = sourceLine(e);
  return (
    <>
      <Section id="sec-summary" title="What happened">
        <p className="text-[13.5px] leading-relaxed text-white/85">{e.summary}</p>
      </Section>
      {e.whyItMatters && (
        <Section id="sec-why" title="Why it mattered">
          <p className="text-[13px] leading-relaxed text-white/70">{e.whyItMatters}</p>
        </Section>
      )}
      <Participants e={e} />
      <EventCoverage key={`coverage-${e.id}`} e={e} />
      <HistoricalContext id={e.id} />
      <Section id="sec-learn" title="Learn more" testId="learn-more">
        {wiki.data?.summary?.extract && (
          <blockquote className="mb-2 border-l-2 border-white/12 pl-3 text-[12.5px] leading-relaxed text-white/70">
            {wiki.data.summary.extract.slice(0, 420)}
            {wiki.data.summary.extract.length > 420 ? '…' : ''}
            <footer className="mt-1 text-[10.5px] text-white/35">
              From Wikipedia, CC BY-SA 4.0
            </footer>
          </blockquote>
        )}
        {wiki.data && !wiki.data.available && (
          <p className="mb-2 text-[11.5px] text-white/35">{wiki.data.message}</p>
        )}
        {link && (
          <ExternalLink href={link.href} className="text-[13px] font-medium">
            {link.label} →
          </ExternalLink>
        )}
        {source && (
          <p className="mt-2 text-[10.5px] text-white/35" data-testid="learn-more-source">
            {source}
          </p>
        )}
      </Section>
      <AskAi key={e.id} e={e} />
    </>
  );
}

const SECTION_INDEX: Array<[string, string]> = [
  ['sec-summary', 'Summary'],
  ['sec-why', 'Why'],
  ['sec-participants', 'Participants'],
  ['sec-spectrum', 'Spectrum'],
  ['sec-sources', 'Sources'],
  ['sec-perspectives', 'Perspectives'],
  ['sec-framing', 'Framing'],
  ['sec-context', 'Then ↔ Now'],
  ['sec-action', 'Take action'],
  ['sec-learn', 'Learn more'],
];

export function EventDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const q = useEventDetail(id);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<string[]>([]);
  const wiki = useWikipedia(
    q.data?.event.kind === 'historical' ? q.data.event.wikipediaTitle : undefined,
  );
  const headingRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [id]);
  const e = q.data?.event;
  // A live story that a later ingestion merged into another event answers with that event: go
  // on under its id, so the globe marks it and its sources load (an open card, a "From" link).
  const servedId = e?.id;
  useEffect(() => {
    if (servedId && servedId !== id && useAppStore.getState().selectedEventId === id)
      useAppStore.getState().selectEvent(servedId);
  }, [servedId, id]);
  const image = e?.image ?? wiki.data?.summary?.image ?? null;
  // The index reflects what is actually rendered (sections mount as data resolves).
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const update = () =>
      setSections(
        SECTION_INDEX.filter(([sid]) => root.querySelector(`#${sid}`)).map(([sid]) => sid),
      );
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [id]);
  return (
    <article
      className="flex h-full min-h-0 flex-col"
      aria-labelledby="event-detail-heading"
      data-testid="event-detail"
    >
      <div
        ref={headingRef}
        tabIndex={-1}
        className="flex items-center gap-2 px-3 pb-1 pt-2.5 outline-none"
      >
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
          data-testid="back-to-list"
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          Events
        </button>
        <span id="event-detail-heading" className="sr-only">
          {e?.title ?? 'Event'}
        </span>
      </div>
      {sections.length > 1 && (
        <nav
          className="flex shrink-0 flex-wrap gap-0.5 px-2.5 pb-1.5"
          aria-label="Sections"
          data-testid="section-index"
        >
          {sections.map((sid) => (
            <button
              key={sid}
              type="button"
              onClick={() => {
                const list = scrollRef.current;
                const section = list?.querySelector<HTMLElement>(`#${sid}`);
                if (list && section) scrollToSection(list, section);
              }}
              className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white/90"
            >
              {SECTION_INDEX.find(([s]) => s === sid)?.[1]}
            </button>
          ))}
        </nav>
      )}
      {/* Positioned, so the links' screen-reader text is laid out in this list: it reached past
          the phone's bottom sheet, which does not clip, and let the app's root be scrolled. */}
      <div
        ref={scrollRef}
        className="scroll-thin relative min-h-0 flex-1 overflow-y-auto pb-6"
        data-testid="event-detail-body"
      >
        {q.isLoading && (
          <div className="p-4">
            <Spinner />
          </div>
        )}
        {q.isError && (
          <div className="p-4">
            <Notice tone="danger">This event could not be loaded.</Notice>
          </div>
        )}
        {e && (
          <>
            {e.isDemo && (
              <div className="px-4 pt-2">
                <Notice tone="demo" testId="demo-banner">
                  <strong>DEMO</strong> — synthetic scenario for evaluation. Not real reporting;
                  outlets are fictional.
                </Notice>
              </div>
            )}
            {image && <div className="mt-2">{<ImageBlock image={image} alt={e.title} />}</div>}
            <Header e={e} />
            {e.kind === 'news' ? (
              <NewsBody e={e} actions={q.data!.actions} />
            ) : (
              <HistoryBody e={e} />
            )}
          </>
        )}
      </div>
    </article>
  );
}
