import type { TheatreSource } from './types';

/**
 * North Korea (with China from October 1950) against South Korea and the United Nations
 * Command, 25 June 1950 – 27 July 1953. Side A is the North: a period is the time a place was
 * in North Korean or Chinese hands.
 */
export const KOREAN_WAR: TheatreSource = {
  id: 'korean-war',
  name: 'Korean War front',
  war: 'Korean War',
  conflictId: 'conflict-korean-war',
  sideA: 'North Korea and China',
  sideB: 'South Korea and the United Nations Command',
  start: '1950-06-25',
  // The ceasefire took effect at 22:00 Korean time on 27 July. OHM switches
  // from the 38th parallel to the Military Demarcation Line on that date.
  end: '1953-07-26',
  horizonDays: 14,
  maxEdgeKm: 330,
  // Keep continental extrapolation west of Ulleungdo and north of Jeju.
  sectors: [{ bounds: [123, 34, 130.7, 44] }],
  colorA: 'north-korea',
  colorB: 'south-korea',
  politiesA: '^north korea',
  politiesB: '^south korea',
  sources: [
    'https://history.army.mil/portals/143/Images/Publications/catalog/20-4.pdf#page=67',
    'https://www.jcs.mil/Portals/36/Documents/History/Policy/Policy_V003_P001.pdf#page=155',
    'https://www.govinfo.gov/content/pkg/GOVPUB-D114-PURL-gpo93269/pdf/GOVPUB-D114-PURL-gpo93269.pdf#page=773',
    'https://history.army.mil/portals/143/Images/Publications/catalog/20-4.pdf#page=151',
    'https://mapcarta.com/16433352',
    'https://db.history.go.kr/common/front.do?elName=commentary&elType=%EC%97%B0%ED%91%9C%ED%95%B4%EC%84%A4&era=diachronic&frontTitle=%EC%97%B0%ED%91%9C%ED%95%B4%EC%84%A4&levelId=ch_012',
    'https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/S%20PDF/CMH_Pub_20-2.pdf?ver=PGb_O0IB_iw%3D#page=51',
    'https://archives.seoul.go.kr/authority/TOPIC-00285',
    'https://theme.archives.go.kr/next/625/process/frontline.do',
    'https://media.defense.gov/2010/Oct/04/2001329756/-1/-1/0/USAFKoreaChronology.pdf#page=43',
    'https://theme.archives.go.kr/next/625/process/china-intervention.do',
    'https://digitallibrary.un.org/record/855307/files/A_2425-EN.pdf#page=1',
    'https://www.dafhistory.af.mil/Portals/16/documents/Timelines/Korea/KoreanWarChronology.pdf#page=3',
    'https://www.dafhistory.af.mil/Portals/16/documents/Studies/51-100/AFD-090601-064.pdf#page=62',
    'https://www.dafhistory.af.mil/Portals/16/documents/Studies/101-150/AFD-090529-056.pdf#page=229',
    'https://www.yc.go.kr/memorial/01003/01036/01055.web',
    'https://thekwe.org/topics/reports/after_action/structure_of_a_battle_near_taegu_korea_sep_1950_research_study.pdf#page=129',
    'https://history.army.mil/portals/143/Images/Publications/catalog/19-7.pdf#page=16',
    'https://www.koreanwaronline.com/history/Appleman/Chapter22.htm',
    'https://www.koreanwaronline.com/history/Appleman/Chapter27.htm',
    'https://www.koreanwaronline.com/history/Appleman/Chapter28.htm',
    'https://www.koreanwaronline.com/history/Appleman/Chapter33.htm',
    'https://www.marines.mil/Portals/1/Publications/The%20Sea%20Services%20in%20the%20Korean%20War%201950-1953%20%20PCN%2019000412100_1.pdf?ver=2012-10-11-164123-027#page=185',
    'https://www.marines.mil/Portals/1/Publications/A%20Brief%20History%20of%20the%207th%20Marines%20%20PCN%2019000308200_2.pdf#page=6',
    'https://www.usmcu.edu/Portals/218/Frozen%20Chosin%20US%20Marines%20at%20the%20Changjin%20Reservoir%20%20PCN%2019000410000.pdf#page=88',
    'https://www.govinfo.gov/content/pkg/GOVPUB-D114-PURL-gpo111375/pdf/GOVPUB-D114-PURL-gpo111375.pdf#page=24',
    'https://www.marines.mil/Portals/1/Publications/The%20Sea%20Services%20in%20the%20Korean%20War%201950-1953%20%20PCN%2019000412100_2.pdf#page=544',
    'https://www.dafhistory.af.mil/Portals/16/documents/Studies/101-150/AFD-090529-039.pdf#page=172',
    'https://en.wikipedia.org/wiki/Korean_War',
    'https://en.wikipedia.org/wiki/Battle_of_Pusan_Perimeter',
    'https://en.wikipedia.org/wiki/Battle_of_Inchon',
    'https://en.wikipedia.org/wiki/UN_offensive_into_North_Korea',
    'https://en.wikipedia.org/wiki/Chinese_spring_offensive',
  ],
  note: 'Dates track who held each town or position. The line between them is approximate, particularly around the disputed ridges in 1951–53. The base map shows the armistice line from 27 July 1953.',
  places: `
# --- North of the 38th parallel
Sinuiju | | <..>
Kanggye | | <..>
# Hyesanjin. Use the southern part of town, about 750 m inland from
# the city label, which falls across the simplified Yalu in China.
Hyesan | @41.396,128.178 | <..1950-11-21, 1950-12-01..>
# The November advance reached Chongjin and Hyesan, not the Tumen
# frontier. Keep the north beyond those spearheads in the mesh.
Hoeryong | @42.433,129.75 | <..>
Musan | @42.23,129.21 | <..>
Rajin | @42.344,130.39 | <..>
Chongjin | | <..1950-11-26, 1950-12-05..>
# Chosin. The 7th Marines reached Hagaru on 14 November, one day
# before the regiment finished concentrating. The last units left each
# perimeter on different days during the withdrawal to Hungnam.
Yudam-ni | @40.4825,127.1161 | <..1950-11-25, 1950-12-02..>
Hagaru-ri | @40.3838,127.249 | <..1950-11-14, 1950-12-07..>
Koto-ri | @40.284,127.3 | <..1950-11-11, 1950-12-10..>
Hamhung | | <..1950-10-17, 1950-12-17..>
Hungnam | | <..1950-10-17, 1950-12-24..>
Wonsan | | <..1950-10-10, 1950-12-09..>
# Appleman, chapter 33. The ROK 7th Regiment passed through Onjong
# overnight on 24–25 October. The crossroads fell at dawn on the 26th.
# Unsan is the town on the river, south of the county's map centre.
Onjong | @40.1092,125.8964 | <..1950-10-24, 1950-10-26..>
Unsan | @39.9722,125.8033 | <..1950-10-25, 1950-11-02..>
Anju | Anju, South Pyongan | <..1950-10-23, 1950-11-29..>
Pyongyang | | <..1950-10-19, 1950-12-06..>
Chinnampo | Nampo | <..1950-10-22, 1950-12-06..>
Sariwon | | <..1950-10-17, 1950-12-08..>
Haeju | | <..1950-10-17, 1950-12-12..>
# The two towns fell late on 25 June. The southern evacuation area
# held through the night. Subsequent control in this sector follows
# nearby Haeju, so omit exact town-transfer notices for those estimates.
~Ongjin town | @37.949,125.409 | 1950-06-25..1950-10-17, 1950-12-12..>
~Kangnyong vicinity | @37.934,125.5 | 1950-06-25..1950-10-17, 1950-12-12..>
~17th Regiment evacuation area | @37.8,125.415 | 1950-06-26..1950-10-17, 1950-12-12..>
Pyonggang | Pyonggang County | <..1950-10-12, 1950-12-18..>
Chorwon | Cheorwon County | <..1950-10-10, 1950-12-20..1951-06-11
Kumhwa | @38.29,127.47 | <..1950-10-11, 1950-12-20..1951-06-11
Hwacheon | Hwacheon County | <..1950-10-04, 1950-12-25..1951-06-01
Yanggu | Yanggu County, Gangwon | <..1950-10-05, 1950-12-25..1951-06-15
Inje | Inje County | <..1950-10-03, 1950-12-28..1951-05-27
Yangyang | Yangyang County | <..1950-10-01, 1951-01-01..1951-03-27
Kosong | Kosong County | <..1950-10-05, 1950-12-20..>
# --- South of the 38th parallel
Kaesong | | 1950-06-25..1950-10-09, 1950-12-15..>
Uijeongbu | | 1950-06-26..1950-10-01, 1951-01-02..1951-03-18
Chuncheon | | 1950-06-28..1950-10-02, 1951-01-02..1951-03-21
# Seoul Archives gives 28 September for the recovery of the city.
# In March the retreat on the 14th preceded UN entry on the 15th.
Seoul | | 1950-06-28..1950-09-28, 1951-01-04..1951-03-15
Kimpo airfield | @37.558,126.791 | 1950-06-28..1950-09-18, 1951-01-04..1951-02-10
Gangneung | | 1950-06-28..1950-09-30
Incheon | | 1950-07-03..1950-09-15, 1951-01-05..1951-02-10
Suwon | | 1950-07-04..1950-09-22, 1951-01-07..1951-01-26
Wonju | | 1950-07-02..1950-09-28, 1951-01-08..1951-02-05
Osan | | 1950-07-05..1950-09-26, 1951-01-07..1951-01-15
Pyeongtaek | | 1950-07-06..1950-09-25
Chungju | | 1950-07-08..1950-09-27
Cheonan | | 1950-07-08..1950-09-25
Kunsan | Gunsan | 1950-07-16..1950-09-30
Daejeon | | 1950-07-20..1950-09-28
Jeonju | | 1950-07-20..1950-09-28
Gwangju | | 1950-07-23..1950-10-03
Mokpo | | 1950-07-24..1950-10-02
Suncheon | Suncheon | 1950-07-25..1950-09-30
Yeongdong | Yeongdong County | 1950-07-25..1950-09-26
Hadong | Hadong County | 1950-07-26..1950-09-26
Jinju | | 1950-07-31..1950-09-25
Sangju | | 1950-07-31..1950-09-23
Andong | | 1950-08-01..1950-09-26
Gimcheon | | 1950-08-03..1950-09-25
Yeongdeok | Yeongdeok County | 1950-07-17..1950-09-22
Pohang | | 1950-08-11..1950-08-18, 1950-09-06..1950-09-20
# September breaches in the northern arc of the Pusan perimeter.
# Waegwan's capture was reported on the 8th after the 5th Cavalry
# withdrew overnight. The town was retaken a day before Hill 303.
Waegwan | @35.983,128.403 | 1950-09-08..1950-09-19
Tabu-dong | @36.0474,128.5174 | 1950-09-05..1950-09-21
# The ROK 5th Regiment cleared Yeongcheon on the 7th. The North
# entered again on the 8th and lost most of the town that afternoon.
Yeongcheon | @35.9675,128.9308 | 1950-09-06..1950-09-07, 1950-09-08..1950-09-09
Daegu | | -
Masan | | -
Gyeongju | | -
Miryang | | -
Ulsan | | -
Busan | | -
`,
};
