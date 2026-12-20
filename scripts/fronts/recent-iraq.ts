import type { TheatreSource } from './types';

/** Ground campaign through the seizure of Tikrit. Use Iraqi calendar days.
 * Northern Kurdish towns were outside Baghdad's control before the invasion.
 * Dates for the ports, airfields and bridges are distinct from city centres.
 */
export const IRAQ_2003: TheatreSource = {
  id: 'iraq-2003',
  name: 'Invasion of Iraq',
  war: 'Iraq War',
  conflictId: 'conflict-iraq-war',
  sideA: 'US-led coalition and Kurdish forces',
  sideB: 'Iraqi government forces',
  start: '2003-03-20',
  end: '2003-04-14',
  horizonDays: 3,
  maxEdgeKm: 245,
  colorA: 'allies',
  colorB: 'iraq',
  politiesA: '^kuwait$',
  politiesB: '^iraq$',
  note: 'The reconstruction follows the main approaches to Baghdad and the northern cities. US and British forces bypassed some towns and fought pockets of resistance after taking city centres. Kurdish forces already controlled much of the northeast. The map ends at Tikrit and does not cover the subsequent occupation.',
  sources: [
    'https://media.defense.gov/2023/May/05/2003216672/-1/-1/0/3667.PDF#page=134',
    // CENTCOM chronology and the UK Iraq Inquiry.
    'https://www.esd.whs.mil/Portals/54/Documents/FOID/Reading%20Room/Joint_Staff/09-F-1449_Operation_Iraqi_Freedom_OIF_History_Brief.pdf#page=12',
    'https://assets.publishing.service.gov.uk/media/5a7f968fe5274a2e8ab4d16a/The_Report_of_the_Iraq_Inquiry_-_Volume_VII.pdf#page=71',
    'https://medcoeckapwstorprd01.blob.core.usgovcloudapi.net/achh/498thinIraq.pdf#page=14',
    'https://www.marines.mil/portals/1/Publications/U.S.%20Marines%20in%20Iraq%2C%202003_Basrah%2C%20Baghdad%20and%20Beyond%20%20PCN%2010600000200.pdf?ver=2017-04-13-122949-217#page=195',
    // The southern ports, Tallil and the Euphrates towns.
    'https://www.royalnavy.mod.uk/news/2023/march/20/230320-al-faw-becomes-corps-memorable-date',
    'https://www.ourmidland.com/news/article/U-S-Seizes-Iraqi-Towns-2-Marines-Killed-7193403.php',
    'https://www.upi.com/Defense-News/2003/03/25/Brits-battle-in-Basra-Marines-capture-170/64801048630058/',
    'https://media.defense.gov/2019/Mar/12/2002099830/-1/-1/0/b_0154_caudill_defending_air_bases_in_an_age_of_insurgency_vol_ii.pdf#page=77',
    'https://en.wikipedia.org/wiki/Nasiriyah',
    'https://www.washingtonpost.com/archive/politics/2003/04/05/82nd-airborne-division-seizes-parts-of-city-along-supply-route/620e3943-7b25-4b1d-8c75-34b8db6883c5/',
    'https://www.latimes.com/archives/la-xpm-2003-apr-02-war-iraq2-story.html',
    'https://www.armyupress.army.mil/Portals/7/Research-and-Books/Archives/2019/PDF/Nov-2019-TheDivisionFight.pdf#page=177',
    'https://www.washingtonpost.com/archive/politics/2003/04/10/us-takes-last-of-3-key-shiite-cities/5a1cfda6-c216-4ab2-98bc-422dbf6e12f9/',
    // Kurdish administration before the invasion and the takeover in the north.
    'https://www.everycrsreport.com/files/20171121_R45025_94ae29221770dc45598da3272ff09f4e3b9b9eb5.html',
    'https://www.army.mil/article/264978/to_baghdad_and_beyond_arsof_in_operation_iraqi_freedom',
  ],
  places: `
# Kuwait
Kuwait City | @29.375,47.977 | <..>
Jahra | @29.337,47.66 | <..>
Ali Al Salem | @29.347,47.521 | <..>
Abdali | @30.014,47.71 | <..>
Salmi | @29.108,46.68 | <..>
# Lower Iraq. The coalition controlled the port before it held the whole town.
Faw Peninsula | @29.9753,48.4725 | 2003-03-21..>
Safwan | @30.13,47.72 | 2003-03-21..>
Rumaila oil field | @30.29,47.42 | 2003-03-21..>
Umm Qasr | @30.0281,47.9369 | 2003-03-25..>
Basra Airport | @30.55,47.66 | 2003-03-23..>
Basra | @30.5,47.8 | 2003-04-06..>
# Western bank and the Euphrates crossings
Jalibah Airfield | @30.5469,46.6022 | 2003-03-21..>
Tallil Airfield | @30.936,46.09 | 2003-03-23..>
Nasiriyah | @31.05,46.2667 | 2003-03-29..>
Qalat Sukkar | @31.86,46.07 | 2003-03-29..>
Samawah | @31.3167,45.2833 | 2003-04-04..>
Najaf | @32,44.3333 | 2003-04-04..>
Karbala Gap | @32.6161,43.91 | 2003-04-02..>
Karbala | @32.61,44.024 | 2003-04-06..>
Hillah | @32.48,44.43 | 2003-04-09..>
Musayyib crossing | @32.78,44.29 | 2003-04-02..>
Numaniyah crossing | @32.56,45.41 | 2003-04-02..>
# The Army dates the Haditha assault to the night before the timeline's 1 April seizure.
# Iraqi counterattacks on the approaches continued after the airdrop.
~Haditha downstream | @34.145,42.378 | -
~Haditha east bank | @34.197,42.397 | -
Haditha Dam | @34.2069,42.355 | 2003-04-01..>
Baghdad International Airport | @33.262,44.235 | 2003-04-04..>
Rasheed Air Base | @33.2778,44.4947 | 2003-04-08..>
Baghdad | @33.3147,44.4208 | 2003-04-09..>
Tikrit | @34.61,43.68 | 2003-04-14..>
# The north
Zakho | @37.14,42.69 | <..>
Duhok | @36.86,42.99 | <..>
Erbil | @36.19,44.01 | <..>
Sulaymaniyah | @35.56,45.43 | <..>
Bardarash | @36.49,43.57 | 2003-04-03..>
Kirkuk | @35.47,44.39 | 2003-04-10..>
Mosul | @36.34,43.13 | 2003-04-11..>
# Neighbouring territory
Khorramshahr | @30.44,48.18 | n
Abadan | @30.34,48.3 | n
Mehran | @33.12,46.17 | n
Qasr-e Shirin | @34.515,45.58 | n
Nusaybin | @37.08,41.22 | n
Hafar al-Batin | @28.43,45.96 | n
`,
};
