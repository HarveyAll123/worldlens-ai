import type { TheatreSource } from './types';

/** Only the main axes of the field armies. Occupation off those roads was uneven. */
export const ULM_AUSTERLITZ: TheatreSource = {
  id: 'ulm-austerlitz-1805',
  name: 'Ulm and Austerlitz campaign',
  war: 'Napoleonic Wars',
  conflictId: 'conflict-napoleonic-wars',
  sideA: 'France and its German allies',
  sideB: 'Austria and Russia',
  start: '1805-09-27',
  end: '1805-12-06',
  horizonDays: 5,
  maxEdgeKm: 245,
  colorA: 'france',
  colorB: 'austria',
  politiesA: '^french republic',
  politiesB: '^(holy roman empire|austrian empire)',
  note: 'The main advance along the Danube and into Moravia, ending at the armistice. The flanking campaigns in Italy and Tyrol are outside this reconstruction.',
  sources: [
    'https://www.napoleon-empire.org/en/battles/ulm.php',
    'https://napoleon.org/en/history-of-the-two-empires/timelines/austerlitz-2-december-1805-a-timeline/',
    'https://digital.library.mcgill.ca/napoleon/english/timeline-3rd.htm',
    'https://www.carolineschelling.com/appendices/volume-2/sup-ap-third-coalition-treaty-pressburg/',
    'https://www.napoleon-empire.org/en/chronology/chronology-1805.php',
  ],
  places: `
# French concentrations west of Mack's army and the Danube crossings.
Strasbourg | @48.584,7.748 | <..>
Karlsruhe | @49.007,8.404 | <..>
Mannheim | @49.488,8.467 | <..>
Würzburg | @49.794,9.93 | <..>
Ludwigsburg | @48.896,9.192 | 1805-10-02..>
Nördlingen | @48.85,10.49 | 1805-10-06..>
Donauwörth | @48.719,10.78 | 1805-10-07..>
Wertingen | @48.563,10.681 | 1805-10-08..>
Günzburg | @48.456,10.277 | 1805-10-09..>
Augsburg | @48.369,10.898 | 1805-10-10..>
Munich | @48.137,11.575 | 1805-10-13..>
Memmingen | @47.986,10.182 | 1805-10-13..>
Elchingen | @48.452,10.099 | 1805-10-14..>
~Michelsberg | @48.412,9.99 | 1805-10-15..>
Ulm | @48.398,9.993 | 1805-10-20..>
# The cavalry entered Vienna the day before the emperor.
Braunau | @48.257,13.036 | 1805-10-29..>
Salzburg | @47.8,13.043 | 1805-10-30..>
Amstetten | @48.122,14.873 | 1805-11-05..>
Mariazell | @47.773,15.316 | 1805-11-08..>
Vienna | @48.208,16.373 | 1805-11-13..>
Hollabrunn | @48.563,16.078 | 1805-11-16..>
Pressburg | @48.144,17.109 | 1805-11-16..>
Znaim | @48.856,16.049 | 1805-11-17..>
Brünn | @49.195,16.608 | 1805-11-20..>
Pratzen Heights | @49.128,16.762 | 1805-12-02..>
Austerlitz | @49.154,16.877 | 1805-12-02..>
Olmütz | @49.594,17.251 | -
Prague | @50.088,14.42 | -
Budweis | @48.975,14.474 | -
Pilsen | @49.747,13.378 | -
Iglau | @49.397,15.591 | -
Trenčín | @48.894,18.045 | -
Raab | @47.687,17.634 | -
~Swiss frontier | @47.5,8.6 | n
`,
};

export const JENA: TheatreSource = {
  id: 'prussian-campaign-1806',
  name: 'Jena, Auerstedt and the pursuit to the Oder',
  war: 'Napoleonic Wars',
  conflictId: 'conflict-napoleonic-wars',
  sideA: 'France and its allies',
  sideB: 'Prussia and Saxony',
  start: '1806-10-08',
  end: '1806-11-16',
  horizonDays: 4,
  maxEdgeKm: 230,
  colorA: 'france',
  colorB: 'germany',
  // Keep allied Würzburg and neutral Lübeck in their own colours unless occupied.
  politiesA: '^(french republic|kingdom of bavaria|grand duchy of würzburg$)',
  politiesB:
    '^(kingdom of prussia|electorate of (saxony|hesse)|duchy of (anhalt|mecklenburg)|principality of (reuss|schwarzburg)|saxe-coburg-saalfeld$|saxe-weimar$|free and hanseatic city of lübeck$)',
  note: 'The fall of the principal towns and fortresses west of the Oder, through the proposed armistice of 16 November. The war continued eastward.',
  sources: [
    'https://www.historisches-lexikon-bayerns.de/Lexikon/Gro%C3%9Fherzogtum_W%C3%BCrzburg_%281805/06-1814%29',
    'https://www.historisches-lexikon-bayerns.de/Lexikon/Sachsen-Coburg_%28Herzogtum%2C_1572-1826%29',
    'https://geschichte.jena.de/de/19-jahrhundert',
    // Bavarian entry at Peitz and the first French arrivals in Bromberg.
    'https://www-docs.b-tu.de/fg-geopedologie/public/GeoRS/GeoRS_Vol6_Frank_Mueller.pdf#page=131',
    'https://repozytorium.ukw.edu.pl/bitstream/handle/item/6197/Wojsko%20w%20Bydgoszczy.pdf?sequence=1#page=22',
    'https://www.luebeck.de/de/stadtleben/tourismus/luebeck/geschichte/luebeck-in-der-neuzeit',
    'https://vlga.de/file/mvlga_05_1891_1892.pdf#page=75',
    'https://hier-luebeck.de/index.php/kapitulation_blchers_in_ratekau_am_sonnabend_von_160_darstellern_als_lebendige_geschichte_nachgestellt/',
    'https://www.napoleon.org/en/history-of-the-two-empires/timelines/the-twin-battles-of-jena-and-auerstedt-14-october-1806/',
    'https://digital.library.mcgill.ca/napoleon/english/timeline-4th.htm',
    'https://www.napoleon-empire.org/en/chronology/chronology-1806.php',
  ],
  places: `
Würzburg | @49.794,9.93 | <..>
Bamberg | @49.892,10.887 | <..>
Bayreuth | @49.945,11.578 | <..>
Coburg | @50.259,10.964 | 1806-10-08..>
Saalburg | @50.499,11.734 | 1806-10-08..>
Schleiz | @50.579,11.81 | 1806-10-09..>
Saalfeld | @50.649,11.36 | 1806-10-10..>
Naumburg | @51.153,11.81 | 1806-10-12..>
Jena | @50.929,11.588 | 1806-10-13..>
Auerstedt | @51.1,11.589 | 1806-10-14..>
Erfurt | @50.978,11.029 | 1806-10-16..>
Halle | @51.482,11.97 | 1806-10-17..>
Leipzig | @51.34,12.375 | 1806-10-18..>
Halberstadt | @51.895,11.054 | 1806-10-19..>
Wittenberg | @51.866,12.646 | 1806-10-20..>
Potsdam | @52.4,13.059 | 1806-10-24..>
Spandau | @52.54,13.212 | 1806-10-25..>
# Davout entered Berlin a day before Napoleon's formal entry.
Berlin | @52.518,13.404 | 1806-10-26..>
Zehdenick | @52.979,13.331 | 1806-10-26..>
Prenzlau | @53.317,13.865 | 1806-10-28..>
Stettin | @53.428,14.554 | 1806-10-30..>
Brunswick | @52.265,10.524 | 1806-10-30..>
Küstrin | @52.59,14.64 | 1806-11-01..>
Peitz | @51.856,14.414 | 1806-11-03..>
Posen | @52.408,16.934 | 1806-11-04..>
Schönberg | @53.85,10.93 | 1806-11-05..>
Lübeck | @53.867,10.687 | 1806-11-06..>
Ratekau | @53.951,10.736 | 1806-11-07..>
Magdeburg | @52.13,11.635 | 1806-11-08..>
# French officers arrived on the 12th, followed by cavalry and then
# Lannes's V Corps on the 16th. Use the first recorded entry.
Bromberg (Bydgoszcz) | @53.123,18.00 | 1806-11-12..>
Kolberg | @54.176,15.576 | -
Danzig | @54.352,18.646 | -
Thorn | @53.011,18.606 | -
Warsaw | @52.23,21.012 | -
Glogau | @51.664,16.086 | -
Breslau | @51.108,17.039 | -
~Bohemia | @50.59,14.04 | n
~Austrian Silesia | @49.94,17.91 | n
`,
};

/** Only the Belgian campaign, including Grouchy's separate action at Wavre. */
export const WATERLOO: TheatreSource = {
  id: 'waterloo-campaign',
  name: 'Waterloo campaign in Belgium',
  war: 'Napoleonic Wars',
  conflictId: 'conflict-napoleonic-wars',
  sideA: 'French Army of the North',
  sideB: 'Wellington’s allied army and the Prussians',
  start: '1815-06-14',
  end: '1815-06-19',
  horizonDays: 1,
  maxEdgeKm: 75,
  colorA: 'france',
  colorB: 'uk',
  politiesA: '^(kingdom of france|french empire)',
  politiesB: '^kingdom of the netherlands',
  note: 'The invasion across the Sambre and the retreat after Waterloo. Days represent the principal positions of the field armies. Individual farms changed hands within the day.',
  sources: [
    'https://www.napoleon-empire.org/en/battles/campaign-belgium-1815-day-by-day.php',
    'https://www.napoleon.org/en/history-of-the-two-empires/timelines/blucher-and-the-prussians-at-waterloo/',
    'https://www.nam.ac.uk/explore/battle-waterloo',
    'https://en.wikipedia.org/wiki/Waterloo_campaign:_Waterloo_to_Paris_(18%E2%80%9324_June)',
  ],
  places: `
Avesnes-sur-Helpe | @50.124,3.931 | <..>
Maubeuge | @50.279,3.972 | <..>
Beaumont | @50.236,4.24 | <..>
Philippeville | @50.195,4.544 | <..>
Ham-sur-Heure | @50.322,4.385 | 1815-06-15..1815-06-19
Charleroi | @50.41,4.445 | 1815-06-15..1815-06-19
~Gilly | @50.427,4.479 | 1815-06-15..1815-06-19
Gosselies | @50.466,4.43 | 1815-06-15..1815-06-19
Frasnes-lez-Gosselies | @50.538,4.452 | 1815-06-15..1815-06-19
~Fleurus | @50.483,4.551 | 1815-06-16..1815-06-19
Ligny | @50.513,4.58 | 1815-06-16..1815-06-19
# Wellington retired from the crossroads on the 17th. The pursuit ran back
# through Genappe that night after the battle on the 18th.
~Quatre Bras | @50.571,4.452 | 1815-06-17..1815-06-19
Genappe | @50.61,4.45 | 1815-06-17..1815-06-19
~Le Caillou | @50.648,4.416 | 1815-06-17..1815-06-19
~La Belle Alliance | @50.669,4.413 | 1815-06-17..1815-06-19
~Mont-Saint-Jean | @50.686,4.41 | -
~Plancenoit | @50.663,4.43 | 1815-06-18..1815-06-19
Wavre | @50.716,4.608 | 1815-06-19..>
Waterloo | @50.716,4.398 | -
Brussels | @50.846,4.352 | -
Halle | @50.735,4.236 | -
Nivelles | @50.598,4.329 | -
Braine-le-Comte | @50.61,4.136 | -
Mons | @50.454,3.952 | -
Namur | @50.466,4.867 | -
Leuven | @50.879,4.701 | -
Huy | @50.518,5.237 | -
Liège | @50.643,5.574 | -
`,
};
