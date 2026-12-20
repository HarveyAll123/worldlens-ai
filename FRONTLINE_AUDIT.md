# Frontline and battle audit

WorldLens `Frontlines` branch, December 2026. The battle snapshot is dated 15 October 2026. These results describe the bundled data. A consistency check can establish whether the map honours a recorded date. Historical verification still depends on the sources for that place.

## Updated coverage

The [current inventory and follow-up on the 192 markers](FRONT_COVERAGE.md) supersedes the campaign and marker counts below. Run `pnpm data:coverage` after refreshing the battle audit. The previous figures remain here to make changes traceable. Present-day close zoom uses a separate [Terrae layer](CONTENT_LICENSING.md#detailed-present-day-land-borders).

The [daily line and colour checks](BORDER_AUDIT.md#occupations-and-close-zoom) cover all 68 land campaigns with both overview and detailed coastlines. The bundled reconstructions span 5 April 1800 to 8 December 2024 with gaps. The separate Pacific perimeter is included in the check of visible lines against calculated control edges. A line may end inland where the model has no further opposing positions, for example east of Homs in December 2024.

## Ground estimates in the 69-campaign update

The [ground audit](scripts/audit-fronts.ts) flagged at least one area in 55 of 69 campaigns. It samples a 0.2° grid at intervals of up to one week, with at least 37 samples in time per campaign. It uses the renderer’s dated country order, clipped fallback outlines and colour masks to check visible changes within each campaign. It flags locations where a grid point lies over 70 km from any supporting position and closer to one held by the opposing side. This is a warning about interpolation. A position across a river or a ridge can be closer even when another force holds the ground. Areas with no warnings can also have errors. This test covers military shading and leaves the present-day country boundaries unchanged.

Run `pnpm data:audit-fronts` to repeat the check. The table shows one example for each flagged campaign. It uses the group of warnings with the largest combined area across sampled dates and the most distant sample within that group. Dates are the first and last warnings for the group, which may be intermittent. Distance measures the gap to a supporting position. To move a front we need independent evidence for where it ran.

| Campaign                                              | Example latitude, longitude | Distance | First warning | Last warning |
| ----------------------------------------------------- | --------------------------- | -------: | ------------- | ------------ |
| Genoa and the Marengo campaign                        | 46.2, 8.5                   |    86 km | 1800-05-22    | 1800-05-29   |
| Ulm and Austerlitz campaign                           | 48.4, 18.3                  |    96 km | 1805-11-16    | 1805-12-05   |
| Jena, Auerstedt and the pursuit to the Oder           | 53.3, 16.1                  |   106 km | 1806-11-02    | 1806-11-15   |
| Peninsular War                                        | 43.3, -4.9                  |   125 km | 1807-11-22    | 1814-02-16   |
| War of 1812 on the Great Lakes                        | 41.2, -84.3                 |    71 km | 1812-07-12    | 1814-12-20   |
| French invasion of Russia                             | 50.6, 22.9                  |   173 km | 1812-06-26    | 1812-12-11   |
| German campaign from the Elbe to Leipzig and Hanau    | 49.9, 12.8                  |   156 km | 1813-05-04    | 1813-10-14   |
| Mexican–American War: the American advance            | 32.5, -111.9                |   473 km | 1846-12-18    | 1848-02-10   |
| American Civil War: Confederate-held territory        | 35.1, -99.0                 |   324 km | 1861-04-15    | 1865-05-29   |
| Franco-Prussian War: the German advance               | 50.5, 1.8                   |    73 km | 1870-12-21    | 1871-02-25   |
| Atacama and the coastal advance to Lima               | -23.5, -67.5                |   154 km | 1879-02-17    | 1881-01-13   |
| Russo-Japanese War front                              | 42.3, 127.6                 |   222 km | 1904-07-17    | 1905-07-15   |
| First Balkan War: the League’s advance                | 39.1, 27.7                  |   101 km | 1912-11-30    | 1913-05-26   |
| Serbian and Macedonian fronts                         | 42.5, 20.0                  |    70 km | 1915-12-14    | 1916-01-18   |
| Eastern Front (1914–1918)                             | 46.1, 28.3                  |   267 km | 1914-08-04    | 1917-09-09   |
| Caucasus front                                        | 38.8, 40.1                  |   116 km | 1916-07-28    | 1918-01-14   |
| Mesopotamian and Palestine fronts                     | 28.6, 34.5                  |   117 km | 1914-12-21    | 1917-06-26   |
| Italian Front                                         | 47.3, 12.6                  |    93 km | 1915-06-02    | 1917-10-29   |
| Romanian front                                        | 45.0, 28.6                  |    87 km | 1916-12-25    | 1917-01-01   |
| Polish–Soviet War front                               | 52.2, 28.4                  |   121 km | 1919-08-28    | 1920-07-03   |
| Russian Civil War, the Volga to Omsk                  | 56.5, 55.8                  |   174 km | 1919-03-07    | 1919-06-22   |
| Italian invasion of Ethiopia                          | 15.6, 38.0                  |   164 km | 1935-10-06    | 1936-02-27   |
| Spanish Civil War front                               | 39.0, -5.3                  |    95 km | 1936-08-11    | 1938-07-21   |
| Sino-Japanese front                                   | 38.9, 111.1                 |   171 km | 1937-11-13    | 1945-08-29   |
| German invasion of Poland                             | 52.1, 17.4                  |   117 km | 1939-09-03    | 1939-09-09   |
| Soviet invasion of Poland                             | 51.9, 27.2                  |   122 km | 1939-09-17    | 1939-09-19   |
| Winter War front                                      | 67.8, 28.4                  |   124 km | 1939-12-12    | 1940-03-11   |
| Invasion, occupation and liberation of Norway         | 69.5, 24.4                  |    73 km | 1944-12-02    | 1945-04-27   |
| Battle of France                                      | 48.2, 0.3                   |   122 km | 1940-06-16    | 1940-06-20   |
| East African campaign                                 | 9.1, 36.8                   |   175 km | 1941-04-04    | 1941-07-02   |
| Demarcation line (occupied zone / Vichy free zone)    | 43.8, 6.1                   |    81 km | 1942-11-15    | 1942-11-22   |
| Western Desert front                                  | 26.0, 20.2                  |   371 km | 1941-03-07    | 1942-11-18   |
| Greece: invasion and occupation                       | 38.7, 20.8                  |    94 km | 1944-09-17    | 1944-10-01   |
| Eastern Front                                         | 47.1, 34.0                  |   113 km | 1943-11-03    | 1944-03-21   |
| Finnish front                                         | 63.7, 30.1                  |   121 km | 1941-06-28    | 1944-07-14   |
| Pacific War: the Japanese perimeter                   | -5.1, 139.5                 |   323 km | 1942-05-26    | 1944-04-15   |
| Tunisian front                                        | 32.4, 10.4                  |   110 km | 1942-11-19    | 1943-02-03   |
| Italian front                                         | 39.6, 16.6                  |   175 km | 1943-08-30    | 1943-09-06   |
| Western Front                                         | 47.2, 2.3                   |   125 km | 1944-08-10    | 1944-08-17   |
| Soviet invasion of Manchuria                          | 42.9, 114.5                 |   224 km | 1945-08-11    | 1945-09-01   |
| Chinese Civil War: Communist-held territory           | 39.5, 122.6                 |   169 km | 1946-06-29    | 1948-10-31   |
| Korean War front                                      | 40.5, 128.6                 |   111 km | 1950-10-31    | 1950-12-12   |
| Sinai and Gaza, Operation Kadesh                      | 29.2, 32.7                  |   100 km | 1956-10-29    | 1956-11-05   |
| Sinai, Gaza, West Bank and Golan Heights              | 30.8, 35.9                  |   104 km | 1967-06-05    | 1967-06-09   |
| Vietnam War: the North’s advance (1972–75)            | 15.7, 107.5                 |   121 km | 1972-04-30    | 1975-03-23   |
| Iran–Iraq War front                                   | 32.5, 47.2                  |    70 km | 1982-03-30    | 1982-04-06   |
| Invasion and liberation of Kuwait                     | 30.0, 44.7                  |    74 km | 1991-02-25    | 1991-02-25   |
| Fall of the Taliban government                        | 32.4, 64.6                  |   125 km | 2001-11-16    | 2001-12-06   |
| Invasion of Iraq                                      | 30.5, 45.0                  |   112 km | 2003-03-25    | 2003-04-03   |
| Libyan uprising and civil war                         | 31.1, 11.7                  |   103 km | 2011-02-23    | 2011-08-12   |
| Northern Mali rebellion and Operation Serval          | 16.1, -3.9                  |   120 km | 2012-03-30    | 2013-01-20   |
| War against the Islamic State in Iraq                 | 34.7, 42.8                  |    83 km | 2014-07-06    | 2015-10-23   |
| Afghanistan, the 2021 Taliban offensive               | 35.4, 66.8                  |   105 km | 2021-06-27    | 2021-08-07   |
| Russian invasion of Ukraine, 2022                     | 51.3, 29.0                  |    74 km | 2022-03-06    | 2022-03-26   |
| Syrian opposition offensives and the fall of Damascus | 35.4, 37.6                  |    72 km | 2024-12-02    | 2024-12-04   |

## What was checked in the earlier 43-campaign snapshot

- **43 reconstructed fronts.** The first is the 1812 invasion of Russia. The last ends at Bazarak on 6 September 2021. There are gaps between campaigns and many wars have no mapped front. Open **Layers → Explore 43 mapped campaigns** for the dates and locations. The [separate ceasefire lines](packages/shared/src/data/frontlines.ts) include five present-day boundaries. The dataset has no live movement of present-day war fronts.
- **11,166 checks of control, all passed.** For each recorded change at a named place, the tests compare its expected holder with the control polygons at the preceding noon, midnight and following noon UTC, within the theatre dates. The 3,568 named positions include 2,589 with at least one recorded switch during their theatre dates, for a total of 3,733 changes. They test the geometry. The final colour also depends on the historical country mask and coastline.
- **5,122 battle records.** This includes 5,102 Wikidata records and 20 curated engagements. The [battle build](scripts/build-battles.ts) documents 291 full or partial date overrides. Three [duplicate names](packages/shared/src/data/battle-context.ts) resolve to their other records, leaving 5,119 distinct entries. Tests check both sides of every displayed interval for the 5,093 source records that have at least one day of evidence. The calendar retains the other 29 at their available precision.
- **307 records matched a change of control.** The [matching rules](scripts/audit-battle-fronts.ts) require overlapping dates, compatible conflicts where known and a matching name within 15 km, or an explicit alias within 50 km. A landing or bridgehead can start a battle. The rules exclude these cases where taking the site did not end the action.
- **143 markers have local dates.** The [marker dates](packages/shared/src/data/fronts/battle-windows.json) include separately documented actions as well as estimates for regional campaigns. The estimates use the first approach within 30 km at noon UTC and include the day the town changed hands, even if a pocket disappeared that day. Moscow uses the closest approach within 40 km. Event cards keep the full battle dates. The [Dijon](<https://en.wikipedia.org/wiki/Battle_of_Dijon_(1870)>) and [Mulhouse](https://en.wikipedia.org/wiki/Battle_of_Mulhouse) markers disappear during the breaks between engagements.

## Follow-up on battle records

**The [212 previously flagged markers](BATTLE_MARKER_REVIEW.md).** At noon on their eligible days, 14 now meet the 30 km contact check, four more have a documented handover, two are duplicate source records and 192 belong to other sites. The latter include genuine raids, air and sea actions, and ground battles where the evidence for the nearby front is still sparse. For 15 of the 212 the measured distance fell below 70 km. These counts refer to different tests. The original 284 also included 71 resolved earlier and one outside the theatre dates.

When Frontlines is on, the globe compares battles in a mapped campaign with the current hour’s line. The 30 km allowance recognises that a marker can be at the centre of a city while fighting takes place on its outskirts. A documented change of control can erase the last perimeter on the day the place falls. **Layers → Other battle sites** restores separately dated events at their original locations. Turning off Frontlines removes the distance check. The list keeps every dated action. With Frontlines on, a battle outside the mapped campaigns is available under Other battle sites.

The [position corrections](packages/shared/src/data/battle-positions.ts) cover points including Ponyri, the Pusan perimeter, Darzab, Jinan and Changchun. The [review notes](packages/shared/src/data/battle-context.ts) explain why many markers are away from the line. Field battles on sparsely documented fronts still need better evidence about nearby positions. A marker retains its historical location even when the nearest line is far away.

**The original 194 incomplete dates.** The [early](scripts/battle-dates-early.ts), [middle](scripts/battle-dates-middle.ts) and [late](scripts/battle-dates-late.ts) records document 150 day-level dates or ranges, 16 with individual actions on 33 known days, and 28 without an established day. Of the 150, the [Baltic campaign](https://www.pen-and-sword.co.uk/Battle-of-the-Baltic-Hardback/p/1402) runs from 1 September 1939 to 9 May 1945, but no particular engagement is confirmed at its offshore point. This leaves 29 records without a playable day at the marked location. See the new evidence reviews for [1804–1825](scripts/lib/research-early.md), [1832–1861](scripts/lib/research-middle.md) and [later cases](scripts/lib/research-late.md). Some dates are conventional or disputed. For instance, Nder uses 7 March 1820, with alternatives noted. The [Egyptian expedition records](https://jsh.journals.ekb.eg/article_29482_1541d23be38db854331d1110d21b21b3.pdf#page=31) support 13 January 1813 for Jeddah. [Te Ara](https://teara.govt.nz/en/zoomify/38073/battle-at-moremonui) gives only an approximate year for Moremonui. The app shows confirmed action days separately from the full event dates. To find events dated only by month or year, turn off Frontlines and Territories and choose a sufficiently broad period in the calendar.

## Afghanistan, China and Korea

- [Soviet–Afghan War](scripts/fronts/afghanistan-1979.ts) covers eastern garrisons, mountain bases and selected roads. [Galeotti’s chronology](https://api.pageplace.de/preview/DT0400.9781472850744_A45632637/preview-9781472850744_A45632637.pdf#page=8) separates nine Panjshir offensives, with no action inferred for the intervening truce.
- The [2001 campaign](scripts/fronts/afghanistan-2001.ts), [Shah-i-Kot](scripts/fronts/afghanistan-2002.ts), [Helmand and Kunduz](scripts/fronts/afghanistan-insurgency.ts) and [2021 offensive](scripts/fronts/afghanistan-2021.ts) are separate. The district and provincial capital dates come from the [Afghanistan Analysts Network](https://www.afghanistan-analysts.org/en/wp-content/uploads/sites/2/2021/12/Afghanistan-District-Control-Detailed-Helms-for-AAN-2021.pdf) and the [Lead Inspector General](https://www.oversight.gov/sites/default/files/documents/reports/2021-11/LEAD-INSPECTOR-GENERAL-OPERATION-FREEDOM%E2%80%99S-SENTINEL-JULY-1-2021-SEPTEMBER-30-2021.pdf#page=21). The date a town fell can differ from when its surrounding villages changed hands. Local fronts end where the reconstruction runs out of evidence.
- The [Chinese Civil War](scripts/fronts/chinese-civil-war.ts) covers the 1946–1950 mainland phase and Hainan. It tracks temporary occupations in Luoyang, Kaifeng and Baoji, separate crossings at Wuhan, and the island garrisons. The [Qingshuping ambush](https://m.voc.com.cn/xhn/news/201908/14437883.html) is dated 15–17 August 1949. Nine markers previously listed only under the cross-strait dispute now follow this campaign.
- The [Korean War](scripts/fronts/korean-war.ts) includes the [Ongjin evacuation](https://history.army.mil/Portals/143/Images/Publications/Publication%20By%20Title%20Images/S%20PDF/CMH_Pub_20-2.pdf?ver=PGb_O0IB_iw%3D#page=51), Pusan perimeter, Inchon landing, Chosin withdrawal and the reversals in Seoul. In the war view the red front takes the place of the prewar 38th parallel. The political border view retains it. The country outlines switch to the [armistice boundary](https://www.archives.gov/milestone-documents/armistice-agreement-restoration-south-korean-state) on 27 July 1953, at day precision.

## Eastern Front, 1941–45

The theatre now contains 557 named positions, up from 466. The map distinguishes Brest from its fortress, the two banks of Warsaw, the Soviet foothold at Stalingrad, Pest from Buda, and the eastern districts of Berlin from its centre. The [theatre source](scripts/fronts/ww2-eastern-front.ts) includes the dated occupations and references, including the [liberation gazetteer](https://militera.lib.ru/enc/liberation/index.html), the [US Holocaust Memorial Museum on Kyiv](https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1939-1941/occupation-of-kiev) and the [German Federal Archives map of Berlin](https://www.bundesarchiv.de/themen-entdecken/online-entdecken/dokumente-zur-zeitgeschichte/lagekarte-zur-schlacht-um-berlin/).

For a playback check, select November 1943 with Frontlines, Territories, History and Battles enabled. The [Kyiv offensive](<https://en.wikipedia.org/wiki/Battle_of_Kiev_(1943)>) marker appears on 3 November. On 6 November the city changes from Axis grey to Soviet red. On 7 November the local marker is gone. The card still describes the longer operation.

The spatial review flags 20 of the 124 markers associated by location and date with this theatre. Resistance actions can be distant from the front. The Battle of Kursk now uses [Ponyri station](https://if.bsuedu.ru/upload/iblock/acc/Papkov_Belgorodskiy_16.pdf#page=281) for 5–13 July, with Prokhorovka represented separately. Adding three western Crimea towns improved the shape near [Cape Tarkhankut](https://igsu.su/Krym/CZernomorskij.rajon/CZernomorskoe.html). The territory audit still finds sparse coverage near the lower Dnipro, in western Romania, near Elista and in Bessarabia. The interpolated boundary there warrants more historical control points.

## Pacific and New Guinea

The territory audit now samples both sides of the international date line. Positions in the New Guinea highlands, including [Bena Bena](https://pacificwrecks.com/location/png_bena_bena.html) and [Goroka](https://pacificwrecks.com/airfield/png/goroka/index.html), limit the territory inferred from coastal bases. The map still has sparse evidence inland of Hollandia, Madang and Wewak. The Pacific line represents a perimeter between islands. Isolated garrisons can remain in one side's colour far from that perimeter.

## Results by theatre

**Checks** counts moments around recorded changes. **Sensitivity** is how often the other places predict the opposite holder when a named place is removed in turn. The highest value is in Croatia and Bosnia. The percentage measures dependence on individual positions. It cannot establish historical accuracy.

**Review** counts markers that were never within 70 km of a reconstructed line at noon during their displayed dates, including cases with no line left. The diagnostic checks every overlapping day and uses the nearest eligible theatre. Of 1,856 overlapping records after excluding tagged naval battles, 202 were distant and 15 had no line to measure. This broader audit retains 197 of the original 212 plus 20 other records. These totals retain two duplicate source items. Air attacks, raids, uprisings, separate conflicts and regional markers can all appear here. A zero indicates no flagged markers among those tested. Events outside the meshes cannot be assessed this way.

| Theatre ID                    | First day  | Last day   | Named places | Checks | Sensitivity | Review |
| ----------------------------- | ---------- | ---------- | -----------: | -----: | ----------: | -----: |
| french-invasion-of-russia     | 1812-06-24 | 1812-12-14 |           45 |    119 |       12.0% |      0 |
| mexican-american-war          | 1846-04-25 | 1848-02-02 |           46 |    120 |       12.6% |      9 |
| american-civil-war            | 1861-04-12 | 1865-06-02 |          133 |    534 |       11.8% |    100 |
| franco-prussian-war           | 1870-07-19 | 1871-03-01 |           71 |    174 |       17.0% |      0 |
| russo-japanese-war            | 1904-02-08 | 1905-09-05 |           45 |     90 |        3.5% |      2 |
| first-balkan-war              | 1912-10-08 | 1913-05-30 |           71 |    123 |       12.0% |      0 |
| ww1-western-front             | 1914-08-04 | 1918-11-11 |          101 |    429 |       16.9% |      0 |
| ww1-eastern-front             | 1914-08-01 | 1918-11-11 |          109 |    345 |        5.4% |      9 |
| ww1-romanian-front            | 1916-08-27 | 1918-11-11 |           53 |     90 |        6.5% |      1 |
| ww1-balkan-front              | 1914-07-28 | 1918-11-11 |           65 |    282 |       10.1% |      0 |
| ww1-caucasus-front            | 1914-11-01 | 1918-10-30 |           29 |     81 |        9.5% |      2 |
| ww1-middle-east               | 1914-11-06 | 1918-10-30 |           59 |    140 |        7.6% |      4 |
| ww1-italian-front             | 1915-05-23 | 1918-11-04 |           36 |    108 |       15.8% |      0 |
| polish-soviet-war             | 1919-02-14 | 1920-10-18 |           63 |    273 |        4.4% |      3 |
| second-italo-ethiopian-war    | 1935-10-03 | 1936-06-01 |           38 |     78 |       11.7% |      0 |
| spanish-civil-war             | 1936-07-18 | 1939-04-01 |           88 |    282 |       12.5% |      1 |
| second-sino-japanese-war      | 1937-07-07 | 1945-09-02 |          125 |    285 |       11.0% |      2 |
| ww2-invasion-of-poland        | 1939-09-01 | 1939-10-06 |           60 |    102 |       10.4% |      0 |
| ww2-soviet-invasion-of-poland | 1939-09-17 | 1939-10-06 |           42 |     71 |       13.3% |      0 |
| winter-war                    | 1939-11-30 | 1940-03-13 |           43 |     39 |       19.0% |      0 |
| ww2-norway                    | 1940-04-09 | 1945-05-08 |           53 |    184 |        0.2% |      2 |
| ww2-battle-of-france          | 1940-05-10 | 1940-06-24 |           94 |    222 |        5.3% |      1 |
| ww2-east-africa               | 1940-06-10 | 1941-11-27 |           65 |    177 |        7.5% |      0 |
| ww2-occupied-france           | 1940-06-25 | 1944-06-05 |           85 |     81 |        0.1% |      7 |
| ww2-western-desert            | 1940-09-13 | 1943-01-23 |           42 |    269 |        4.6% |      1 |
| ww2-greece                    | 1941-04-06 | 1945-05-08 |           41 |    237 |        2.2% |     11 |
| ww2-eastern-front             | 1941-06-22 | 1945-05-09 |          557 |   2510 |        2.1% |     20 |
| ww2-pacific                   | 1941-12-07 | 1945-09-02 |          219 |    696 |        9.7% |     13 |
| ww2-finnish-front             | 1941-06-25 | 1944-09-19 |           60 |     90 |        5.2% |      1 |
| ww2-tunisian-campaign         | 1942-11-17 | 1943-05-13 |           38 |    117 |       12.7% |      2 |
| ww2-italian-front             | 1943-07-10 | 1945-05-02 |           91 |    268 |        2.6% |      4 |
| ww2-western-front             | 1944-06-06 | 1945-05-08 |          268 |    809 |        6.5% |      9 |
| ww2-soviet-japanese-war       | 1945-08-09 | 1945-09-02 |           78 |    125 |        8.6% |      0 |
| chinese-civil-war             | 1946-06-26 | 1950-05-01 |          122 |    369 |        6.5% |      1 |
| korean-war                    | 1950-06-25 | 1953-07-26 |           61 |    398 |        6.6% |      3 |
| vietnam-war-1972-1975         | 1972-03-30 | 1975-05-01 |           33 |     93 |       17.0% |      3 |
| soviet-afghan-war             | 1979-12-24 | 1989-02-15 |           30 |     24 |        6.9% |      0 |
| iran-iraq-war                 | 1980-09-22 | 1988-08-20 |           51 |     90 |       17.7% |      1 |
| yugoslav-wars                 | 1991-08-01 | 1995-11-21 |           81 |    162 |       43.2% |      1 |
| afghanistan-2001              | 2001-10-07 | 2001-12-31 |           37 |     93 |       10.1% |      3 |
| afghanistan-anaconda          | 2002-03-02 | 2002-03-18 |            1 |      3 |        8.1% |      0 |
| afghanistan-insurgency        | 2006-05-01 | 2021-04-30 |           15 |     57 |        2.7% |      1 |
| afghanistan-2021              | 2021-05-01 | 2021-09-06 |          124 |    327 |       22.7% |      0 |

## Reproduce the checks

- `pnpm data:audit-fronts` samples territory and repeats the calculation with each named place removed. Supply a theatre ID to inspect one campaign.
- `pnpm data:audit-battles --spatial` validates marker dates and prints the review list with event IDs and distances. Add `--details` to list every measured record, proximity, review category and duplicate target. Omit `--spatial` for date checks only.
- `pnpm exec vitest run packages/shared/src/__tests__/fronts-data.test.ts packages/shared/src/__tests__/battle-timing.test.ts apps/web/src/globe/territory.test.ts` checks control polygons, timing and colour masks.
- After editing theatre sources, run `pnpm data:fronts --offline` if all coordinates are cached. After changing date overrides, run `pnpm data:battles --offline` to apply them to the existing snapshot. After either change, run `pnpm data:audit-battles --write` and review the changed local dates.
