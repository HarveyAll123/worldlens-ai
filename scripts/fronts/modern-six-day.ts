import type { TheatreSource } from './types';

export const SIX_DAY_WAR: TheatreSource = {
  id: 'six-day-war-1967',
  name: 'Sinai, Gaza, West Bank and Golan Heights',
  war: 'Six-Day War',
  conflictId: 'conflict-arab-israeli',
  sideA: 'Israel',
  sideB: 'Egypt, Jordan and Syria',
  start: '1967-06-05',
  end: '1967-06-10',
  horizonDays: 1,
  maxEdgeKm: 207,
  colorA: 'israel',
  colorB: 'arab-coalition',
  politiesA: '^israel$',
  politiesB:
    '^(united arab republic|jordan|syrian arab republic|egypt|gaza strip|egyptian administration of gaza)$',
  sources: [
    'https://www.idf.il/en/mini-sites/six-day-war-timeline-1/six-day-war-timeline/',
    'https://openscholar.huji.ac.il/sites/default/files/harry-truman/files/atlasenglish.pdf#page=20',
    'https://www.rfservicesltd.co.uk/Jewish/Encyclopaedia%20Judaica/encyclopedia%20judaica/Encyclopaedia%20Judaica%20-%20vol%2018%20%28San-Sol%29.pdf#page=654',
    'https://www.sixdaywar.org/war/the-syrian-front/',
    'https://en.wikipedia.org/wiki/Six-Day_War',
  ],
  note: 'Daily military positions on three fronts. Control at the end of each day is shown where a position changed hands several times. The territorial changes on 10 June follow the historical base map.',
  places: `
# Israeli rear and positions that held under fire.
Eilat | @29.557,34.952 | <..>
Mitzpe Ramon | @30.61,34.802 | <..>
Beersheba | @31.252,34.791 | <..>
Nitzana | @30.887,34.421 | <..>
Nirim | @31.335,34.395 | <..>
Sderot | @31.524,34.596 | <..>
Tel Aviv | @32.085,34.782 | <..>
West Jerusalem | @31.766,35.164 | <..>
Netanya | @32.323,34.854 | <..>
Afula | @32.61,35.29 | <..>
Degania | @32.708,35.574 | <..>
Ein Gev | @32.782,35.641 | <..>
Kiryat Shmona | @33.208,35.57 | <..>

# Sinai and the Gaza Strip. The airport fell before the centre of
# al-Arish. The Abu Ageila attack began late on 5 June.
Rafah crossing | @31.249,34.258 | 1967-06-05..>
Sheikh Zuweid | @31.217,34.111 | 1967-06-05..>
Gaza City | @31.504,34.466 | 1967-06-06..>
Abu Ageila | @30.84,34.256 | 1967-06-06..>
Al-Arish airfield | @31.073,33.836 | 1967-06-06..>
Al-Arish | @31.132,33.799 | 1967-06-07..>
Khan Yunis | @31.346,34.306 | 1967-06-07..>
Quseima | @30.673,34.371 | 1967-06-07..>
Jebel Libni | @30.789,33.755 | 1967-06-07..>
Sharm el-Sheikh | @27.861,34.301 | 1967-06-07..>
Bir Gifgafa | @30.405,33.151 | 1967-06-08..>
Qantara East | @30.855,32.321 | 1967-06-08..>
Ras Sudr | @29.594,32.716 | 1967-06-09..>
Port Said | @31.26,32.301 | -
Ismailia | @30.596,32.272 | -
Suez | @29.967,32.55 | -

# Jordanian front. The moves on the northern districts of Jerusalem
# preceded the entry into the Old City by one day.
Latrun | @31.837,34.98 | 1967-06-06..>
Ramallah | @31.904,35.205 | 1967-06-06..>
Jenin | @32.461,35.3 | 1967-06-06..>
Jerusalem Old City | @31.778,35.234 | 1967-06-07..>
Tulkarm | @32.31,35.029 | 1967-06-07..>
Bethlehem | @31.705,35.202 | 1967-06-07..>
Nablus | @32.222,35.262 | 1967-06-07..>
Jericho | @31.857,35.46 | 1967-06-07..>
Hebron | @31.532,35.095 | 1967-06-08..>
Irbid | @32.556,35.847 | -
Amman | @31.953,35.91 | -
Madaba | @31.716,35.794 | -
Karak | @31.185,35.705 | -
Aqaba | @29.532,35.007 | -

# Syrian front. Quneitra was entered hours after the radio announcement.
Tel Azaziat | @33.226,35.667 | 1967-06-09..>
Quneitra | @33.126,35.823 | 1967-06-10..>
Mas’ada | @33.232,35.756 | 1967-06-10..>
Khan Arnabah | @33.183,35.891 | -
Nawa | @32.89,36.04 | -
Daraa | @32.618,36.102 | -
Damascus | @33.513,36.292 | -
Tyre | @33.271,35.196 | n
Marjayoun | @33.36,35.59 | n
`,
};
