import type { TheatreSource } from './types';

/**
 * Japan against China, 7 July 1937 – 2 September 1945. Side A is Japan: a period is the time a
 * place was in Japanese hands. Manchuria and Jehol, held since 1931–33, are Japanese from the
 * start. The occupation was of cities and railways — the countryside behind the line was
 * often in Chinese (Nationalist or Communist) hands, which a line cannot show.
 */
export const SINO_JAPANESE_WAR: TheatreSource = {
  id: 'second-sino-japanese-war',
  name: 'Sino-Japanese front',
  war: 'Second Sino-Japanese War',
  conflictId: 'conflict-second-sino-japanese-war',
  sideA: 'Japan',
  sideB: 'China',
  start: '1937-07-07',
  end: '1945-09-02',
  maxEdgeKm: 950,
  // The split runs through the Qiongzhou Strait. Even the offshore
  // support points on either shore stay on their own side.
  sectors: [
    { bounds: [90, 20.19, 140, 55] },
    { bounds: [108.3, 17.9, 111.4, 20.19], horizonDays: 5 },
  ],
  colorA: 'japan',
  colorB: 'china',
  // Mainland Chinese advances must not recolour Japanese Korea or Taiwan.
  politiesA: '^(manchukuo|mengjiang|hong kong occupied)',
  politiesB: '^(china|republic of china)$',
  sources: [
    'https://en.wikipedia.org/wiki/Second_Sino-Japanese_War',
    'https://mwi.westpoint.edu/urban-warfare-project-case-study-17-battle-of-shanghai/',
    'https://en.wikipedia.org/wiki/Battle_of_Shanghai',
    'https://www.changde.gov.cn/cdzx/cdyw/content_78168145',
    'https://www.saac.gov.cn/zt/2014-09/15/content_67051.htm',
    'https://en.wikipedia.org/wiki/Battle_of_Wuhan',
    'https://en.wikipedia.org/wiki/Operation_Ichi-Go',
    'https://en.wikipedia.org/wiki/Marco_Polo_Bridge_incident',
    'https://dangshi.people.com.cn/n/2014/0903/c85037-25597964.html',
    'https://news.hndaily.cn/html/2015-07/13/content_14_1.htm',
    'https://news.hndaily.cn/h5/html5/2025-08/15/content_58477_18803192.htm',
    'https://news.hndaily.cn/html/2025-08/04/content_58467_18769059.htm',
    'https://www.jfe-21st-cf.or.jp/furtherance/pdf_hokoku/2024/a03.pdf#page=20',
    'https://dangshi.people.com.cn/n1/2021/0409/c436975-32074065.html',
    'https://m.krzzjn.com/show-1182-13881_2.html',
    'https://www.zhanjiang.gov.cn/attachment/0/38/38745/1299358.pdf#page=122',
  ],
  note: 'Japan held cities and railways while much of the countryside remained contested. Hainan uses the separate northern and southern landings, coastal garrisons and inland resistance areas. The Xuwen foothold is documented only in the second half of 1944 and is shown from year-end. The lines between positions are estimates.',
  places: `
# --- Held by Japan before the war (Manchukuo, Jehol, East Hebei)
Mukden | Shenyang | <..>
Hsinking | @43.82,125.32 | <..>
Jilin | @43.84,126.55 | <..>
Harbin | @45.75,126.65 | <..>
Qiqihar | @47.35,123.92 | <..>
Hailar | @49.21,119.77 | <..>
Heihe | @50.2,127.48 | <..>
Jiamusi | @46.8,130.32 | <..>
Mudanjiang | @44.55,129.63 | <..>
Tongliao | @43.62,122.26 | <..>
Dolonnor | @42.18,116.47 | <..>
Jinzhou | | <..>
Chengde | | <..>
Chifeng | | <..>
Shanhaiguan | Qinhuangdao | <..>
Tangshan | | <..>
Dalian | | <..>
# --- North China
# The garrison at Fengtai predated the fall of Beiping.
Fengtai garrison | @39.846,116.29 | <..>
Beiping | Beijing | 1937-07-29..>
Tianjin | | 1937-07-30..>
Zhangjiakou | | 1937-08-27..1945-08-23
Datong | | 1937-09-13..>
Guisui | Hohhot | 1937-10-14..>
Baotou | | 1937-10-17..>
Baoding | | 1937-09-24..>
Cangzhou | | 1937-09-24..>
Dezhou | | 1937-10-05..>
Shijiazhuang | | 1937-10-10..>
Handan | | 1937-10-17..>
Anyang | | 1937-11-05..>
Taiyuan | | 1937-11-08..>
Jinan | | 1937-12-27..>
Qingdao | | 1938-01-10..>
Yantai | | 1938-02-03..>
Xinxiang | | 1938-02-17..>
Changzhi | | 1938-02-20..>
Linfen | | 1938-02-28..>
Yuncheng | | 1938-03-06..>
Xuzhou | | 1938-05-19..>
Kaifeng | | 1938-06-06..>
Zhengzhou | | 1941-10-04..1941-10-31, 1944-04-22..>
Xuchang | | 1944-05-01..>
Luoyang | | 1944-05-25..>
Nanyang | Nanyang, Henan | 1945-03-30..>
Laohekou | | 1945-04-08..>
Wuyuan | Wuyuan County, Inner Mongolia | -
Yulin | Yulin, Shaanxi | -
Yan'an | | -
Xi'an | | -
Tongguan | Tongguan County | -
Lanzhou | | -
Yinchuan | | -
Hanzhong | | -
Ankang | | -
Xiangyang | | -
# --- The lower Yangtze and the coast
# During the Shanghai fighting Japan held its Hongkou sector months before the city fell.
Hongkou garrison | @31.271,121.48 | 1937-08-13..>
Baoshan, Shanghai | @31.409,121.49 | 1937-09-06..>
Dachang | @31.299,121.414 | 1937-10-26..>
Jinshanwei | @30.74,121.31 | 1937-11-05..>
Shanghai | | 1937-11-12..>
Suzhou | | 1937-11-19..>
Wuxi | | 1937-11-25..>
Zhenjiang | | 1937-12-08..>
Wuhu | | 1937-12-10..>
Nanjing | | 1937-12-13..>
Hangzhou | | 1937-12-24..>
Bengbu | | 1938-02-02..>
Hefei | | 1938-05-14..>
Anqing | | 1938-06-12..>
Shaoxing | | 1941-04-17..>
Ningbo | | 1941-04-20..>
Jinhua | | 1942-05-28..>
Quzhou | | 1942-06-07..1942-08-28
Shangrao | | 1942-06-14..1942-08-19
Wenzhou | | 1944-09-09..1945-06-18
Fuzhou | | 1941-04-21..1941-09-03, 1944-10-04..1945-05-18
Xiamen | | 1938-05-12..>
Shantou | | 1939-06-21..>
Fuyang | | -
Lishui | | -
Tunxi | Huangshan City | -
Nanping | | -
Longyan | | -
Meixian | Meizhou | -
# --- The middle Yangtze, Hunan and Jiangxi
Jiujiang | | 1938-07-26..>
Xinyang | | 1938-10-12..>
Wuhan | | 1938-10-26..>
Yueyang | | 1938-11-11..>
Nanchang | | 1939-03-27..>
Shashi | Jingzhou | 1940-06-08..>
Yichang | | 1940-06-12..>
Changsha | | 1944-06-18..>
Hengyang | | 1944-08-08..>
Lingling | Yongzhou | 1944-09-07..>
Baoqing | Shaoyang | 1944-10-02..>
Ganzhou | | 1945-02-06..1945-07-15
Changde | | 1943-12-03..1943-12-09
Zhijiang | Zhijiang Dong Autonomous County | -
Ji'an | | -
Enshi | Enshi City | -
Wanxian | Wanzhou, Chongqing | -
Chongqing | | -
Chengdu | | -
# --- The south
Guangzhou | | 1938-10-21..>
# The sustained Leizhou campaign came years after the island landings.
Haikang | @20.91,110.10 | 1943-02-16..>
Kelu | @21.10,110.03 | 1943-02-17..>
Suixi | @21.38,110.25 | 1943-02-19..>
# Last day of the documented half-year is a conservative bound, not a capture date.
~Xuwen foothold by late 1944 | @20.327,110.176 | 1944-12-31..>
# --- Hainan. Landing sites and county seats, not county-wide transfers.
Haikou | | 1939-02-10..>
Tianwei | @20.03,110.17 | 1939-02-10..>
Sanya | @18.25,109.51 | 1939-02-14..>
Yulin Harbour | @18.22,109.56 | 1939-02-14..>
Yazhou | @18.38,109.17 | 1939-02-14..>
Wencheng | @19.615,110.754 | 1939-02-22..>
Qinglan Harbour | @19.56,110.82 | 1939-02-23..>
Jiusuo | @18.45,109.01 | 1939-03-17..>
Leiming | @19.55,110.31 | 1939-03-30..>
Longtang | @19.86,110.37 | 1939-03-31..>
Jiazi | @19.68,110.49 | 1939-04-12..>
Jiaji | @19.24,110.46 | 1939-04-15..>
Xinying (Danzhou) | @19.73,109.24 | 1939-04-16..>
Xinzhou (Danzhou) | @19.72,109.31 | 1939-04-18..>
Lingshui | @18.51,110.04 | 1939-04-21..>
Huangliu | @18.50,108.80 | 1939-07-03..>
Basuo | @19.09,108.64 | 1939-07-08..>
Gancheng | @18.85,108.65 | 1939-07-14..>
Beili | @19.14,108.68 | 1939-07-15..>
Wuchang landing | @18.75,110.47 | 1939-08-13..>
Xinying (Lingao) | @19.91,109.54 | 1939-09-25..>
Shilu | @19.25,109.05 | 1940-03-15..>
Baoting | @18.64,109.70 | 1940-07-16..>
# Chinese resistance in the highlands. Positions approximate, not garrison dates.
~Wuzhi Mountains | @18.90,109.67 | -
~Baisha interior | @19.18,109.43 | -
~Liulian Ridge | @18.94,110.28 | -
~Qiongwen resistance | @19.84,110.61 | -
~Meihe hills | @19.49,109.98 | -
# --- Mainland coast and southwest
Qinzhou | | 1939-11-17..1940-11-13
Nanning | | 1939-11-24..1940-10-30, 1944-11-24..1945-05-27
Hong Kong | | 1941-12-25..>
Zhanjiang | | 1943-02-21..>
Guilin | | 1944-11-11..1945-07-28
Liuzhou | | 1944-11-11..1945-06-30
Dushan | Dushan County | 1944-12-02..1944-12-08
Shaoguan | | 1945-01-26..>
Guiyang | | -
Kunming | | -
# --- The Burma road
Tengchong | | 1942-05-10..1944-09-14
Longling | Longling County | 1942-05-05..1944-11-03
Baoshan | Baoshan, Yunnan | -
Simao | @22.79,100.97 | -
Zhenkang | @23.76,98.83 | -
Lincang | @23.88,100.09 | -
Gengma | @23.54,99.4 | -
Lancang | @22.55,99.93 | -
Jinghong | @22.01,100.8 | -
Mengzi | @23.37,103.39 | -
`,
};
