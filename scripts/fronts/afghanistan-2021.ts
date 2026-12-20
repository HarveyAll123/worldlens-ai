import type { TheatreSource } from './types';

/**
 * Taliban control of administrative centres, crossings and a few other
 * documented positions. The Lead Inspector General's figure 2 supplies
 * one consistent calendar for all 34 provincial capitals. A provincial
 * capital changing hands does not transfer every district on that date.
 * Additional district centres and their dates follow Roger Helms's updated
 * 28 December 2021 map for the Afghanistan Analysts Network. Coordinates
 * read from its district symbols are approximate. At the outer frontier,
 * unnamed points extend a district's shading to the edge of the OHM mask.
 */
export const AFGHANISTAN_2021: TheatreSource = {
  id: 'afghanistan-2021',
  name: 'Afghanistan, the 2021 Taliban offensive',
  war: 'War in Afghanistan',
  conflictId: 'conflict-afghanistan-2001',
  sideA: 'Taliban',
  sideB: 'Afghan government and anti-Taliban resistance',
  start: '2021-05-01',
  end: '2021-09-06',
  horizonDays: 3,
  maxEdgeKm: 280,
  colorA: 'taliban',
  colorB: 'afghan-government',
  // OHM changes its national name on the day the Taliban entered Kabul.
  politiesA: '^afghanistan$',
  politiesB: '^islamic republic of afghanistan$',
  note: 'The lines estimate control between documented town centres and crossings. Rural control often changed earlier. Kabul covers the city centre and excludes the airport evacuation. The fall of Bazarak marks the end of this reconstruction. Resistance continued in the mountains.',
  sources: [
    // Operation Freedom’s Sentinel, July–September 2021, figure 2.
    'https://www.oversight.gov/sites/default/files/documents/reports/2021-11/LEAD-INSPECTOR-GENERAL-OPERATION-FREEDOM%E2%80%99S-SENTINEL-JULY-1-2021-SEPTEMBER-30-2021.pdf#page=21',
    'https://digitallibrary.un.org/record/3940834/files/A_76_328--S_2021_759-EN.pdf#page=2',
    // District centres held before May and the first district losses.
    'https://www.ecoi.net/en/file/local/2054554/2021_06_EASO_COI_Report_Afghanistan_Security_situation.pdf#page=182',
    'https://www.afghanistan-analysts.org/en/wp-content/uploads/sites/2/2021/12/Afghanistan-District-Control-Detailed-Helms-for-AAN-2021.pdf',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/afghanistans-conflict-in-2021-2-republic-collapse-and-taleban-victory-in-the-long-view-of-history/',
    'https://factcheck.pajhwok.com/en/2021/06/29/taliban-claim-capturing-18-districts-govt-says-vacated/',
    'https://www.aljazeera.com/news/2021/5/6/taliban-captures-key-afghan-dam-as-fighting-rages',
    // The northern offensive, border crossings and local accounts of takeovers.
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/a-quarter-of-afghanistans-districts-fall-to-the-taleban-amid-calls-for-a-second-resistance/',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/menace-negotiation-attack-the-taleban-take-more-district-centres-across-afghanistan/',
    'https://www.afghanistan-analysts.org/en/reports/war-and-peace/afghanistans-conflict-in-2021-1-the-talebans-sweeping-offensive-as-told-by-people-on-the-ground/',
    'https://www.aljazeera.com/news/2021/6/22/taliban-capture-afghanistans-main-tajikistan-border-crossing',
    'https://en.wikipedia.org/wiki/2021_Taliban_offensive',
    'https://www.straitstimes.com/asia/south-asia/taliban-say-they-have-entered-capital-of-holdout-afghan-region',
  ],
  places: `
# --- District centres already held by the Taliban
Almar | @35.96,64.28 | <..>
Baghran | @33.067,65.092 | <..>
Musa Qala | @32.464,64.747 | <..>
Nawzad | @32.4,64.467 | <..>
Dishu | @30.436,63.336 | <..>
Khanashin | @30.549,63.79 | <..>

# --- Selected districts and crossings. The government briefly retook Andkhoy.
Burka | @36.223,69.157 | 2021-05-04..>
Dahla Dam | @31.856,65.892 | 2021-05-06..>
Nerkh | @34.356,68.74 | 2021-05-11..>
Jalrez | @34.472,68.651 | 2021-05-21..>
Qaisar | @35.689,64.295 | 2021-06-06..>
Jaghatu (Ghazni) | @33.577,68.186 | 2021-06-08..>
Lash-e Juwayn | @31.717,61.626 | 2021-06-13..>
Dasht-e Archi | @37.071,69.298 | 2021-06-20..>
Sher Khan Bandar | @37.184,68.616 | 2021-06-22..>
Andkhoy | @36.95,65.117 | 2021-06-24..2021-06-25, 2021-06-26..>
Baraki Barak | @33.967,68.967 | 2021-06-29..>
Ishkashim | @36.709,71.574 | 2021-07-05..>
Islam Qala | @34.66,61.108 | 2021-07-08..>
Torghundi | @35.243,62.277 | 2021-07-09..>
Spin Boldak | @31.008,66.398 | 2021-07-14..>
Torkham | @34.115,71.074 | 2021-08-15..>

# --- Farah, Herat, Badghis and Ghor. Districts fell well before their provincial capitals.
Pusht-e Koh (Herat) | @33.303,61.902 | <..>
Zer Koh | @33.185,62.171 | <..>
Sheb Koh | @32.128,61.604 | <..>
Bakwa | @32.236,62.936 | <..>
Gulistan | @32.611,63.652 | <..>
Murghab | @35.58,63.321 | <..>
Ghormach | @35.725,63.768 | <..>
Jawand | @35.064,64.126 | 2021-06-08..>
Tulak | @34.106,64.296 | 2021-06-12..>
Bala Buluk | @32.632,62.459 | 2021-06-13..>
Anar Dara | @32.767,61.645 | 2021-06-14..>
Obeh | @34.367,63.16 | 2021-06-14..>
Farsi | @33.786,63.257 | 2021-06-25..>
Ghorian | @34.339,61.476 | 2021-07-05..>
Qadis | @34.8,63.426 | 2021-07-06..>
Gulran | @34.932,61.76 | 2021-07-08..>
Adraskan | @33.646,62.259 | 2021-07-08..>
Karrokh | @34.484,62.569 | 2021-07-08..>
Pasaband | @33.688,64.849 | 2021-07-11..>
Purchaman | @33.137,63.846 | 2021-07-14..>
Qala-ye Kah | @32.301,61.502 | 2021-07-19..>

# --- Nimruz, the lower Helmand and the southern districts of Kandahar.
Sangin bazaar | @32.073,64.834 | <..>
Reg (Kandahar) | @29.75,65.725 | <..>
Arghistan | @31.637,67.172 | 2021-05-12..>
Khash Rod | @31.629,62.875 | 2021-06-20..>
Gereshk | @31.822,64.57 | 2021-06-29..>
Washir | @32.254,63.856 | 2021-07-06..>
Chakhansur | @31.171,62.06 | 2021-07-09..>
Shorabak | @30.139,66.003 | 2021-07-09..>
Garmsir | @31.116,64.195 | 2021-07-11..>
Nawa | @31.392,64.319 | 2021-07-14..>
Marjah | @31.521,64.118 | 2021-07-22..>
Chahar Burjak | @30.282,62.039 | 2021-08-10..>

# --- Northern frontier and the crossings towards Badakhshan.
Dawlatabad (Faryab) | @36.417,64.887 | 2021-06-08..>
Darzab | @35.763,65.755 | 2021-06-22..>
Qarqin | @37.41,66.018 | 2021-06-21..>
Khamyab | @37.52,65.718 | 2021-06-22..>
Shortepa | @37.327,66.816 | 2021-06-27..>
Sholgara | @36.314,66.871 | 2021-06-21..>
Balkh | @36.755,66.885 | 2021-06-21..>
Khulm | @36.695,67.683 | 2021-08-14..>
Kaldar | @37.199,67.664 | 2021-08-15..>
Imam Sahib | @37.181,68.918 | 2021-06-21..>
Khwaja Bahauddin | @37.345,69.533 | 2021-06-20..>
Khwahan | @37.886,70.222 | 2021-07-05..>
Darwaz Bala | @38.4,70.803 | 2021-07-05..>
Shighnan | @37.55,71.49 | 2021-07-06..>
Wakhan | @36.952,72.327 | 2021-07-05..>
Zebak | @36.53,71.349 | 2021-07-04..>

# --- Approaches to the central highlands and eastern provincial capitals.
Ajristan | @33.514,67.194 | <..>
Kakar | @32.841,67.076 | <..>
Gizab | @33.379,66.264 | 2021-06-02..>
Khas Uruzgan | @32.939,66.639 | 2021-06-14..>
Chora | @32.857,66.046 | 2021-06-21..>
Qarabagh (Ghazni) | @33.194,68.109 | 2021-06-23..>
Ghorak | @32.018,65.105 | 2021-06-24..>
Malistan | @33.297,67.179 | 2021-07-12..>
Kahmard | @35.322,67.632 | 2021-07-12..>
Sayghan | @35.183,67.681 | 2021-07-13..>
Dawlatyar | @34.552,65.778 | 2021-08-10..>
Dushi | @35.607,68.692 | 2021-08-11..>
Panjab | @34.388,67.023 | 2021-08-15..>
Mandol | @35.283,70.175 | 2021-06-08..>
Barg-e Matal | @35.683,71.354 | 2021-06-26..>
Kamdesh | @35.426,71.339 | 2021-08-16..>
Maruf | @31.904,67.632 | 2021-06-26..>
Terwa | @31.798,68.411 | 2021-08-15..>

# --- Geographic limits of the same districts, with no separate capture events.
~Gulran northwest | @35.45,61.34 | 2021-07-08..>
~Ghorian west | @34.06,60.79 | 2021-07-05..>
~Anar Dara west | @32.8,61.01 | 2021-06-14..>
~Lash-e Juwayn west | @31.8,61.03 | 2021-06-13..>
~Chahar Burjak west | @29.9,61.02 | 2021-08-10..>
~Chahar Burjak south | @29.45,62.5 | 2021-08-10..>
~Dishu south | @29.65,64.5 | <..>
~Shorabak south | @29.91,66.13 | 2021-07-09..>
~Paktika southeast | @31.83,69.06 | 2021-08-15..>
~Wakhan east | @37.08,73.43 | 2021-07-05..>
~Wakhjir | @37.3,74.72 | 2021-07-05..>

# Outside the Afghan frontier. Leave out line segments that would join two
# Afghan positions across a neighbouring country, especially around the Panj.
~Iran | @31.32,61.6 | n
~Turkmenistan (Kushk) | @35.21,62.33 | n
~Turkmenistan (Badghis) | @35.51,62.93 | n
~Turkmenistan (Jowzjan) | @37.49,65.49 | n
~Uzbekistan (west) | @37.44,66.31 | n
~Uzbekistan (Termez) | @37.37,67.24 | n
~Tajikistan (Amu Darya) | @37.19,67.94 | n
~Tajikistan (Lower Panj) | @37.22,68.43 | n
~Tajikistan (Takhar) | @37.233,69.41 | n
~Tajikistan (Kulob) | @37.69,69.89 | n
~Tajikistan (Darwaz) | @37.8,70.19 | n
~Tajikistan (Ishkashim) | @37.22,71.6 | n
~Tajikistan (Wakhan) | @37.15,72.14 | n
~Pakistan (Chitral) | @36.22,71.74 | n
~Pakistan (Nuristan) | @35.99,71.39 | n
~Pakistan (Kunar) | @34.57,71.31 | n
~Pakistan (Kurram) | @33.9,70.12 | n
~Pakistan (Zabul) | @31.8,68.2 | n

# --- The 33 provincial capitals taken in August
Zaranj | @30.96,61.86 | 2021-08-06..>
Sheberghan | @36.658,65.738 | 2021-08-07..>
Sar-e Pul | @36.221,65.928 | 2021-08-08..>
Kunduz | @36.728,68.873 | 2021-08-08..>
Taloqan | @36.73,69.54 | 2021-08-08..>
Aybak | @36.261,68.04 | 2021-08-09..>
Pul-e Khumri | @35.951,68.701 | 2021-08-10..>
Farah | @32.392,62.097 | 2021-08-10..>
Faizabad | @37.13,70.579 | 2021-08-11..>
Firozkoh (Chaghcharan) | @34.517,65.25 | 2021-08-12..>
Ghazni | @33.563,68.418 | 2021-08-12..>
Qala-e Naw | @34.983,63.133 | 2021-08-13..>
Kandahar | @31.613,65.716 | 2021-08-13..>
Lashkar Gah | @31.583,64.369 | 2021-08-13..>
Herat | @34.33,62.17 | 2021-08-13..>
Qalat | @32.112,66.887 | 2021-08-13..>
Tarin Kot | @32.633,65.867 | 2021-08-13..>
Nili | @33.717,66.117 | 2021-08-14..>
Pul-e Alam | @33.981,69.035 | 2021-08-14..>
Mazar-i-Sharif | @36.7,67.1 | 2021-08-14..>
Maymana | @35.93,64.77 | 2021-08-14..>
Mehtar Lam | @34.65,70.167 | 2021-08-14..>
Gardez | @33.6,69.215 | 2021-08-14..>
Sharana | @33.13,68.78 | 2021-08-14..>
Asadabad | @34.866,71.15 | 2021-08-14..>
Mahmud-i-Raqi | @35.017,69.333 | 2021-08-15..>
Jalalabad | @34.442,70.436 | 2021-08-15..>
Charikar | @35.018,69.168 | 2021-08-15..>
Khost | @33.339,69.92 | 2021-08-15..>
Bamyan | @34.825,67.833 | 2021-08-15..>
Parun | @35.417,70.917 | 2021-08-15..>
Maidan Shahr | @34.45,68.8 | 2021-08-15..>
Kabul | @34.519,69.181 | 2021-08-15..>

# --- Panjshir. Rukhah district centre fell before the provincial capital.
Rukhah | @35.265,69.469 | 2021-09-05..>
Bazarak | @35.313,69.516 | 2021-09-06..>
`,
};
