import type { TheatreSource } from './types';

/**
 * The Mexican–American War, 25 April 1846 – 14 February 1848: Taylor in the north-east, the
 * occupation of New Mexico and California, Scott's march from Veracruz to Mexico City. Side A
 * is the United States.
 */
export const MEXICAN_AMERICAN_WAR: TheatreSource = {
  id: 'mexican-american-war',
  name: 'Mexican–American War: the American advance',
  war: 'Mexican–American War',
  conflictId: 'conflict-mexican-american-war',
  sideA: 'United States',
  sideB: 'Mexico',
  start: '1846-04-25',
  end: '1848-02-14',
  note: 'Field positions include the California engagements and the besieged garrisons of Puebla and Baja California. The Treaty of Guadalupe Hidalgo was signed on 2 February 1848. Fighting continued in Baja California, shown here through the relief of San José del Cabo.',
  horizonDays: 30,
  maxEdgeKm: 1100,
  colorA: 'usa',
  colorB: 'mexico',
  politiesA: '^united states',
  politiesB: '^mexico',
  sources: [
    'https://en.wikipedia.org/wiki/Battle_of_Huamantla',
    'https://en.wikipedia.org/wiki/Battle_of_Dominguez_Rancho',
    'https://dominguezrancho.org/portfolio/the-battle-of-dominguez-rancho-documentary/',
    'https://www.nps.gov/paal/learn/historyculture/paloalto.htm',
    'https://www.nps.gov/paal/learn/historyculture/battles_rio_overview.htm',
    'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/O%20titles%20PDF/CMH_Pub_73-3.pdf?ver=EJw0ikeMjHi1IwxLXH2bEw%3D%3D#page=37',
    'https://history.army.mil/Research/Reference-Topics/Army-Campaigns/Brief-Summaries/Mexican-War-Campaigns/',
    'https://www.parks.ca.gov/ListedResources/Detail/152',
    'https://www.history.navy.mil/today-in-history/march-30.html',
    'https://www.nps.gov/paal/learn/historyculture/extended_war.htm',
    'https://ri.ujat.mx/bitstream/200.500.12107/4011/1/Estudios%2Bsociales%2By%2Bhumani%CC%81sticos.pdf#page=181',
    'https://www.history.navy.mil/research/histories/ship-histories/danfs/v/vesuvius-ii.html',
    'https://www.parks.ca.gov/ListedResources/Detail/651',
    'https://www.parks.ca.gov/pages/1081/files/timeline.pdf#page=40',
    'https://libsysdigi.library.illinois.edu/oca/Books2008-06/expeditionsofjoh/expeditionsofjoh02fr/expeditionsofjoh02fr.pdf#page=285',
    'https://en.wikipedia.org/wiki/Siege_of_San_Jos%C3%A9_del_Cabo',
    'https://texashistory.unt.edu/ark%3A/67531/metapth192671/',
    'https://en.wikipedia.org/wiki/Battle_of_La_Paz',
    'https://www.loscabosguide.com/a-brief-history-of-los-cabos-part-vii-the-mexican-american-war/',
    'https://www.history.navy.mil/content/history/nhhc/research/library/online-reading-room/title-list-alphabetically/r/riverine-warfare-us-navys-operations-inland-waters.html',
    'https://www.history.navy.mil/content/history/nhhc/research/histories/ship-histories/danfs/n/nonata.html',
    'https://www.americanhistorycentral.com/entries/siege-of-puebla-1847/',
    'https://en.wikipedia.org/wiki/Battle_of_Cerro_Gordo',
    'https://en.wikipedia.org/wiki/Siege_of_La_Paz',
    'https://sandiegohistory.org/journal/1984/january/war/',
    'https://ohp.parks.ca.gov/listedresources/Detail/452',
    'https://ohp.parks.ca.gov/?page_id=21522',
    'https://ohp.parks.ca.gov/ListedResources/Detail/7',
    'https://en.wikipedia.org/wiki/Mexican%E2%80%93American_War',
    'https://en.wikipedia.org/wiki/Conquest_of_California',
    'https://en.wikipedia.org/wiki/Battle_for_Mexico_City',
    'https://en.wikipedia.org/wiki/Taos_Revolt',
    'https://en.wikipedia.org/wiki/Siege_of_Pueblo_de_Taos',
    'https://www.nps.gov/articles/mexwar.htm',
    'https://www.parks.ca.gov/pages/655/files/BattleDayMap_20191112.pdf#page=1',
  ],
  places: `
# --- The United States
New Orleans | @29.95,-90.07 | <..>
San Antonio | @29.42,-98.49 | <..>
Corpus Christi | @27.8,-97.4 | <..>
Point Isabel | @26.07,-97.21 | <..>
Fort Leavenworth | @39.35,-94.92 | <..>
# --- The north-east
# Fort Texas remained in US hands during the siege, across the river from Matamoros.
~Fort Texas | @25.896,-97.491 | <..>
~Arista's line south of Palo Alto | @26.012,-97.47 | 1846-05-08..>
~Resaca de la Palma | @25.937,-97.486 | 1846-05-09..>
~Matamoros | @25.87,-97.5 | 1846-05-18..>
Camargo | @26.31,-98.83 | 1846-07-14..>
Monterrey | @25.67,-100.31 | 1846-09-24..>
Tampico | @22.26,-97.84 | 1846-11-14..>
Saltillo | @25.42,-101.0 | 1846-11-16..>
# Taylor held the approaches south of Saltillo. Santa Anna approached from
# Agua Nueva and withdrew south after the fighting at La Angostura.
~South of Buena Vista | @25.25,-101.04 | -
Victoria | @23.74,-99.14 | 1846-12-29..>
# --- New Mexico and Chihuahua
Santa Fe | @35.69,-105.94 | 1846-08-18..>
# The January revolt broke US control. The insurgents made their last stand
# at the pueblo north of Don Fernando de Taos.
~Don Fernando de Taos | @36.41,-105.57 | 1846-08-20..1847-01-19, 1847-02-03..>
Pueblo de Taos | @36.439,-105.545 | 1846-08-20..1847-01-19, 1847-02-05..>
Mora | @35.9742,-105.3296 | 1846-08-20..1847-01-19, 1847-02-01..>
Albuquerque | @35.08,-106.65 | 1846-08-25..>
El Paso del Norte | @31.74,-106.49 | 1846-12-27..>
Chihuahua | @28.63,-106.08 | 1847-03-01..1847-04-28
# --- California and the Pacific
Monterey | @36.6,-121.89 | 1846-07-07..>
San Francisco | @37.78,-122.42 | 1846-07-09..>
# Bear Flag insurgents took Sonoma on 14 June. The US flag followed on 9 July.
Sonoma | @38.29,-122.46 | 1846-06-14..>
Sutter's Fort | @38.57,-121.47 | 1846-07-11..>
# Local Californio forces cut across the US-held coast. The Gómez ranch
# detachment and Sánchez's force at Santa Clara were separate episodes.
~Gómez ranch near Natividad | @36.79,-121.62 | 1846-11-17..>
~Natividad American detachment | @36.772,-121.604 | 1846-11-16..>
~Sánchez near Santa Clara | @37.356,-121.969 | 1847-01-08..>
~Marston at Mission Santa Clara | @37.349,-121.941 | 1847-01-02..>
San Diego | @32.72,-117.16 | 1846-07-29..>
# Kearny crossed from the east. His men occupied Mule Hill until relief arrived.
~Kearny's camp near Santa María | @33.049,-116.87 | 1846-12-05..1846-12-06, 1847-01-13..>
~San Pasqual valley | @33.086,-116.99 | 1847-01-13..>
~Mule Hill | @33.065,-117.066 | 1846-12-07..1846-12-11, 1847-01-13..>
Los Angeles | @34.05,-118.24 | 1846-08-13..1846-09-29, 1847-01-10..>
~Dominguez Rancho | @33.86694,-118.2175 | 1847-01-10..>
~San Gabriel crossing | @33.992,-118.111 | 1847-01-08..>
~La Mesa | @34.002,-118.205 | 1847-01-09..>
Santa Barbara | @34.42,-119.7 | 1846-12-27..>
San José del Cabo | @23.06,-109.7 | 1847-03-30..>
La Paz | @24.14,-110.31 | 1847-04-13..>
# The US garrisons held their fortified positions while the Mexican forces
# attacked from the town. Pineda's forces regrouped inland at San Antonio.
~San Antonio, Baja California | @23.806,-110.059 | -
~Pineda's La Paz approaches | @24.147,-110.301 | 1847-04-13..1847-11-16, 1847-11-18..1847-11-27, 1847-12-08..>
~San José del Cabo outside the cuartel | @23.054,-109.695 | 1847-03-30..1847-11-19, 1847-11-21..1848-01-22, 1848-02-14..>
Guaymas | @27.92,-110.9 | 1847-10-20..>
Mazatlán | @23.24,-106.42 | 1847-11-11..>
# --- From Veracruz to the capital
Ciudad del Carmen | @18.64,-91.83 | 1846-12-21..>
Veracruz | @19.18,-96.14 | 1847-03-29..>
~Scott's beachhead south of Veracruz | @19.139,-96.105 | 1847-03-09..>
~Cerro Gordo | @19.429,-96.688 | 1847-04-18..>
Tuxpan | @20.96,-97.4 | 1847-04-18..>
Jalapa | @19.54,-96.92 | 1847-04-19..>
Perote | @19.56,-97.24 | 1847-04-22..>
Puebla | @19.04,-98.2 | 1847-05-15..>
# Childs held the fortified positions at Puebla. Lane fought at Huamantla
# while marching to relieve them.
~Fort Loreto | @19.059,-98.186 | 1847-05-15..>
~Puebla insurgents near San José | @19.05,-98.197 | 1847-05-15..1847-09-14, 1847-10-12..>
# Mexican cavalry regrouped outside the town after Walker rode into the plaza.
~Huamantla outer approaches | @19.326,-97.929 | -
~Huamantla | @19.314,-97.924 | 1847-10-09..1847-10-10
# The first Tabasco expedition was a river raid. The US did not leave a garrison.
~Frontera landing | @18.532,-92.646 | 1846-10-23..1846-10-27, 1847-06-14..1847-07-22
~Perry at San Juan Bautista waterfront | @17.992,-92.913 | 1846-10-25..1846-10-27, 1847-06-16..1847-07-22
Villahermosa | @17.99,-92.93 | 1847-06-16..1847-07-22
Mexico City | @19.43,-99.13 | 1847-09-14..>
Toluca | @19.29,-99.66 | 1848-01-08..>
# --- Never taken
Hermosillo | @29.07,-110.96 | -
Durango | @24.02,-104.66 | -
Zacatecas | @22.77,-102.57 | -
San Luis Potosí | @22.15,-100.98 | -
Guadalajara | @20.67,-103.35 | -
Querétaro | @20.59,-100.39 | -
Cuernavaca | @18.92,-99.23 | -
Acapulco | @16.85,-99.88 | -
Oaxaca | @17.06,-96.72 | -
`,
};
