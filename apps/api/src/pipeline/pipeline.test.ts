import { describe, expect, it } from 'vitest';
import { ProviderHealth } from '../providers/health';
import {
  parseSeenDate,
  type GdeltArticle,
  type NewsProvider,
  type PlaceHint,
} from '../providers/gdelt';
import { categorize } from './categorize';
import { clusterArticles } from './cluster';
import { extractEntities } from './entities';
import { runIngestion } from './ingest';
import { locationCandidates, resolveLocation, withHints } from './locate';
import { canonicalizeUrl, dedupeArticles, normalizeGdelt, normalizeRss } from './normalize';
import type { RssItem } from '../providers/rss';

const BASE = Date.UTC(2026, 9, 14, 6, 0, 0);
function seen(minutes: number): string {
  const d = new Date(BASE + minutes * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}00Z`;
}
function art(title: string, domain: string, minutes: number, path = title): GdeltArticle {
  return {
    url: `https://www.${domain}/${encodeURIComponent(path.toLowerCase().replace(/\s+/g, '-'))}?utm_source=x`,
    title,
    seendate: seen(minutes),
    domain,
    language: 'English',
    sourcecountry: 'United States',
    socialimage: 'https://img.example.com/x.jpg',
  };
}

describe('normalisation and dedupe', () => {
  it('canonicalises URLs and strips tracking parameters', () => {
    expect(canonicalizeUrl('http://WWW.Example.com/a/?utm_source=x&id=2#frag')).toBe(
      'https://www.example.com/a?id=2',
    );
    expect(canonicalizeUrl('javascript:alert(1)')).toBeNull();
  });
  it('parses GDELT seendate', () => {
    expect(parseSeenDate('20261014T060000Z')).toBe(BASE);
    expect(parseSeenDate('bad')).toBeNull();
  });
  it('drops malformed records and sanitises headlines', () => {
    const out = normalizeGdelt([
      art('<b>Quake</b> hits Sulawesi', 'reuters.com', 0),
      { ...art('x', 'a.com', 0), url: 'not a url' },
      { ...art('y', 'a.com', 0), seendate: 'garbage' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.headline).toBe('Quake hits Sulawesi');
    expect(out[0]!.source.name).toBe('Reuters');
    expect(out[0]!.source.rating.value).toBe('UNRATED');
  });
  it('removes exact and same-publisher near-duplicates but keeps other publishers', () => {
    const n = normalizeGdelt([
      art('Quake hits Sulawesi, dozens hurt', 'reuters.com', 0, 'a'),
      art('Quake hits Sulawesi, dozens hurt', 'reuters.com', 5, 'a'),
      art('Quake hits Sulawesi; dozens hurt', 'reuters.com', 6, 'b'),
      art('Quake hits Sulawesi, dozens hurt', 'apnews.com', 7, 'c'),
    ]);
    const d = dedupeArticles(n);
    expect(d).toHaveLength(2);
    expect(d.find((a) => a.domain === 'reuters.com')!.duplicates).toBe(2);
  });
});

describe('entities, location and category', () => {
  it('extracts places, countries, regions and acronyms deterministically', () => {
    const e = extractEntities(
      "Russian missile strike hits Kharkiv as UN urges restraint in Ukraine's east",
    );
    expect(e.places.map((p) => p.name)).toContain('Kharkiv');
    expect(e.countries).toContain('UKR');
    expect(e.demonyms).toContain('RUS');
    expect(e.organizations).toContain('United Nations');
    const lower = extractEntities('who will tell us what happened');
    expect(lower.organizations).toHaveLength(0);
    expect(lower.countries).toHaveLength(0);
    expect(
      extractEntities('Tensions rise in the South China Sea').regions.map((r) => r.name),
    ).toEqual(['South China Sea']);
  });
  it('prefers a specific place over the containing country', () => {
    const loc = resolveLocation([
      locationCandidates(extractEntities('Missile strike hits Kharkiv, Ukraine')),
    ]);
    expect(loc?.name).toMatch(/Kharkiv/);
    expect(loc?.precision).toBe('city');
  });
  it('does not invent a location when none is mentioned', () => {
    expect(
      resolveLocation([locationCandidates(extractEntities('Markets rally on rate cut hopes'))]),
    ).toBeNull();
  });
  describe('place names the headline uses for something else', () => {
    const where = (headline: string) =>
      resolveLocation([locationCandidates(extractEntities(headline))]);

    it('a surname is not a country, a first name not a city', () => {
      expect(where('Jim Jordan Becomes House Minority Leader in Shake-up')).toBeNull();
      expect(where('Michael Jordan buys stake in NASCAR team')).toBeNull();
      expect(where('Nancy Pelosi accepts Lifetime Achievement Award')).toBeNull();
      expect(where('Elizabeth Warren presses Fed on rates')).toBeNull();
      // Not David, Panama or George, South Africa.
      expect(where('David Lammy meets EU ministers')).toBeNull();
      expect(where('Anju Bobby George among four women elected')).toBeNull();
    });

    it('a place named like a person stays a place', () => {
      expect(where('San Antonio Spurs Win Title')?.name).toMatch(/San Antonio/);
      expect(where('Hurricane warning for George Town')?.name).toMatch(/George Town/);
      expect(where('Coastal flood advisory for Los Angeles County beaches')?.name).toMatch(
        /Los Angeles/,
      );
    });

    it('still finds those places when they are places', () => {
      expect(where("Jordan's King Abdullah meets EU leaders")?.countryCode).toBe('JOR');
      expect(where('Floods hit Nancy as river bursts its banks')?.name).toBe('Nancy, France');
      expect(where('Floods hit Nancy, France')?.name).toBe('Nancy, France');
      expect(where('Will Britain Rejoin the EU?')?.countryCode).toBe('GBR');
    });

    it('a US county is not the country it is named after', () => {
      expect(where('Lebanon County firefighters contain wind-driven brush fire')).toBeNull();
      expect(where('Strikes in southern Lebanon kill three')?.countryCode).toBe('LBN');
    });

    it('"Iran-linked", "US-led" say who, not where', () => {
      expect(
        where(
          'Treasury chief Scott Bessent relocates to military base after Iran-linked threats report',
        ),
      ).toBeNull();
      expect(where('US-led strikes hit targets in Iran')?.countryCode).toBe('IRN');
      expect(where('Russian-made drones shot down over Kyiv')?.name).toMatch(/Kyiv/);
      expect(where('Iran-Iraq border crossing reopens')?.countryCode).toMatch(/IRN|IRQ/);
    });
  });

  it('categorises headlines', () => {
    expect(categorize('Magnitude 6.8 earthquake strikes off Sulawesi').category).toBe('disaster');
    expect(categorize('Navy holds drills near Taiwan').category).toBe('military');
    expect(categorize('Ministers hold trade talks in Geneva').category).not.toBe('military');
  });
});

describe('clustering', () => {
  const titles = (c: ReturnType<typeof clusterArticles>[number]) =>
    c.members.map((m) => m.article.headline);

  it('groups different publishers covering the same event', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('Magnitude 6.8 earthquake strikes off Sulawesi, Indonesia', 'reuters.com', 0),
        art(
          "Strong quake hits Indonesia's Sulawesi island, tsunami warning issued",
          'apnews.com',
          20,
        ),
        art('Sulawesi earthquake kills at least 12, officials say', 'bbc.com', 90),
        art('Indonesia Sulawesi quake: rescuers search for survivors', 'aljazeera.com', 180),
      ]),
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.members).toHaveLength(4);
    expect(clusters[0]!.category).toBe('disaster');
  });

  it('keeps distinct attacks in different cities of the same country apart', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('Missile strike kills five in Kharkiv apartment block', 'reuters.com', 0),
        art('Drone attack hits Odesa port infrastructure', 'apnews.com', 30),
        art('Kharkiv strike: death toll rises to seven', 'bbc.com', 120),
        art('Odesa port damaged in overnight drone attack', 'kyivindependent.com', 140),
      ]),
    );
    expect(clusters).toHaveLength(2);
    for (const c of clusters) {
      const t = titles(c).join(' ');
      expect(t.includes('Kharkiv') && t.includes('Odesa')).toBe(false);
    }
  });

  it('separates unrelated stories that mention the same countries', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('China holds military drills near Taiwan', 'reuters.com', 0),
        art('Taiwan and China officials hold trade talks on tariffs', 'scmp.com', 10),
      ]),
    );
    expect(clusters).toHaveLength(2);
  });

  it('does not merge stories days apart', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('Flooding forces evacuations in Sylhet, Bangladesh', 'reuters.com', 0),
        art('Flooding forces evacuations in Sylhet, Bangladesh again', 'apnews.com', 60 * 24 * 4),
      ]),
    );
    expect(clusters).toHaveLength(2);
  });
});

describe('clustering earthquake reports by their magnitude', () => {
  const titles = (c: ReturnType<typeof clusterArticles>[number]) =>
    c.members.map((m) => m.article.headline);
  const placed = (a: GdeltArticle, ...places: PlaceHint[]): GdeltArticle => ({ ...a, places });
  const CALIFORNIA: PlaceHint = {
    name: 'California, United States',
    lat: 36.17,
    lon: -119.75,
    precision: 'region',
  };

  // Searching "earthquake mexico" listed this quake five times: its reports share few words.
  it('one quake told in different words is one story (the M6.8 off Chiapas, 30 Nov 2026)', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('M6.8 earthquake strikes near Julián Grajales, Mexico', 'cedarnews.net', 0),
        art(
          'Powerful 6.8-magnitude earthquake rocks Chiapas in southern Mexico, US Geological Survey says',
          'reuters.com',
          15,
        ),
        art('6.8-magnitude earthquake strikes southern Mexico', 'apnews.com', 30),
        art(
          'Mexico earthquake live: Magnitude 6.8 quake hits Chiapas as buildings evacuated',
          'independent.co.uk',
          30,
        ),
        art(
          'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
          'cnn.com',
          45,
        ),
        art(
          'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
          'latintimes.com',
          360,
        ),
        // Placed by GDELT in Chiapas, which the gazetteer does not know.
        placed(
          art(
            'Deep Magnitude 6.8 Earthquake Shakes Chiapas, Injuring Seven and Forcing More Than 1,000 Evacuations',
            'example.com',
            60 * 27,
          ),
          { name: 'Chiapas, Mexico', lat: 16.5, lon: -92.5, precision: 'region' },
        ),
      ]),
    );
    expect(clusters.map(titles)).toHaveLength(1);
    expect(clusters[0]!.members).toHaveLength(7);
  });

  it('reports of other quakes stay apart, however alike their words', () => {
    // One story on the live site held all of these (and 20 more), as one quake.
    const bot = [
      'M5.2 earthquake strikes near KURIL ISLANDS',
      'M5.2 earthquake strikes near southeast of Easter Island',
      'M5.4 earthquake strikes near El Palmarcito, Mexico',
      'M4.0 earthquake strikes near Marquelia, Mexico',
      'M4.0 earthquake strikes near Coyuca de Catalán, Mexico',
      'M3.0 earthquake strikes near Pica, Chile',
      'M3.0 earthquake strikes near Calama, Chile',
    ];
    const clusters = clusterArticles(
      normalizeGdelt(bot.map((t, i) => art(t, 'cedarnews.net', i * 40))),
    );
    expect(clusters.map(titles).sort()).toEqual(bot.map((t) => [t]).sort());
    // The same report again (another site, or the bot's repeat) is the same quake.
    const again = clusterArticles(
      normalizeGdelt([
        art('M3.0 earthquake strikes near Pica, Chile', 'cedarnews.net', 0),
        art('M3.0 earthquake strikes near Pica, Chile', 'quakewatch.example', 240),
      ]),
    );
    expect(again).toHaveLength(1);
  });

  it('an aftershock with its own magnitude is its own story; one with the main shock’s joins it', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art(
          'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
          'cnn.com',
          0,
        ),
        art('6.8-magnitude earthquake strikes southern Mexico', 'apnews.com', 20),
        art('Magnitude 5.1 aftershock rattles southern Mexico', 'reuters.com', 120),
        art("Mexico's 6.8 quake followed by dozens of aftershocks", 'bbc.com', 240),
        art('M5.0 earthquake strikes near Tiquisate, Guatemala', 'cedarnews.net', 150),
      ]),
    );
    expect(clusters.map(titles).sort((a, b) => b.length - a.length)).toEqual([
      [
        'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
        '6.8-magnitude earthquake strikes southern Mexico',
        "Mexico's 6.8 quake followed by dozens of aftershocks",
      ],
      ['Magnitude 5.1 aftershock rattles southern Mexico'],
      ['M5.0 earthquake strikes near Tiquisate, Guatemala'],
    ]);
  });

  it('a small quake placed by GDELT joins across wordings, not with one 280 km away', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        placed(
          art(
            'A magnitude 5 earthquake hits California, USGS says; no immediate reports of injuries',
            'apnews.com',
            0,
          ),
          CALIFORNIA,
        ),
        placed(
          art(
            'Flames erupt near LAX after magnitude 5.0 earthquake strikes off Southern California coast',
            'latimes.com',
            150,
          ),
          CALIFORNIA,
        ),
        placed(
          art('5.0 earthquake near Manhattan Beach rattles Southern California', 'ktla.com', 630),
          {
            name: 'Manhattan Beach, California, United States',
            lat: 33.88,
            lon: -118.41,
            precision: 'city',
          },
        ),
        placed(art('M4.0 earthquake strikes near Coyuca de Catalán, Mexico', 'cedarnews.net', 20), {
          name: 'Coyuca de Catalán, Guerrero, Mexico',
          lat: 18.33,
          lon: -100.7,
          precision: 'city',
        }),
        placed(art('M4.0 earthquake strikes near Marquelia, Mexico', 'cedarnews.net', 140), {
          name: 'Marquelia, Guerrero, Mexico',
          lat: 16.58,
          lon: -98.82,
          precision: 'city',
        }),
      ]),
    );
    expect(clusters.map((c) => c.members.length).sort()).toEqual([1, 1, 3]);
  });

  it('the word "earthquake" alone joins nothing', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        art('Earthquake rattles Southern California, no damage reported', 'latimes.com', 0),
        art('Earthquake shakes southern Mexico, no damage reported', 'apnews.com', 30),
        art('Earthquake in Japan: no tsunami warning issued', 'nhk.or.jp', 60),
      ]),
    );
    expect(clusters).toHaveLength(3);
  });
});

describe('amounts next to "quake" are no magnitude', () => {
  it('a story of an earthquake’s toll and aid stays one story', () => {
    // Updates over 20 hours; the third also counts survivors.
    const toll = clusterArticles(
      normalizeGdelt([
        art(
          'Turkey earthquake death toll rises above 2,000 as rescuers search rubble',
          'bbc.com',
          300,
        ),
        art(
          'Turkey earthquake death toll rises above 5,000 as rescuers search rubble in cold',
          'cnn.com',
          600,
        ),
        art(
          'Turkey earthquake death toll rises above 8,000; 1.5 million quake survivors in cold',
          'aljazeera.com',
          900,
        ),
        art(
          'Turkey earthquake death toll rises above 12,000 as rescuers search rubble in cold',
          'reuters.com',
          900 + 13 * 60,
        ),
        art(
          'Turkey earthquake death toll rises above 15,000 as rescuers search rubble',
          'apnews.com',
          900 + 20 * 60,
        ),
      ]),
    );
    expect(toll).toHaveLength(1);
    expect(toll[0]!.magnitudes).toEqual([]);
    const aid = clusterArticles(
      normalizeGdelt([
        art('UN says 2.3 million earthquake victims in Turkey need aid', 'un.org', 0),
        art('Turkey earthquake: 1.5 million quake survivors in tents', 'aljazeera.com', 200),
      ]),
    );
    expect(aid).toHaveLength(1);
  });
});

describe('ingestion run', () => {
  it('survives provider failure and records the error', async () => {
    const failing: NewsProvider = {
      name: 'gdelt',
      fetchRecent: async () => {
        throw new Error('boom');
      },
    };
    const health = new ProviderHealth();
    const { run, events } = await runIngestion({
      provider: failing,
      queries: ['q'],
      health,
      nowMs: BASE,
    });
    expect(events).toHaveLength(0);
    expect(run.errors[0]).toContain('boom');
    expect(health.get('gdelt').state).toBe('down');
  });

  it('builds located events with attached sources and confidence', async () => {
    const provider: NewsProvider = {
      name: 'gdelt',
      fetchRecent: async () => [
        art('Magnitude 6.8 earthquake strikes off Sulawesi, Indonesia', 'reuters.com', 0),
        art("Strong quake hits Indonesia's Sulawesi island", 'apnews.com', 20),
        art('Markets rally on rate cut hopes', 'wsj.com', 30),
      ],
    };
    const health = new ProviderHealth();
    const { run, events } = await runIngestion({
      provider,
      queries: ['q'],
      health,
      nowMs: BASE + 3_600_000,
    });
    expect(run.fetched).toBe(3);
    expect(events).toHaveLength(1); // the market story has no location and is not placed
    const ev = events[0]!.event;
    expect(ev.kind).toBe('news');
    expect(ev.isDemo).toBe(false);
    expect(ev.sourceCount).toBe(2);
    expect(ev.location.name).toMatch(/Sulawesi/);
    expect(ev.confidence).toBeGreaterThan(0.4);
    expect(ev.image?.cachingPermitted).toBe(false);
    expect(health.get('gdelt').state).toBe('ok');
  });
});

describe('normalizeRss', () => {
  const feed = {
    name: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    domain: 'bbc.co.uk',
    country: 'GB',
    language: 'en',
    verified: true,
  };
  const item = (over: Partial<RssItem> = {}): RssItem => ({
    title: 'Quake hits Sulawesi, dozens hurt',
    link: 'https://www.bbc.co.uk/news/world-123?utm_source=rss&utm_medium=feed#top',
    published: 'Tue, 14 Oct 2026 06:00:00 GMT',
    summary: '<p>A short <b>lede</b> about the quake.</p>',
    feed,
    ...over,
  });

  it('marks the origin, strips tracking and HTML, keeps the feed publisher', () => {
    const [a] = normalizeRss([item()], BASE + 3_600_000);
    expect(a!.origin).toBe('rss');
    expect(a!.url).toBe('https://www.bbc.co.uk/news/world-123');
    expect(a!.snippet).toBe('A short lede about the quake.');
    expect(a!.domain).toBe('bbc.co.uk');
    expect(a!.source.rating.value).toBe('UNRATED');
    expect(a!.publishedAtMs).toBe(BASE);
  });

  it('drops items without a usable date instead of stamping the fetch time', () => {
    expect(normalizeRss([item({ published: null })], BASE)).toHaveLength(0);
    expect(normalizeRss([item({ published: 'not a date' })], BASE)).toHaveLength(0);
  });

  it('drops items dated far in the future', () => {
    expect(normalizeRss([item({ published: 'Fri, 16 Oct 2026 06:00:00 GMT' })], BASE)).toHaveLength(
      0,
    );
  });

  it('truncates long headlines and snippets', () => {
    const [a] = normalizeRss(
      [{ ...item(), title: 'T'.repeat(900), summary: 'S'.repeat(900) }],
      BASE + 3_600_000,
    );
    expect(a!.headline.length).toBeLessThanOrEqual(400);
    expect(a!.snippet!.length).toBeLessThanOrEqual(300);
  });
});

describe('place hints from GDELT files', () => {
  const locate = (headline: string, hints: Parameters<typeof withHints>[0]) => {
    const e = extractEntities(headline);
    return resolveLocation([withHints(hints, locationCandidates(e), e)]);
  };

  it('prefers a hinted place over a country inside its name', () => {
    const where = locate('Competitive New Mexico House races draw big spending', [
      { name: 'New Mexico, United States', lat: 34.84, lon: -106.24, precision: 'region' },
    ]);
    expect(where?.name).toBe('New Mexico, United States');
  });

  it('names country hints from our own country list', () => {
    const where = locate('Bulgarians vote in presidential runoff election', [
      { name: 'Bulgarians', lat: 43, lon: 25, precision: 'country' },
    ]);
    expect(where).toMatchObject({ name: 'Bulgaria', countryCode: 'BGR', precision: 'country' });
  });

  it('names hinted towns "Town, Country" (US: "Town, State")', () => {
    expect(
      locate('Balochistan students protest in Turbat', [
        { name: 'Turbat, Punjab, Pakistan', lat: 26.0, lon: 63.05, precision: 'city' },
      ])?.name,
    ).toBe('Turbat, Pakistan');
    expect(
      locate('M4.3 earthquake strikes near Kasilof', [
        { name: 'Kasilof, Alaska, United States', lat: 60.34, lon: -151.27, precision: 'city' },
      ])?.name,
    ).toBe('Kasilof, Alaska');
  });

  it('drops hints GDELT made from a name the headline uses for something else', () => {
    const jordan = { name: 'Jordan', lat: 31.2, lon: 36.5, precision: 'country' as const };
    expect(locate('Jim Jordan Becomes House Minority Leader in Shake-up', [jordan])).toBeNull();
    expect(
      locate('Nancy Pelosi accepts Lifetime Achievement Award', [
        { name: 'Nancy, Lorraine, France', lat: 48.68, lon: 6.18, precision: 'city' },
      ]),
    ).toBeNull();
    expect(
      locate('Treasury chief relocates to military base after Iran-linked threats report', [
        { name: 'Iran', lat: 32, lon: 53, precision: 'country' },
      ]),
    ).toBeNull();
    // The county: not the country Lebanon, but its US namesake town is fine.
    const lebanonCounty = 'Lebanon County firefighters contain wind-driven brush fire';
    expect(
      locate(lebanonCounty, [{ name: 'Lebanon', lat: 33.9, lon: 35.9, precision: 'country' }]),
    ).toBeNull();
    expect(
      locate(lebanonCounty, [
        {
          name: 'Lebanon, Pennsylvania, United States',
          lat: 40.34,
          lon: -76.41,
          precision: 'city',
        },
      ])?.name,
    ).toBe('Lebanon, Pennsylvania');
    // A real mention still counts.
    expect(locate("Jordan's King Abdullah meets EU leaders", [jordan])?.countryCode).toBe('JOR');
  });

  it('keeps the headline lookup and its naming for a place it already knows', () => {
    const where = locate('Israeli airstrikes in Gaza kill eight', [
      { name: 'Gaza, Israel (General), Israel', lat: 31.42, lon: 34.33, precision: 'city' },
    ]);
    expect(where?.name).not.toMatch(/General/);
  });
});
