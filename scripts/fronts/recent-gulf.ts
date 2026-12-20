import type { TheatreSource } from './types';

/** The February offensive ended before the Marines took the Failaka garrison on 3 March. */
export const GULF_1991: TheatreSource = {
  id: 'gulf-war-1991',
  name: 'Invasion and liberation of Kuwait',
  war: 'Gulf War',
  conflictId: 'conflict-gulf-war',
  sideA: 'Iraq',
  sideB: 'Kuwait and coalition forces',
  start: '1990-08-02',
  end: '1991-02-28',
  horizonDays: 2,
  maxEdgeKm: 245,
  colorA: 'iraq',
  colorB: 'kuwait',
  politiesA: '^iraq$',
  politiesB: '^(kuwait|saudi arabia)$',
  note: 'Iraq occupied much of Kuwait in the first two days. The map tracks ground control through the ceasefire, including the brief Iraqi occupation of Khafji and the coalition advance into southern Iraq. Desert positions are approximate. The garrison on Failaka Island surrendered in March.',
  sources: [
    // USMC, The Liberation of Kuwait, chapter 2. The island was secured on 3 August.
    'https://www.govinfo.gov/content/pkg/GOVPUB-D214-PURL-gpo52758/pdf/GOVPUB-D214-PURL-gpo52758.pdf#page=36',
    'https://www.latimes.com/archives/la-xpm-1991-01-31-mn-618-story.html',
    'https://www.marines.mil/Portals/1/Publications/U.S.%20Marines%20in%20Battle%20Al-Khafji%20%20PCN%20106000400_1.pdf#page=7',
    // Saudi and Marine corps advances on Jahra, Kuwait City and the airport.
    'https://csis-website-prod.s3.amazonaws.com/s3fs-public/160628_Lessons_of_the_Gulf_War_1990-1991_full.pdf#page=616',
    'https://www.usmcu.edu/Portals/218/With%20the%201st%20Marine%20Division%20in%20Desert%20Shield%20and%20Desert%20Storm.pdf#page=121',
    'https://www.marines.mil/Portals/1/Publications/U.S.%20Marines%20in%20the%20Persian%20Gulf%2C%201990-1991_With%20the%20I%20Marine%20Expeditionary%20Force%20in%20Desert%20Shield.pdf?ver=2017-06-01-134642-233#page=108',
    'https://www.usmcu.edu/Outreach/Marine-Corps-University-Press/MCH/Marine-Corps-History-Winter-2017-v3n2/Shattered-Amphibious-Dreams/',
    // Western flank. Army campaign maps 5–8 and the French defence ministry.
    'https://history.army.mil/portals/143/Images/Publications/catalog/70-117-1.pdf#page=56',
    'https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/mcgrath_crossing.pdf#page=230',
    'https://www.army.mil/article/164153/2nd_Cavalry_Regiment_s_Battle_of_73_Easting_remembered',
    'https://www.cheminsdememoire.gouv.fr/fr/operation-tempete-du-desert',
  ],
  places: `
# Kuwait. The capital was back in friendly hands on the evening of 26 February.
# The main airport was isolated that night and occupied by dawn the next day.
Kuwait City | @29.3869,47.9974 | 1990-08-02..1991-02-26
Kuwait International Airport | @29.227,47.969 | 1990-08-02..1991-02-27
Jahra | @29.337,47.66 | 1990-08-02..1991-02-26
Al Atraf junction | @29.3397,47.615 | 1990-08-02..1991-02-26
Mutla Ridge | @29.407,47.63 | 1990-08-02..1991-02-26
Al Jaber Air Base | @28.935,47.792 | 1990-08-02..1991-02-26
Ahmadi | @29.077,48.084 | 1990-08-03..1991-02-26
Failaka Island | @29.43889,48.33333 | 1990-08-03..>
# Approximate initial line across the Saudi frontier. The paired points
# straddle OHM's land boundary. The main offensive crossed it on 24 February.
~West of Rafha, Iraq | @29.9,43.89 | <..1991-02-24
~Rafha sector, Saudi Arabia | @29.7,43.89 | -
~Western sector, Iraq | @29.31,44.75 | <..1991-02-24
~Western sector, Saudi Arabia | @29.09,44.75 | -
~Central sector, Iraq | @29.23,45.58 | <..1991-02-24
~Central sector, Saudi Arabia | @29.03,45.58 | -
~Wadi al-Batin, Iraq | @29.17,46.39 | <..1991-02-24
~Wadi al-Batin, Saudi Arabia | @28.97,46.39 | -
~Western Kuwait | @29.15,47.03 | 1990-08-03..1991-02-24
~South of western Kuwait | @28.95,47.03 | -
~Frontier bend, Kuwait | @28.79,47.69 | 1990-08-03..1991-02-24
~Frontier bend, Saudi Arabia | @28.81,47.49 | -
~Wafra sector, Kuwait | @28.63,47.96 | 1990-08-03..1991-02-24
~Wafra sector, Saudi Arabia | @28.43,47.96 | -
~Coast north of Khafji | @28.63,48.37 | 1990-08-03..1991-02-24
# Saudi Arabia
Khafji | @28.425,48.5 | 1991-01-29..1991-01-31
Mishab | @28.08,48.62 | -
Safaniya | @27.97,48.73 | -
Nairyah | @27.47,48.49 | -
King Khalid Military City | @27.91,45.53 | -
Hafar al-Batin | @28.43,45.96 | -
Qaisumah | @28.31,46.13 | -
Rafha | @29.62,43.5 | -
# Southern Iraq. The French took the airfield before completing the town.
As Salman Airfield | @30.647,44.5697 | <..1991-02-25
As Salman | @30.504,44.54 | <..1991-02-26
Al Busayyah | @30.1128,46.1086 | <..1991-02-26
73 Easting | @29.84528,46.79083 | <..1991-02-26
Phase Line Bullet | @29.8928,46.8731 | <..1991-02-26
Medina Ridge | @30.1742,46.935 | <..1991-02-27
Jalibah Airfield | @30.5469,46.6022 | <..1991-02-27
Tallil Airfield | @30.936,46.09 | <..1991-02-27
Nasiriyah | @31.05,46.2667 | <..>
Samawah | @31.3167,45.2833 | <..>
Basra | @30.5,47.8 | <..>
Az Zubayr | @30.39,47.7 | <..>
Umm Qasr | @30.0281,47.9369 | <..>
Faw | @29.9753,48.4725 | <..>
Khorramshahr | @30.44,48.18 | n
Abadan | @30.34,48.3 | n
`,
};
