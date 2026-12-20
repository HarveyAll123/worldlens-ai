import type { TheatreSource } from './types';

/**
 * Track losses and returns of army positions through the Ouagadougou
 * agreement. A change between the MNLA and jihadist groups leaves the
 * position outside government control. Foreign troops holding an airfield
 * did not necessarily restore Malian administration in the nearby town.
 */
export const MALI_2012_13: TheatreSource = {
  id: 'mali-2012-13',
  name: 'Northern Mali rebellion and Operation Serval',
  war: 'Mali War',
  conflictId: 'conflict-mali-war',
  sideA: 'MNLA, Islamist groups and other armed groups outside state control',
  sideB: 'Mali and allied French and African forces',
  start: '2012-01-18',
  end: '2013-06-18',
  horizonDays: 4,
  maxEdgeKm: 355,
  colorA: 'mali-rebels',
  colorB: 'mali',
  politiesA: '^$',
  politiesB: '^mali$',
  note: 'Shading follows garrisons and towns. The separatist MNLA and Islamist groups such as Ansar Dine and MUJAO fought each other for control of several towns. The map groups places outside government control in one colour. Desert routes between towns were often contested. French troops secured Kidal airport in January 2013 while the MNLA retained the town through the June peace agreement.',
  sources: [
    'https://digitallibrary.un.org/record/3925661/files/S_2020_1332-EN.pdf#page=108',
    'https://www.maliweb.net/armee/camp-militaire-de-goma-coura-ou-vont-les-primes-des-elements-sur-le-terrain-2925160.html',
    // The initial attacks, changes of garrison and seizure of the northern capitals.
    'https://www.icc-cpi.int/sites/default/files/itemsDocuments/SASMaliArticle53_1PublicReportENG16Jan2013.pdf#page=15',
    'https://www.hrw.org/news/2012/04/30/mali-war-crimes-northern-rebels',
    'https://sahelresearch.africa.ufl.edu/wp-content/uploads/sites/170/ISITA-13-001-Thurston-Lebovich.pdf#page=37',
    'https://en.wikipedia.org/wiki/Tuareg_rebellion_(2012)',
    'https://fr.wikipedia.org/wiki/Guerre_du_Mali',
    'https://fr.wikipedia.org/wiki/R%C3%A9bellion_touar%C3%A8gue_de_2012',
    'https://fr.wikipedia.org/wiki/Bataille_du_Tighargh%C3%A2r',
    // The counteroffensive through Mopti, the Niger bend and the northeast.
    'https://www.assemblee-nationale.fr/14/rap-info/i1288.asp',
    'https://fr.wikipedia.org/wiki/Bataille_de_Konna',
    'https://www.arabnews.com/world/french-malian-troops-take-central-mali-towns-rebels-slip-away-438834',
    'https://revuedepressecorens.wordpress.com/2013/01/27/plus-tres-loin-de-tombouctou/',
    'https://www.ladepeche.fr/article/2013/01/27/1546607-mali-des-soldats-francais-et-maliens-controlent-les-acces-de-tombouctou.html',
    'https://fr.wikipedia.org/wiki/2013_au_Mali',
    'https://fr.wikipedia.org/wiki/Op%C3%A9ration_Serval',
    'https://malijet.com/en-direct-du-front/64627-menaka-sous-controle-de-l-armee-malienne.html',
    'https://malijet.com/en-direct-du-front/64995-mali-des-soldats-francais-et-africains-entrent-dans-la-ville-de.html',
    // UN reporting on Kidal, the return of government forces to Anéfis and the negotiations.
    'https://www.un.int/mali/sites/www.un.int/files/Mali/rapport_sgl_onu_s-2013-338.pdf#page=6',
    'https://fr.wikipedia.org/wiki/Accord_de_Ouagadougou_(2013)',
  ],
  places: `
# The town of Tessalit fell before the besieged army camp near the airfield.
Tessalit town | @20.20111,1.0125 | 2012-01-18..2013-02-08
Tessalit | @20.2628,0.9752 | 2012-03-11..2013-02-08
# The January surrender ended the defence of the garrison. The army's
# brief return to the town on 25 January is distinct from holding the camp.
Aguelhok garrison | @19.465,0.855 | 2012-01-24..2013-02-07
Tinzaouaten | @19.94861,2.96778 | 2012-02-08..>
Anéfis | @18.0439,0.6031 | 2012-03-22..2013-06-05
Kidal | @18.4411,1.4072 | 2012-03-30..>
# Eastern border. After a Nigerien deployment the MNLA returned to Ménaka
# for a week before French and Malian forces took over without a fight.
Andéramboukane | @15.4225,3.0233 | 2012-01-26..2013-01-27
Ménaka | @15.9167,2.4 | 2012-02-01..2013-01-27, 2013-02-05..2013-02-12
Ansongo | @15.65944,0.50167 | 2012-03-30..2013-01-29
Bourem | @16.95333,-0.35389 | 2012-03-30..2013-02-17
Gao | @16.2667,-0.05 | 2012-03-31..2013-01-26
# The Niger bend and the two advances towards central Mali
Timbuktu | @16.7667,-3 | 2012-04-01..2013-01-28
Léré | @15.7167,-4.9167 | 2012-01-26..2012-02-12, 2012-02-16..2013-01-26
Douentza | @15,-2.95 | 2012-04-05..2013-01-21
Konna | @14.95,-3.8833 | 2013-01-10..2013-01-17
Diabaly | @14.6833,-6.0167 | 2013-01-14..2013-01-21
# Army positions and towns south of the advance
Mopti | @14.495,-4.199 | -
Sévaré | @14.533,-4.1 | -
Bankass | @14.067,-3.517 | -
Koro | @14.06833,-3.08139 | -
Nara | @15.16806,-7.2875 | -
Niono | @14.25,-5.98611 | -
Markala | @13.67389,-6.075 | -
# Approximate sector 35 km from Diabaly towards Nampala.
~Goumakoura road | @14.95,-5.86 | -
Ségou | @13.44,-6.26 | -
# Keep interpolation out of neighbouring countries
Bassiknou | @15.8656,-5.9533 | n
Dori | @14.03,-0.03 | n
Ouahigouya | @13.58,-2.42 | n
Tillabéri | @14.21,1.45 | n
`,
};
