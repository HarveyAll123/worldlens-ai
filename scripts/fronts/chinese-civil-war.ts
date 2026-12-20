import type { TheatreSource } from './types';

/**
 * The Chinese Civil War, 26 June 1946 – 1 May 1950: the Communists' base areas in the north,
 * the Nationalist offensives of 1946–47 (Zhangjiakou, Yan'an), the three great campaigns of
 * the winter of 1948–49, the crossing of the Yangtze and the conquest of the south and west,
 * ending with Hainan. Side A is the Communists. The countryside between the cities changed
 * hands less clearly than these dates suggest.
 */
export const CHINESE_CIVIL_WAR: TheatreSource = {
  id: 'chinese-civil-war',
  name: 'Chinese Civil War: Communist-held territory',
  war: 'Chinese Civil War',
  conflictId: 'conflict-chinese-civil-war',
  sideA: 'Chinese Communists (People’s Liberation Army)',
  sideB: 'Republic of China (Nationalists)',
  start: '1946-06-26',
  end: '1950-05-01',
  horizonDays: 45,
  maxEdgeKm: 560,
  // Allow the two long edges over open water off Jiangsu. Across the
  // much narrower Qiongzhou Strait the two campaigns remained distinct.
  maxSeaEdgeKm: 580,
  sectors: [
    { bounds: [69, 20.19, 140, 55] },
    { bounds: [108.3, 17.9, 111.4, 20.19], horizonDays: 5 },
  ],
  colorA: 'communists',
  colorB: 'china',
  politiesA: "^people's republic of china",
  politiesB: '^(china|republic of china)$',
  note: 'Lines estimate control between towns. Both armies also held scattered positions behind them. In Xinjiang the dates track the first PLA arrivals after the September 1949 political settlement. The map ends with the Hainan campaign while Nationalist forces still held Taiwan and several offshore islands.',
  sources: [
    'https://m.voc.com.cn/xhn/news/201908/14437883.html',
    'https://sdaj.hunan.gov.cn/xhyqk/dask/daskzz/zz2015/54353/54354/201505/t20150507_1977486.html',
    'https://en.wikipedia.org/wiki/Chinese_Civil_War',
    'https://en.wikipedia.org/wiki/Liaoshen_campaign',
    'https://en.wikipedia.org/wiki/Huaihai_campaign',
    'https://en.wikipedia.org/wiki/Pingjin_campaign',
    'https://en.wikipedia.org/wiki/Yangtze_River_Crossing_campaign',
    // City chronology in the Shandong Yearbook, supplemented by local
    // records where a province, a garrison and a city changed on different days.
    'https://shandong-chorography.org/database/d00/section/16/article/145/',
    'https://dfz.jl.gov.cn/zsjl/201111/t20111122_5216469.html',
    'https://en.wikipedia.org/wiki/Siege_of_Changchun',
    'https://dfz.jl.gov.cn/ybjl/201803/t20180326_5217171.html',
    'https://www.jnzx.gov.cn/wshc/2017-10-27/78569.html',
    'https://en.wikipedia.org/wiki/Liberation_Pavilion',
    'https://www.zgggw.gov.cn/gedixinxi/shi/9158.html',
    'https://www.mem.gov.cn/xw/ztzl/2021/dsxxjy/xxfd/202103/t20210329_382259.shtml',
    // The first occupations and withdrawals at Luoyang, Kaifeng and Baoji.
    'https://hn.cnr.cn/whly/20190410/t20190410_524573105.shtml',
    'https://www.jiangle.gov.cn/ztzl/dsxxjy/202402/t20240205_2000214.htm',
    'https://cn.govopendata.com/renminribao/1948/07/25/1/',
    'https://www.kflz.gov.cn/sitesources/kflzw/page_pc/zt/ddsshlxzczcf/articleb30dea9c233043069e1192c5406e5210.html',
    'https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsxz/xbsxz/bjs_16199/201405/P020240923616193024317.pdf#page=66',
    'https://dfz.shaanxi.gov.cn/zslm/fzzlk/xbsxsxz/xbsxz/bjs_16199/201405/P020240923617270088401.pdf#page=38',
    // The rail junction at Suxian, the Yangtze and the advance south.
    'https://m.dajs.gov.cn/art/2024/12/12/art_123_43213.html',
    'https://www.dajs.gov.cn/art/2022/7/28/art_322_41085.html',
    'https://www.shcm.gov.cn/zjcm/006008/20240529/1976dc3a-2f9d-4c80-9a0c-1c8430457ee2.html',
    'https://www.shkjdw.gov.cn/c/2014-06-11/493052.shtml',
    'https://www.mod.gov.cn/gfbw/gfjy_index/4860772.html',
    'https://history.state.gov/historicaldocuments/frus1949v08/d392',
    'https://daj.yueyang.gov.cn/6630/6648/71780/content_2385848.html',
    'https://www.changde.gov.cn/lccd/sscd3/sscd2/content_70031172',
    'https://yjt.hunan.gov.cn/yjt/tszt/fdbnl/202108/t20210806_20285287.html',
    'https://zz.fjdsfzw.org.cn/2020-09-23/content_96313.html',
    // Jiulianshan guerrillas and surrounding towns in Guangdong and Jiangxi.
    'https://www.heyuan.gov.cn/bmjy/hysdfzbgs/tzgg/content/post_505009.html',
    'https://www.heyuan.gov.cn/bmjy/hysdfzbgs/tzgg/content/post_545555.html',
    'https://www.dingnan.gov.cn/dnxzf/c103868/202409/042e530373e94bd8b17d5ce9d518781f.shtml',
    'https://www.yingde.gov.cn/ydgk/lsyg/index.html',
    // Western Hunan, the approach from Sichuan and the fall of the
    // Nationalist headquarters at Yanzidong on 22 January.
    'https://www.ysnews.net/content/2018/07/26/225707.html',
    'https://zrzyt.hunan.gov.cn/zrzyt/jdbnhnzdsj/202104/t20210409_16463739.html',
    'https://youyang.gov.cn/zjyy/lsyg/',
    'https://www.hunantoday.cn/news/xhn/202105/17237315.html',
    'https://www.people.com.cn/24hour/n/2012/1211/c25408-19855596.html',
    // Two advances on Ankang, the Han valley and the Guangxi frontier.
    'https://dys.ankang.gov.cn/Content-2751947.html',
    'https://ds.hanzhong.gov.cn/hzdswz/xsyj/200801/bfca1daf70dd404c91251650e858e1f1.shtml',
    'https://gxbszx.gov.cn/html/news-view-141969.html',
    'https://m.hnzx.gov.cn/2024/09-06/4342523.html',
    // The Pu Guang force in Ning'er and the later advances in Yunnan.
    'https://www.peds.gov.cn/ne/zx_nr.asp?id=3901',
    'https://www.tengchong.gov.cn/tcgk/lsyg.htm',
    'https://zh.wikisource.org/zh/人民日報/1950/01/19',
    'https://yn.yunnan.cn/system/2019/10/11/030395296.shtml',
    // The Hexi Corridor, the entry into Xinjiang, and Xichang.
    'https://gsdfszw.org.cn/gssz_58/dyl_69/wws_229/wwdqzs/201708/P020171109584628161053.pdf#page=158',
    'https://zh.wikisource.org/zh-hans/人民日報/1949/09/22',
    'https://chinajiuquan.gansujsl.com/index/news/detail_news.html?id=399312',
    'https://cn.govopendata.com/renminribao/1949/10/17/1/',
    'https://zh.wikisource.org/zh-hans/人民日報/1949/10/22',
    'https://handandangshi.gov.cn/jinshen/2593.html',
    'https://xj.cnr.cn/2011btfw/jksh/201104/t20110402_507857170.html',
    'https://liangshan.scol.com.cn/rdxw/202204/58485600.html',
    // Mainland and ROC accounts of the offshore campaigns.
    'https://cn.govopendata.com/renminribao/1949/12/23/2/',
    'https://news.hndaily.cn/h5/html5/2021-07/17/content_58467_13648926.htm',
    'https://www.mod.gov.cn/gfbw/gfjy_index/js_214151/4839572.html',
    'https://www.ycqfw.gov.cn/html/2020/tt_0423/12705.html',
    'https://qionghai.hainan.gov.cn/rdzt/qhtx/2142/202410/t20241014_3747838.html',
    'https://zh.wikisource.org/zh/人民日報/1950/02/25',
    'https://en.wikipedia.org/wiki/Battle_of_Nan%27ao_Island',
    'https://www.cngsda.net/ssxcjy/41064.jhtml',
    'https://www.mnd.gov.tw/en/File/51286#page=94',
    'https://art.archives.gov.tw/tw/art/2006.html',
    'https://www.mnd.gov.tw/en/File/14336#page=1',
    'https://dfz.zj.gov.cn/zlyz/ossfs/h5/ZS-Z-330902-2007-001-0101/files/basic-html/page85.html',
  ],
  places: `
# --- Manchuria
Harbin | @45.75,126.65 | <..>
Qiqihar | @47.35,123.92 | <..>
Jiamusi | @46.8,130.32 | <..>
Mudanjiang | @44.55,129.63 | <..>
Andong | @40.13,124.39 | <..1946-10-25, 1947-06-10..>
Jilin | @43.84,126.55 | 1948-03-09..>
Siping | @43.17,124.37 | 1948-03-13..>
Jinzhou | @41.1,121.13 | 1948-10-15..>
Changchun | @43.8171,125.3235 | 1948-10-19..>
Shenyang | @41.8,123.43 | 1948-11-02..>
Yingkou | @40.67,122.23 | 1948-11-02..>
Chengde | @40.95,117.96 | <..1946-08-28, 1948-11-12..>
Zhangjiakou | @40.77,114.88 | <..1946-10-11, 1948-12-24..>
# --- North China
Yan'an | @36.6,109.49 | <..1947-03-19, 1948-04-22..>
Handan | @36.61,114.49 | <..>
Linyi | @35.1,118.35 | <..1947-02-15, 1948-10-10..>
Yantai | @37.46,121.45 | <..1947-10-01, 1948-10-15..>
Shijiazhuang | @38.04,114.51 | 1947-11-12..>
Yuncheng | @35.03,111.0 | 1947-12-28..>
Luoyang | @34.62,112.45 | 1948-03-14..1948-03-17, 1948-04-05..>
Weifang | @36.71,119.16 | 1948-04-27..>
Linfen | @36.09,111.52 | 1948-05-17..>
Jinan | @36.6628,117.02778 | 1948-09-24..>
Zhengzhou | @34.75,113.63 | 1948-10-22..>
Kaifeng | @34.8,114.31 | 1948-06-22..1948-06-26, 1948-10-24..>
Lianyungang port | @34.74,119.45 | 1948-11-07..>
Suxian | @33.64,116.98 | 1948-11-16..>
Baoding | @38.87,115.46 | 1948-11-22..>
Qinhuangdao | @39.93,119.6 | 1948-11-27..>
Shanhaiguan | @40.01,119.76 | 1948-11-27..>
Xuzhou | @34.2,117.28 | 1948-12-01..>
Tangshan | @39.63,118.18 | 1948-12-12..>
Tianjin | @39.13,117.2 | 1949-01-15..>
Bengbu | @32.92,117.38 | 1949-01-16..>
Tanggu | @39.02,117.65 | 1949-01-17..>
Hefei | @31.82,117.23 | 1949-01-21..>
Yangzhou | @32.39,119.43 | 1949-01-25..>
Beiping | @39.9,116.4 | 1949-01-31..>
Taiyuan | @37.87,112.55 | 1949-04-24..>
Datong | @40.08,113.3 | 1949-05-01..>
Yulin | @38.29,109.73 | 1949-06-01..>
Qingdao | @36.07,120.38 | 1949-06-02..>
Guisui | @40.84,111.75 | 1949-09-19..>
Baotou | @40.66,109.84 | 1949-09-19..>
# --- The Yangtze and the south
Nantong | @32.016,120.866 | 1949-02-02..>
Nanjing | @32.06,118.8 | 1949-04-23..>
Anqing | @30.51,117.05 | 1949-04-23..>
Wuhu | @31.33,118.37 | 1949-04-23..>
Suzhou | @31.31,120.62 | 1949-04-27..>
Hangzhou | @30.27,120.15 | 1949-05-03..>
Shaoxing | @30.0,120.58 | 1949-05-07..>
Wenzhou | @28.0,120.67 | 1949-05-07..>
# The Hankou bank fell a day before the other two towns of Wuhan.
Hankou | @30.59,114.29 | 1949-05-16..>
Hanyang | @30.55,114.26 | 1949-05-17..>
Wuchang | @30.55,114.31 | 1949-05-17..>
Jiujiang | @29.72,115.99 | 1949-05-17..>
Nanchang | @28.68,115.86 | 1949-05-22..>
Ningbo | @29.87,121.55 | 1949-05-25..>
Shanghai | @31.23,121.47 | 1949-05-27..>
Chongming town | @31.628,121.40 | 1949-06-02..>
Yichang | @30.69,111.29 | 1949-07-16..>
Yueyang | @29.37,113.09 | 1949-07-20..>
Changde | @29.03,111.69 | 1949-07-29..>
Changsha | @28.23,112.94 | 1949-08-05..>
# Local Communist guerrillas held this base before the main southern advance.
Jiulianshan | @24.568,114.458 | <..>
Zhongxin | @24.35,114.74 | 1949-05-26..>
Lianping | @24.37,114.49 | 1949-06-21..>
Ganzhou | @25.83,114.93 | 1949-08-14..>
Fuzhou | @26.07,119.3 | 1949-08-17..>
Dingnan | @24.78,115.03 | 1949-08-21..>
Ruijin | @25.88,116.03 | 1949-08-23..>
Zhangzhou | @24.51,117.65 | 1949-09-19..>
Hengyang | @26.89,112.57 | 1949-10-08..>
# The 146th Division advanced into an ambush and broke out on the
# evening of the 17th. These are opposing field positions, not a fall of
# the town. Both lay north of the October advance to Hengyang and Baoqing.
~Qingshuping eastern approach | @27.389,112.057 | 1949-08-15..1949-08-18, 1949-10-08..>
~Qingshuping western heights | @27.389,111.99 | 1949-10-08..>
Yingde | @24.19,113.41 | 1949-10-09..>
Guangzhou | @23.13,113.26 | 1949-10-14..>
Xiamen | @24.48,118.09 | 1949-10-17..>
Shantou | @23.35,116.68 | 1949-10-24..>
Guilin | @25.27,110.29 | 1949-11-22..>
Nanning | @22.82,108.32 | 1949-12-04..>
Baise | @23.90,106.62 | 1949-12-05..>
Jingxi | @23.13,106.42 | 1949-12-13..>
# Leizhou Peninsula. The Guangdong–Guangxi Border Column took the
# southern crossing point before the surrender of the Haikang garrison.
Xuwen | @20.33,110.17 | 1949-10-20..>
Haikang (Leizhou) | @20.91,110.095 | 1949-12-05..>
Zhanjiang | @21.27,110.36 | 1949-12-19..>
Nan'ao Island | @23.42,117.1 | 1950-02-23..>
# --- Hainan. Inland guerrilla base, main landing, pursuit to the south and west.
Fanyang | @18.876,109.394 | 1947-05-20..>
Ledong | @18.75,109.17 | 1948-06-06..>
Lingao Cape | @20.00,109.69 | 1950-04-17..>
Fushan | @19.83,109.93 | 1950-04-18..>
Haikou | @20.04,110.34 | 1950-04-23..>
Qinglan Harbour | @19.56,110.82 | 1950-04-25..>
Jiaji | @19.24,110.46 | 1950-04-25..>
Nada | @19.52,109.58 | 1950-04-26..>
Xincun | @18.42,109.98 | 1950-04-29..>
Sanya | @18.25,109.51 | 1950-04-30..>
Yulin Harbour | @18.22,109.56 | 1950-04-30..>
Basuo | @19.09,108.64 | 1950-05-01..>
# --- The west
Xianyang | @34.34,108.71 | 1949-05-18..>
Xi'an | @34.27,108.94 | 1949-05-20..>
Baoji | @34.36,107.16 | 1948-04-26..1948-04-28, 1949-07-14..>
Tianshui | @34.58,105.72 | 1949-08-03..>
Lanzhou | @36.06,103.83 | 1949-08-26..>
Xining | @36.62,101.78 | 1949-09-05..>
Wuwei | @37.93,102.64 | 1949-09-16..>
Zhangye | @38.93,100.45 | 1949-09-19..>
Yinchuan | @38.47,106.27 | 1949-09-23..>
Jiuquan | @39.73,98.5 | 1949-09-25..>
Xingxingxia | @41.78,95.13 | 1949-10-12..>
Hami | @42.83,93.51 | 1949-10-13..>
Ürümqi | @43.8,87.6 | 1949-10-20..>
Yanqi | @42.06,86.57 | 1949-10-20..>
Korla | @41.73,86.17 | 1949-10-20..>
# Fourth Division reached Kashgar before the Second Army HQ on 1 December.
Kashgar | @39.47,75.99 | 1949-11-26..>
Aksu | @41.17,80.26 | 1949-11-29..>
Hotan | @37.11,79.92 | 1949-12-22..>
Yongshun | @28.998,109.85 | 1949-10-19..>
Jishou | @28.32,109.74 | 1949-11-05..>
Youyang | @28.84,108.77 | 1949-11-11..>
Liye | @28.79,109.28 | 1950-01-13..>
Bamianshan | @28.8627,109.2604 | 1950-01-22..>
Guiyang | @26.65,106.63 | 1949-11-15..>
# The 19th Army briefly took the new town in July and withdrew the
# following day. The local garrison changed sides on 27 November.
Ankang New Town | @32.69,109.03 | 1949-07-24..1949-07-25, 1949-11-27..>
Chongqing | @29.56,106.55 | 1949-11-30..>
Hanzhong | @33.07,107.03 | 1949-12-06..>
Ning'er | @23.05,101.05 | 1949-03-11..>
Kunming | @25.04,102.71 | 1949-12-09..>
Tengchong | @25.03,98.49 | 1949-12-15..>
Pingbian | @22.98,103.68 | 1950-01-14..>
Mengzi | @23.37,103.39 | 1950-01-16..>
Chengdu | @30.57,104.07 | 1949-12-27..>
Xichang | @27.89,102.26 | 1950-03-27..>
# --- Nationalist positions held through the closing date
Taipei | @25.04,121.56 | -
Kaohsiung | @22.63,120.3 | -
Kinmen | @24.44,118.37 | -
Dengbu Island | @29.86,122.29 | -
Dinghai | @30.02,122.1 | -
# --- Keep the reconstructed line out of neighbouring territory
Sainshand | @44.89,110.12 | n
Dalanzadgad | @43.57,104.43 | n
Ryongchon | @39.99,124.46 | n
Chongjin | @41.78,129.77 | n
Hong Kong | @22.28,114.16 | n
Macao | @22.2,113.55 | n
Lang Son | @21.85,106.76 | n
Lao Cai | @22.49,103.97 | n
`,
};
