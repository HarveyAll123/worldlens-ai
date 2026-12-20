import type { TheatreSource } from './types';

/**
 * This was a war of isolated garrisons, mountain bases and contested roads.
 * The two sides are the Kabul government with its Soviet allies, and local
 * resistance groups. A Soviet departure alone rarely changed a town's holder.
 * Keep the three groups of positions separate, with only short interpolations.
 */
export const AFGHANISTAN_1979: TheatreSource = {
  id: 'soviet-afghan-war',
  name: 'Soviet–Afghan War, eastern garrisons and resistance areas',
  war: 'Soviet–Afghan War',
  conflictId: 'conflict-soviet-afghan-war',
  sideA: 'Afghan government and Soviet forces',
  sideB: 'Afghan mujahideen',
  start: '1979-12-24',
  end: '1989-02-15',
  horizonDays: 2,
  maxEdgeKm: 54,
  colorA: 'afghan-government',
  colorB: 'mujahideen',
  politiesA: '^democratic republic of afghanistan$',
  politiesB: '^$',
  sources: [
    'https://media.defense.gov/2014/Apr/14/2001329862/-1/-1/0/Rouland--Great%2520Game%2520to%25209-11.pdf#page=78',
    'https://peacekeeping.un.org/sites/default/files/past/ungomap/background.html',
    'https://dl.tufts.edu/downloads/9w032d787?filename=05742340j.pdf#page=17',
    'https://history.milportal.ru/belye-pyatna-afganskoj-vojny/?print=print',
    'https://ru.wikipedia.org/wiki/%D0%9F%D0%B0%D0%BD%D0%B4%D0%B6%D1%88%D0%B5%D1%80%D1%81%D0%BA%D0%B8%D0%B5_%D0%BE%D0%BF%D0%B5%D1%80%D0%B0%D1%86%D0%B8%D0%B8',
    'https://en.wikipedia.org/wiki/Dara-e_Hazara',
    'https://ctc.westpoint.edu/afghanistans-heart-of-darkness-fighting-the-taliban-in-kunar-province/',
    'https://publishing.cdlib.org/ucpressebooks/public/book/before-taliban-genealogies-of-the-afghan-jihad.html',
    'https://dailyiowan.lib.uiowa.edu/DI/1988/di1988-10-12.pdf#page=6',
    'https://www.asc-centralasia.edu.pk/Issue_62/02-THE_KHOST_OPERATIONS.html',
    'https://doczz.net/doc/236777/khost-province-district-studies',
    'https://www.airuniversity.af.edu/JIPA/Display/Article/2891284/the-ghost-of-khost-what-history-might-tell-us-about-the-future-of-afghanistan/',
    'https://history.state.gov/historicaldocuments/frus1977-80v12/d309',
    'https://nps.edu/web/ccs/paktika',
    'https://www.ecoi.net/en/document/1177420.html',
    'https://www.govinfo.gov/content/pkg/GOVPUB-D214-PURL-LPS72248/pdf/GOVPUB-D214-PURL-LPS72248.pdf#page=214',
    'https://www.armyupress.army.mil/Portals/7/combat-studies-institute/csi-books/DifferentKindofWar.pdf#page=144',
    'https://www.esd.whs.mil/Portals/54/Documents/FOID/Special_Collection/Donald_Rumsfeld_Snowflakes_Litigation_Release/C-Bates%20%2816173-16573%29.pdf?ver=2018-10-03-054151-620#page=33',
    'https://www.esd.whs.mil/Portals/54/Documents/FOID/Special_Collection/Donald_Rumsfeld_Snowflakes_Litigation_Release/11-L-0559_Seventh_Release_Bates_15378-20517.pdf#page=178',
    'https://www.glscott.org/uploads/2/1/3/3/21330938/battle-for-the-hill.pdf#page=13',
    'https://realcontextnews.com/wp-content/uploads/2022/03/The_Soviet-Afghan_War_How_a_Superpower_Fought_and_Lost.pdf#page=114',
  ],
  note: 'Approximate areas around selected eastern garrisons and resistance bases. Mountain positions represent areas of sustained resistance. Control of individual villages and supply routes varied, especially around Khost. Patrols and brief sweeps are omitted. The rest of Afghanistan retains the base map colour.',
  places: `
# The Soviet airlift began on 24 December. Government forces retained Kabul
# and Bagram after the final Soviet withdrawal on 15 February 1989.
Kabul | @34.525,69.179 | <..>
Bagram airfield | @34.946,69.265 | <..>
Paghman mountains | @34.634,68.867 | -

# Panjshir. Model the position of the 682nd Motor Rifle Regiment at Rukha
# from its deployment through evacuation. Earlier sweeps and short-lived
# Afghan outposts cannot be dated continuously. The side valleys remained
# Massoud's main source of local resistance even during these deployments.
Rukha regimental base | @35.265,69.469 | 1984-04-26..1988-05-26
Shutul valley | @35.294,69.303 | -
Dara-e Hazara | @35.236,69.77 | -
Khenj valley | @35.43,69.784 | -

# Kunar. The wire account printed Wednesday 12 October identifies Monday
# as the fall of Asadabad. Other chronologies use the announcement on Tuesday.
# Sangam represents the resistance approaches to the Maravar gorge.
Asadabad | @34.874,71.153 | <..1988-10-10
Maravar gorge | @34.871,71.217 | -
Pech valley | @34.979,70.909 | -
Korengal valley | @34.89,70.91 | -

# Paktika. The attack on Urgun's outer posts did not take the main fort.
# Two representative ridges locate the besiegers in the mountains east of
# the town described by General Gulzarak Zadran in The Other Side of the Mountain.
Sharana | @33.13,68.78 | <..1988-10-05
Urgun fort | @32.941,69.18 | <..>
Pashe Ghar ridge | @32.939,69.23 | -
Shaige Ghar ridge | @33.049,69.259 | -

# Khost Province District Studies, Spera profile. The Zadran resistance
# extended from Gayan and the Arma area of eastern Zurmat through Spera
# and Shamal. These points sample the highlands away from the main forts.
# They do not assign a capture date to villages along the convoy road.
Gayan highlands | @32.975,69.399 | -
Wechah Armah area | @33.314,69.038 | -
Spir Ghar above Spera | @33.159,69.486 | -
Shamal Algad ridge | @33.339,69.513 | -

# The Gardez–Khost approaches. Model the operation at the Sarani base
# from the 23 December attack (Grau, pp. 221–222) through the end of
# Magistral in the General Staff chronology. The exact return of local
# fighters to individual heights after the convoys passed is uncertain.
Gardez | @33.597,69.225 | <..>
Shahi Kot valley | @33.368,69.199 | -
Sarani base area | @33.348,69.303 | 1987-12-23..1988-01-22
Nadir Shah Kot | @33.307,69.694 | <..>
Khost | @33.333,69.917 | <..>

# The Mangal uprising predated the Soviet intervention. To the northeast
# the Jaji Maidan cave network and the Terezai shura supported resistance.
# These mark local bases only. The Jaji themselves were divided.
Musa Khel highlands | @33.584,69.682 | -
Jaji Maidan mountain bases | @33.641,70.079 | -
Terezai resistance area | @33.466,70.091 | -

# The Tani pocket mostly backed Kabul and received Soviet reinforcements
# in April 1986. The Gurbuz district study locates a separate Hezb-e Islami
# base at Buri Khel on the supply route to Zhawar.
Tani | @33.242,69.828 | <..>
Buri Khel | @33.236,69.925 | -

# The seizure of the caves lasted five hours. Mujahideen returned on
# 20 April. The besieged Khost garrison itself held until March 1991.
Zhawar caves | @33.149,69.913 | 1986-04-19..1986-04-20
`,
};
