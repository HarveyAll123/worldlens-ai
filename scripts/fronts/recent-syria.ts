import type { TheatreSource } from './types';

/**
 * The two advances on Damascus came from different commands. Group them
 * only for this brief campaign against Assad. The parallel SNA–SDF front
 * and the eastern desert are outside the area reconstructed here.
 */
export const SYRIA_2024: TheatreSource = {
  id: 'syria-2024',
  name: 'Syrian opposition offensives and the fall of Damascus',
  war: 'Syrian Civil War',
  conflictId: 'conflict-syrian-civil-war',
  sideA: 'HTS-led forces, allied factions and southern opposition groups',
  sideB: 'Assad government forces',
  start: '2024-11-27',
  end: '2024-12-08',
  horizonDays: 2,
  maxEdgeKm: 135,
  colorA: 'syrian-opposition',
  colorB: 'syria',
  politiesA: '^syria$',
  politiesB: '^syrian arab republic$',
  note: 'The northern advance from Idlib and independent southern uprisings converged on Damascus. Dates follow changes of control in town centres, including negotiated withdrawals. Control between towns was uncertain, particularly in the south. The map omits Kurdish-held districts of Aleppo, separate fighting in the northeast and events after Assad’s fall.',
  sources: [
    // Maps of the advance, village chronology and a day-by-day timeline.
    'https://www.aljazeera.com/news/2024/12/8/taking-syria-the-oppositions-battles-shown-in-11-maps-for-11-days',
    'https://en.wikipedia.org/wiki/Northwestern_Syria_offensive_(2024)',
    'https://www.aa.com.tr/en/middle-east/timeline-collapse-of-syrias-bashar-al-assad-regime/3418206',
    // Daily CTP/ISW assessments. The 6 December report distinguishes the
    // towns secured in the south from uncertain surrounding countryside.
    'https://www.understandingwar.org/sites/default/files/Iran%20Update%20November%2030%202024.docx_.pdf#page=1',
    'https://understandingwar.org/wp-content/uploads/2025/04/Iran20Update2C20December2052C2020242028PDF29.pdf#page=1',
    'https://understandingwar.org/wp-content/uploads/2025/04/2024-12-06-PDF-Iran20Update.pdf#page=3',
    'https://understandingwar.org/wp-content/uploads/2025/04/Iran20Update20December2072C20202420PDF_0.pdf#page=2',
    'https://www.criticalthreats.org/analysis/iran-update-december-8-2024',
    // Reuters reporting from the southern approach and German BAMF briefing.
    'https://www.jpost.com/breaking-news/article-832344',
    'https://www.timesofisrael.com/liveblog_entry/syrian-rebels-say-they-have-taken-quneitra-near-border-with-israel/',
    'https://www.ecoi.net/en/file/local/2120402/SYR_July-December2024_en.pdf#page=14',
  ],
  places: `
# Opposition-held northwest before the offensive
Idlib | @35.93,36.63 | <..>
Ariha | @35.81,36.61 | <..>
Jisr al-Shughur | @35.814,36.32 | <..>
Sarmada | @36.186,36.726 | <..>
Atarib | @36.1389,36.83 | <..>
Darat Izza | @36.28278,36.85194 | <..>
# Aleppo and the M5. Entry into western Aleppo preceded the capture
# of the citadel, the government headquarters and most of the city.
Urum al-Kubra | @36.1486,36.95 | 2024-11-27..>
Al-Zirbah | @36.06944,36.97778 | 2024-11-28..>
Dadikh | @35.80028,36.73056 | 2024-11-28..>
Saraqib | @35.86361,36.80056 | 2024-11-29..>
Aleppo | @36.2167,37.1667 | 2024-11-30..>
Aleppo Airport | @36.18,37.224 | 2024-11-30..>
Maarrat al-Numan | @35.648,36.67 | 2024-11-30..>
Jarjanaz | @35.617535,36.777248 | 2024-11-30..>
Khan Shaykhun | @35.44,36.65 | 2024-11-30..>
As-Safirah | @36.067,37.367 | 2024-12-01..>
# The defence of Hama and the advance along the Orontes
Halfaya | @35.26139,36.60417 | 2024-12-03..>
Taybat al-Imam | @35.26611,36.71139 | 2024-12-03..>
Maardis | @35.2546,36.7554 | 2024-12-03..>
Hama | @35.133,36.75 | 2024-12-05..>
Salamiyah | @35.01167,37.0525 | 2024-12-05..>
Rastan | @34.927,36.733 | 2024-12-06..>
Talbiseh | @34.83333,36.73333 | 2024-12-06..>
# Homs fell late on 7 December, with some reports dated the next morning.
Homs | @34.7333,36.7167 | 2024-12-07..>
# Southern operations. Daraa changed hands overnight on 6–7 December.
Suwayda | @32.7125,36.56667 | 2024-12-06..>
Daraa | @32.618,36.103 | 2024-12-07..>
Quneitra provincial capital | @33.17,35.87 | 2024-12-07..>
As-Sanamayn | @33.07111,36.18417 | 2024-12-07..>
Darayya | @33.45,36.25 | 2024-12-07..>
Jaramana | @33.483,36.35 | 2024-12-07..>
Damascus | @33.5167,36.25 | 2024-12-08..>
Sednaya Prison | @33.665,36.32861 | 2024-12-08..>
# Coastal cities held until the fall of Damascus
Latakia | @35.52,35.79 | 2024-12-08..>
Jableh | @35.35,35.917 | 2024-12-08..>
Tartus | @34.89,35.89 | 2024-12-08..>
# Limit interpolation at the Lebanese and Jordanian borders
Tripoli | @34.437,35.85 | n
Baalbek | @34.006,36.208 | n
Zahle | @33.846,35.902 | n
Irbid | @32.555,35.85 | n
Mafraq | @32.342,36.204 | n
`,
};
