import { describe, expect, it } from 'vitest';
import type { GdeltArticle } from '../providers/gdelt';
import { placesInHeadline } from '../providers/gdelt-files';
import { buildEventFromCluster } from './build-events';
import { clusterArticles } from './cluster';
import { extractEntities } from './entities';
import { locationCandidates, resolveLocation, withHints } from './locate';
import { normalizeGdelt } from './normalize';

/**
 * GKG 2.1 enhanced locations (type#name#country#adm1#adm2#lat#lon#feature#offset) for the
 * magnitude 6.8 earthquake in Chiapas on 30 Nov 2026. GDELT typed Chiapas as a town at
 * (16.5, -91.75), a point inside Guatemala's bounding box; WorldLens showed the story on
 * Mexico's label point, 1,000 km away.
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
};
const ROCKS_MEXICO = 'Powerful Magnitude 6.8 Earthquake Rocks Mexico';
const ROCKS_CHIAPAS =
  'Powerful 6.8-magnitude earthquake rocks Chiapas in southern Mexico, US Geological Survey says';

/** One article's candidates: its headline and the places GDELT found in it that it names. */
function candidates(headline: string, gkg: string[]) {
  const e = extractEntities(headline);
  return withHints(placesInHeadline(gkg.join(';'), headline), locationCandidates(e), e);
}
const locate = (...articles: [string, string[]][]) =>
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
    const where = locate(
      ...Array.from({ length: 5 }, (): [string, string[]] => [ROCKS_MEXICO, [GKG.mexico]]),
      [ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas]],
    );
    expect(where).toMatchObject({ name: 'Chiapas, Mexico', lat: 16.5, lon: -91.75 });
    expect(where!.confidence).toBeGreaterThanOrEqual(0.6);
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

  it('places in the country that disagree: the most named, with less confidence', () => {
    const chiapas: [string, string[]] = [ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapasState]];
    const mexico: [string, string[]] = [ROCKS_MEXICO, [GKG.mexico]];
    const alone = locate(chiapas, chiapas, mexico, mexico, mexico);
    const disputed = locate(chiapas, chiapas, mexico, mexico, [
      'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City',
      [GKG.mexico, GKG.mexicoCity],
    ]);
    expect(alone).toMatchObject({ name: 'Chiapas, Mexico' });
    expect(disputed).toMatchObject({ name: 'Chiapas, Mexico' });
    expect(disputed!.confidence).toBeLessThan(alone!.confidence);
  });

  it('a hinted place is in the country GDELT names, not the nearest label', () => {
    // Both points lie in two countries' boxes, nearer the other country's label.
    const country = (headline: string, gkg: string) =>
      candidates(headline, [gkg]).find((c) => c.location.precision !== 'country')?.location
        .countryCode;
    expect(country('Deep magnitude 6.8 earthquake shakes Chiapas', GKG.chiapas)).toBe('MEX');
    expect(country('M2.8 earthquake strikes near Jal, New Mexico', GKG.jal)).toBe('USA');
  });
});

describe('the clustered story', () => {
  it('is placed where its articles say it happened, not on the country label', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        ...[0, 30, 45, 60, 75].map((m) => article(ROCKS_MEXICO, [GKG.mexico], m)),
        article(ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas], 50),
      ]),
    );
    expect(clusters).toHaveLength(1);
    const event = buildEventFromCluster(clusters[0]!, NOW)!.event;
    expect(event.location).toMatchObject({ name: 'Chiapas, Mexico', countryCode: 'MEX' });
    expect(event.location.precision).not.toBe('country');
  });

  it('still takes in articles that name only the country once it is placed inside it', () => {
    const clusters = clusterArticles(
      normalizeGdelt([
        article(ROCKS_CHIAPAS, [GKG.mexico, GKG.chiapas], 0),
        article('Earthquake shakes southern Mexico', [GKG.mexico], 15),
      ]),
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.location).toMatchObject({ name: 'Chiapas, Mexico' });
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
