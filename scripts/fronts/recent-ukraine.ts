import type { TheatreSource } from './types';

/**
 * Historical reconstruction limited to the first calendar year of the
 * full-scale invasion. The points describe military control, including
 * territory already occupied before February 2022. OHM's Ukraine outline
 * remains the sole mask for occupied territory.
 */
export const UKRAINE_2022: TheatreSource = {
  id: 'ukraine-2022',
  name: 'Russian invasion of Ukraine, 2022',
  war: 'Russo-Ukrainian War',
  conflictId: 'conflict-russo-ukrainian-war',
  sideA: 'Russia and Russian-backed forces',
  sideB: 'Ukraine',
  start: '2022-02-24',
  end: '2022-12-31',
  horizonDays: 5,
  maxEdgeKm: 155,
  colorA: 'russia',
  colorB: 'ukraine',
  politiesA: '^$',
  politiesB: '^ukraine$',
  note: 'Historical estimates for 2022 only. Shading follows occupation and withdrawal at selected towns, with no change to internationally recognized borders. Columns often bypassed towns, particularly north of Kyiv. Mariupol marks the last holdout at Azovstal. Kupiansk refers to the city centre west of the river.',
  sources: [
    // Historical campaign maps and the pre-existing occupation of Crimea and parts of Donbas.
    'https://mfa.gov.ua/protidiya-agresiyi-rf/timchasova-okupaciya-ar-krim-ta-m-sevastopol',
    'https://www.geonames.org/461727',
    'https://understandingwar.org/research/russia-ukraine/russia-ukraine-warning-update-initial/',
    'https://understandingwar.org/research/russia-ukraine/russian-offensive-campaign-assessment_31-14/',
    'https://oe.t2com.army.mil/site-content/OEE/Russia%20Landing%20Zone/359-SR-Ukraine-Preliminary-Lessons-Feb-July-2022-web-final.pdf#page=35',
    // The UN commission dates occupation of Bucha from March 3. IAEA records the two plants.
    'https://digitallibrary.un.org/record/4093395/files/A_HRC_52_CRP.4-EN.pdf#page=57',
    'https://www.iaea.org/sites/default/files/documents/two-years-of-iaea-continued-presence-at-the-zaporizhzhaya-nuclear-power-plant.pdf#page=7',
    'https://ngu.gov.ua/sogodni-4-roky-z-dnya-zvilnennya-gostomelya/',
    'https://gormr.gov.ua/4-kvitnya-2022-roku-chernigivshhyna-bula-zvilnena-vid-rosijskoyi-okupatsiyi/',
    'https://mipl.org.ua/wp-content/uploads/2023/09/i-doc_en_intercative-full.pdf#page=30',
    'https://suspilne.media/sumy/956735-ak-zive-boromla-na-sumsini-pisla-troh-rokiv-vijni/',
    'https://www.ukrinform.ua/rubric-regions/3687670-trostanec-vidznacae-ricnicu-zvilnenna-vid-rosijskih-zagarbnikiv.html',
    // Occupation and the September counteroffensive in Kharkiv region.
    'https://oblrada-kharkiv.gov.ua/2025/09/10/10-veresnya-2022-roku-v-mezhah-kontrnastupu-na-harkivshhyni-vdalosya-vyzvolyty-izyum-ta-kupyansk-vid-rosijskyh-okupantiv/',
    'https://nibu.kyiv.ua/bikr/kzimisu/vip_8/',
    'https://balakleyamer.gov.ua/wp-content/uploads/2024/11/%D0%86_Strategia_Balakliyska_konsultacji-.pdf#page=4',
    'https://vovchmrada.gov.ua/images/2026/Strategy_CEO.pdf#page=19',
    // Donbas. Cross-check the first reports against subsequent occupation histories.
    'https://www.uinp.gov.ua/index.php/informaciyni-materialy/viyskovym/informaciyni-materialy-do-10-oyi-richnyci-vid-pochatku-rosiysko-ukrayinskoyi-viyny',
    'https://www.slovoidilo.ua/2022/04/18/novyna/bezpeka/rosijski-vijska-vzyaly-kontrol-kreminnu-luhanskij-oblasti',
    'https://understandingwar.org/research/russia-ukraine/russian-offensive-campaign-assessment_25-24/',
    'https://understandingwar.org/wp-content/uploads/2022/09/Russian20Operations20Assessment20September203.pdf#page=10',
    'https://novosti.dn.ua/news/398677-kurortne-misto-bilya-frontu-yak-lyman-vyzvolyaly-dvichi/',
    'https://www.pravda.com.ua/news/2022/10/01/7369991/',
    'https://vchasnoua.com/news/na-veteraniv-ato-vidkryto-poliuvannia-zradnyky-pidnialy-holovy-iak-zhyve-sohodni-okupovane-svatove',
    'https://volnovakha.dn.gov.ua/wp-content/uploads/2023/11/Proyekt-Programy-2024-1.pdf#page=19',
    'https://www.investing.com/news/world-news/hell-in-ukraines-donbas-as-russia-piles-on-pressure-warns-zelenskiy-2828271',
    // Southern coast and the withdrawal from Kherson.
    // The Ukrainian occupation register gives a separate date for Prymorsk town.
    'https://dp-reintegration.gov.ua/wp-content/uploads/2025/03/perelik-nakaz-376-vid-28-lytogo-2025-1.pdf#page=190',
    'https://brd.gov.ua/news/130176-2-roki-v-okupaciyi',
    'https://mlt.gov.ua/uploads/zvernennya_2022/Звернення_ММР_ЗО.pdf#page=1',
    'https://www.pravda.com.ua/news/2022/02/24/7325471/',
    'https://www.pravda.com.ua/news/2022/02/27/7326380/',
    'https://www.ukrinform.net/rubric-ato/3613834-ukrainian-president-visits-kherson.html',
    'https://nsju.org/publikaczi%D1%97/igor-novikov-rik-vid-10-lystopada-2022-go-zminyv-zhyttya-snigurivchan/',
  ],
  places: `
# Positions already under occupation at the opening of the theatre
Sevastopol | @44.61,33.52 | <..>
Olenivka, Crimea | @45.383,32.533 | <..>
Chornomorske | @45.502,32.703 | <..>
Simferopol | @44.95,34.1 | <..>
Kerch | @45.36,36.47 | <..>
Feodosiia | @45.03,35.38 | <..>
Dzhankoi | @45.71,34.39 | <..>
Armiansk | @46.11,33.69 | <..>
Donetsk | @48.01,37.8 | <..>
Makiivka | @48.05,37.96 | <..>
Horlivka | @48.3333,38 | <..>
Debaltseve | @48.34,38.4 | <..>
Alchevsk | @48.47,38.8 | <..>
Luhansk | @48.57,39.31 | <..>
Antratsyt | @48.12,39.09 | <..>
Novoazovsk | @47.11,38.08 | <..>
# North. The airfield changed hands in the opening battle. The continuing
# occupation follows the arrival of the ground column on 25 February.
Chornobyl nuclear plant | @51.389,30.1 | 2022-02-24..2022-03-31
Antonov Airport | @50.6036,30.1919 | 2022-02-25..2022-03-31
Bucha | @50.55,30.2167 | 2022-03-03..2022-03-31
Horodnia | @51.89,31.59 | 2022-02-24..2022-04-04
Boromlia | @50.62722,34.97306 | 2022-02-24..2022-03-26
Trostianets | @50.4811,34.9644 | 2022-03-01..2022-03-26
Kyiv | @50.45,30.5236 | -
Irpin | @50.5167,30.25 | -
Vyshhorod | @50.584,30.49 | -
Brovary | @50.5114,30.7903 | -
Vasylkiv | @50.1775,30.3217 | -
Zhytomyr | @50.2667,28.75 | -
Korosten | @50.96,28.64 | -
Chernihiv | @51.4939,31.2947 | -
Nizhyn | @51.05,31.88 | -
Pryluky | @50.59,32.39 | -
Sumy | @50.9067,34.7992 | -
Okhtyrka | @50.3072,34.9014 | -
Lebedyn | @50.5831,34.4822 | -
Poltava | @49.59,34.55 | -
# Kharkiv region and northern Donbas
Vovchansk | @50.29,36.94 | 2022-02-24..2022-09-11
Kupiansk | @49.71,37.61 | 2022-02-27..2022-09-10
Balakliia | @49.4658,36.8678 | 2022-03-02..2022-09-08
Izium | @49.1958,37.2803 | 2022-04-01..2022-09-10
Svatove | @49.4167,38.1667 | 2022-03-08..>
Kreminna | @49.05,38.2167 | 2022-04-18..>
Popasna | @48.6333,38.38 | 2022-05-08..>
Rubizhne | @49,38.4167 | 2022-05-12..>
Svitlodarsk | @48.43,38.22 | 2022-05-24..>
Lyman | @48.99,37.81 | 2022-05-27..2022-10-01
Sievierodonetsk | @48.95,38.4833 | 2022-06-25..>
Lysychansk | @48.9167,38.4167 | 2022-07-03..>
Kharkiv | @49.9925,36.2311 | -
Chuhuiv | @49.84,36.69 | -
Lozova | @48.89,36.32 | -
Sloviansk | @48.85,37.62 | -
Kramatorsk | @48.74,37.58 | -
Siversk | @48.8667,38.0833 | -
Bakhmut | @48.595,38 | -
Soledar | @48.6908,38.0742 | -
Avdiivka | @48.14,37.74 | -
Pokrovsk | @48.28,37.18 | -
Vuhledar | @47.7833,37.25 | -
# Southern Ukraine. The remaining defenders at Azovstal held after most of
# Mariupol had fallen. The Zaporizhzhia power plant is distinct from the city.
Volnovakha | @47.5994,37.5 | 2022-03-10..>
Mariupol (Azovstal) | @47.1,37.575 | 2022-05-20..>
Berdiansk | @46.7567,36.7886 | 2022-02-27..>
Prymorsk | @46.734,36.347 | 2022-02-26..>
Melitopol | @46.85,35.37 | 2022-02-26..>
Zaporizhzhia nuclear plant | @47.5083,34.5844 | 2022-03-04..>
Henichesk | @46.17,34.81 | 2022-02-24..>
Nova Kakhovka dam | @46.78,33.37 | 2022-02-24..>
Kherson | @46.6333,32.6 | 2022-03-02..2022-11-11
Snihurivka | @47.075,32.81 | 2022-03-19..2022-11-10
Orikhiv | @47.57,35.78 | -
Huliaipole | @47.66,36.25 | -
Zaporizhzhia | @47.84,35.14 | -
Nikopol | @47.57,34.4 | -
Dnipro | @48.46,35.04 | -
Kryvyi Rih | @47.91,33.39 | -
Mykolaiv | @46.9536,32.1521 | -
Voznesensk | @47.565,31.33 | -
Odesa | @46.47,30.73 | -
# Keep the stroke within the historical theatre
Naroulia | @51.8,29.5 | n
Homyel | @52.43,30.99 | n
Belgorod | @50.6,36.59 | n
Taganrog | @47.21,38.92 | n
`,
};
