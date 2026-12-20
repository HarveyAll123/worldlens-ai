import type { TheatreSource } from './types';

/**
 * The desert war in Libya and Egypt, from Italy's invasion of Egypt (13 September 1940) to the
 * fall of Tripoli (23 January 1943). Side A is the Axis (Italy, with Germany from 1941).
 */
export const WW2_WESTERN_DESERT: TheatreSource = {
  id: 'ww2-western-desert',
  name: 'Western Desert front',
  war: 'World War II',
  conflictId: 'conflict-world-war-ii',
  sideA: 'Axis (Italy and Germany)',
  sideB: 'British Commonwealth',
  start: '1940-09-13',
  end: '1943-01-23',
  horizonDays: 12,
  maxEdgeKm: 175,
  inlandReachKm: 3,
  // The garrisons of the oases changed hands separately from the coastal army.
  // Compact radii in km approximate the posts, not surveyed defence perimeters.
  // No continuous control is implied along the desert tracks between them.
  localControlKm: { Kufra: 8, Jarabub: 5, Jalo: 6, Siwa: 6, Marada: 5, Hun: 5 },
  colorA: 'italy',
  colorB: 'uk',
  politiesA: '^italian libya',
  politiesB: '^(kingdom of egypt|egypt)',
  sources: [
    'https://www.ibiblio.org/hyperwar/UN/UK/UK-Med-I/UK-Med-I-14.html',
    'https://www.ibiblio.org/hyperwar/UN/Australia/Bengazi/Benghazi-6.html',
    'https://ibiblio.org/hyperwar/UN/UK/UK-Med-II/UK-Med-2-1.html',
    'https://www.qattara.it/files/foto/download/it/149_australia-in-the-war-1939-1945--tobruk-alamein.pdf#page=53',
    'https://22battalion.org.nz/publications/histories/bardia.pdf#page=80',
    'https://www.awm.gov.au/collection/LIB100044167',
    'https://mapcarta.com/16778504',
    'https://paperspast.natlib.govt.nz/newspapers/WC19421230.2.89',
    'https://www.ibiblio.org/hyperwar/USA/CSI/CSI-Desert/toppe.asp.html',
    'https://www.awm.gov.au/collection/E84476',
    'https://www.awm.gov.au/collection/PL1349',
    'https://www.cheminsdememoire.gouv.fr/sites/default/files/editeur/MC11.pdf#page=6',
    'https://www.raf.mod.uk/what-we-do/our-history/air-historical-branch/second-world-war-campaign-narratives/middle-east-campaigns-vol-ii-operations-in-libya-and-the-western-desert-jun-1941-jan-1942/#page=176',
    'https://rommelsriposte.com/2010/05/03/first-paras-in-the-desert/',
    'https://paperspast.natlib.govt.nz/newspapers/WH19421125.2.42',
    'https://www.egyptstudycircle.org.uk/QCs/QC223.pdf#page=22',
    'https://www.regioesercito.it/pages/rgtggff.html',
    'https://www.nam.ac.uk/explore/battle-alamein',
    'https://nzhistory.govt.nz/war/the-north-african-campaign/tunisia',
    'https://en.wikipedia.org/wiki/Attack_on_Nibeiwa',
    'https://en.wikipedia.org/wiki/63rd_Infantry_Division_%22Cirene%22',
    'https://en.wikipedia.org/wiki/Action_at_Mechili',
    'https://en.wikipedia.org/wiki/Western_Desert_campaign',
    'https://en.wikipedia.org/wiki/Operation_Compass',
    'https://en.wikipedia.org/wiki/Operation_Crusader',
    'https://en.wikipedia.org/wiki/Battle_of_Gazala',
    'https://en.wikipedia.org/wiki/Second_Battle_of_El_Alamein',
  ],
  places: `
# --- Tripolitania
Tripoli | Tripoli, Libya | <..1943-01-23
Homs | Al-Khums | <..1943-01-20
Misrata | | <..1943-01-18
Mizda | | <..1943-01-22
Hun | Hun, Libya | <..1943-01-14
Buerat | @31.41,15.72 | <..1943-01-16
# Southern Buerat defences, along the track beyond the Gheddahia junction.
~Gheddahia | @31.36,15.245 | <..1943-01-16
~Bu Ngem track | @31.136,15.19 | <..1943-01-16
Sirte | | <..1942-12-25
# The western rearguard was attacked on the 17th. NZ patrols found
# the village itself clear on the morning of 18 December.
~West of Nofilia | @30.74,17.69 | <..1942-12-17
Nofilia | @30.78,17.83 | <..1942-12-18
~Marble Arch | @30.3325,18.7814 | <..1942-12-16
Marada | @29.23,19.21 | <..1942-12-16
# --- Cyrenaica
El Agheila | | <..1941-02-08, 1941-03-24..1942-12-15
# Southern patrol sector at El Agheila in 1941. The 7th Armoured Division
# patrolled through the evacuated defences on 13 December 1942.
~Maaten Giofer | @29.994,19.257 | <..1941-02-08, 1941-03-24..1942-12-13
Mersa Brega | Brega | <..1941-02-07, 1941-03-31..1942-12-13
Agedabia | Ajdabiya | <..1941-02-06, 1941-04-02..1942-01-06, 1942-01-22..1942-11-23
Benghazi | | <..1941-02-06, 1941-04-04..1941-12-24, 1942-01-29..1942-11-20
Msus | @31.60,21.02 | <..1941-02-05, 1941-04-06..1941-12-23, 1942-01-25..1942-11-18
Barce | Marj | <..1941-02-05, 1941-04-05..1941-12-23, 1942-01-31..1942-11-19
Derna | Derna, Libya | <..1941-01-30, 1941-04-07..1941-12-19, 1942-02-03..1942-11-15
# The 7th Hussars met the Babini Group north of Mechili before the fort fell.
~Derna track, British approach | @32.196,22.322 | <..1941-01-24, 1941-04-08..1941-12-18, 1942-02-03..1942-11-14
Mechili | @32.13,22.28 | <..1941-01-27, 1941-04-08..1941-12-18, 1942-02-03..1942-11-14
Gazala | @32.17,23.33 | <..1941-01-24, 1941-04-09..1941-12-17, 1942-06-14..1942-11-14
Bir Hakeim | | <..1941-01-25, 1941-04-09..1941-12-15, 1942-06-11..1942-11-13
Tobruk | | <..1941-01-22, 1942-06-21..1942-11-13
El Adem | @31.86,23.91 | <..1941-01-22, 1941-04-10..1941-12-08, 1942-06-17..1942-11-13
Bardia | | <..1941-01-05, 1941-04-12..1942-01-02, 1942-06-22..1942-11-12
# --- Egypt
Sollum | Sallum | 1940-09-13..1940-12-16, 1941-04-13..1942-01-12, 1942-06-23..1942-11-11
Sidi Barrani | | 1940-09-16..1940-12-10, 1942-06-24..1942-11-09
# September halt and Operation Compass. The camps were separated by gaps.
# Opposite pins approximate the mobile British screen described in Playfair,
# ch. XIV. All six follow the Sidi Barrani sector during the rapid 1942 moves.
~Maktila camp | @31.56,26.20 | 1940-09-16..1940-12-10, 1942-06-24..1942-11-09
~Nibeiwa camp | @31.3833,25.8833 | 1940-09-16..1940-12-09, 1942-06-24..1942-11-09
~Sofafi group, point 236 | @31.1888,25.5523 | 1940-09-16..1940-12-11, 1942-06-24..1942-11-09
~East of Maktila | @31.532,26.302 | 1942-06-24..1942-11-09
~Nibeiwa approach | @31.302,25.934 | 1942-06-24..1942-11-09
~Sofafi approach | @31.115,25.61 | 1942-06-24..1942-11-09
Mersa Matruh | | 1942-06-29..1942-11-08
Fuka | @31.07,27.92 | 1942-06-29..1942-11-05
El Daba | El Dabaa | 1942-06-30..1942-11-05
El Alamein | | -
# End the defensive line at the northern lip of the Qattara Depression.
@line alamein = 30.84,28.95; 30.7,28.92; 30.55,28.87; 30.4,28.8; 30.25,28.7 | - | 1942-07-01..1942-11-04 | 9 | 4
Alexandria | | -
# --- Detached oases. The Free French took Kufra on 1 March 1941.
Kufra | @24.18,23.29 | <..1941-03-01
Jarabub | Jaghbub | <..1941-03-21, 1942-06-28..1942-11-10
Siwa | Siwa Oasis | 1942-07-23..1942-11-08
# Gialo fell to Oasis Force in Crusader. Use the 4 February Axis report
# of its recapture and the Cairo communique for 23 November on re-entry
# by the Allies. The garrison had evacuated before the latter.
Jalo | @29.03,21.55 | <..1941-11-24, 1942-02-04..1942-11-23
`,
};

/**
 * Tunisia, from the first clashes after the Allied landings in Algeria (17 November 1942) to
 * the Axis surrender (13 May 1943). Side A is the Axis; the Eighth Army comes up from Libya.
 */
export const WW2_TUNISIA: TheatreSource = {
  id: 'ww2-tunisian-campaign',
  name: 'Tunisian front',
  war: 'World War II',
  conflictId: 'conflict-world-war-ii',
  sideA: 'Axis (Germany and Italy)',
  sideB: 'Allies',
  start: '1942-11-17',
  end: '1943-05-13',
  horizonDays: 12,
  maxEdgeKm: 330,
  colorA: 'germany',
  colorB: 'allies',
  politiesA: '^italian libya',
  politiesB: '^(french protectorate of tunisia|french algeria|algeria)',
  sources: [
    'https://en.wikipedia.org/wiki/Tunisian_campaign',
    'https://en.wikipedia.org/wiki/Battle_of_Kasserine_Pass',
    'https://en.wikipedia.org/wiki/Battle_of_the_Mareth_Line',
    'https://en.wikipedia.org/wiki/Battle_of_Longstop_Hill',
    'https://en.wikipedia.org/wiki/Battle_of_Wadi_Akarit',
    'https://www.cheminsdememoire.gouv.fr/sites/default/files/2019-04/Fiches_Liberation_de_Paris_CM2.pdf#page=24',
  ],
  places: `
# --- Algeria and western Tunisia (Allied)
Bône | Annaba | -
Souk Ahras | | -
Tébessa | | -
Tabarka | | -
Béja | | -
Le Kef | El Kef | -
Thala | Thala, Tunisia | -
Sbiba | | -
# --- The north
Medjez el Bab | Medjez el-Bab | <..1942-11-25
Longstop Hill | @36.735,9.641 | <..1943-04-26
Tebourba | | <..1942-11-27, 1942-12-04..1943-05-07
Mateur | | <..1943-05-03
Bizerte | | <..1943-05-07
Tunis | | <..1943-05-07
Zaghouan | | <..1943-05-11
Hammamet | Hammamet, Tunisia | <..1943-05-10
Kelibia | | <..1943-05-11
Enfidaville | Enfidha | <..1943-04-20
# --- The centre
Kairouan | | <..1943-04-11
Sousse | | <..1943-04-12
Sfax | | <..1943-04-10
Faid | @34.97,9.62 | <..1942-12-03, 1943-01-30..1943-04-09
Sidi Bouzid | | 1943-02-14..1943-03-20
Sbeitla | | 1943-02-17..1943-03-01
Kasserine | | 1943-02-18..1943-02-25
Fériana | | 1943-02-17..1943-02-27
Gafsa | | <..1942-11-22, 1943-02-15..1943-03-17
El Guettar | El Guettar, Tunisia | <..1943-03-18
Maknassy | | <..1943-03-22
# --- The south and Tripolitania
Gabès | | <..1943-03-29
Wadi Akarit | @34.11,9.98 | <..1943-04-07
Ksar Ghilane | @32.983,9.637 | -
Mareth | | <..1943-03-28
Medenine | | <..1943-02-17
Ben Gardane | | <..1943-02-15
Zuara | Zuwarah | <..1943-01-31
Nalut | | <..1943-02-01
Tripoli | Tripoli, Libya | <..1943-01-23
`,
};
