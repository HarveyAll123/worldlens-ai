import type { TheatreSource } from './types';

export const GOLAN_1973: TheatreSource = {
  id: 'yom-kippur-1973-golan',
  name: 'Golan Heights and the Damascus road',
  war: 'October 1973 War',
  conflictId: 'conflict-arab-israeli',
  sideA: 'Israel',
  sideB: 'Syria and allied forces',
  start: '1973-10-06',
  end: '1973-10-24',
  horizonDays: 1,
  maxEdgeKm: 48,
  colorA: 'israel',
  colorB: 'syria',
  politiesA: '^israel$',
  politiesB: '^syrian arab republic$',
  sources: [
    'https://www.encyclopedia.com/history/asia-and-africa/israeli-history/yom-kippur-war',
    'https://jewishvirtuallibrary.org/jsource/isdf/text/barjoseph.pdf#page=5',
    'https://www.benning.army.mil/armor/earmor/content/issues/2019/Fall/4Kichen19.pdf#page=2',
    'https://en.wikipedia.org/wiki/First_Battle_of_Mount_Hermon',
    'https://en.wikipedia.org/wiki/Third_Battle_of_Mount_Hermon',
    'https://en.wikipedia.org/wiki/Tal_Saki',
    'https://en.wikipedia.org/wiki/Khushniyeh',
    'https://www.geonames.org/164526/tall-ash-shahm.html',
  ],
  note: 'The Syrian advance reached the southern plateau overnight on 6–7 October. The map follows the main road junctions and the Israeli counterattack into Syria. The isolated Hermon post remained in Syrian hands after the plateau changed hands.',
  places: `
# Israeli positions. El Al was approached but held. The fighting at
# Nafakh penetrated the base briefly on the 7th, within one map day.
Kiryat Shmona | @33.208,35.57 | <..>
Bnot Yaakov bridge | @33.008,35.628 | <..>
Ein Gev | @32.782,35.641 | <..>
El Al | @32.806,35.735 | <..>
Nafakh | @33.062,35.741 | <..>
Valley of Tears | @33.177,35.802 | <..>
Mas’ada | @33.232,35.756 | <..>
Quneitra | @33.126,35.823 | <..>
# The southern routes were cleared in stages by the 10th. Use the
# approaches to Tel Saki rather than treating the besieged men inside
# the bunker as having surrendered.
~Tel Saki approaches | @32.866,35.831 | <..1973-10-07, 1973-10-08..>
~Rafid road | @32.957,35.835 | <..1973-10-07, 1973-10-10..>
Khushniya | @32.999,35.811 | <..1973-10-07, 1973-10-10..>
Mount Hermon outpost | @33.3045,35.7976 | <..1973-10-06, 1973-10-22..>

# Advance beyond the prewar ceasefire line. Tel Shams held on 12 October.
Jubata al-Khashab | @33.226,35.832 | 1973-10-11..>
Khan Arnabah | @33.183,35.891 | 1973-10-11..>
Mazraat Beit Jinn | @33.333,35.917 | 1973-10-12..>
Tel Shams | @33.249,35.995 | 1973-10-13..>
Sa’sa’ | @33.284,36.023 | -
Kanakir | @33.267,36.101 | -
Kafr Shams | @33.125,36.157 | -
Nawa | @32.89,36.04 | -
Daraa | @32.618,36.102 | -
Damascus | @33.513,36.292 | -
Marjayoun | @33.36,35.59 | n
Irbid | @32.556,35.847 | n
`,
};
