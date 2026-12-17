import { describe, expect, it } from 'vitest';
import { magnitudePattern, quakeMagnitude, sameQuake, type QuakeReport } from './quake';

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

const MEXICO = { lat: 23.92, lon: -102.29, precision: 'country' as const };
const MEXICO_CITY = { lat: 19.44, lon: -99.13, precision: 'city' as const };
const GUATEMALA = { lat: 14.98, lon: -90.5, precision: 'country' as const };
const ALASKA = { lat: 61.39, lon: -152.27, precision: 'region' as const };
const ATTU = { lat: 52.94, lon: 173.24, precision: 'city' as const };

/** A report of a quake: one magnitude (tenths), when, where, the countries it names. */
function report(
  magnitude: number,
  hoursAfter: number,
  location: QuakeReport['location'],
  countries: string[] = [],
): QuakeReport {
  return {
    magnitudes: [magnitude],
    countries: new Set(countries),
    location,
    startMs: T + hoursAfter * HOUR,
    endMs: T + hoursAfter * HOUR,
  };
}

describe('two reports of the same earthquake', () => {
  const mexico = report(68, 0, MEXICO, ['MEX']);

  it('a big quake: the same magnitude within three days, in a country both name or nearby', () => {
    expect(sameQuake(mexico, report(68, 50, MEXICO_CITY, ['MEX']))).toBe(true);
    // Placed in Guatemala ("tremors felt in Guatemala"), but naming Mexico.
    expect(sameQuake(mexico, report(68, 2, GUATEMALA, ['GTM', 'MEX']))).toBe(true);
    // An M7.4 off Alaska that a gazetteer put on Attu, in Russia: 2,500 km off, within 3,000.
    expect(sameQuake(report(74, 0, ALASKA, ['USA']), report(74, 5, ATTU, ['RUS']))).toBe(true);
    // First reports a tenth off: USGS's M7.5 became M7.4.
    expect(sameQuake(report(75, 0, ALASKA, ['USA']), report(74, 3, ALASKA, ['USA']))).toBe(true);
  });

  it('another magnitude, three days later or another country far away is another quake', () => {
    expect(sameQuake(mexico, report(52, 1, MEXICO, ['MEX']))).toBe(false);
    expect(sameQuake(mexico, report(66, 1, MEXICO, ['MEX']))).toBe(false);
    expect(sameQuake(mexico, report(68, 80, MEXICO, ['MEX']))).toBe(false);
    const kamchatka = report(62, 0, { lat: 56, lon: 160, precision: 'region' }, ['RUS']);
    const hokkaido = report(62, 3, { lat: 43.06, lon: 141.35, precision: 'city' }, ['JPN']);
    expect(sameQuake(kamchatka, hokkaido)).toBe(false);
  });

  it('a small quake: the very magnitude, within 12 hours and close by', () => {
    const coyuca = report(40, 0, { lat: 18.33, lon: -100.7, precision: 'city' }, ['MEX']);
    const marquelia = report(40, 2, { lat: 16.58, lon: -98.82, precision: 'city' }, ['MEX']);
    expect(sameQuake(coyuca, marquelia)).toBe(false); // 280 km apart
    expect(sameQuake(coyuca, report(40, 3, { ...coyuca.location!, lat: 18.4 }))).toBe(true);
    expect(sameQuake(coyuca, report(40, 20, coyuca.location))).toBe(false);
    expect(sameQuake(coyuca, report(41, 1, coyuca.location))).toBe(false);
    // Placed only by its country: the same country counts from magnitude 5; below, can't tell.
    expect(sameQuake(report(50, 0, MEXICO, ['MEX']), report(50, 1, MEXICO, ['MEX']))).toBe(true);
    expect(sameQuake(report(40, 0, MEXICO, ['MEX']), report(40, 1, MEXICO, ['MEX']))).toBeNull();
    expect(sameQuake(report(50, 0, MEXICO, ['MEX']), report(50, 1, GUATEMALA, ['GTM']))).toBe(
      false,
    );
  });

  it('cannot tell without a place, but for a great quake', () => {
    expect(sameQuake(report(52, 0, null), report(52, 1, null))).toBeNull();
    expect(sameQuake(report(64, 0, MEXICO_CITY, ['MEX']), report(64, 1, null))).toBeNull();
    expect(sameQuake(report(74, 0, ALASKA, ['USA']), report(74, 1, null))).toBe(true);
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
