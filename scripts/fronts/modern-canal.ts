import type { TheatreSource } from './types';

export const CANAL_1973: TheatreSource = {
  id: 'yom-kippur-1973-sinai',
  name: 'Suez Canal crossings and Sinai',
  war: 'October 1973 War',
  conflictId: 'conflict-arab-israeli',
  sideA: 'Israel',
  sideB: 'Egypt',
  start: '1973-10-06',
  end: '1973-10-25',
  horizonDays: 1,
  maxEdgeKm: 82,
  colorA: 'israel',
  colorB: 'egypt',
  politiesA: '^israel$',
  politiesB: '^egypt$',
  sources: [
    'https://www.encyclopedia.com/history/asia-and-africa/israeli-history/yom-kippur-war',
    'https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/mcgrath_crossing.pdf#page=193',
    'https://digitallibrary.un.org/record/605125/files/S_SUPP_1973_4--%5EOR_SC_1973_IV%5E-EN.pdf#page=66',
    'https://researchcentre.army.gov.au/sites/default/files/aaj_323_apr_1976.pdf#page=44',
    'https://en.wikipedia.org/wiki/Operation_Badr_%281973%29',
    'https://en.wikipedia.org/wiki/Yom_Kippur_War',
    'https://en.wikipedia.org/wiki/Battle_of_Fort_Lahtzanit',
    'https://en.wikipedia.org/wiki/Battles_of_Fort_Budapest',
    'https://en.wikipedia.org/wiki/Fayid_Air_Base',
    'https://en.wikipedia.org/wiki/Battle_of_the_Chinese_Farm',
    'https://en.wikipedia.org/wiki/Battle_of_Ismailia',
    'https://en.wikipedia.org/wiki/Battle_of_Suez',
  ],
  note: 'The east-bank positions show the broad Egyptian bridgeheads. Some surrounded forts held longer. The west-bank counterattack reached the Gulf of Suez, but Egyptian troops kept both Ismailia and Suez.',
  places: `
# The coastal fort held through both assaults. Farther south, mark the
# bridgeheads established overnight on 6–7 October. The area pins are
# deliberately separate from the dates of surrender of individual forts.
Fort Budapest | @31.1753,32.446 | <..>
Fort Lahtzanit | @31.0814,32.342 | <..1973-10-06
~Qantara bridgehead | @30.85,32.35 | <..1973-10-07
~Firdan east bank | @30.661,32.363 | <..1973-10-07
~Lake Timsah east bank | @30.575,32.376 | <..1973-10-07
~Chinese Farm sector | @30.45,32.4 | <..1973-10-07, 1973-10-18..>
~Little Bitter Lake approaches | @30.235,32.57 | <..1973-10-07
~Third Army bridgehead | @30.067,32.626 | <..1973-10-07

# Israeli rear east of the Egyptian advance.
Romani | @31.008,32.708 | <..>
Baluza | @31.01,32.588 | <..>
Bir Gifgafa | @30.405,33.151 | <..>
Gidi Pass | @30.185,32.875 | <..>
Mitla Pass | @30.015,32.883 | <..>
Ras Sudr | @29.594,32.716 | <..>

# Israeli west-bank crossing. The Egyptian withdrawal from the
# Serapeum positions followed the second day's fighting on the 19th.
~Deversoir west bank | @30.419,32.338 | 1973-10-16..>
~Serapeum positions | @30.48,32.32 | 1973-10-19..>
Fayid airfield | @30.33,32.27 | 1973-10-20..>
Cairo–Suez road, km 101 | @30.026,32.315 | 1973-10-23..>
Adabiya naval base | @29.923,32.472 | 1973-10-24..>
Port Said | @31.26,32.301 | -
Manzala | @31.158,31.938 | -
~Ismailia | @30.596,32.272 | -
Abu Suweir | @30.575,32.115 | -
Tall al-Kabir | @30.544,31.79 | -
~Suez | @29.967,32.55 | -
`,
};
