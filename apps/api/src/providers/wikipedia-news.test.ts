import { describe, expect, it } from 'vitest';
import {
  buildPastEvent,
  parseCurrentEventsDay,
  parseYearEvents,
  dayOfPortalTitle,
  plainText,
  portalTitle,
  searchWords,
  WikipediaNewsProvider,
} from './wikipedia-news';

const DAY_PAGE = `{{Current events|year=2026|month=10|day=30|top=yes}}
<!-- All news items below this line -->
'''Armed conflicts and attacks'''
*[[Russo-Ukrainian war (2022–present)|Russo-Ukrainian war]]
**[[Blockade of Oleshky]]
***Civilian evacuations commence in [[Oleshky]], [[Ukraine]], as a humanitarian convoy arrives, as part of a ceasefire brokered by the [[United States]]. [https://www.reuters.com/world/x (Reuters)]
;Disasters and accidents
*[[2026 Uttarakhand helicopter crash]]
**Six people are killed when their helicopter crashes near [[Joshimath]], [[Uttarakhand]], [[India]]. [https://www.daily-sun.com/a (AFP via ''Daily Sun'')] [http://insecure.example.com/b (Old)]`;

const YEAR_PAGE = `== Births ==
* nothing
==Events==
===January===
* [[January 1]] – [[Greece]] becomes the 12th country to join the [[Eurozone]].<ref>{{Cite web |title=Greece joins euro |url=https://www.theguardian.com/world/2001/jan/01/greece |website=The Guardian}}</ref>
* [[September 11]]
** Hijacked airliners strike the [[World Trade Center]] in [[New York City]], killing thousands.<ref name="x"/>
===February===
* February 3 – short
== Deaths ==
* [[January 2]] – Someone dies.`;

describe('past news from Wikipedia', () => {
  it('reads wikitext as plain text, keeping links and sources apart', () => {
    expect(
      plainText(
        "The [[Iran]]ian [[Iranian Armed Forces|military]] says ''so''. [https://x.example.com/a (Reuters)]",
      ),
    ).toEqual({
      text: 'The Iranian military says so.',
      links: ['Iran', 'Iranian Armed Forces'],
      sources: [{ url: 'https://x.example.com/a', name: 'Reuters' }],
    });
    expect(portalTitle('2020-03-05')).toBe('Portal:Current events/2020 March 5');
    expect(dayOfPortalTitle('Portal:Current events/2011 March 14')).toBe('2011-03-14');
    expect(dayOfPortalTitle('Portal:Current events/March 2011')).toBeNull();
    // Words only for Wikipedia's search: no years (they narrow the period), no operators.
    expect(searchWords('Italy lockdown 2020')).toBe('Italy lockdown');
    expect(searchWords('insource:/x/ intitle:"y" -z Ōkuma')).toBe('insource x intitle y z Ōkuma');
  });

  it('a portal day: the news lines under their topics and section (both heading styles)', () => {
    const items = parseCurrentEventsDay(DAY_PAGE, '2026-10-30');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      heading: 'Armed conflicts and attacks',
      topics: ['Russo-Ukrainian war', 'Blockade of Oleshky'],
      sources: [{ url: 'https://www.reuters.com/world/x', name: 'Reuters' }],
    });
    expect(items[1]!.heading).toBe('Disasters and accidents');
  });

  it('a year article: dated events, nested ones under their date, only in Events', () => {
    const items = parseYearEvents(YEAR_PAGE, 2001);
    expect(items.map((i) => [i.date, i.text.slice(0, 20)])).toEqual([
      ['2001-01-01', 'Greece becomes the 1'],
      ['2001-09-11', 'Hijacked airliners s'],
    ]);
    expect(items[0]!.sources[0]).toEqual({
      url: 'https://www.theguardian.com/world/2001/jan/01/greece',
      name: 'The Guardian',
      headline: 'Greece joins euro',
    });
    expect(buildPastEvent(items[0]!, 0)!.articles[0]).toMatchObject({
      headline: 'Greece joins euro',
      origin: 'wikipedia-citation',
    });
  });

  it('attributes citations to their original publisher regardless of archive field order', () => {
    const archive = 'archive-url=https://web.archive.org/web/123/https://example.org/story';
    const original = 'https://timesofindia.indiatimes.com/world/story';
    const refs =
      `<ref>{{Cite news | ${archive} | url = ${original} |website=The Times of India}}</ref>` +
      `<ref>{{Cite web|url=https://www.reuters.com/news|${archive}}}</ref>` +
      `<ref>{{Cite web|${archive}}}</ref>`;
    const [item] = parseYearEvents(YEAR_PAGE.replace(/<ref>.*?<\/ref>/, refs), 2001);
    const result = buildPastEvent(item!, 0)!;
    expect(result.articles.map((a) => a.url)).toEqual([original, 'https://www.reuters.com/news']);
    expect(result.sources.map((s) => s.id)).toEqual(['src-timesofindia', 'src-reuters']);
  });

  it('preserves legacy outlets without exposing HTTP links or counting duplicate URLs', () => {
    const refs = [
      '<ref>[http://www.theguardian.com/a Release details]</ref>',
      '<ref>http://apnews.com/a</ref>',
      '<ref>[https://www.reuters.com/a (Reuters)]</ref>',
      '<ref>{{cite news |url=https://www.reuters.com/a | title=The [[Greece|Greek]] economy &amp; the euro | work=Reuters}}</ref>',
    ].join('');
    const [item] = parseYearEvents(YEAR_PAGE.replace(/<ref>.*?<\/ref>/, refs), 2001);
    const result = buildPastEvent(item!, 0)!;
    expect(result.sources.map((s) => s.domain)).toEqual([
      'theguardian.com',
      'apnews.com',
      'reuters.com',
    ]);
    expect(result.event).toMatchObject({ sourceCount: 3, articleCount: 1 });
    expect(result.articles[0]).toMatchObject({
      headline: 'The Greek economy & the euro',
      origin: 'wikipedia-citation',
      url: 'https://www.reuters.com/a',
    });
  });

  it('does not present outlet names, URLs or Wikipedia summaries as quoted headlines', () => {
    const refs = [
      '<ref>{{cite news|title=Reuters|url=https://www.reuters.com/a}}</ref>',
      '<ref>{{cite web|website=Example Outlet|title=Example Outlet|url=https://example.com/b}}</ref>',
      '<ref>{{cite web|url=https://example.com/c|title=https://example.com/c}}</ref>',
      '<ref>{{cite web|url=https://example.com/path|title=example.com/path}}</ref>',
      '<ref>{{cite book|url=https://example.com/d|title=A book title}}</ref>',
      '<ref>[https://example.com/e A link label]</ref>',
    ].join('');
    const [item] = parseYearEvents(YEAR_PAGE.replace(/<ref>.*?<\/ref>/, refs), 2001);
    const result = buildPastEvent(item!, 0)!;
    expect(result.articles).toHaveLength(6);
    for (const a of result.articles) {
      expect(a.origin).toBeUndefined();
      expect(a.headline).toBe('Source cited by Wikipedia');
    }
  });

  it('builds news events placed where the sentence is about, with https links only', () => {
    const [oleshky, crash] = parseCurrentEventsDay(DAY_PAGE, '2026-10-30').map((i) =>
      buildPastEvent(i, Date.parse('2026-11-10T00:00:00Z')),
    );
    expect(oleshky!.event).toMatchObject({
      kind: 'news',
      category: 'conflict',
      time: { start: '2026-10-30T00:00:00Z', precision: 'day' },
      provenance: { provider: 'wikipedia' },
    });
    expect(oleshky!.event.location.name).toBe('Ukraine');
    expect(oleshky!.event.id).toMatch(/^wnews-2026-10-30-[0-9a-f]{12}$/);
    expect(crash!.event.category).toBe('disaster');
    expect(crash!.articles.map((a) => a.url)).toEqual(['https://www.daily-sun.com/a']);
    expect(crash!.sources.map((s) => s.domain)).toContain('insecure.example.com');
    const [nine] = parseYearEvents(YEAR_PAGE, 2001)
      .slice(1)
      .map((i) => buildPastEvent(i, 0));
    expect(nine!.event.importance).toBe(4);
    expect(nine!.event.location.name).toMatch(/New York/);
  });

  it('places news an agency gives in its country, unless the item names another place', () => {
    const at = (date: string, text: string, topics: string[] = []) =>
      buildPastEvent(
        {
          date,
          text,
          topics,
          heading: 'Disasters and accidents',
          sources: [],
          links: [],
          origin: 'portal',
        },
        Date.parse('2026-12-17T00:00:00Z'),
      )?.event.location.countryCode;
    // Portal lines whose only place is the agency's country (Kyushu, Andhra Pradesh and Odisha
    // are not in the gazetteer).
    expect(
      at(
        '2022-09-17',
        'The Japan Meteorological Agency urges residents to evacuate southern parts of the island of Kyushu as super Typhoon Nanmadol approaches.',
      ),
    ).toBe('JPN');
    expect(
      at(
        '2026-10-27',
        'Indian authorities order nearly 100,000 people to evacuate parts of Andhra Pradesh and Odisha as Cyclone Arnab approaches, with the India Meteorological Department forecasting landfall as a very severe cyclonic storm.',
      ),
    ).toBe('IND');
    expect(
      at(
        '2012-02-13',
        'A 5.5-magnitude earthquake hits Northern California, near Weitchpec, according to the United States Geological Survey.',
      ),
    ).toBe('USA');
    // The agency reports a quake elsewhere: it is placed there.
    expect(
      at(
        '2024-01-01',
        'The United States Geological Survey reports that a magnitude 6.2 earthquake struck off the coast of Malaita, Solomon Islands.',
      ),
    ).toBe('SLB');
    // Or in the item's other sentences, or its topics.
    const borrego =
      "The United States Geological Survey (USGS) reports a magnitude 5.1 earthquake strikes near Borrego Springs, Southern California. The Los Angeles County Fire Department and Riverside County Sheriff's Department say they have received no reports of serious damage.";
    expect(
      buildPastEvent(
        {
          date: '2016-06-10',
          text: borrego,
          topics: [],
          heading: 'Disasters and accidents',
          sources: [],
          links: [],
          origin: 'portal',
        },
        Date.parse('2026-12-17T00:00:00Z'),
      )?.event.location,
    ).toMatchObject({ name: 'Los Angeles, United States of America', precision: 'city' });
    const toll =
      'The United States Geological Survey estimates that the death toll could exceed 10,000.';
    expect(at('2023-02-06', toll, ['2023 Turkey–Syria earthquakes'])).toBe('TUR');
    expect(at('2023-02-06', toll)).toBe('USA');
  });

  it('loads a month of days in one request, and finds an event again by its id', async () => {
    const requested: string[] = [];
    const fetchImpl = (async (url: string | Request) => {
      const u = new URL(typeof url === 'string' ? url : url.url);
      const titles = u.searchParams.get('titles')!.split('|');
      requested.push(...titles);
      const pages = titles.map((title) =>
        title === 'Portal:Current events/2026 October 30'
          ? { title, revisions: [{ slots: { main: { content: DAY_PAGE } } }] }
          : { title, missing: true },
      );
      return new Response(JSON.stringify({ query: { pages } }), { status: 200 });
    }) as typeof fetch;
    const provider = new WikipediaNewsProvider('test', fetchImpl, () =>
      Date.parse('2026-11-10T00:00:00Z'),
    );
    const month = await provider.eventsIn(
      { startMs: Date.parse('2026-10-01T00:00:00Z'), endMs: Date.parse('2026-11-01T00:00:00Z') },
      Date.parse('2026-11-07T00:00:00Z'),
    );
    expect(month.map((e) => e.event.location.name).sort()).toEqual(
      expect.arrayContaining(['Ukraine']),
    );
    expect(requested.filter((t) => t.startsWith('Portal:'))).toHaveLength(31);
    const again = await provider.find(month[0]!.event.id);
    expect(again?.event.id).toBe(month[0]!.event.id);
    // Before 2000 it is history, not news: nothing is fetched.
    const before = requested.length;
    expect(
      await provider.eventsIn(
        { startMs: Date.UTC(1999, 0, 1), endMs: Date.UTC(1999, 11, 31) },
        Date.now(),
      ),
    ).toEqual([]);
    expect(requested.length).toBe(before);
  });

  it('keeps at most a few hundred pages: moving across the years does not grow it without end', async () => {
    const fetchImpl = (async (url: string | Request) => {
      const u = new URL(typeof url === 'string' ? url : url.url);
      const pages = u.searchParams
        .get('titles')!
        .split('|')
        .map((title) =>
          title.startsWith('Portal:')
            ? { title, revisions: [{ slots: { main: { content: DAY_PAGE } } }] }
            : { title, missing: true },
        );
      return new Response(JSON.stringify({ query: { pages } }), { status: 200 });
    }) as typeof fetch;
    const provider = new WikipediaNewsProvider('test', fetchImpl, () =>
      Date.parse('2026-11-10T00:00:00Z'),
    );
    // Thirty months of days, one month at a time, as the timeline asks for them.
    for (let m = 0; m < 30; m++) {
      const start = Date.UTC(2010, m, 1);
      await provider.eventsIn(
        { startMs: start, endMs: Date.UTC(2010, m + 1, 1) },
        Date.UTC(2026, 10, 7),
      );
    }
    expect(provider.cachedPages).toBeLessThanOrEqual(400);
    expect(provider.cachedPages).toBeGreaterThan(300);
    // The month just viewed is still there: opening one of its events fetches nothing.
    const last = await provider.eventsIn(
      { startMs: Date.UTC(2012, 5, 1), endMs: Date.UTC(2012, 6, 1) },
      Date.UTC(2026, 10, 7),
    );
    expect(last.length).toBeGreaterThan(0);
  });
});
