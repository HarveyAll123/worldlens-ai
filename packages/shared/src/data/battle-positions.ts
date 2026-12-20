import type { Citation } from '../schemas';

/** Corrections are applied to the event read by search, the map, and the audit together.
 * Keep the original Wikidata snapshot intact. Use the record's linked article unless a
 * separate source is supplied. A representative position is never a surveyed boundary. */
interface Site {
  name: string;
  lat: number;
  lon: number;
  region?: boolean;
  source?: Citation;
}

export const BATTLE_POSITIONS: Readonly<Record<string, Site>> = {
  // Approximate road sectors from reported distances, away from the
  // administrative centres in the snapshot. Do not infer a transfer here.
  Q15231233: {
    name: 'Goumakoura sector on the Diabaly–Nampala road',
    lat: 14.95,
    lon: -5.86,
    region: true,
    source: {
      title: 'Camp militaire de Goma Coura',
      publisher: 'Maliweb',
      kind: 'other',
      url: 'https://www.maliweb.net/armee/camp-militaire-de-goma-coura-ou-vont-les-primes-des-elements-sur-le-terrain-2925160.html',
    },
  },
  Q15233800: {
    name: 'In-Emsal, about 15 km south of Aguelhok',
    lat: 19.33,
    lon: 0.855,
    region: true,
    source: {
      title: 'International Commission of Inquiry for Mali, S/2020/1332, p. 67',
      publisher: 'United Nations',
      kind: 'other',
      url: 'https://digitallibrary.un.org/record/3925661/files/S_2020_1332-EN.pdf#page=67',
    },
  },
  Q15235237: {
    name: 'Soudere, about 35 km east of Tessit',
    lat: 15.22,
    lon: 0.026,
    region: true,
    source: {
      title: 'Soudere-Gourma, 15 March 2012',
      publisher: 'SIWEL',
      kind: 'other',
      url: 'https://siwel.info/letat-major-du-mnla-controle-soudere-gourma-apres-des-combats-qui-ont-fait-16-morts_25051.html',
    },
  },
  Q4870995: {
    name: 'Failaka Island, Kuwait',
    lat: 29.43889,
    lon: 48.33333,
    source: {
      title: 'Failaka Island',
      url: 'https://en.wikipedia.org/wiki/Failaka_Island',
      kind: 'other',
      publisher: 'Wikipedia',
    },
  },
  Q1402530: { name: '73 Easting, southeastern Iraq', lat: 29.84528, lon: 46.79083 },
  Q2888908: {
    name: 'Karbala Gap west of Karbala',
    lat: 32.6161,
    lon: 43.91,
    region: true,
    source: {
      title: 'The Division Fight',
      url: 'https://www.armyupress.army.mil/Portals/7/Research-and-Books/Archives/2019/PDF/Nov-2019-TheDivisionFight.pdf#page=177',
      kind: 'government',
      publisher: 'Army University Press',
    },
  },
  Q2896682: { name: 'Fort Budapest', lat: 31.175278, lon: 32.446028 },
  Q2888281: { name: 'Cerro Gordo pass', lat: 19.429, lon: -96.688 },
  Q4870924: {
    name: 'Driniumor River sector east of Aitape',
    lat: -3.25,
    lon: 142.61,
    region: true,
    source: {
      title: 'Driniumor River',
      publisher: 'Pacific Wrecks',
      url: 'https://pacificwrecks.com/location/png_driniumor.html',
      kind: 'other',
    },
  },
  Q506595: { name: 'Ajdabiya', lat: 30.75556, lon: 20.22528 },
  Q23137890: {
    name: 'Fallujah',
    lat: 33.3667,
    lon: 43.7667,
    source: {
      title: 'Battle of Fallujah (2016)',
      publisher: 'Wikipedia',
      kind: 'other',
      url: 'https://en.wikipedia.org/wiki/Third_Battle_of_Fallujah',
    },
  },
  Q56408394: {
    name: 'East Mosul, east bank of the Tigris',
    lat: 36.36,
    lon: 43.195,
    region: true,
    source: {
      title: 'Operation Inherent Resolve, first quarter 2017',
      publisher: 'Lead Inspector General',
      kind: 'government',
      url: 'https://media.defense.gov/2018/Feb/27/2001883197/-1/-1/1/FY2017_LIG_OCO_OIR_Q1_REPORT_DEC2016V2.PDF#page=10',
    },
  },
  Q2805702: {
    name: 'Moore’s Mill near Calwood',
    lat: 38.91,
    lon: -91.85,
    region: true,
    source: {
      title: 'Battle of Moore’s Mill',
      url: 'https://www.hmdb.org/m.asp?m=207952',
      kind: 'other',
      publisher: 'Historical Marker Database',
    },
  },
  Q2309645: {
    name: 'Island Mound and Fort Africa',
    lat: 38.235,
    lon: -94.44,
    region: true,
    source: {
      title: 'Battle of Island Mound',
      url: 'https://www.hmdb.org/m.asp?m=60584',
      kind: 'other',
      publisher: 'Historical Marker Database',
    },
  },
  Q2889268: {
    name: 'Douglas Ford on the Marmaton River',
    lat: 37.854,
    lon: -94.486,
    region: true,
    source: {
      title: 'Atlas of Price’s Missouri Expedition of 1864',
      url: 'https://www.armyupress.army.mil/Portals/7/educational-services/staff-rides/StaffRideHB_AtlasofPricesMissouriExpeditionof1864.pdf#page=177',
      kind: 'government',
      publisher: 'Army University Press',
    },
  },
  Q2658952: {
    name: 'East of Cole Camp, Missouri',
    lat: 38.464,
    lon: -93.16,
    region: true,
    source: {
      title: 'Cole Camp Massacre',
      url: 'https://mo-passport.org/cole-camp-massacre/',
      kind: 'other',
      publisher: 'Missouri Civil War Passport',
    },
  },
  Q42663589: {
    name: 'Anah, western Anbar',
    lat: 34.37222,
    lon: 41.9875,
    source: {
      title: 'Anah',
      publisher: 'Wikipedia',
      kind: 'other',
      url: 'https://en.wikipedia.org/wiki/Anah',
    },
  },
  Q1497923: { name: 'Möckern east of Magdeburg', lat: 52.14, lon: 11.95 },
  Q837376: { name: 'Changchun, Jilin', lat: 43.8171, lon: 125.3235 },
  Q4871339: {
    name: 'Old city wall, Jinan',
    lat: 36.6628,
    lon: 117.02778,
    source: {
      title: 'Jinan Liberation Memorial Pavilion',
      publisher: 'Jinan CPPCC',
      kind: 'government',
      url: 'https://www.jnzx.gov.cn/wshc/2017-10-27/78569.html',
    },
  },
  // The two arms of Citadel never reached the city. Prokhorovka in the
  // south already has its own record. Use the northern railway battle here.
  Q130861: {
    name: 'Ponyri station, northern face of the Kursk salient',
    lat: 52.313,
    lon: 36.305,
    region: true,
    source: {
      title: 'Defence of Ponyri station, 5–13 July 1943',
      url: 'https://if.bsuedu.ru/upload/iblock/acc/Papkov_Belgorodskiy_16.pdf#page=281',
      publisher: 'Belgorod State University',
      kind: 'scholarly',
    },
  },
  // The source point is in the Nile delta. Marcus places the fort between
  // the Rahad and Dinder rivers. This marks the region only.
  Q105298180: {
    name: 'Between the Rahad and Dinder rivers, Sudan',
    lat: 12.5,
    lon: 35.5,
    region: true,
    source: {
      title: 'Harold G. Marcus, A History of Ethiopia',
      url: 'https://sahistory.org.za/sites/default/files/archive-files3/harold_g._marcus_a_history_of_ethiopiabook4me.org_.pdf#page=75',
      publisher: 'University of California Press',
      kind: 'scholarly',
    },
  },
  Q4870893: { name: 'Dominguez Rancho, California', lat: 33.86694, lon: -118.2175 },
  Q943277: { name: 'Shiloh battlefield, Tennessee', lat: 35.13861, lon: -88.34222 },
  Q4872069: { name: 'Pogue’s Run, Indianapolis, Indiana', lat: 39.77132, lon: -86.14029 },
  Q23058892: { name: 'Mount Elba, Arkansas', lat: 33.85099, lon: -92.2323 },
  Q4872098: { name: 'Prairie D’Ane, Arkansas', lat: 33.7765, lon: -93.36656 },
  Q2890896: { name: 'Albemarle Sound, North Carolina', lat: 35.97856, lon: -76.53694 },
  // The 1918 offensive had a broad front. The original point lay on the Sambre
  // well downstream in Belgium. The crossing at Ors is a documented position.
  Q1345169: {
    name: 'Sambre–Oise Canal at Ors, France',
    lat: 50.1,
    lon: 3.635,
    source: {
      title: 'Canal crossing at Ors, 4 November 1918',
      url: 'https://www.destination-cambresis.fr/lieu/stele-novembre-1918-html/',
      publisher: 'Agence d’attractivité du Cambrésis',
      kind: 'other',
    },
  },
  // The original coordinates are Tiflis (headquarters), far from the action.
  Q1936524: { name: 'Köprüköy, Erzurum', lat: 39.97, lon: 41.87 },
  Q5074256: {
    name: 'Kawkab, southwest of Damascus',
    lat: 33.392,
    lon: 36.176,
    source: {
      title: 'Kaukab, Rif Dimashq',
      url: 'https://mapcarta.com/N12018242738',
      publisher: 'Mapcarta',
      kind: 'dataset',
    },
  },
  Q12267501: {
    name: 'Mount Sollube, Biscay',
    lat: 43.372,
    lon: -2.7625,
    source: {
      title: 'Sollube',
      url: 'https://es.wikipedia.org/wiki/Sollube',
      publisher: 'Wikipedia',
      kind: 'encyclopedia',
    },
  },
  Q11965395: {
    name: 'Summa, Karelian Isthmus',
    lat: 60.5073,
    lon: 29.0124,
    source: {
      title: 'Battle of Summa',
      url: 'https://www.wikidata.org/wiki/Q3486941',
      publisher: 'Wikidata',
      kind: 'dataset',
      license: 'CC0 1.0',
    },
  },
  Q3687151: { name: 'Kassala, Sudan', lat: 15.45, lon: 36.4 },
  // All three previous points marked the same spot on the 141st meridian.
  Q22115500: {
    name: 'Bobdubi, Morobe',
    lat: -7.0333,
    lon: 147.0667,
    source: {
      title: 'Bobdubi, Morobe Province',
      url: 'https://pacificwrecks.com/location/png_bobdubi.html',
      publisher: 'Pacific Wrecks',
      kind: 'other',
    },
  },
  Q22115503: {
    name: 'Mubo, Morobe',
    lat: -7.21667,
    lon: 147,
    source: {
      title: 'Mubo',
      url: 'https://en.wikipedia.org/wiki/Mubo',
      publisher: 'Wikipedia',
      kind: 'encyclopedia',
    },
  },
  Q22115504: {
    name: 'Roosevelt Ridge, Tambu Bay',
    lat: -7.14,
    lon: 147.055,
    source: {
      title: 'Plan of attack, Roosevelt Ridge and Scout Ridge',
      url: 'https://s3-ap-southeast-2.amazonaws.com/awm-media/collection/RCDIG1070180/document/5519506.PDF#page=5',
      publisher: 'Australian War Memorial',
      kind: 'government',
    },
  },
  Q16165490: { name: 'Longstop Hill, Tunisia', lat: 36.735, lon: 9.64125 },
  Q4872704: {
    name: 'Wadi Akarit, north of Gabès',
    lat: 34.11,
    lon: 9.98,
    source: {
      title: 'Oued el Akarit',
      url: 'https://mapcarta.com/17293530',
      publisher: 'Mapcarta',
      kind: 'dataset',
    },
  },
  Q26757: { name: 'Ongjin Peninsula, Hwanghae', lat: 37.949, lon: 125.409 },
  Q482979: {
    name: 'Waegwan sector of the Pusan Perimeter',
    lat: 35.995,
    lon: 128.398,
    region: true,
    source: {
      title: 'South to the Naktong, North to the Yalu, Hill 303',
      url: 'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/S%20PDF/CMH_Pub_20-2.pdf?ver=PGb_O0IB_iw%3D#page=379',
      publisher: 'US Army Center of Military History',
      kind: 'government',
    },
  },
  Q7737862: {
    name: 'Yongsan approach, Naktong Bulge',
    lat: 35.45,
    lon: 128.484,
    region: true,
    source: {
      title: 'South to the Naktong, North to the Yalu, Yongsan counterattack',
      url: 'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/S%20PDF/CMH_Pub_20-2.pdf?ver=PGb_O0IB_iw%3D#page=499',
      publisher: 'US Army Center of Military History',
      kind: 'government',
    },
  },
  Q56085433: {
    name: 'Darzab district, Jowzjan',
    lat: 35.977,
    lon: 65.378,
    region: true,
    source: {
      title: 'The Taleban defeat ISKP in Jawzjan',
      url: 'https://www.afghanistan-analysts.org/en/reports/war-and-peace/qari-hekmats-island-overrun-taleban-defeat-iskp-in-jawzjan/',
      publisher: 'Afghanistan Analysts Network',
      kind: 'other',
    },
  },
  Q23039091: {
    name: 'Achin district, Nangarhar',
    lat: 34.1,
    lon: 70.74,
    region: true,
    source: {
      title: 'Operations in Achin district',
      url: 'https://www.tolonews.com/index.php/node/12869',
      publisher: 'TOLOnews',
      kind: 'news',
    },
  },
  Q2889117: { name: 'Sangin district, Helmand', lat: 32.073, lon: 64.834, region: true },
  Q7510253: { name: 'Musa Qala, Helmand', lat: 32.443, lon: 64.744 },
  Q843588: {
    name: 'Marjah district centre, Helmand',
    lat: 31.521,
    lon: 64.118,
    region: true,
    source: {
      title: 'Marja operations move toward holding phase',
      publisher: 'US Army',
      url: 'https://www.army.mil/article-amp/35006/marja_operations_move_toward_holding_phase',
      kind: 'government',
    },
  },
  Q88849674: {
    name: 'Truyère maquis, Fridefont sector',
    lat: 44.902,
    lon: 3.087,
    source: {
      title: 'La bataille de la Barre de Fer',
      url: 'https://sentier-des-maquisards.saint-flour-communaute.fr/thematiques/la-bataille-de-la-barre-de-fer/',
      publisher: 'Saint-Flour Communauté',
      kind: 'government',
    },
  },
};

/** Campaigns in mainland China also belong to WWII. They follow the China theatre,
 * whose line is distinct from the Pacific island perimeter. */
const china = new Set([
  'Q709303',
  'Q717521',
  'Q712505',
  'Q4870689',
  'Q471955',
  'Q5251446',
  'Q700646',
]);

// Associate individual battles explicitly. A rectangle over the region would
// also collect conflicts in Pakistan and Tajikistan.
const civilWarChina = new Set([
  'Q837376',
  'Q4871339',
  'Q1006470',
  'Q16239687',
  'Q15928518',
  'Q699096',
  'Q4870864',
  'Q4870405',
  'Q4871855',
]);
const sovietAfghan = new Set([
  'Q3080960',
  'Q2382760',
  'Q3485830',
  'Q1971773',
  'Q4090340',
  'Q1392933',
]);
const afghan = new Set([
  'Q4871376',
  'Q2889318',
  'Q3485911',
  'Q5432157',
  'Q3180637',
  'Q2237280',
  'Q2888881',
  'Q1476042',
  'Q4872492',
  'Q2889117',
  'Q7510253',
  'Q1616794',
  'Q1485258',
  'Q281145',
  'Q2638382',
  'Q2890897',
  'Q2890373',
  'Q2889960',
  'Q4870947',
  'Q267418',
  'Q385546',
  'Q5778729',
  'Q4871076',
  'Q2664174',
  'Q843588',
  'Q2083522',
  'Q4870865',
  'Q1234017',
  'Q15709934',
  'Q15709936',
  'Q4781955',
  'Q16165377',
  'Q16390167',
  'Q21030182',
  'Q23039091',
  'Q26832861',
  'Q27117413',
  'Q28223860',
  'Q54321840',
  'Q108081395',
  'Q108088280',
  'Q108035606',
  'Q108102583',
]);
export const battleConflict = (qid: string, conflict: string | null) => {
  if (['Q273011', 'Q96464653', 'Q60524550'].includes(qid)) return 'conflict-war-second-coalition';
  if (['Q131355384', 'Q131392292', 'Q131401087'].includes(qid)) return 'conflict-syrian-civil-war';
  if (qid === 'Q85760415') return 'conflict-cambodian-civil-war';
  if (['Q17144192', 'Q24205448', 'Q27502384'].includes(qid)) return 'conflict-war-in-iraq-2013';
  if (qid === 'Q12082703') return 'conflict-polish-ukrainian-war';
  if (civilWarChina.has(qid)) return 'conflict-chinese-civil-war';
  if (sovietAfghan.has(qid)) return 'conflict-soviet-afghan-war';
  if (afghan.has(qid)) return 'conflict-afghanistan-2001';
  return china.has(qid) ? 'conflict-second-sino-japanese-war' : conflict;
};
