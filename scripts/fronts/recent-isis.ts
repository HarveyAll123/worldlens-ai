import type { TheatreSource } from './types';

/** West Point's table 1 supplies the starting chronology. The UN and
 * Inspector General distinguish city centres, districts and later clearance. */
export const IRAQ_ISIS: TheatreSource = {
  id: 'iraq-isis',
  name: 'War against the Islamic State in Iraq',
  war: 'War in Iraq (2013–2017)',
  conflictId: 'conflict-war-in-iraq-2013',
  sideA: 'Islamic State and associated armed groups',
  sideB: 'Iraqi, Kurdish and allied forces',
  start: '2014-01-03',
  end: '2017-11-17',
  horizonDays: 12,
  maxEdgeKm: 190,
  colorA: 'isis',
  colorB: 'iraq',
  politiesA: '^$',
  politiesB: '^iraq$',
  note: 'The map follows towns and crossings in Iraq from the takeover of Fallujah to the loss of Rawa, the last town held by ISIS. Control of desert areas and routes between them is less certain. Iraqi and Kurdish forces are grouped together even where they disputed control with each other.',
  sources: [
    'https://ctc.westpoint.edu/wp-content/uploads/2017/07/The-Fight-Goes-On.pdf#page=10',
    'https://gppi.net/media/Gaston_Derzsi-Horvath_Iraq_After_ISIL_180830_132652.pdf#page=17',
    'https://www.ecoi.net/en/file/local/1174082/1226_1406099149_unami-ohchr-poc-20report-final-18july2014a.pdf#page=12',
    'https://www.refworld.org/sites/default/files/legacy-pdf/en/2014-12/55a4baee4.pdf#page=13',
    'https://www.ecoi.net/en/file/local/1417896/1226_1510821127_mosul-report-17oct2016-10jul201731-october-2017.pdf#page=11',
    'https://understandingwar.org/wp-content/uploads/2025/05/2014-06-2120Control20Zone20Map.pdf#page=1',
    'https://www.usip.org/sites/default/files/Turkmen-in-Tal-Afar-Perceptions-of-Reconciliation-and-Conflict-Report.pdf#page=7',
    'https://www.rferl.org/a/iraq-mosul-dam-is-recaptured/26537594.html',
    // Al-Mada, 11 June 2014, and the US inspector general's chronology
    // distinguish the airfield west of Qayyarah from the town itself.
    'https://almadapaper.net/file/archiveto2615/3099/Issue%20492.pdf#page=2',
    'https://media.defense.gov/2017/Apr/13/2001732249/-1/-1/1/FY2016_LIG_OCO_OIR_Q4_REPORT_SEPT2016_GOLD72.PDF#page=38',
    'https://oig.usaid.gov/sites/default/files/2018-06/operation_inherent_resolve_12312015_0.pdf#page=19',
    'https://en.wikipedia.org/wiki/Third_Battle_of_Fallujah',
    'https://media.defense.gov/2017/Dec/19/2001858323/-1/-1/1/2017_LIG_OCO_OIR_Q4_092017_3.PDF#page=9',
    'https://www.longwarjournal.org/archives/2014/06/isis_seizes_more_tow.php',
    'https://ctc.westpoint.edu/the-hawija-offensive-a-liberation-exposes-faultlines/',
    'https://www.kuna.net.kw/en/News?newsId=2639191',
    'https://www.yahoo.com/news/iraqi-forces-enter-al-qaim-final-offensive-islamic-081509792.html',
    'https://www.abc.net.au/news/2017-11-17/iraqi-forces-recapture-last-islamic-state-held-town/9163944',
  ],
  places: `
# Anbar and the Euphrates. Ramadi marks the government centre.
# Fallujah's last neighbourhoods held out after the centre fell on June 17.
Fallujah | @33.3667,43.7667 | 2014-01-03..2016-06-26
Ramadi | @33.4167,43.3 | 2015-05-17..2015-12-28
Hit | @33.64,42.83 | 2014-10-02..2016-04-14
Haditha | @34.14,42.38 | -
Anah | @34.37,41.98 | 2014-06-21..2017-09-21
Rawa | @34.48,41.92 | 2014-06-21..2017-11-17
Al-Qaim crossing | @34.39,40.99 | 2014-06-21..2017-11-03
Rutba | @33.04,40.28 | 2014-06-21..2016-05-19, 2016-10-24..2016-10-25
Jurf al-Sakhar | @32.8744,44.1944 | 2014-06-09..2014-10-26
# Central Iraq and Diyala
Tikrit | @34.6025,43.6833 | 2014-06-11..2015-03-31
Baiji | @34.9333,43.4833 | 2014-06-11..2014-11-14, 2014-12-21..2015-10-21
Hawija | @35.3233,43.7739 | 2014-06-10..2017-10-05
Jalula | @34.2797,45.1661 | 2014-08-11..2014-11-24
Saadiya | @34.22,45.08 | 2014-06-13..2014-11-24
# Nineveh. The Tigris divides east Mosul from the western Old City.
Qayyarah West airfield | @35.766,43.122 | 2014-06-10..2016-07-09
East Mosul | @36.36,43.195 | 2014-06-10..2017-01-24
Mosul | @36.3372,43.1358 | 2014-06-10..2017-07-10
Tal Afar | @36.3742,42.4536 | 2014-06-16..2017-08-27
Sinjar | @36.32,41.86 | 2014-08-03..2015-11-13
Mosul Dam | @36.6303,42.8231 | 2014-08-07..2014-08-18
# Government and Kurdish centres. A siege or raid did not by itself transfer control.
Zakho | @37.14,42.69 | -
Duhok | @36.86,42.99 | -
Erbil | @36.19,44.01 | -
Sulaymaniyah | @35.56,45.43 | -
Kirkuk | @35.47,44.3958 | -
Amirli | @34.725,44.5875 | -
Khanaqin | @34.35,45.39 | -
Baqubah | @33.75,44.64 | -
Samarra | @34.2,43.88 | -
Balad | @34.01,44.15 | -
Baghdad | @33.3147,44.4208 | -
Hillah | @32.48,44.43 | -
Karbala | @32.61,44.024 | -
Najaf | @32,44.3333 | -
# Cut off interpolation toward Syria, Iran, Jordan and Turkey.
Al Hasakah | @36.49,40.75 | n
Deir ez-Zor | @35.34,40.14 | n
Duhok border beyond Zakho | @37.25,42.49 | n
Qasr-e Shirin | @34.515,45.58 | n
Karameh crossing | @32.55,38.99 | n
`,
};
