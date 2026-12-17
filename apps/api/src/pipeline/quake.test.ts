import { describe, expect, it } from 'vitest';
import {
  feltPlaces,
  magnitudePattern,
  namedAs,
  quakeMagnitude,
  sameQuake,
  type QuakeReport,
} from './quake';

const HOUR = 3_600_000;
/** The M6.8 off Chiapas, Mexico (30 Nov 2026), as the first reports had it. */
const T = Date.UTC(2026, 10, 30, 14, 15);

describe('the magnitude a headline gives its earthquake', () => {
  it('reads the ways headlines write it (headlines of 28 Nov – 2 Dec 2026)', () => {
    const cases: Array<[string, number]> = [
      ['Powerful Magnitude 6.8 Earthquake Rocks Mexico', 68],
      ['M6.8 earthquake strikes near Julián Grajales, Mexico', 68],
      ['6.8-magnitude earthquake strikes southern Mexico', 68],
      [
        'Mexico earthquake: Mexico earthquake: 6.8 magnitude quake rocks Mexico days after earthquakes in Alaska and California, tremors felt in Guatemala',
        68,
      ],
      ['Sismo de magnitud 6,8 sacude Chiapas', 68],
      ['No tsunami threat to B.C. after 7.4M earthquake southeast of Alaska', 74],
      [
        'Preliminary magnitude 7.4 Alaska earthquake today prompts tsunami warning; NWS in Seattle says no risk for Washington state coast',
        74,
      ],
      ['7.4 Alaska earthquake prompts tsunami warning before advisory is canceled', 74],
      ['M7.5 earthquake strikes near Attu Station, Alaska', 75],
      ['Earthquake Measuring 5.5 Hits Ladakh', 55],
      ['Earthquake with magnitude of nearly 5.0 shakes California, USGS says', 50],
      ['A magnitude 5 earthquake hits California, USGS says; no immediate reports of injuries', 50],
      ['San Marcos resident feels aftershocks from magnitude-5 earthquake', 50],
      ['More Than 80 Aftershocks Felt Following 5.0 Magnitude Earthquake in California', 50],
    ];
    for (const [headline, tenths] of cases) expect(quakeMagnitude(headline), headline).toBe(tenths);
  });

  it('reads it before a strength, a name with a day or a year in it, or damage done', () => {
    const cases: Array<[string, number]> = [
      ['6.4 strong earthquake hits Japan', 64],
      ['7.2 powerful earthquake strikes Philippines', 72],
      ['Remembering the 6.4 Christmas Day earthquake', 64],
      ['6.2 Point Reyes earthquake rattles Bay Area', 62],
      ['8.8 New Year quake rocks Japan', 88],
      ['5.9 Lone Star quake shakes Texas', 59],
      // A headline in lower case names its places so too.
      ['7.4 alaska earthquake triggers tsunami warning', 74],
      ['Taiwan 7.4M Earthquake Damages Buildings', 74],
      ['6.8M quake damages homes in Chiapas', 68],
      ['Turkey quake: 1.5 million displaced as 7.8 deadly earthquake toll rises', 78],
      // An "M" before "-hit" is a magnitude when no people or money follow.
      ['Aid flows to 7.8M quake-hit Turkey', 78],
      ['Rescuers reach 7.8M quake-hit Turkey towns', 78],
      // Lower case: only a place is a name, so the amount after it is no second magnitude.
      ['7.4 quake hits alaska; stocks fall 1.2 on quake news', 74],
    ];
    for (const [headline, tenths] of cases) expect(quakeMagnitude(headline), headline).toBe(tenths);
  });

  it('gives none for no magnitude, several (a round-up) or no earthquake', () => {
    for (const headline of [
      'Powerful earthquake hits southern Mexico, Pemex halts some refinery units',
      "Earthquakes have rattled California, Alaska and Mexico in 3 days. Here's what's going on",
      'Earthquake roundup: 7.4 quake sparks brief Alaska tsunami warning, 160+ aftershocks jolt SoCal and 6.8 tremor rocks Mexico',
      'Mexico inflation hits 6.8% in November',
      'San Jose Earthquakes sign 6.5 million dollar striker',
    ])
      expect(quakeMagnitude(headline), headline).toBeNull();
  });

  it('an amount, a share, a distance or a version is no magnitude', () => {
    for (const headline of [
      'Turkey: 1.5 million quake survivors still in tents',
      'UN says 2.3 million earthquake victims in Turkey need aid',
      'EU pledges 1.5 billion earthquake aid for Turkey',
      'Insurers face 4.5 billion earthquake bill',
      'Insurers Face 4.5 Billion Earthquake Bill',
      'Swiss Re: 4.5 bln quake losses',
      'Japan earmarks 2.5 trillion yen quake budget',
      'Rs 1.5 crore quake relief fund released',
      'Over 1.2 lakh earthquake-hit families get aid',
      'Japan sends 2.5 tonnes of earthquake relief',
      'Taiwan stocks fall 1.5 percent after earthquake',
      'Japan economy shrinks 1.2 pct after quake',
      'Turkey: 2.3m earthquake survivors still homeless',
      'UN appeals for 1.5m quake victims',
      'Turkey: 2.3m earthquake-affected people need shelter',
      'UN: 1.5m quake-affected children out of school',
      'Insurers face 4.5m quake damages',
      'Rs 1.5 Cr Quake Relief Released',
      'rs 1.5 cr quake relief released',
      'Firm launches 2.5 Day Quake drill',
      // A count of quakes, or what a strong one's amount is for.
      'Japan averages 1.5 major earthquakes a year',
      'Study: 2.5 major quakes per decade expected along fault',
      'Pakistan: 2.5 small quakes in a day rattle Quetta',
      'Over 1.2 huge quakes recorded per week in Iceland swarm',
      'Insurers set aside 4.5 major quake reserve',
      'UN: 2.3 major earthquake survivors need aid',
      'Turkey: 2.3m quake-hit people need shelter',
      // Lower case: a word between the number and the quake is no place's name.
      'japan gdp shrinks 1.2 after quake',
      'nikkei down 1.4 on quake fears',
      'stocks fall 2.3 despite quake',
      'rupee slips 1.5 after quake',
      'Earthquake: 4.5 kilometres deep quake',
      'Android 4.5 earthquake alerts',
      'Pixel 9.5 quake alerts',
      'ShakeAlert 2.0 earthquake warning system',
    ])
      expect(quakeMagnitude(headline), headline).toBeNull();
    // Next to an amount, the magnitude is still read.
    expect(quakeMagnitude('Nepal 6.4 quake: 1.5 lakh houses damaged')).toBe(64);
    expect(quakeMagnitude('7.4 Taiwan quake: TSMC shares drop 1.5 pct')).toBe(74);
    expect(quakeMagnitude('6.8m quake hits')).toBe(68);
  });
});

/** Places as stories are placed: a point, how precise, the country (ISO3). */
const at = (lat: number, lon: number, precision: 'country' | 'region' | 'city', cc: string) => ({
  lat,
  lon,
  precision,
  countryCode: cc,
});
const MEXICO = at(23.92, -102.29, 'country', 'MEX');
const MEXICO_CITY = at(19.44, -99.13, 'city', 'MEX');
const CHIAPAS = at(16.5, -91.75, 'city', 'MEX');
const GUATEMALA = at(14.98, -90.5, 'country', 'GTM');
const ALASKA = at(61.39, -152.27, 'region', 'USA');
/** The gazetteer puts Attu, west of the antimeridian, in Russia. */
const ATTU = at(52.94, 173.24, 'city', 'RUS');
const ADAK = at(51.88, -176.66, 'city', 'USA');
const FERNDALE = at(40.58, -124.26, 'city', 'USA');
const CALIFORNIA = at(36.17, -119.75, 'region', 'USA');
const JAPAN = at(36.14, 138.44, 'country', 'JPN');

/** A report of a quake: one magnitude (tenths), when, where. */
function report(magnitude: number, hoursAfter: number, location: QuakeReport['location']) {
  return {
    magnitudes: [magnitude],
    location,
    startMs: T + hoursAfter * HOUR,
    endMs: T + hoursAfter * HOUR,
  } satisfies QuakeReport;
}

const ALARM = 'Magnitude 6.8 earthquake shakes southern Mexico, triggers alarm in Mexico City';
const TSUNAMI_JAPAN = 'Tsunami alert in Japan after magnitude 7.1 quake';

describe('how a report names a place: where its quake struck, or only where it was felt', () => {
  it('felt: for its alarm, its metro or its tremors', () => {
    // The first three are live headlines of the M6.8 off Chiapas, 30 Nov 2026.
    expect(namedAs(ALARM, 'Mexico City, Mexico')).toBe('felt');
    expect(namedAs(ALARM, 'Mexico')).toBe('struck');
    const churches =
      'Magnitude 6.8 Earthquake Rocks Chiapas, Sets Off Mexico City Alarms and Cracks Historic Churches';
    expect(namedAs(churches, 'Mexico City, Mexico')).toBe('felt');
    expect(namedAs(churches, 'Chiapas, Mexico')).toBe('struck');
    const metro = 'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro';
    expect(namedAs(metro, 'Mexico City, Mexico')).toBe('felt');
    const guatemala = 'Earthquake shakes southern Mexico, tremors felt in Guatemala City';
    expect(namedAs(guatemala, 'Guatemala City, Guatemala')).toBe('felt');
    const delhi = 'Tremors felt in Delhi after 5.8 quake hits Afghanistan';
    expect(namedAs(delhi, 'Delhi, India')).toBe('felt');
    expect(namedAs(delhi, 'New Delhi, India')).toBeNull();
    const puebla = 'Mexico City feels strong 7.1 quake centred in Puebla';
    expect(namedAs(puebla, 'Mexico City')).toBe('felt');
    expect(namedAs('7.1 quake hits Puebla; Mexico City seismic alarm sounds', 'Mexico City')).toBe(
      'felt',
    );
  });

  it('felt: where its tsunami was feared or arrived', () => {
    const threat =
      'Tsunami threat to Hawaii under evaluation after magnitude 7.4 earthquake hits off Alaska';
    expect(namedAs(threat, 'Hawaii, United States')).toBe('felt');
    expect(namedAs(threat, 'Alaska, United States')).toBe('struck');
    const waves = 'Tsunami waves hit Hawaii after magnitude 8.8 earthquake off Kamchatka';
    expect(namedAs(waves, 'Hawaii')).toBe('felt');
    expect(namedAs(waves, 'Kamchatka, Russia')).toBe('struck');
    const reaches = 'Tsunami from 8.8 magnitude earthquake reaches California coast';
    expect(namedAs(reaches, 'California, United States')).toBe('felt');
    const evacuations =
      'Hawaii orders evacuations as 8.8 magnitude earthquake sends tsunami across Pacific';
    expect(namedAs(evacuations, 'Hawaii')).toBe('felt');
    const braces = 'California coast braces for tsunami after 8.8 magnitude earthquake off Russia';
    expect(namedAs(braces, 'California')).toBe('felt');
    expect(namedAs(TSUNAMI_JAPAN, 'Japan')).toBe('felt');
  });

  it('struck: anyhow else, once is enough', () => {
    const shakes =
      '6.8-magnitude earthquake shakes Mexico city, tremors felt across southern states';
    expect(namedAs(shakes, 'Mexico City, Mexico')).toBe('struck');
    const hokkaido = 'Tsunami alert in Hokkaido after 6.9 quake off Hokkaido';
    expect(namedAs(hokkaido, 'Hokkaido')).toBe('struck');
    // The quake was near Silver Springs, and felt widely (live, 2 Dec 2026).
    const tahoe = 'Lake Tahoe Earthquake: 4.8 quake near Silver Springs felt widely';
    expect(namedAs(tahoe, 'Silver Springs, Nevada')).toBe('struck');
    expect(namedAs('Alert issued after 6.8 quake in Chiapas', 'Chiapas, Mexico')).toBe('struck');
    // Live, 30 Nov 2026: the alerts were for the Alaska the quake struck.
    const cancelled =
      'Tsunami alerts cancelled for Alaska after magnitude 7.4 Aleutians quake, US warning centre says';
    expect(namedAs(cancelled, 'Alaska, United States')).toBe('struck');
    expect(namedAs('Hawaii orders evacuations as floods rise', 'Hawaii')).toBe('struck');
  });

  it('only felt there when it names another place as where the quake struck', () => {
    const threat =
      'Tsunami threat to Hawaii under evaluation after magnitude 7.4 earthquake hits off Alaska';
    const hawaii = 'Hawaii, United States';
    expect(feltPlaces(threat, [hawaii, 'Alaska, United States'])).toEqual(new Set([hawaii]));
    expect(feltPlaces(ALARM, ['Mexico City, Mexico', 'Mexico'])).toEqual(
      new Set(['Mexico City, Mexico']),
    );
    const none = new Set();
    // "Mexico City" is no "Mexico".
    const halted = 'Mexico City metro halted after 6.8 quake';
    expect(feltPlaces(halted, ['Mexico City, Mexico', 'Mexico'])).toEqual(none);
    // A place in capitals that the quake struck counts, though the gazetteer may not know it:
    // GDELT knows Chiapas, the gazetteer does not.
    const metro = 'Magnitude 6.8 Earthquake Hits Mexico, Temporarily Disrupting Mexico City Metro';
    const churches =
      'Magnitude 6.8 Earthquake Rocks Chiapas, Sets Off Mexico City Alarms and Cracks Historic Churches';
    for (const h of [metro, churches])
      expect(feltPlaces(h, ['Mexico City, Mexico'])).toEqual(new Set(['Mexico City, Mexico']));
    const residents = 'Tsunami Warning For Alaska After 7.2 Quake Rattles Residents';
    expect(feltPlaces(residents, ['Alaska'])).toEqual(none);
    // Named alone, it may be where the quake struck: a tsunami is feared near it, and it is
    // felt hardest there (a near-field warning; India's agency on a quake by Vijayawada).
    const kamchatka = 'Tsunami warning for Kamchatka after magnitude 7.0 quake';
    expect(feltPlaces(kamchatka, ['Kamchatka, Russia'])).toEqual(none);
    expect(feltPlaces('Tsunami warning for Alaska after 7.2 quake', ['Alaska'])).toEqual(none);
    expect(feltPlaces(TSUNAMI_JAPAN, ['Japan'])).toEqual(none);
    const gannavaram = 'Tremors felt in Gannavaram after 3.6 earthquake';
    expect(feltPlaces(gannavaram, ['Gannavaram, India', 'India'])).toEqual(none);
    // Named also as where it struck, it is no felt place.
    const hilo = 'Magnitude 7.4 earthquake strikes near Hilo, Hawaii, tsunami threat to Hawaii';
    expect(feltPlaces(hilo, ['Hilo, Hawaii', hawaii])).toEqual(none);
    const delhi = 'Tremors felt in Delhi after 5.8 quake hits Afghanistan';
    expect(feltPlaces(delhi, ['Delhi, India', 'Afghanistan'])).toEqual(new Set(['Delhi, India']));
  });
});

describe('two reports of the same earthquake', () => {
  const mexico = report(68, 0, MEXICO);

  it('a big quake: the same magnitude within three days, placed in one country or nearby', () => {
    expect(sameQuake(mexico, report(68, 50, MEXICO_CITY))).toBe(true);
    expect(sameQuake(mexico, report(68, 2, CHIAPAS))).toBe(true);
    // 850 km apart, both placed in towns.
    expect(sameQuake(report(68, 0, CHIAPAS), report(68, 1, MEXICO_CITY))).toBe(true);
    // An M7.4 off Alaska that a gazetteer put on Attu, in Russia: 2,250 km off, within 3,000.
    expect(sameQuake(report(74, 0, ALASKA), report(74, 5, ATTU))).toBe(true);
    // First reports a tenth off: USGS's M7.5 became M7.4.
    expect(sameQuake(report(75, 0, ALASKA), report(74, 3, ALASKA))).toBe(true);
  });

  it('agencies and first estimates of a big quake differ: then their words decide', () => {
    const taiwan = at(23.65, 120.87, 'country', 'TWN');
    // Taiwan 2024: 7.4 by USGS, 7.2 by Taiwan's weather agency.
    expect(sameQuake(report(74, 0, taiwan), report(72, 1, taiwan))).toBeNull();
    // Kamchatka 2025: 8.0 at first, then 8.7 and 8.8.
    const kamchatka = at(56, 160, 'region', 'RUS');
    expect(sameQuake(report(80, 0, kamchatka), report(88, 2, kamchatka))).toBeNull();
    // Papua New Guinea: GFZ's 6.2 and USGS's 6.0.
    const png = at(-5.7, 143.91, 'country', 'PNG');
    const kokopo = at(-4.34, 152.26, 'city', 'PNG');
    expect(sameQuake(report(62, 0, png), report(60, 1, kokopo))).toBeNull();
    // Myanmar 2025 (7.7, 7.9), Morocco 2023 (6.8, 7.0), Nepal 2015 (7.8, CENC's 8.1).
    const myanmar = at(21.0, 96.0, 'country', 'MMR');
    expect(sameQuake(report(77, 0, myanmar), report(79, 1, myanmar))).toBeNull();
    const morocco = at(31.0, -7.0, 'country', 'MAR');
    expect(sameQuake(report(68, 0, morocco), report(70, 1, morocco))).toBeNull();
    const nepal = at(28.3, 83.64, 'country', 'NPL');
    expect(sameQuake(report(78, 0, nepal), report(81, 1, nepal))).toBeNull();
    // Tōhoku 2011: first 7.9, then 9.0.
    expect(sameQuake(report(79, 0, JAPAN), report(90, 3, JAPAN))).toBeNull();
    expect(sameQuake(mexico, report(66, 1, MEXICO))).toBeNull();
  });

  it('a story with a few magnitudes takes a report that matches any of them', () => {
    // A story that took a 6.8 and a 6.7 still takes a 6.9, as it would have alone.
    const story = { ...report(68, 0, MEXICO), magnitudes: [67, 68] };
    expect(sameQuake(report(69, 1, CHIAPAS), report(68, 0, MEXICO))).toBe(true);
    expect(sameQuake(report(69, 1, CHIAPAS), story)).toBe(true);
    expect(sameQuake(story, report(69, 1, CHIAPAS))).toBe(true);
  });

  it('another magnitude, three days later or placed far away is another quake', () => {
    expect(sameQuake(mexico, report(52, 1, MEXICO))).toBe(false);
    expect(sameQuake(mexico, report(62, 1, MEXICO))).toBe(false);
    // Nepal 2015's M6.6 aftershock, 34 minutes after the M7.8.
    const nepal = at(28.3, 83.64, 'country', 'NPL');
    expect(sameQuake(report(78, 0, nepal), report(66, 0.6, nepal))).toBe(false);
    expect(sameQuake(mexico, report(68, 80, MEXICO))).toBe(false);
    const kamchatka = report(62, 0, at(56, 160, 'region', 'RUS'));
    const hokkaido = report(62, 3, at(43.06, 141.35, 'city', 'JPN'));
    expect(sameQuake(kamchatka, hokkaido)).toBe(false);
    // Off California, then off Japan 30 hours later: Reuters' "…, US Geological Survey says"
    // is no report from the United States (locate.ts places it in Japan).
    expect(sameQuake(report(61, 0, FERNDALE), report(60, 30, JAPAN))).toBe(false);
    expect(sameQuake(report(61, 0, CALIFORNIA), report(60, 30, JAPAN))).toBe(false);
    // Alaska and California, both in the United States, 3,000 km and more apart.
    expect(sameQuake(report(61, 0, FERNDALE), report(61, 20, ALASKA))).toBe(false);
    expect(sameQuake(report(61, 0, CALIFORNIA), report(61, 20, ALASKA))).toBe(false);
    expect(sameQuake(mexico, report(68, 1, JAPAN))).toBe(false);
  });

  it('cannot tell a report placed only by a country next door, or in a wide region', () => {
    // Mexico's label point is 1,600 km from Guatemala's, but Mexico reaches Guatemala.
    expect(sameQuake(mexico, report(68, 2, GUATEMALA))).toBeNull();
    // Alaska's point is 1,900 km from Adak, on its Aleutians.
    expect(sameQuake(report(61, 0, ALASKA), report(61, 1, ADAK))).toBeNull();
  });

  it('a small quake: the very magnitude, within 12 hours and close by', () => {
    const COYUCA = at(18.33, -100.7, 'city', 'MEX');
    const coyuca = report(40, 0, COYUCA);
    const marquelia = report(40, 2, at(16.58, -98.82, 'city', 'MEX'));
    expect(sameQuake(coyuca, marquelia)).toBe(false); // 280 km apart
    expect(sameQuake(coyuca, report(40, 3, { ...COYUCA, lat: 18.4 }))).toBe(true);
    expect(sameQuake(coyuca, report(40, 20, coyuca.location))).toBe(false);
    expect(sameQuake(coyuca, report(41, 1, coyuca.location))).toBe(false);
    // Placed only by its country: the same country counts from magnitude 5; below, can't tell.
    expect(sameQuake(report(50, 0, MEXICO), report(50, 1, MEXICO))).toBe(true);
    expect(sameQuake(report(40, 0, MEXICO), report(40, 1, MEXICO))).toBeNull();
    expect(sameQuake(report(50, 0, MEXICO), report(50, 1, GUATEMALA))).toBe(false);
  });

  it('cannot tell without a place, but for a great quake', () => {
    expect(sameQuake(report(52, 0, null), report(52, 1, null))).toBeNull();
    expect(sameQuake(report(64, 0, MEXICO_CITY), report(64, 1, null))).toBeNull();
    expect(sameQuake(report(74, 0, ALASKA), report(74, 1, null))).toBe(true);
  });

  it('two great quakes of one magnitude, a day and an ocean apart, are two', () => {
    // A Peru M8.0 and an Alaska M8.0: each report placed where its tsunami was feared is placed
    // where it says it struck, or there (feltPlaces), never nowhere.
    const PERU = at(-12.05, -77.05, 'city', 'PER');
    expect(sameQuake(report(80, 0, PERU), report(80, 20, ALASKA))).toBe(false);
    expect(sameQuake(report(80, 0, ALASKA), report(80, 1, ALASKA))).toBe(true);
  });
});

describe('the database narrows stored stories by magnitude', () => {
  it('matches titles that give the magnitude, or a big one’s neighbours, and nothing else', () => {
    const big = new RegExp(magnitudePattern([68])!);
    expect(big.test('Powerful Magnitude 6.8 Earthquake Rocks Mexico')).toBe(true);
    expect(big.test('Sismo de magnitud 6,9 sacude Chiapas')).toBe(true);
    expect(big.test('Strong 16.8 percent rise')).toBe(false);
    const five = new RegExp(magnitudePattern([50])!);
    expect(five.test('A magnitude 5 earthquake hits California')).toBe(true);
    expect(five.test('M5.0 earthquake strikes near Manhattan Beach, CA')).toBe(true);
    expect(five.test('M4.9 earthquake strikes near Manhattan Beach, CA')).toBe(false);
    expect(magnitudePattern([])).toBeNull();
  });
});
