import type { TheatreSource } from './types';

export const NEGEV: TheatreSource = {
  id: 'arab-israeli-1948-south',
  name: 'Southern Palestine and the Negev',
  war: '1948 Arab–Israeli War',
  conflictId: 'conflict-arab-israeli',
  sideA: 'Israeli forces',
  sideB: 'Egyptian and local Arab forces',
  start: '1948-05-15',
  end: '1949-01-07',
  horizonDays: 3,
  maxEdgeKm: 55,
  colorA: 'israel',
  colorB: 'egypt',
  politiesA: '^israel$',
  politiesB: '^(kingdom of egypt|all-palestine government|gaza strip)$',
  sources: [
    'https://www.kkl.org.il/travel/trips/246/',
    'https://shimur.org/wp-content/uploads/2023/11/%D7%9E%D7%92%D7%96%D7%99%D7%9F-8-%D7%9E%D7%95%D7%A0%D7%92%D7%A9-%D7%9C%D7%A6%D7%99%D7%91%D7%95%D7%A8.pdf#page=67',
    'https://www.hahagana.org.il/sites/sites/sitepage/?itemId=48436',
    'https://pal48.ps/public/en/article/1307/pdf#page=7',
    'https://ihjr.org/wp-content/uploads/2024/06/Two-Sides-of-the-Coin-English-Arabic.pdf#page=129',
    'https://en.wikipedia.org/wiki/Battle_of_Yad_Mordechai',
    'https://en.wikipedia.org/wiki/Battle_of_Nirim',
    'https://en.wikipedia.org/wiki/Battles_of_Negba',
    'https://en.wikipedia.org/wiki/Battle_of_Be%27erot_Yitzhak',
    'https://en.wikipedia.org/wiki/Hulayqat',
    'https://en.wikipedia.org/wiki/Battles_of_Kfar_Darom',
    'https://en.wikipedia.org/wiki/Operation_Yoav',
    'https://en.wikipedia.org/wiki/Operation_Horev',
    'https://en.wikipedia.org/wiki/Battles_of_Bir_%27Asluj',
    'https://en.wikipedia.org/wiki/Battle_of_%27Auja',
    'https://en.wikipedia.org/wiki/Operation_Hisul',
    'https://en.wikipedia.org/wiki/Battles_of_the_Separation_Corridor',
  ],
  note: 'The southern front from the Egyptian intervention through the January ceasefire. The line approximates control between defended settlements and garrisons. The isolated Egyptian force around al-Faluja remained after the ceasefire.',
  places: `
# Place besieged settlements at their wartime locations. The present
# kibbutzim of Nirim, Be’erot Yitzhak and Nitzanim are elsewhere.
Be’er Tuvia | @31.735,34.725 | <..>
Negba | @31.661,34.683 | <..>
Gal On | @31.633,34.847 | <..>
Nir Am | @31.52,34.581 | <..>
Be’erot Yitzhak | @31.465,34.507 | <..>
Nirim at Dangour | @31.239,34.338 | <..>
Revivim | @31.044,34.721 | <..>
Yad Mordechai | @31.589,34.558 | <..1948-05-24, 1948-11-05..>
Nitzanim | @31.717,34.634 | <..1948-06-07, 1948-10-28..>
Hulayqat | @31.605,34.643 | <..1948-07-08, 1948-10-19..>
Kfar Darom | @31.395,34.35 | <..1948-07-09

# Operation Yoav, the coastal withdrawal and the Faluja pocket.
Isdud | @31.754,34.66 | 1948-10-28..>
Al-Majdal | @31.666,34.588 | 1948-11-04..>
Barbara | @31.625,34.6 | 1948-11-05..>
Al-Faluja | @31.622,34.752 | -
Bayt Jibrin | @31.606,34.896 | 1948-10-24..>
Al-Dawayima | @31.533,34.918 | 1948-10-29..>
Beersheba | @31.244,34.794 | 1948-10-21..>

# Southern and coastal road axes. The late December thrust into Sinai
# did not take al-Arish. Keep the Egyptian rear separate from Auja.
Bir Thamila area | @31.008,34.774 | 1948-12-26..>
Auja al-Hafir | @30.886,34.423 | 1948-12-27..>
Gaza City | @31.504,34.466 | -
Beit Hanoun | @31.541,34.537 | -
Khan Yunis | @31.346,34.306 | -
Rafah | @31.287,34.251 | -
Al-Arish | @31.132,33.799 | -
Hebron | @31.532,35.095 | n
`,
};
