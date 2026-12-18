import { describe, expect, it } from 'vitest';
import type { GdeltArticle } from '../providers/gdelt';
import { placesInHeadline } from '../providers/gdelt-files';
import { buildEventFromCluster } from './build-events';
import { clusterArticles } from './cluster';
import { extractEntities } from './entities';
import {
  countryInName,
  locationCandidates,
  resolveLocation,
  storyLocation,
  withHints,
} from './locate';
import { normalizeGdelt } from './normalize';

/**
 * GKG 2.1 enhanced locations (type#name#country#adm1#adm2#lat#lon#feature#offset) for the
 * magnitude 6.8 earthquake in Chiapas on 30 Nov 2026. GDELT typed Chiapas as a town at
 * (16.5, -91.75), a point inside Guatemala's bounding box; WorldLens showed the story on
 * Mexico's label point, 1,400 km away.
 */
const GKG = {
  mexico: '1#Mexico#MX#MX##23#-102#MX#120',
  chiapas: '4#Chiapas, Chiapas, Mexico#MX#MX05##16.5#-91.75#-1#200',
  chiapasState: '5#Chiapas, Mexico#MX#MX05##16.5#-92.5#MX05#200',
  tapachula: '4#Tapachula, Chiapas, Mexico#MX#MX05##14.9#-92.2667#-1#300',
  mexicoCity: '4#Mexico City, Distrito Federal, Mexico#MX#MX09##19.4342#-99.1386#-1#400',
  guatemalaCity: '4#Guatemala City, Guatemala, Guatemala#GT#GT07##14.6211#-90.5269#-1#500',
  california: '2#California, United States#US#USCA##36.17#-119.746#CA#600',
  alaska: '2#Alaska, United States#US#USAK##61.385#-152.268#AK#700',
  jal: '3#Jal, New Mexico, United States#US#USNM##32.11#-103.19#1#800',
  pakistan: '1#Pakistan#PK#PK##30#70#PK#100',
  karachi: '4#Karachi, Sindh, Pakistan#PK#PK05##24.8667#67.05#-1#200',
  lahore: '4#Lahore, Punjab, Pakistan#PK#PK04##31.5497#74.3436#-1#300',
  china: '1#China#CH#CH##35#105#CH#400',
  japan: '1#Japan#JA#JA##36#138#JA#100',
  russia: '1#Russia#RS#RS##60#100#RS#500',
  kamchatka: '5#Kamchatka, Russia#RS#RS92##56#160#RS92#300',
  gannavaram: '4#Gannavaram, Andhra Pradesh, India#IN#IN02##16.5412#80.8022#-1#100',
  samoa: '1#Samoa#WS#WS##-13.8#-172.133#WS#100',
  chile: '1#Chile#CI#CI##-30#-71#CI#100',
};
const ROCKS_MEXICO = 'Powerful Magnitude 6.8 Earthquake Rocks Mexico';
const ROCKS_CHIAPAS =
  'Powerful 6.8-magnitude earthquake rocks Chiapas in southern Mexico, US Geological Survey says';

/** One article's candidates: its headline and the places GDELT found in it that it names. */
function candidates(headline: string, gkg: string[]) {
  const e = extractEntities(headline);
  return withHints(placesInHeadline(gkg.join(';'), headline), locationCandidates(e), e);
}
/** Where a story of these articles is shown. */
const locate = (...articles: [string, string[]][]) =>
  storyLocation(articles.map(([headline, gkg]) => candidates(headline, gkg)));
/** Where clustering places it. */
const grouped = (...articles: [string, string[]][]) =>
  resolveLocation(articles.map(([headline, gkg]) => candidates(headline, gkg)));

let n = 0;
/** A GKG-file article in the DOC API's shape, `minutes` after 14:00 on 30 Nov 2026. */
function article(headline: string, gkg: string[], minutes = 0, sourcecountry?: string) {
  const places = placesInHeadline(gkg.join(';'), headline);
  const t = new Date(Date.UTC(2026, 10, 30, 14, minutes));
  const p = (x: number) => String(x).padStart(2, '0');
  return {
    url: `https://station${++n}.example.com/news/quake`,
    title: headline,
    seendate: `20261130T${p(t.getUTCHours())}${p(t.getUTCMinutes())}00Z`,
    domain: `station${n}.example.com`,
    language: 'English',
    sourcecountry: sourcecountry ?? null,
    socialimage: null,
    ...(places.length ? { places } : {}),
  } satisfies GdeltArticle;
}
const NOW = Date.UTC(2026, 10, 30, 19, 30);

describe('placing a story where it happens', () => {
  it('a place inside the country the headline names wins over that country', () => {
    expect(locate([ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapasState]])).toMatchObject({
      name: 'Chiapas, Mexico',
      precision: 'region',
      countryCode: 'MEX',
    });
    expect(locate([ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas]])).toMatchObject({
      name: 'Chiapas, Mexico',
      countryCode: 'MEX',
    });
  });

  it('copies that name only the country agree with the one that names the place', () => {
    // The run that placed the live story: five radio stations' copies and one ABC copy.
    const live: [string, string[]][] = [
      ...Array.from({ length: 5 }, (): [string, string[]] => [ROCKS_MEXICO, [GKG.mexico]]),
      [ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas]],
    ];
    const where = locate(...live);
    expect(where).toMatchObject({ name: 'Chiapas, Mexico', lat: 16.5, lon: -91.75 });
    // Its confidence is its own: one article in six names it (0.8 × (0.6 + 0.4 / 6)).
    expect(where!.confidence).toBe(0.53);
    // Clustering keeps the country, so articles naming other places in it still join.
    expect(grouped(...live)).toMatchObject({ name: 'Mexico', precision: 'country' });
    // A town named once, the country in the rest: the town.
    expect(
      locate(
        [ROCKS_MEXICO, [GKG.mexico]],
        [ROCKS_MEXICO, [GKG.mexico]],
        ['Buildings damaged in Tapachula as quake rocks Mexico', [GKG.tapachula, GKG.mexico]],
      ),
    ).toMatchObject({ name: 'Tapachula, Mexico', precision: 'city', countryCode: 'MEX' });
    expect(
      locate(
        [ROCKS_MEXICO, [GKG.mexico]],
        ['Earthquake strikes off the coast of Chiapas, Mexico', [GKG.chiapasState, GKG.mexico]],
      ),
    ).toMatchObject({ name: 'Chiapas, Mexico', precision: 'region' });
  });

  it('only the country known: the story stays at country level', () => {
    expect(
      locate(
        [ROCKS_MEXICO, [GKG.mexico]],
        ['Powerful 6.8 earthquake rocks southern Mexico', [GKG.mexico]],
      ),
    ).toMatchObject({ name: 'Mexico', precision: 'country', countryCode: 'MEX' });
  });

  it('a place abroad named in passing does not move the story out of the country', () => {
    expect(
      locate([
        'Powerful 6.8 earthquake strikes Mexico after big quakes in California and Alaska',
        [GKG.mexico, GKG.california, GKG.alaska],
      ]),
    ).toMatchObject({ name: 'Mexico', countryCode: 'MEX' });
    const feltAbroad: [string, string[]] = [
      'Earthquake shakes southern Mexico, tremors felt in Guatemala City',
      [GKG.mexico, GKG.guatemalaCity],
    ];
    expect(
      locate([ROCKS_MEXICO, [GKG.mexico]], [ROCKS_MEXICO, [GKG.mexico]], feltAbroad),
    ).toMatchObject({ name: 'Mexico', countryCode: 'MEX' });
    expect(
      locate([ROCKS_MEXICO, [GKG.mexico]], [ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas]], feltAbroad),
    ).toMatchObject({ name: 'Chiapas, Mexico', countryCode: 'MEX' });
  });

  it('places in the country that disagree: the most named, else the country', () => {
    const chiapas: [string, string[]] = [ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapasState]];
    const mexico: [string, string[]] = [ROCKS_MEXICO, [GKG.mexico]];
    const mexicoCity: [string, string[]] = [
      'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
      [GKG.mexico, GKG.mexicoCity],
    ];
    const disputed = locate(chiapas, chiapas, mexico, mexico, mexicoCity);
    expect(disputed).toMatchObject({ name: 'Chiapas, Mexico' });
    // Two articles of five name it.
    expect(disputed!.confidence).toBe(0.61);
    expect(locate(chiapas, mexico, mexico, mexicoCity)).toMatchObject({
      name: 'Mexico',
      precision: 'country',
    });
    // Pakistan's floods, with one article naming Karachi and one Lahore, stay in Pakistan.
    const floods = (headline: string, ...gkg: string[]): [string, string[]] => [
      headline,
      [GKG.pakistan, ...gkg],
    ];
    expect(
      locate(
        floods('Pakistan floods kill dozens as monsoon rains lash country'),
        floods('Pakistan floods: dozens killed as monsoon rains lash Karachi', GKG.karachi),
        floods('Pakistan floods: monsoon rains kill dozens, Lahore streets submerged', GKG.lahore),
        floods('Pakistan monsoon floods death toll rises to 80'),
      ),
    ).toMatchObject({ name: 'Pakistan', precision: 'country' });
  });

  it('an agency’s name is no place: the quake is where the headline puts it', () => {
    const OFF_JAPAN = 'Magnitude 6.0 earthquake strikes off Japan, US Geological Survey says';
    expect(candidates(OFF_JAPAN, []).map((c) => c.location.countryCode)).not.toContain('USA');
    expect(grouped([OFF_JAPAN, []])).toMatchObject({ name: 'Japan', countryCode: 'JPN' });
    expect(
      grouped([
        'Magnitude 6.1 quake hits Taiwan, China Earthquake Networks Center says',
        [GKG.china],
      ]),
    ).toMatchObject({ countryCode: 'TWN' });
    expect(
      grouped([
        'Magnitude 5.9 quake hits Indonesia, European-Mediterranean Seismological Centre says',
        [],
      ]),
    ).toMatchObject({ countryCode: 'IDN' });
    expect(
      grouped(['Alaska Tsunami Warning Center: no threat after 6.5 quake off Peru', [GKG.alaska]]),
    ).toMatchObject({ countryCode: 'PER' });
    // A country the headline names outside the agency's name still counts.
    expect(
      grouped(['US quake: magnitude 6.4 hits California, US Geological Survey says', []]),
    ).toMatchObject({ countryCode: 'USA' });
  });

  it('an agency’s own country places a text that names no other place', () => {
    // Weather, monsoon and minerals: news from the agency's own country.
    for (const gkg of [[GKG.japan], []])
      expect(
        grouped(['Japan Meteorological Agency warns of record heat across the country', gkg]),
      ).toMatchObject({ name: 'Japan', precision: 'country', countryCode: 'JPN' });
    expect(
      grouped(['India Meteorological Department predicts above-normal monsoon this year', []]),
    ).toMatchObject({ countryCode: 'IND' });
    expect(
      grouped(['US Geological Survey adds copper and silver to critical minerals list', []]),
    ).toMatchObject({ countryCode: 'USA' });
    const heat = clusterArticles(
      normalizeGdelt([
        article('Japan Meteorological Agency warns of record heat across the country', []),
      ]),
    );
    expect(buildEventFromCluster(heat[0]!, NOW)?.event.location).toMatchObject({
      countryCode: 'JPN',
    });
    // Any other place GDELT finds in the headline goes first: the agency's warning is about it.
    expect(
      grouped([
        'Japan Meteorological Agency issues tsunami advisory after magnitude 6.9 quake off Kamchatka',
        [GKG.japan, GKG.russia, GKG.kamchatka],
      ]),
    ).toMatchObject({ name: 'Kamchatka, Russia', countryCode: 'RUS' });
    // Or a country the borders leave out, or another country's people: then it is elsewhere.
    const samoa = 'Magnitude 6.4 quake hits Samoa, US Geological Survey says';
    for (const gkg of [[GKG.samoa], []]) expect(grouped([samoa, gkg])).toBeNull();
    expect(
      grouped(['Magnitude 5.9 quake strikes Maldives region, US Geological Survey says', []]),
    ).toBeNull();
    const sakurajima = 'Japanese volcano Sakurajima erupts, US Geological Survey says';
    expect(grouped([sakurajima, []])).toBeNull();
    expect(grouped([sakurajima, [GKG.japan]])).toMatchObject({ countryCode: 'JPN' });
    // Its own country's people are its own: "Indian authorities … India Meteorological Department".
    expect(
      grouped(['Indian authorities order evacuations, India Meteorological Department says', []]),
    ).toMatchObject({ countryCode: 'IND' });
  });

  it('a stored place is in the country its name gives, a US state’s in the United States', () => {
    // As the live site stored them before GDELT's country was read: by the box lookup.
    expect(countryInName('Chiapas, Mexico', 16.5, -91.75)).toBe('MEX'); // stored GTM
    expect(countryInName('Rat Islands, Alaska', 51.788, 178.303)).toBe('USA'); // stored RUS
    expect(countryInName('Camp Mystic, Texas', 30.0085, -99.3703)).toBe('USA'); // stored MEX
    expect(countryInName('Snohomish County, Washington', 48.05, -121.72)).toBe('USA'); // CAN
    expect(countryInName('Okinawa, Japan', 26.336, 127.801, 'CHN')).toBe('JPN');
    expect(countryInName('Azores, Portugal', 38.5, -28, 'FRA')).toBe('PRT');
    // Outside the named country's box, a stored country that answers to the name too stands:
    // the live site's Congo Basin point is in the Democratic Republic of the Congo.
    expect(countryInName('Congo Basin, Congo', 0, 20, 'COD')).toBe('COD');
    expect(countryInName('Juba, Sudan', 4.85, 31.58, 'SSD')).toBe('SSD');
    expect(countryInName('Brazzaville, Congo', -4.27, 15.28, 'COD')).toBe('COG'); // in its box
    // Georgia is a state and a country.
    expect(countryInName('Atlanta, Georgia', 33.749, -84.388)).toBe('USA');
    expect(countryInName('Kutaisi, Georgia', 42.27, 42.7)).toBe('GEO');
    expect(countryInName('Russia', 58.25, 44.69)).toBeNull();
    expect(countryInName('Korean Peninsula', 37.8, 127.5)).toBeNull();
  });

  it('a hinted place is in the country GDELT names, not the nearest label', () => {
    // Both points lie in two countries' boxes, nearer the other country's label.
    const country = (headline: string, gkg: string) =>
      candidates(headline, [gkg]).find((c) => c.location.precision !== 'country')?.location
        .countryCode;
    expect(country('Deep magnitude 6.8 earthquake shakes Chiapas', GKG.chiapas)).toBe('MEX');
    expect(country('M2.8 earthquake strikes near Jal, New Mexico', GKG.jal)).toBe('USA');
  });

  it('New Mexico is a US state, not Mexico', () => {
    const jal = 'M2.8 earthquake strikes near Jal, New Mexico';
    expect(grouped([jal, []])).toMatchObject({ countryCode: 'USA', precision: 'country' });
    expect(extractEntities(jal).countries).toEqual(['USA']);
    // So a bot's small quake there does not take in reports of the M6.8 in Mexico that give
    // no magnitude (live, 30 Nov 2026): they stay with each other.
    const mexico = [
      'Earthquake hits southern Mexico',
      'Strong earthquake struck southern Mexico',
      'Earthquake shakes southern Mexico',
    ];
    const clusters = clusterArticles(
      normalizeGdelt([
        article(jal, [GKG.jal]),
        ...mexico.map((h, i) => article(h, [GKG.mexico], 30 + 10 * i)),
      ]),
    );
    expect(clusters.map((c) => c.members.map((m) => m.article.headline).sort())).toEqual(
      expect.arrayContaining([[jal], [...mexico].sort()]),
    );
  });

  it('a story GDELT places only in a country is in that country, not the nearest label', () => {
    // GDELT's point for Chile (-30, -71) lies in Argentina's box too, nearer its label: the
    // live site showed stories of Chile on Argentina's label point.
    for (const headline of [
      'Chileans turn on far-right president who took power after election landslide',
      'Consortium to provide satellite-based tsunami warning system in Chile',
      'M3.0 earthquake strikes near Calama, Chile',
    ])
      expect(locate([headline, [GKG.chile]]), headline).toMatchObject({
        name: 'Chile',
        precision: 'country',
        countryCode: 'CHL',
      });
  });
});

describe('the clustered story', () => {
  it('is shown where its articles say it happened, not on the country label', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        ...[0, 30, 45, 60, 75].map((m) => article(ROCKS_MEXICO, [GKG.mexico], m)),
        article(ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas], 50),
      ]),
    );
    expect(clusters).toHaveLength(1);
    const built = buildEventFromCluster(clusters[0]!, NOW)!;
    expect(built.event.location).toMatchObject({ name: 'Chiapas, Mexico', countryCode: 'MEX' });
    expect(built.event.location.precision).not.toBe('country');
    // Story continuity compares it by the cluster's place.
    expect(built.clusterLocation).toMatchObject({ name: 'Mexico', precision: 'country' });
  });

  it('a quake is shown where the reports of its magnitude place it, not where it was felt', () => {
    // Bug 3's story: 6 reports of the M6.8, and two articles from Mexico City, 850 km away.
    const clusters = clusterArticles(
      normalizeGdelt([
        ...[0, 30, 45, 60, 75].map((m) => article(ROCKS_MEXICO, [GKG.mexico], m)),
        article(ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas], 50),
        article(
          'Powerful earthquake rocks Mexico City, buildings evacuated',
          [GKG.mexico, GKG.mexicoCity],
          90,
        ),
        article(
          'Earthquake rocks Mexico City: metro halted, buildings evacuated',
          [GKG.mexico, GKG.mexicoCity],
          100,
        ),
      ]),
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.members).toHaveLength(8);
    const built = buildEventFromCluster(clusters[0]!, NOW)!;
    expect(built.event.location).toMatchObject({ name: 'Chiapas, Mexico', confidence: 0.53 });
  });

  it('a quake is not shown where its reports say it was felt', () => {
    // The live site's headlines of the M6.8 that name a place in Mexico, as many as it had,
    // with two of those that name only the country. Most name Mexico City for its alarm.
    const mix = (gkg: (place: 'mexico' | 'chiapas' | 'mexicoCity') => string[]) => {
      const live: [number, string, string[]][] = [
        [
          35,
          'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
          gkg('mexicoCity'),
        ],
        [
          29,
          'Powerful 6.8 earthquake rocks southern Mexico, with no immediate damage reported',
          [],
        ],
        [10, '6.8-magnitude earthquake strikes southern Mexico', []],
        [7, ROCKS_CHIAPAS, gkg('chiapas')],
        [
          1,
          'Magnitude 6.8 Earthquake Rocks Chiapas, Sets Off Mexico City Alarms and Cracks Historic Churches',
          [...gkg('chiapas'), ...gkg('mexicoCity')],
        ],
        [
          1,
          'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
          gkg('mexicoCity'),
        ],
        [
          1,
          'BREAKING: 6.8 earthquake hits southern Mexico. Deep quake rattles Chiapas and triggers alarms in Mexico City.',
          [...gkg('chiapas'), ...gkg('mexicoCity')],
        ],
        [
          1,
          '6.8-magnitude earthquake shakes Mexico city, tremors felt across southern states',
          gkg('mexicoCity'),
        ],
      ];
      let minutes = 0;
      const clusters = clusterArticles(
        normalizeGdelt(
          live.flatMap(([copies, headline, places]) =>
            Array.from({ length: copies }, () =>
              article(headline, [...gkg('mexico'), ...places], (minutes += 2)),
            ),
          ),
        ),
      );
      expect(clusters).toHaveLength(1);
      return buildEventFromCluster(clusters[0]!, NOW)!.event.location;
    };
    // With GDELT's places: the 10 reports that name Chiapas, not the 38 of Mexico City's alarm
    // and metro, nor the one that says it shook Mexico City.
    expect(mix((place) => [GKG[place]])).toMatchObject({
      name: 'Chiapas, Mexico',
      countryCode: 'MEX',
    });
    // Without them Chiapas is unknown, and Mexico City is where it was felt: Mexico.
    expect(mix(() => [])).toMatchObject({ name: 'Mexico', precision: 'country' });
    // So too with one copy of each title the live site stored, though only the metro's says
    // Mexico City felt it by a place the gazetteer knows.
    const stored = [
      ROCKS_MEXICO,
      '6.8-magnitude earthquake strikes southern Mexico',
      'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro',
      'Magnitude 6.8 Earthquake Rocks Chiapas, Sets Off Mexico City Alarms and Cracks Historic Churches',
    ];
    const titles = clusterArticles(normalizeGdelt(stored.map((t, i) => article(t, [], i))));
    expect(titles).toHaveLength(1);
    expect(buildEventFromCluster(titles[0]!, NOW)!.event.location).toMatchObject({
      name: 'Mexico',
      precision: 'country',
    });
    // A story placed only where its quake was felt stays there (live, 1 Dec 2026), its country
    // named or not: a small quake is felt where it struck.
    const felt = 'Tremors From 3.6-Magnitude Earthquake Felt in Gannavaram';
    const india = { name: 'India', lat: 20, lon: 77, precision: 'country' as const };
    const gannavaram = { name: 'Gannavaram, Andhra Pradesh, India', lat: 16.54, lon: 80.8 };
    for (const places of [[gannavaram], [gannavaram, india]]) {
      const hints = places.map((p) => ({ precision: 'city' as const, ...p }));
      const [story] = clusterArticles(normalizeGdelt([{ ...article(felt, []), places: hints }]));
      expect(buildEventFromCluster(story!, NOW)!.event.location).toMatchObject({
        name: 'Gannavaram, India',
        countryCode: 'IND',
      });
    }
    // A tsunami is feared where a quake strikes too: Kamchatka, not Russia's label point.
    const warning = 'Tsunami warning for Kamchatka after magnitude 7.0 quake';
    const strikes = "Magnitude 7.0 earthquake strikes off Russia's Kamchatka";
    const kamchatka = clusterArticles(
      normalizeGdelt([
        ...[0, 1, 2].map((i) => article(strikes, [GKG.russia, GKG.kamchatka], i)),
        ...[0, 1, 2, 3, 4, 5].map((i) => article(warning, [GKG.kamchatka], 10 + i)),
      ]),
    );
    expect(kamchatka).toHaveLength(1);
    expect(buildEventFromCluster(kamchatka[0]!, NOW)!.event.location).toMatchObject({
      name: 'Kamchatka, Russia',
    });
  });

  it('a quake is not shown where articles without its magnitude say it was felt', () => {
    // Three reports name Chiapas; six articles that give no magnitude, Mexico City's alarm.
    const story = (gkg: (place: 'chiapas' | 'mexicoCity') => string[]) => {
      const clusters = clusterArticles(
        normalizeGdelt([
          ...[0, 1, 2].map((m) =>
            article(
              'Magnitude 6.8 earthquake strikes Chiapas, Mexico',
              [GKG.mexico, ...gkg('chiapas')],
              m,
            ),
          ),
          ...[5, 6].map((m) =>
            article('6.8-magnitude earthquake strikes southern Mexico', [GKG.mexico], m),
          ),
          ...[10, 11, 12, 13, 14, 15].map((m) =>
            article(
              'Earthquake shakes southern Mexico, triggers alarm in Mexico City',
              [GKG.mexico, ...gkg('mexicoCity')],
              m,
            ),
          ),
        ]),
      );
      expect(clusters).toHaveLength(1);
      return buildEventFromCluster(clusters[0]!, NOW)!.event.location;
    };
    expect(story((place) => [GKG[place]])).toMatchObject({ name: 'Chiapas, Mexico' });
    // Without GDELT's places Chiapas is unknown, and Mexico City is where it was felt: Mexico.
    expect(story(() => [])).toMatchObject({ name: 'Mexico', precision: 'country' });
  });

  it('a story that names other towns in the country stays one story', () => {
    // Pakistan's floods: the article naming Lahore joins the one naming Karachi.
    const clusters = clusterArticles(
      normalizeGdelt([
        article('Pakistan floods kill dozens as monsoon rains lash country', [GKG.pakistan], 0),
        article('Monsoon floods in Pakistan kill dozens, thousands displaced', [GKG.pakistan], 15),
        article(
          'Pakistan floods: dozens killed as monsoon rains lash Karachi',
          [GKG.karachi, GKG.pakistan],
          40,
        ),
        article(
          'Pakistan floods: monsoon rains kill dozens, Lahore streets submerged',
          [GKG.lahore, GKG.pakistan],
          90,
        ),
        article('Pakistan monsoon floods death toll rises to 80', [GKG.pakistan], 300),
        article('Pakistan floods: army deployed as death toll rises', [GKG.pakistan], 400),
      ]),
    );
    expect(clusters).toHaveLength(1);
    const built = buildEventFromCluster(clusters[0]!, NOW)!;
    expect(built.event.location).toMatchObject({ name: 'Pakistan', confidence: 0.47 });
    expect(built.clusterLocation).toBeUndefined();
  });

  it('never uses the publisher country', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        article('Powerful earthquake shakes buildings, no damage reported', [], 0, 'Mexico'),
      ]),
    );
    expect(clusters[0]!.location).toBeNull();
    expect(buildEventFromCluster(clusters[0]!, NOW)).toBeNull();
  });
});
