/** A document request reads the same event records as the globe, without changing the view. */
import {
  extractYears,
  formatAt,
  formatTemporal,
  normalizeText,
  tokenize,
  type AnswerDocument,
  type DocumentFormat,
} from '@worldlens/shared';
import { CONFLICTS, HISTORICAL_EVENTS } from '@worldlens/shared/data';
import type { ChatRequest, ChatResponse } from './agent';
import type { Session } from './offline';

// Leave the topic and dates for search. A partial search hit on "war" or "Paris" alone
// should never turn a request for something unrelated into a downloadable document.
const instructions = new Set(
  `a an the can could would you i want need please me my create write generate make prepare
   save download export turn convert give produce provide put into as in to of on about from
   for around near by with between during this that it selected current worldlens microsoft
   pdf docx doc word document file editable summary summarize short brief briefing report recap overview
   history historical timeline news latest today todays live breaking top event events story stories
   what is happening format ms unduh buat buatkan tolong saya dokumen tentang laporan berita terbaru
   sejarah ini detailed concise include including sources citations`.split(/\s+/),
);

function topic(text: string) {
  // Preserve the Roman numeral in "World War I" before discarding pronouns.
  return normalizeText(text)
    .replace(/\bworld war i\b/g, 'wwi')
    .split(' ')
    .filter((word) => !instructions.has(word))
    .join(' ');
}

async function findEvents(s: Session, req: ChatRequest, text: string) {
  const { repo, nowMs } = s.ctx;
  const { selectedEventId } = req.context;
  const query = topic(text);
  if (query.length > 200) return { ids: [] };
  const years = extractYears(query);
  const words = tokenize(query.replace(/\b[12]\d{3}s?\b/g, ''), { keepStopwords: true });
  const news = /\b(news|latest|live|today|happening|berita|terbaru|current events)\b/i.test(text);
  const demo = /\bdemo\b/i.test(text);
  if (!query && selectedEventId && (!news || /\b(this|selected|ini)\b/i.test(text))) {
    return { ids: [selectedEventId] };
  }
  // An ISO day/month is more precise than the year-only filter used by text search.
  const iso = /\b[12]\d{3}(?:-\d{2}){0,2}\b/.exec(text)?.[0];
  const date =
    iso && query === normalizeText(iso)
      ? iso
      : /^(date|day|month|year)$/.test(query)
        ? req.context.timeIso.slice(0, query === 'year' ? 4 : query === 'month' ? 7 : 10)
        : null;
  if (date) {
    const list = await s.server<{ events: { id: string }[] }>('list_events', {
      date,
      kind: news ? 'news' : 'historical',
      limit: 4,
    });
    return {
      ids: list?.events.map((e) => e.id) ?? [],
      title: `WorldLens events · ${date}`,
      period: true,
    };
  }
  const matches = (title: string, place = '') => {
    const tokens = new Set(tokenize(`${title} ${place}`, { keepStopwords: true }));
    return words.every((t) => tokens.has(t));
  };
  if (news && !years.length) {
    // The live window excludes old coverage of the same topic. Synthetic scenarios
    // are never substituted for real news when no feed is available.
    const { events } = await repo.listEvents({
      mode: 'live',
      timeMs: nowMs,
      nowMs,
      resolution: 'day',
      bbox: null,
      kinds: ['news'],
      includeDemo: demo,
      limit: 300,
    });
    const ids = events
      .filter((e) => matches(e.title, e.location.name))
      .slice(0, 3)
      .map((e) => e.id);
    return { ids, title: 'WorldLens news briefing', live: true };
  }
  if (!words.length && !years.length) return { ids: [] };
  const conflict =
    !news && CONFLICTS.find((c) => [c.name, ...c.aliases].some((name) => topic(name) === query));
  if (conflict) {
    // Some conflicts (e.g. WWII) are collections, others have their own overview record.
    const events = HISTORICAL_EVENTS.filter((e) => e.conflictId === conflict.id);
    const overview = events.find((e) => e.title === conflict.name);
    if (overview) return { ids: [overview.id] };
    if (events.length) {
      const ids = events
        .sort((a, b) => b.importance - a.importance)
        .slice(0, 5)
        .sort((a, b) => a.time.start.localeCompare(b.time.start))
        .map((e) => e.id);
      return { ids, title: conflict.name };
    }
  }
  const results = await repo.search(query, { nowMs, limit: 36, includeDemo: demo });
  const hits = results.filter(
    (hit) =>
      hit.eventId &&
      matches(hit.title, hit.subtitle) &&
      (hit.type === 'HISTORY' ? !news : hit.type === 'NEWS'),
  );
  const multiple = !words.length || /\b(timeline|events|stories)\b/i.test(text);
  const ids = hits
    .slice(0, multiple ? 4 : 1)
    .sort((a, b) => (a.time?.start ?? '').localeCompare(b.time?.start ?? ''))
    .map((hit) => hit.eventId!);
  return { ids, title: 'Selected WorldLens events' };
}

interface EventBrief {
  title: string;
  date: string;
  location: string;
  kind: 'news' | 'historical';
  demo: boolean;
  summary: string | null;
  why_it_matters: string | null;
  participants: string[];
}

export async function offlineDocument(
  s: Session,
  req: ChatRequest,
  format: DocumentFormat,
): Promise<ChatResponse> {
  const text = req.messages.at(-1)!.content.trim();
  const selection = await findEvents(s, req, text);
  const sections: string[] = [];
  let title = selection.title;
  const single = selection.ids.length === 1;
  for (const id of selection.ids) {
    const e = await s.server<EventBrief>('get_event', { event_id: id }, single ? 6 : 2);
    if (!e) continue;
    if (single) title = e.title;
    const lines = [`${e.date} · ${e.location}`];
    if (!single) lines.unshift(e.title.replace(/:$/, '') + ':');
    if (e.demo) lines.push('DEMO — This is a synthetic scenario.');
    if (e.summary) lines.push('', e.summary);
    if (e.why_it_matters) lines.push('', 'Why it matters:', e.why_it_matters);
    if (e.kind === 'news' && !e.demo) {
      // Bound citations per story so the first cluster cannot crowd out the rest.
      const count = single ? 4 : 1;
      const sources = await s.server<{
        articles: { headline: string; publisher: string; url: string | null }[];
      }>('get_event_sources', { event_id: id }, count);
      const headlines = (sources?.articles ?? []).filter((a) => a.url).slice(0, count);
      if (headlines.length)
        lines.push(
          '',
          'Reported headlines:',
          ...headlines.map((a) => `- ${a.publisher} — ${a.headline}`),
        );
    } else if (single && e.kind === 'historical' && !selection.period) {
      if (e.participants.length) lines.push('', 'Participants:', e.participants.join(' · '));
      const { repo, nowMs } = s.ctx;
      const links = (await repo.getRelated(id, nowMs))
        .filter(({ event }) => !event.isDemo && event.kind === 'historical')
        .slice(0, 4)
        .sort((a, b) => a.event.time.start.localeCompare(b.event.time.start));
      if (links.length) lines.push('', 'Related events:');
      for (const { event } of links) {
        await s.server('get_event', { event_id: event.id }, 1);
        lines.push(`- ${formatTemporal(event.time)} — ${event.title}`);
      }
    }
    sections.push(lines.join('\n'));
  }
  if (!sections.length || !title) {
    return s.done(
      'I couldn’t match that to a WorldLens event. Select a story or name a historical topic, for example “Make a PDF about Waterloo”.',
    );
  }
  if (selection.live)
    sections.unshift(
      `WorldLens coverage as of ${formatAt(s.ctx.nowMs, 'minute', { upper: false })}. Headlines reflect publishers’ accounts.`,
    );
  const document = await s.server<AnswerDocument & { body: string }>('create_document', {
    title: title.length > 140 ? `${title.slice(0, 139)}…` : title,
    format,
    body: sections.join('\n\n'),
  });
  if (!document)
    return s.done(
      'I couldn’t prepare a document with this data. Try one event with a summary or sources.',
    );
  return { ...s.done(document.body), document: { title: document.title, format } };
}
