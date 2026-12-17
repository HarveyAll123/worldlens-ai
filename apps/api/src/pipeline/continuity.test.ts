import { describe, expect, it } from 'vitest';
import { toIso } from '@worldlens/shared';
import { MemoryRepository } from '../data/memory-repository';
import type { ListEventsQuery } from '../data/repository';
import type { PlaceHint } from '../providers/gdelt';
import { CONGRESS, copy, DC, ingestWindow as run, MIN, NOW, publisherOf } from '../testing/stories';
import {
  continueStories,
  duplicateCopies,
  headlineKey,
  keptPlace,
  type PriorEvent,
} from './continuity';

const HOUR = 60 * MIN;
const FLOODS = 'Floods hit Selangor as thousands are evacuated overnight';
const SELANGOR: PlaceHint = {
  name: 'Selangor, Malaysia',
  lat: 3.07,
  lon: 101.52,
  precision: 'region',
};

/** An event an earlier run stored (in the database: ids only, no article objects). */
function prior(id: string, articleIds: string[], o: Partial<PriorEvent> = {}): PriorEvent {
  return {
    id,
    title: CONGRESS,
    startMs: NOW - 200 * MIN,
    endMs: NOW - 100 * MIN,
    lat: DC.lat,
    lon: DC.lon,
    precision: 'city',
    countryCode: 'USA',
    articleIds: new Set(articleIds),
    sourceIds: new Set(articleIds.map(publisherOf)),
    ...o,
  };
}

const live: ListEventsQuery = {
  mode: 'live',
  timeMs: NOW,
  resolution: 'day',
  nowMs: NOW,
  bbox: null,
  kinds: ['news'],
  includeDemo: false,
  limit: 100,
};

const titled = async (repo: MemoryRepository, title: string) =>
  (await repo.listEvents(live)).events.filter((e) => e.title === title);

describe('one event per story across ingestion runs', () => {
  it('a story re-clustered with an earlier first article stays one event under its first id', async () => {
    const repo = new MemoryRepository();
    // The first run after a restart reads only the newest GDELT files…
    const first = await run([copy('apnews.com', 30), copy('wtop.com', 20), copy('kxan.com', 10)]);
    expect(first).toHaveLength(1);
    const id = first[0]!.event.id;
    await repo.replaceLiveNews(first, NOW);
    // …the next reads older ones too: the cluster's first article, and so its own id, change.
    const second = await run([
      copy('apnews.com', 30),
      copy('wtop.com', 20),
      copy('kxan.com', 10),
      copy('wral.com', 150),
      copy('kare11.com', 120),
    ]);
    expect(second[0]!.event.id).not.toBe(id);
    await repo.replaceLiveNews(second, NOW);

    const copies = await titled(repo, CONGRESS);
    expect(copies.map((e) => e.id)).toEqual([id]);
    expect(copies[0]).toMatchObject({ articleCount: 5, sourceCount: 5 });
    expect(copies[0]!.time.start).toBe(toIso(NOW - 150 * MIN));
  });

  it('as the window slides on, the story keeps its id, first report and coverage', async () => {
    const repo = new MemoryRepository();
    const before = await run([copy('apnews.com', 300), copy('wtop.com', 200)]);
    await repo.replaceLiveNews(before, NOW);
    // The 300-minute copy has left the window; another outlet reported since.
    await repo.replaceLiveNews(await run([copy('wtop.com', 200), copy('kxan.com', 10)]), NOW);

    const [story, ...more] = await titled(repo, CONGRESS);
    expect(more).toHaveLength(0);
    expect(story!.id).toBe(before[0]!.event.id);
    expect(story).toMatchObject({ articleCount: 3, sourceCount: 3 });
    expect(story!.time.start).toBe(toIso(NOW - 300 * MIN));
    expect(await repo.getArticles(story!.id, NOW)).toHaveLength(3);
  });

  it('copies left by earlier runs are merged into the one that goes on; their ids lead there', async () => {
    const repo = new MemoryRepository();
    const reworded = 'Congress returns to a changed Washington after election wipeout for GOP';
    const one = await run([copy('apnews.com', 90)]);
    await repo.replaceLiveNews(one, NOW);
    // Another wording, no article in common: a second copy of the story.
    const two = await run([copy('wtop.com', 40, reworded)]);
    await repo.replaceLiveNews(two, NOW);
    expect((await repo.listEvents(live)).events).toHaveLength(2);

    // A run that sees both clusters them together.
    await repo.replaceLiveNews(
      await run([copy('apnews.com', 90), copy('wtop.com', 40, reworded)]),
      NOW,
    );
    const events = (await repo.listEvents(live)).events;
    expect(events.map((e) => e.id)).toEqual([one[0]!.event.id]);
    expect(events[0]).toMatchObject({ articleCount: 2, sourceCount: 2 });
    // An open card or a link in a chat to the merged copy still finds the story.
    expect((await repo.getEvent(two[0]!.event.id, NOW))?.id).toBe(one[0]!.event.id);
    expect(await repo.getArticles(two[0]!.event.id, NOW)).toHaveLength(2);
  });

  it('the stored copies a run continues add up: earliest start, all articles and sources', async () => {
    const [story] = await run([
      copy('apnews.com', 30),
      copy('wtop.com', 20),
      copy('kxan.com', 10),
      copy('wral.com', 150),
    ]);
    const { events, mergedInto } = continueStories(
      [story!],
      [
        prior('news-stored-first', ['art-apnews.com-30', 'art-wtop.com-20'], {
          startMs: NOW - 30 * MIN,
          endMs: NOW - 20 * MIN,
        }),
        // Its other article left the window; the one it still has is in this cluster.
        prior('news-stored-again', ['art-kxan.com-10', 'art-gone.com-900'], {
          startMs: NOW - 900 * MIN,
          endMs: NOW - 10 * MIN,
        }),
      ],
    );
    const e = events[0]!;
    expect(e.event.id).toBe('news-stored-first');
    expect([...mergedInto]).toEqual([['news-stored-again', 'news-stored-first']]);
    expect(e.carriedArticleIds).toEqual(['art-gone.com-900']);
    expect(e.event.articleCount).toBe(5);
    // Its four outlets and gone.com.
    expect(e.event.sourceCount).toBe(5);
    expect(e.event.importance).toBe(3);
    expect(e.event.time.start).toBe(toIso(NOW - 900 * MIN));
  });

  it('the same specific headline at the same place within 72 hours goes on without shared articles', async () => {
    // After a restart the window refills from the newest file: nothing in common with the copy
    // stored before, only the headline.
    const [story] = await run([copy('kxan.com', 10)]);
    const stored = prior('news-before-restart', ['art-apnews.com-400'], {
      startMs: NOW - 400 * MIN,
      endMs: NOW - 400 * MIN,
    });
    const e = continueStories([story!], [stored]).events[0]!;
    expect(e.event.id).toBe('news-before-restart');
    expect(e.carriedArticleIds).toEqual(['art-apnews.com-400']);
    expect(e.event.articleCount).toBe(2);
    // GDELT places "Washington" in the city or in the state: the same country is enough then.
    const state = prior('news-in-the-state', [], {
      lat: 47.4,
      lon: -120.5,
      precision: 'region',
    });
    expect(continueStories([story!], [state]).events[0]!.event.id).toBe('news-in-the-state');
  });

  it('a short, distant or old headline match is another story', async () => {
    const [story] = await run([copy('kxan.com', 10)]);
    const id = story!.event.id;
    const goesOn = (p: PriorEvent) => continueStories([story!], [p]).events[0]!.event.id !== id;
    expect(goesOn(prior('news-london', [], { lat: 51.5, lon: -0.13, countryCode: 'GBR' }))).toBe(
      false,
    );
    expect(goesOn(prior('news-seattle', [], { lat: 47.6, lon: -122.33 }))).toBe(false);
    expect(
      goesOn(
        prior('news-last-week', [], { startMs: NOW - 4 * 24 * HOUR, endMs: NOW - 4 * 24 * HOUR }),
      ),
    ).toBe(false);
    const [short] = await run([copy('kxan.com', 10, 'Live updates')]);
    const stored = prior('news-live-updates', [], { title: 'Live updates' });
    expect(continueStories([short!], [stored]).events[0]!.event.id).toBe(short!.event.id);
  });

  it('the cluster holding most of an earlier event goes on with it, not one with a stray article', async () => {
    const events = await run([
      copy('apnews.com', 30),
      copy('wtop.com', 20),
      copy('kxan.com', 10),
      copy('reuters.com', 25, FLOODS, SELANGOR),
    ]);
    const congress = events.find((b) => b.event.title === CONGRESS)!;
    const floods = events.find((b) => b.event.title === FLOODS)!;
    // Two of its three articles went to the Congress cluster, one to the floods cluster — and
    // its id is the one the floods cluster would take for itself.
    const stored = prior(floods.event.id, [
      'art-apnews.com-30',
      'art-wtop.com-20',
      'art-reuters.com-25',
    ]);
    const { events: out, mergedInto } = continueStories(events, [stored]);
    const ids = out.map((b) => b.event.id);
    expect(ids[events.indexOf(congress)]).toBe(floods.event.id);
    expect(ids[events.indexOf(floods)]).not.toBe(floods.event.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(mergedInto.size).toBe(0);
  });

  it('new stories keep their own ids', async () => {
    const events = await run([copy('kxan.com', 10), copy('reuters.com', 25, FLOODS, SELANGOR)]);
    const { events: out, mergedInto } = continueStories(events, [
      prior('news-unrelated', ['art-other.com-5'], {
        title: 'Parliament passes the budget in Canberra',
      }),
    ]);
    expect(out.map((b) => b.event.id)).toEqual(events.map((b) => b.event.id));
    expect(out.every((b) => b.carriedArticleIds.length === 0)).toBe(true);
    expect(mergedInto.size).toBe(0);
  });

  it('headline keys ignore case, accents and punctuation; short headlines have none', () => {
    expect(headlineKey('Floods hit Selangor – 3,000 evacuated')).toBe(
      'floods hit selangor 3 000 evacuated',
    );
    expect(headlineKey('São Paulo protesters march downtown again')).toBe(
      'sao paulo protesters march downtown again',
    );
    expect(headlineKey('Live updates')).toBeNull();
  });
});

describe('copies stored before stories kept their ids', () => {
  it('are grouped under the copy with the most articles', () => {
    const into = duplicateCopies([
      prior('news-kept', ['art-a.com-1', 'art-b.com-2', 'art-c.com-3', 'art-d.com-4']),
      // All its articles are in the kept one.
      prior('news-subset', ['art-b.com-2', 'art-c.com-3']),
      // Another wording; half its articles are in the kept one.
      prior('news-reworded', ['art-d.com-4', 'art-e.com-5'], {
        title: 'Congress is back in a Washington changed by the midterms',
      }),
      // No article in common, but the same headline close by.
      prior('news-same-headline', ['art-f.com-6'], {
        startMs: NOW - 30 * HOUR,
        endMs: NOW - 29 * HOUR,
      }),
    ]);
    expect(Object.fromEntries(into)).toEqual({
      'news-subset': 'news-kept',
      'news-reworded': 'news-kept',
      'news-same-headline': 'news-kept',
    });
  });

  it('a stray shared article, or the same headline a month apart, is not one story', () => {
    const into = duplicateCopies([
      prior('news-congress', ['art-a.com-1', 'art-b.com-2', 'art-c.com-3', 'art-d.com-4']),
      prior('news-budget', ['art-a.com-1', 'art-x.com-1', 'art-y.com-1', 'art-z.com-1'], {
        title: 'Parliament passes the budget in Canberra after a long night',
      }),
      prior('news-last-month', ['art-g.com-7'], {
        startMs: NOW - 30 * 24 * HOUR,
        endMs: NOW - 30 * 24 * HOUR,
      }),
    ]);
    expect(into.size).toBe(0);
  });
});

describe('earthquake stories', () => {
  /** Where the live site stored the copies of 28 Nov – 2 Dec 2026, as a prior's fields. */
  const at = (
    lat: number,
    lon: number,
    precision: PriorEvent['precision'],
    countryCode: string | null,
    locationName: string,
  ) => ({ lat, lon, precision, countryCode, locationName });
  const MEXICO = at(23.92, -102.29, 'country', 'MEX', 'Mexico');
  const MEXICO_HINT: PlaceHint = { name: 'Mexico', lat: 23.92, lon: -102.29, precision: 'country' };

  it('a run’s story of a quake goes on with stored copies worded otherwise (M6.8, Mexico)', async () => {
    // Stored by earlier runs: no article in common with this run and other headlines.
    const first = prior('news-f96cba08b11575', ['art-x.com-1', 'art-x.com-2', 'art-x.com-3'], {
      title: 'Powerful Magnitude 6.8 Earthquake Rocks Mexico',
      startMs: NOW - 600 * MIN,
      endMs: NOW - 345 * MIN,
      ...MEXICO,
    });
    const chiapas = prior('news-4c20e467b1479b', ['art-y.com-4'], {
      title:
        'Powerful 6.8-magnitude earthquake rocks Chiapas in southern Mexico, US Geological Survey says',
      startMs: NOW - 585 * MIN,
      endMs: NOW - 585 * MIN,
      ...MEXICO,
    });
    // Another quake the same afternoon, next door.
    const guatemala = prior('news-cd3880336cc3d5', ['art-z.com-5'], {
      title: 'M5.0 earthquake strikes near Tiquisate, Guatemala',
      startMs: NOW - 450 * MIN,
      endMs: NOW - 450 * MIN,
      ...at(14.98, -90.5, 'country', 'GTM', 'Guatemala'),
    });
    const built = await run([
      copy('apnews.com', 345, '6.8-magnitude earthquake strikes southern Mexico', MEXICO_HINT),
      copy('nbcnews.com', 330, '6.8-magnitude earthquake strikes southern Mexico', MEXICO_HINT),
      copy('reuters.com', 300, 'Magnitude 6.8 earthquake hits southern Mexico', MEXICO_HINT),
    ]);
    expect(built).toHaveLength(1);
    const { events, mergedInto } = continueStories(built, [first, chiapas, guatemala]);
    const e = events[0]!;
    expect(e.event.id).toBe(first.id);
    expect([...mergedInto]).toEqual([[chiapas.id, first.id]]);
    expect(e.event.time.start).toBe(toIso(NOW - 600 * MIN));
    expect(e.carriedArticleIds).toEqual([
      'art-x.com-1',
      'art-x.com-2',
      'art-x.com-3',
      'art-y.com-4',
    ]);
  });

  it('a bot’s headline the next day is another quake; hours later it is the same report', async () => {
    // A news bot's "M3.5 … Las Tablas" chained quakes of six days into one story.
    const headline = 'M3.5 earthquake strikes near Las Tablas, Panama';
    const panama: PlaceHint = { name: 'Panama', lat: 8.42, lon: -80.11, precision: 'country' };
    const stored = (minutesAgo: number) =>
      prior('news-cea8f91c5b138b', ['art-cedarnews.net-2000'], {
        title: headline,
        startMs: NOW - minutesAgo * MIN,
        endMs: NOW - minutesAgo * MIN,
        ...at(panama.lat, panama.lon, 'country', 'PAN', 'Panama'),
      });
    const [today] = await run([copy('cedarnews.net', 30, headline, panama)]);
    expect(continueStories([today!], [stored(26 * 60)]).events[0]!.event.id).toBe(today!.event.id);
    expect(continueStories([today!], [stored(5 * 60)]).events[0]!.event.id).toBe(
      'news-cea8f91c5b138b',
    );
  });

  it('copies stored on the live site are grouped by quake, however worded', () => {
    const MEXICO_CITY = at(19.444, -99.133, 'city', 'MEX', 'Mexico City, Mexico');
    // Chiapas, stored with Guatemala's country code.
    const CHIAPAS = at(16.5, -91.75, 'city', 'GTM', 'Chiapas, Mexico');
    const ALASKA = at(61.385, -152.268, 'region', 'USA', 'Alaska, United States');
    const copyOf = (
      id: string,
      title: string,
      start: string,
      end: string | null,
      where: ReturnType<typeof at>,
      articles: number,
    ) =>
      prior(
        id,
        Array.from({ length: articles }, (_, i) => `art-${id}.com-${i}`),
        { title, startMs: Date.parse(start), endMs: Date.parse(end ?? start), ...where },
      );
    const into = duplicateCopies([
      // The M6.8 off Chiapas, 30 Nov 2026 14:15 UTC.
      copyOf(
        'news-f96cba08b11575',
        'Powerful Magnitude 6.8 Earthquake Rocks Mexico',
        '2026-11-30T14:15:00Z',
        '2026-11-30T18:30:00Z',
        MEXICO,
        146,
      ),
      copyOf(
        'news-778e5cd5dd941a',
        '6.8-magnitude earthquake strikes southern Mexico',
        '2026-11-30T18:30:00Z',
        '2026-11-30T22:30:00Z',
        MEXICO,
        46,
      ),
      copyOf(
        'news-db9b0ec7008da2',
        'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
        '2026-11-30T20:15:00Z',
        null,
        MEXICO_CITY,
        1,
      ),
      copyOf(
        'news-41f8e6d268785c',
        'Mexico earthquake: Mexico earthquake: 6.8 magnitude quake rocks Mexico days after earthquakes in Alaska and California, tremors felt in Guatemala',
        '2026-11-30T16:30:00Z',
        null,
        at(14.98, -90.5, 'country', 'GTM', 'Guatemala'),
        2,
      ),
      copyOf(
        'news-8be53134c7afa9',
        'Deep Magnitude 6.8 Earthquake Shakes Chiapas, Injuring Seven and Forcing More Than 1,000 Evacuations',
        '2026-12-01T17:45:00Z',
        null,
        CHIAPAS,
        1,
      ),
      copyOf(
        'news-926189d9dd2a8a',
        '6.8-Magnitude Earthquake Strikes Southern Mexico as Seismic Activity Continues Along the Pacific Ring of Fire',
        '2026-12-02T15:15:00Z',
        null,
        MEXICO,
        1,
      ),
      // The M7.4 off Alaska's Aleutians, 30 Nov 2026 03:45 UTC: first reported as M7.5.
      copyOf(
        'news-b30cbed9bc69d9',
        'Tsunami alerts cancelled for Alaska after magnitude 7.4 Aleutians quake, US warning centre says',
        '2026-11-30T04:00:00Z',
        '2026-11-30T13:30:00Z',
        ALASKA,
        116,
      ),
      copyOf(
        'news-ed2b746308f399',
        'No tsunami threat to B.C. after 7.4M earthquake southeast of Alaska',
        '2026-11-30T04:30:00Z',
        '2026-11-30T09:00:00Z',
        ALASKA,
        34,
      ),
      copyOf(
        'news-d41af3c2a5d9b5',
        'M7.5 earthquake strikes near Attu Station, Alaska',
        '2026-11-30T03:45:00Z',
        null,
        ALASKA,
        1,
      ),
      copyOf(
        'news-17a46172b03c0d',
        'M7.4 earthquake sparks tsunami alerts in western Aleutians, Attu to Samalga Pass',
        '2026-11-30T09:00:00Z',
        null,
        at(52.938, 173.238, 'city', 'RUS', 'Attu, Alaska'),
        1,
      ),
      copyOf(
        'news-ec24cb69a1b7b3',
        'Tsunami threat to Hawaii under evaluation after magnitude 7.4 earthquake hits off Alaska',
        '2026-11-30T04:45:00Z',
        null,
        at(21.11, -157.531, 'region', 'USA', 'Hawaii, United States'),
        1,
      ),
      // Other stories: no magnitude, several quakes, another quake.
      copyOf(
        'news-4dcdefcc80006f',
        'Mexico earthquake: Pemex halts Salina Cruz refinery operations as thick smoke billows from plant | Watch',
        '2026-11-30T15:30:00Z',
        null,
        MEXICO,
        1,
      ),
      copyOf(
        'news-97e7d9dd292780',
        "Earthquakes have rattled California, Alaska and Mexico in 3 days. Here's what's going on",
        '2026-12-01T05:15:00Z',
        '2026-12-01T14:15:00Z',
        MEXICO,
        16,
      ),
      copyOf(
        'news-e04a4f00550d05',
        'M4.0 earthquake strikes near Coacotla, Mexico',
        '2026-12-02T05:30:00Z',
        '2026-12-04T10:15:00Z',
        MEXICO,
        18,
      ),
      copyOf(
        'news-c23429574e0fbd',
        "Magnitude 5.4 earthquake strikes Alaska's Rat Islands in the Aleutians",
        '2026-11-30T04:30:00Z',
        '2026-11-30T09:45:00Z',
        at(51.788, 178.303, 'city', 'RUS', 'Rat Islands, Alaska'),
        9,
      ),
      copyOf(
        'news-89f4cd1d2825f3',
        "Magnitude 6.2 earthquake strikes Russia's Kamchatka Peninsula",
        '2026-11-29T02:30:00Z',
        null,
        at(58.25, 44.69, 'country', 'RUS', 'Russia'),
        1,
      ),
      // Two M5.1s 3.5 hours and 2,300 km apart: the Rat Islands copy carries Russia's code from
      // the box lookup (Russia's box spans the globe), the Kuril'sk one is placed only by Russia.
      copyOf(
        'news-ac4d5fe717547a',
        "Magnitude 5.1 Earthquake Strikes Rat Islands in Alaska's Aleutians",
        '2026-12-02T07:15:00Z',
        null,
        at(51.788, 178.303, 'city', 'RUS', 'Rat Islands, Alaska'),
        1,
      ),
      copyOf(
        'news-7df806a81724f5',
        "M5.1 earthquake strikes near Kuril'sk, Russia",
        '2026-12-02T10:45:00Z',
        null,
        at(58.25, 44.69, 'country', 'RUS', 'Russia'),
        1,
      ),
    ]);
    const mexico = 'news-f96cba08b11575';
    const alaska = 'news-b30cbed9bc69d9';
    // The copies placed in Guatemala and Hawaii, 1,600 and 4,400 km from Mexico and Alaska, are
    // placed where the quake was felt or its tsunami feared: their titles say where it struck.
    expect(Object.fromEntries(into)).toEqual({
      'news-41f8e6d268785c': mexico,
      'news-778e5cd5dd941a': mexico,
      'news-db9b0ec7008da2': mexico,
      'news-8be53134c7afa9': mexico,
      'news-926189d9dd2a8a': mexico,
      'news-ed2b746308f399': alaska,
      'news-d41af3c2a5d9b5': alaska,
      'news-17a46172b03c0d': alaska,
      'news-ec24cb69a1b7b3': alaska,
    });
  });

  it('a story kept on its country’s label point is shown where its copies place it', () => {
    const MEXICO_CITY = at(19.444, -99.133, 'city', 'MEX', 'Mexico City, Mexico');
    // Chiapas, stored with Guatemala's country code.
    const CHIAPAS = at(16.5, -91.75, 'city', 'GTM', 'Chiapas, Mexico');
    const TAPACHULA = at(14.9, -92.267, 'city', 'MEX', 'Tapachula, Mexico');
    const OAXACA = at(17.06, -96.72, 'region', 'MEX', 'Oaxaca, Mexico');
    const story = (
      id: string,
      title: string,
      n: number,
      where: ReturnType<typeof at>,
      confidence: number,
    ) =>
      prior(
        id,
        Array.from({ length: n }, (_, i) => `art-${id}.com-${i}`),
        { title, ...where, locationConfidence: confidence },
      );
    // The live copies, as stored.
    const kept = story(
      'news-f96cba08b11575',
      'Powerful Magnitude 6.8 Earthquake Rocks Mexico',
      146,
      MEXICO,
      0.56,
    );
    const metro = story(
      'news-db9b0ec7008da2',
      'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
      1,
      MEXICO_CITY,
      0.75,
    );
    const chiapas = story(
      'news-8be53134c7afa9',
      'Deep Magnitude 6.8 Earthquake Shakes Chiapas, Injuring Seven and Forcing More Than 1,000 Evacuations',
      1,
      CHIAPAS,
      0.8,
    );
    const copies = [
      story(
        'news-778e5cd5dd941a',
        '6.8-magnitude earthquake strikes southern Mexico',
        46,
        MEXICO,
        0.47,
      ),
      metro,
      chiapas,
      story(
        'news-926189d9dd2a8a',
        '6.8-Magnitude Earthquake Strikes Southern Mexico as Seismic Activity Continues Along the Pacific Ring of Fire',
        1,
        MEXICO,
        0.6,
      ),
    ];
    // Chiapas: the metro's copy is placed where the quake was felt.
    expect(keptPlace(kept, copies)).toEqual({
      name: 'Chiapas, Mexico',
      lat: 16.5,
      lon: -91.75,
      precision: 'city',
      countryCode: 'MEX',
      confidence: 0.48,
    });
    // However many articles it has, and however sure its place.
    const busyMetro = {
      ...metro,
      articleIds: new Set(['m1', 'm2', 'm3']),
      locationConfidence: 0.9,
    };
    expect(keptPlace(kept, [chiapas, busyMetro])).toMatchObject({ name: 'Chiapas, Mexico' });
    // More articles in copies that say the quake struck Mexico City: there.
    const shook = story(
      'news-shook',
      'Magnitude 6.8 earthquake shakes Mexico City',
      3,
      MEXICO_CITY,
      0.75,
    );
    expect(keptPlace(kept, [...copies, shook])).toMatchObject({ name: 'Mexico City, Mexico' });
    // Two places named alike: a quake struck one, and Mexico's label point is neither. The
    // more precise goes first, then the surer.
    const tapachula = story(
      'news-tapachula',
      'M6.8 earthquake strikes near Tapachula, Mexico',
      1,
      TAPACHULA,
      0.75,
    );
    expect(keptPlace(kept, [chiapas, tapachula])).toMatchObject({ name: 'Chiapas, Mexico' });
    expect(keptPlace(kept, [tapachula, chiapas])).toMatchObject({ name: 'Chiapas, Mexico' });
    const shookOnce = { ...shook, articleIds: new Set(['s1']) };
    expect(keptPlace(kept, [shookOnce, chiapas])).toMatchObject({ name: 'Chiapas, Mexico' });
    const region = story('news-oaxaca', 'M6.8 earthquake strikes Oaxaca', 1, OAXACA, 0.9);
    expect(keptPlace(kept, [region, tapachula])).toMatchObject({ name: 'Tapachula, Mexico' });
    // Another story's places named alike leave it in its country: floods in two cities.
    const floods = (id: string, where: ReturnType<typeof at>) =>
      story(id, 'Floods hit Mexico as rivers burst their banks', 1, where, 0.75);
    const rains = { ...kept, title: 'Floods hit Mexico as rivers burst their banks' };
    expect(
      keptPlace(rains, [floods('news-f1', MEXICO_CITY), floods('news-f2', TAPACHULA)]),
    ).toBeNull();
    // A place in another country does not move it, and a story placed in a town stays there.
    const guatemala = story(
      'news-41f8e6d268785c',
      'Mexico earthquake: 6.8 magnitude quake rocks Mexico, tremors felt in Guatemala',
      2,
      at(14.6, -90.5, 'city', 'GTM', 'Guatemala City, Guatemala'),
      0.8,
    );
    expect(keptPlace(kept, [copies[0]!, guatemala])).toBeNull();
    expect(keptPlace(metro, [kept, chiapas])).toBeNull();
  });

  it('two great quakes of one magnitude, a day and an ocean apart, are two stories', async () => {
    // A Peru M8.0, then an Alaska M8.0 whose title names Alaska for its tsunami warning: a
    // tsunami is feared where a quake strikes too.
    const PERU = at(-12.05, -77.05, 'city', 'PER', 'Lima, Peru');
    const ALASKA = at(61.385, -152.268, 'region', 'USA', 'Alaska, United States');
    const story = (id: string, title: string, hoursAgo: number, where: ReturnType<typeof at>) =>
      prior(
        id,
        [1, 2, 3].map((i) => `art-${id}.com-${i}`),
        { title, startMs: NOW - hoursAgo * HOUR, endMs: NOW - (hoursAgo - 1) * HOUR, ...where },
      );
    const peru = story(
      'news-peru',
      'Magnitude 8.0 earthquake strikes Peru, buildings damaged in Lima',
      30,
      PERU,
    );
    const alaska = story(
      'news-alaska',
      'Tsunami warning for Alaska after magnitude 8.0 quake',
      6,
      ALASKA,
    );
    expect(duplicateCopies([peru, alaska]).size).toBe(0);
    const alaskaHint: PlaceHint = {
      name: 'Alaska, United States',
      lat: 61.385,
      lon: -152.268,
      precision: 'region',
    };
    const lima: PlaceHint = {
      name: 'Lima, Lima, Peru',
      lat: -12.05,
      lon: -77.05,
      precision: 'city',
    };
    const tsunami = 'Tsunami warning for Alaska after magnitude 8.0 quake';
    const fromAlaska = await run([
      copy('apnews.com', 120, tsunami, alaskaHint),
      copy(
        'ktuu.com',
        100,
        'Alaska orders evacuations after 8.0 quake triggers tsunami warning',
        alaskaHint,
      ),
    ]);
    const fromPeru = await run([
      copy('reuters.com', 120, 'M8.0 earthquake strikes near Lima, Peru', lima),
      copy('rpp.pe', 100, 'M8.0 earthquake strikes near Lima, Peru', lima),
    ]);
    expect(fromAlaska).toHaveLength(1);
    expect(fromPeru).toHaveLength(1);
    for (const [built, stored] of [
      [fromAlaska, peru],
      [fromPeru, alaska],
    ] as const) {
      const { events, mergedInto } = continueStories(built, [stored]);
      expect(events[0]!.event.id).toBe(built[0]!.event.id);
      expect(mergedInto.size).toBe(0);
    }
    // And Alaska's story goes on with its own stored copy.
    expect(continueStories(fromAlaska, [alaska]).events[0]!.event.id).toBe(alaska.id);
  });

  // Reuters' "…, US Geological Survey says" made the United States a country both named.
  const FERNDALE = at(40.58, -124.26, 'city', 'USA', 'Ferndale, California');
  it('quakes of one magnitude far apart are not one, whatever countries they name', async () => {
    const stored = (id: string, title: string, hoursAgo: number, where: ReturnType<typeof at>) =>
      prior(id, [`art-${id}.com-1`, `art-${id}.com-2`, `art-${id}.com-3`], {
        title,
        startMs: NOW - hoursAgo * HOUR,
        endMs: NOW - (hoursAgo - 2) * HOUR,
        ...where,
      });
    const california = stored(
      'news-ca',
      'M6.1 earthquake strikes near Ferndale, California',
      30,
      FERNDALE,
    );
    const tonga = stored(
      'news-to',
      'Magnitude 6.0 earthquake strikes Tonga, US Geological Survey says',
      0,
      at(-21.13, -175.2, 'city', 'TON', "Nuku'alofa, Tonga"),
    );
    expect(duplicateCopies([california, tonga]).size).toBe(0);
    // A run with only the California quake does not take on the stored Japan story.
    const japan = stored(
      'news-japan60',
      'Magnitude 6.0 earthquake strikes off Japan, US Geological Survey says',
      40,
      at(36.14, 138.44, 'country', 'JPN', 'Japan'),
    );
    const ferndale: PlaceHint = {
      name: 'Ferndale, California, United States',
      lat: 40.58,
      lon: -124.26,
      precision: 'city',
    };
    const built = await run([
      copy('cedarnews.net', 120, 'M6.1 earthquake strikes near Ferndale, California', ferndale),
      copy(
        'latimes.com',
        90,
        'Magnitude 6.1 earthquake shakes Northern California coast, no major damage',
        { name: 'California, United States', lat: 36.17, lon: -119.75, precision: 'region' },
      ),
    ]);
    expect(built).toHaveLength(1);
    const { events, mergedInto } = continueStories(built, [japan]);
    expect(events[0]!.event.id).toBe(built[0]!.event.id);
    expect(events[0]!.carriedArticleIds).toEqual([]);
    expect(mergedInto.size).toBe(0);
  });
});
