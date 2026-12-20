# Frontline coverage and battle sites

The map has 69 reconstructed theatres and 6705 control positions, including neutral and unnamed positions. 2361 of 5122 battle records intersect at least one reconstruction by location and date. A spatial match does not establish contact. Unmatched records include sea battles, missing wars, outlying sites and actions without an exact day.

The counts describe this catalogue. There is no complete inventory of every war since 1800 here. The front between control points is estimated. Country borders, ceasefire lines and military control are distinct layers. See [campaign sources](scripts/fronts) for dates and limitations.

The [ground audit](scripts/audit-fronts.ts) samples areas of control using the same geometry. Run `pnpm data:audit-fronts` to locate estimates over 70 km from the nearest supporting position where a position of the other side is closer. See [areas flagged in the 69-campaign review](FRONTLINE_AUDIT.md#ground-estimates-in-the-69-campaign-update) for examples. The battle marker test below measures distance to the drawn line, so passing it does not verify the line itself.

| Theatre                                                   | From       | Through    | Positions | Overlapping records |
| --------------------------------------------------------- | ---------- | ---------- | --------: | ------------------: |
| Genoa and the Marengo campaign                            | 1800-04-05 | 1800-06-15 |        60 |                   5 |
| Ulm and Austerlitz campaign                               | 1805-09-27 | 1805-12-06 |        34 |                  19 |
| Jena, Auerstedt and the pursuit to the Oder               | 1806-10-08 | 1806-11-16 |        38 |                   8 |
| Peninsular War                                            | 1807-11-19 | 1814-05-28 |       106 |                 118 |
| War of 1812 on the Great Lakes                            | 1812-06-18 | 1814-12-24 |        40 |                  28 |
| French invasion of Russia                                 | 1812-06-24 | 1812-12-14 |        45 |                  22 |
| German campaign from the Elbe to Leipzig and Hanau        | 1813-04-01 | 1813-11-11 |        43 |                  17 |
| Waterloo campaign in Belgium                              | 1815-06-14 | 1815-06-19 |        28 |                   4 |
| First Carlist War in the Basque provinces and Navarre     | 1834-03-16 | 1837-09-14 |        57 |                  21 |
| Mexican–American War: the American advance                | 1846-04-25 | 1848-02-14 |        72 |                  35 |
| Crimean War in western Crimea                             | 1854-09-14 | 1855-09-09 |        24 |                   8 |
| American Civil War: Confederate-held territory            | 1861-04-12 | 1865-06-02 |       240 |                 538 |
| Franco-Prussian War: the German advance                   | 1870-07-19 | 1871-03-01 |        71 |                  59 |
| Anglo-Zulu War through the battle of Ulundi               | 1879-01-11 | 1879-07-04 |        31 |                   9 |
| Atacama and the coastal advance to Lima                   | 1879-02-14 | 1881-01-17 |        48 |                  12 |
| Russo-Japanese War front                                  | 1904-02-08 | 1905-09-05 |        48 |                  17 |
| First Balkan War: the League’s advance                    | 1912-10-08 | 1913-05-30 |        71 |                  25 |
| Serbian and Macedonian fronts                             | 1914-07-28 | 1918-11-11 |        65 |                  22 |
| Eastern Front (1914–1918)                                 | 1914-08-01 | 1918-11-11 |       110 |                  52 |
| Western Front                                             | 1914-08-04 | 1918-11-11 |       108 |                 165 |
| Caucasus front                                            | 1914-11-01 | 1918-10-30 |        32 |                  20 |
| Mesopotamian and Palestine fronts                         | 1914-11-06 | 1918-10-30 |        62 |                  51 |
| Italian Front                                             | 1915-05-23 | 1918-11-04 |        36 |                  26 |
| Romanian front                                            | 1916-08-27 | 1918-11-11 |        53 |                  11 |
| Eastern Galicia and the siege of Lwów                     | 1918-11-01 | 1919-07-17 |        30 |                   1 |
| Polish–Soviet War front                                   | 1919-02-14 | 1920-10-18 |        63 |                  19 |
| Russian Civil War, the Volga to Omsk                      | 1919-03-04 | 1919-11-14 |        29 |                   0 |
| Italian invasion of Ethiopia                              | 1935-10-03 | 1936-06-01 |        38 |                   1 |
| Spanish Civil War front                                   | 1936-07-18 | 1939-04-01 |        89 |                  58 |
| Sino-Japanese front                                       | 1937-07-07 | 1945-09-02 |       156 |                  16 |
| German invasion of Poland                                 | 1939-09-01 | 1939-10-06 |        78 |                  67 |
| Soviet invasion of Poland                                 | 1939-09-17 | 1939-10-06 |        82 |                  22 |
| Winter War front                                          | 1939-11-30 | 1940-03-13 |        43 |                  14 |
| Invasion, occupation and liberation of Norway             | 1940-04-09 | 1945-05-08 |        98 |                  10 |
| Battle of France                                          | 1940-05-10 | 1940-06-24 |       101 |                  22 |
| East African campaign                                     | 1940-06-10 | 1941-11-27 |        65 |                   8 |
| Demarcation line (occupied zone / Vichy free zone)        | 1940-06-25 | 1944-06-05 |       393 |                  10 |
| Western Desert front                                      | 1940-09-13 | 1943-01-23 |        61 |                  21 |
| Greece: invasion and occupation                           | 1941-04-06 | 1945-05-08 |        43 |                  21 |
| Eastern Front                                             | 1941-06-22 | 1945-05-09 |      1645 |                 140 |
| Finnish front                                             | 1941-06-25 | 1944-09-19 |       174 |                  26 |
| Pacific War: the Japanese perimeter                       | 1941-12-07 | 1945-09-02 |       240 |                 164 |
| Tunisian front                                            | 1942-11-17 | 1943-05-13 |        38 |                  12 |
| Italian front                                             | 1943-07-10 | 1945-05-02 |       104 |                  31 |
| Western Front                                             | 1944-06-06 | 1945-05-08 |       372 |                  94 |
| Soviet invasion of Manchuria                              | 1945-08-09 | 1945-09-02 |        78 |                   1 |
| Chinese Civil War: Communist-held territory               | 1946-06-26 | 1950-05-01 |       146 |                  10 |
| Southern Palestine and the Negev                          | 1948-05-15 | 1949-01-07 |        26 |                  13 |
| Korean War front                                          | 1950-06-25 | 1953-07-26 |        67 |                  75 |
| Sinai and Gaza, Operation Kadesh                          | 1956-10-29 | 1956-11-06 |        26 |                   0 |
| Sinai, Gaza, West Bank and Golan Heights                  | 1967-06-05 | 1967-06-10 |        52 |                   5 |
| Vietnam War: the North’s advance (1972–75)                | 1972-03-30 | 1975-05-01 |        35 |                  18 |
| Suez Canal crossings and Sinai                            | 1973-10-06 | 1973-10-25 |        25 |                   8 |
| Golan Heights and the Damascus road                       | 1973-10-06 | 1973-10-24 |        24 |                   4 |
| Cambodia, the fall of Phnom Penh                          | 1975-04-11 | 1975-04-17 |        20 |                   2 |
| Soviet–Afghan War, eastern garrisons and resistance areas | 1979-12-24 | 1989-02-15 |        30 |                   5 |
| Iran–Iraq War front                                       | 1980-09-22 | 1988-08-20 |        51 |                   9 |
| Invasion and liberation of Kuwait                         | 1990-08-02 | 1991-02-28 |        47 |                  11 |
| Wars in Croatia and Bosnia: Serb-held territory           | 1991-08-01 | 1995-11-21 |        81 |                  39 |
| Fall of the Taliban government                            | 2001-10-07 | 2001-12-31 |        66 |                   7 |
| Shah-i-Kot Valley, Operation Anaconda                     | 2002-03-02 | 2002-03-18 |        21 |                   2 |
| Invasion of Iraq                                          | 2003-03-20 | 2003-04-14 |        42 |                   9 |
| Afghanistan, Helmand and the battles for Kunduz           | 2006-05-01 | 2021-04-30 |        25 |                   7 |
| Libyan uprising and civil war                             | 2011-02-20 | 2011-10-20 |        36 |                  22 |
| Northern Mali rebellion and Operation Serval              | 2012-01-18 | 2013-06-18 |        29 |                  33 |
| War against the Islamic State in Iraq                     | 2014-01-03 | 2017-11-17 |        39 |                  29 |
| Afghanistan, the 2021 Taliban offensive                   | 2021-05-01 | 2021-09-06 |       153 |                   4 |
| Russian invasion of Ukraine, 2022                         | 2022-02-24 | 2022-12-31 |        82 |                  57 |
| Syrian opposition offensives and the fall of Damascus     | 2024-11-27 | 2024-12-08 |        40 |                   3 |

## Recheck of the 192 markers

The [previous review](BATTLE_MARKER_REVIEW.md) identifies these 192 records. At noon UTC on the dates of local action, 61 match a mapped front or documented handover, 41 are separate air, naval or other actions, 86 are other battle sites, and 4 fall outside the reconstruction. Contact requires a distance of at most 30 km from a line for the relevant campaign or a documented change of control on that day. A handover may remove the line on the day of capture. Other sites include raids and resistance as well as gaps in the reconstruction. A site outside coverage cannot be checked against a mapped front. The last column shows the first eligible noon in a covered theatre. The map uses the displayed hour. With Frontlines enabled, turn on **Layers → Other battle sites** to see separate actions, other sites and battles outside coverage in amber.

| ID                | Battle                                            | Context    | Intersecting theatres                  | Result            | First eligible day |
| ----------------- | ------------------------------------------------- | ---------- | -------------------------------------- | ----------------- | ------------------ |
| wd-Q4992419       | First Battle of Tabasco                           | water      | mexican-american-war                   | Separate action   | —                  |
| wd-Q4871871       | Battle of Natividad                               | california | mexican-american-war                   | Front or handover | 1846-11-16         |
| wd-Q4872288       | Battle of San Pasqual                             | california | mexican-american-war                   | Front or handover | 1846-12-06         |
| wd-Q4872300       | Battle of Santa Clara                             | california | mexican-american-war                   | Front or handover | 1847-01-02         |
| wd-Q2888818       | Battle of Huamantla                               | field      | mexican-american-war                   | Front or handover | 1847-10-09         |
| wd-Q4871517       | Battle of La Paz                                  | coastal    | mexican-american-war                   | Front or handover | 1847-11-16         |
| wd-Q7510177       | Siege of La Paz                                   | coastal    | mexican-american-war                   | Front or handover | 1847-11-27         |
| wd-Q7510372       | Siege of San José del Cabo                        | coastal    | mexican-american-war                   | Front or handover | 1848-01-22         |
| wd-Q2658952       | Battle of Cole Camp                               | field      | american-civil-war                     | Front or handover | 1861-06-19         |
| wd-Q2185405       | Battle of Hatteras Inlet Batteries                | coastal    | american-civil-war                     | Other site        | —                  |
| wd-Q2293850       | Action at Blue Mills Landing                      | field      | american-civil-war                     | Front or handover | 1861-09-17         |
| wd-Q2128905       | Action at Springfield                             | field      | american-civil-war                     | Front or handover | 1861-10-25         |
| wd-Q1387925       | Battle of Round Mountain                          | field      | american-civil-war                     | Front or handover | 1861-11-19         |
| wd-Q1870843       | Battle of Chusto-Talasah                          | field      | american-civil-war                     | Front or handover | 1861-12-09         |
| wd-Q4522192       | Battle of Chustenahlah                            | field      | american-civil-war                     | Front or handover | 1861-12-26         |
| wd-Q3636541       | Battle of Mount Zion Church                       | field      | american-civil-war                     | Front or handover | 1861-12-28         |
| wd-Q2426213       | Battle of Roan's Tan Yard                         | field      | american-civil-war                     | Front or handover | 1862-01-08         |
| wd-Q104726548     | Battle of St. Charles                             | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q2067472       | Battle of Tampa                                   | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q2887870       | Battle of Apache Pass                             | separate   | american-civil-war                     | Separate action   | —                  |
| wd-Q2805702       | Battle of Moore's Mill                            | field      | american-civil-war                     | Front or handover | 1862-07-28         |
| wd-Q2608779       | Battle of Corpus Christi                          | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q2889158       | Battle of Lone Jack                               | field      | american-civil-war                     | Front or handover | 1862-08-15         |
| wd-Q2253305       | Battle of Richmond                                | field      | american-civil-war                     | Front or handover | 1862-08-29         |
| wd-Q4870563       | Battle of Britton's Lane                          | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q104860884     | Battle of Riggins Hill                            | field      | american-civil-war                     | Front or handover | 1862-09-07         |
| wd-Q4870714       | Battle of Charleston                              | field      | american-civil-war                     | Front or handover | 1862-09-13         |
| wd-Q2373632       | First Battle of Sabine Pass                       | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q233360        | Second Battle of Corinth                          | field      | american-civil-war                     | Front or handover | 1862-10-03         |
| wd-Q1497877       | Battle of Hatchie Bridge                          | field      | american-civil-war                     | Front or handover | 1862-10-05         |
| wd-Q2309645       | Skirmish at Island Mound                          | field      | american-civil-war                     | Front or handover | 1862-10-29         |
| wd-Q1819989       | Battle of Clark's Mill                            | field      | american-civil-war                     | Front or handover | 1862-11-07         |
| wd-Q2183915       | Battle of Jackson, Tennessee                      | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2632927       | Battle of Chickasaw Bayou                         | landing    | american-civil-war                     | Front or handover | 1862-12-26         |
| wd-Q4872069       | Battle of Pogue's Run                             | internal   | american-civil-war                     | Other site        | —                  |
| wd-Q2395990       | Battle of LaFourche Crossing                      | field      | american-civil-war                     | Front or handover | 1863-06-20         |
| wd-Q16951599      | Corbit's Charge                                   | field      | american-civil-war                     | Front or handover | 1863-06-29         |
| wd-Q770565        | Battle of Hanover                                 | field      | american-civil-war                     | Front or handover | 1863-06-30         |
| wd-Q2556972       | Battle of Parker's Cross Roads                    | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2941587       | Second Battle of Springfield                      | raid       | american-civil-war                     | Front or handover | 1863-01-08         |
| wd-Q2198831       | Battle of Hartville                               | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2352722       | Battle of Dover                                   | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2213542       | Battle of Brentwood                               | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2483596       | Battle of Fort Bisland                            | field      | american-civil-war                     | Front or handover | 1863-04-12         |
| wd-Q2365622       | Battle of Irish Bend                              | field      | american-civil-war                     | Front or handover | 1863-04-14         |
| wd-Q4871885       | Battle of Newton's Station                        | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2795589       | Battle of Cape Girardeau                          | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2482906       | Battle of Grand Gulf                              | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q2384888       | Battle of Chalk Bluff                             | field      | american-civil-war                     | Front or handover | 1863-05-01         |
| wd-Q2378795       | Battle of Lebanon                                 | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2392704       | Battle of Corydon                                 | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2421798       | Battle of Kock's Plantation                       | field      | american-civil-war                     | Front or handover | 1863-07-12         |
| wd-Q2245714       | Battle of Buffington Island                       | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q460143        | Lawrence Massacre                                 | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q96405812      | Skirmish near Brooklyn, Kansas                    | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q243640        | Second Battle of Sabine Pass                      | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q2363999       | Battle of Fort Blair                              | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q5452506       | First Battle of Collierville                      | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2098132       | Battle of Fort Brooke                             | water      | american-civil-war                     | Separate action   | —                  |
| wd-Q55316451      | Battle of Cherokee Station                        | field      | american-civil-war                     | Front or handover | 1863-10-21         |
| wd-Q2748737       | Second Battle of Collierville                     | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q18148197      | Battle of Mustang Island                          | coastal    | american-civil-war                     | Other site        | —                  |
| wd-Q16165408      | Battle of Fort Esperanza                          | coastal    | american-civil-war                     | Other site        | —                  |
| wd-Q3327478       | Battle of Athens                                  | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q104841826     | Battle of Yazoo City                              | field      | american-civil-war                     | Front or handover | 1864-03-05         |
| wd-Q4871536       | Battle of Laredo                                  | field      | american-civil-war                     | Front or handover | 1864-03-19         |
| wd-Q2195153       | Battle of Paducah                                 | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q1821843       | Battle of Fort Pillow                             | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2484748       | Battle of Salyersville                            | field      | american-civil-war                     | Front or handover | 1864-04-13         |
| wd-Q4871692       | Battle of Massard Prairie                         | raid       | american-civil-war                     | Front or handover | 1864-07-27         |
| wd-Q4871055       | Battle of Fort Smith                              | field      | american-civil-war                     | Front or handover | 1864-07-31         |
| wd-Q3477162       | Second Battle of Dalton                           | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q20312133      | Action at Ashley's Station                        | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2943315       | Battle of Old River Lake                          | field      | american-civil-war                     | Front or handover | 1864-06-05         |
| wd-Q4870819       | Battle of Cynthiana                               | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q4872435       | Battle of Staunton River Bridge                   | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q106797802     | Second Battle of Cabin Creek                      | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q14678986      | Battle of Sulphur Creek Trestle                   | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q3297425       | Centralia Massacre                                | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q2887827       | Battle of Allatoona                               | field      | american-civil-war                     | Front or handover | 1864-10-05         |
| wd-Q2889268       | Battle of Marmiton River                          | price      | american-civil-war                     | Front or handover | 1864-10-25         |
| wd-Q3854317       | Battle of Marais des Cygnes                       | price      | american-civil-war                     | Front or handover | 1864-10-25         |
| wd-Q4871740       | Battle of Mine Creek                              | price      | american-civil-war                     | Front or handover | 1864-10-25         |
| wd-Q104870112     | Battle of Winfield, West Virginia                 | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q3775715       | Battle of Decatur                                 | field      | american-civil-war                     | Front or handover | 1864-10-26         |
| wd-Q134113607     | Battle of Ladiga                                  | raid       | american-civil-war                     | Front or handover | 1864-10-28         |
| wd-Q3853836       | Second Battle of Newtonia                         | price      | american-civil-war                     | Front or handover | 1864-10-28         |
| wd-Q4871346       | Battle of Johnsonville                            | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q4871357       | Battle of Kabletown                               | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q3401897       | First Battle of Adobe Walls                       | separate   | american-civil-war                     | Separate action   | —                  |
| wd-Q4870312       | Battle of Anthony's Hill                          | field      | american-civil-war                     | Front or handover | 1864-12-25         |
| wd-Q4870877       | Battle of Dingle's Mill                           | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q4870538       | Battle of Boykin's Mill                           | raid       | american-civil-war                     | Other site        | —                  |
| wd-Q4871826       | Battle of Munford                                 | field      | american-civil-war                     | Front or handover | 1865-04-23         |
| wd-Q702150        | Battle off Ulsan                                  | water      | russo-japanese-war                     | Separate action   | —                  |
| wd-Q4871480       | Battle of Korsakov                                | water      | russo-japanese-war                     | Separate action   | —                  |
| wd-Q11688193      | Battle of Laski and Anielin                       | field      | ww1-eastern-front                      | Front or handover | 1914-10-22         |
| wd-Q25040984      | Black Sea Raid                                    | water      | ww1-eastern-front                      | Separate action   | —                  |
| wd-Q2633083       | Romanian Army offensive in Transylvania in 1916   | operation  | ww1-eastern-front, ww1-romanian-front  | Other site        | —                  |
| wd-Q644021        | Battle of Kruty                                   | separate   | —                                      | Outside coverage  | —                  |
| wd-Q3183865       | Battle of Kyiv                                    | separate   | —                                      | Outside coverage  | —                  |
| wd-Q27839492      | Battle of Rautu                                   | separate   | ww1-eastern-front                      | Separate action   | —                  |
| wd-Q2537219       | Battle of Bakhmach                                | field      | ww1-eastern-front                      | Front or handover | 1918-03-12         |
| wd-Q15692027      | Battle of Tsaritsyn                               | separate   | ww1-eastern-front                      | Separate action   | —                  |
| wd-Q9380565       | Liberation of Krakow                              | internal   | ww1-eastern-front                      | Other site        | —                  |
| wd-Q12082703      | Defense of Lwów 1918–1919                         | local      | polish-ukrainian-war                   | Front or handover | 1918-11-02         |
| wd-Q104863365     | Defense of Azakh                                  | resistance | ww1-caucasus-front                     | Other site        | —                  |
| wd-Q936223        | Battle of Kara Killisse                           | field      | ww1-caucasus-front                     | Front or handover | 1915-07-31         |
| wd-Q4872358       | Battle of Shaiba                                  | field      | ww1-middle-east                        | Front or handover | 1915-04-12         |
| wd-Q19831524      | Battle of Musa Dagh                               | resistance | ww1-middle-east                        | Other site        | —                  |
| wd-Q4477441       | Urfa Resistance                                   | resistance | ww1-middle-east                        | Other site        | —                  |
| wd-Q2089011       | Siege of Medina                                   | pocket     | ww1-middle-east                        | Other site        | —                  |
| wd-Q4087392       | Battle of Perehonivka                             | separate   | —                                      | Outside coverage  | —                  |
| wd-Q4220167       | Battle of Kyiv (December 1919)                    | separate   | —                                      | Outside coverage  | —                  |
| wd-Q1885246       | Barcelona May Days                                | internal   | spanish-civil-war                      | Other site        | —                  |
| wd-Q188925        | Battles of Khalkhin Gol                           | separate   | second-sino-japanese-war               | Separate action   | —                  |
| wd-Q1061048       | Battle of Midtskogen                              | raid       | ww2-norway                             | Other site        | —                  |
| wd-Q2748375       | Black Friday                                      | air        | ww2-norway                             | Separate action   | —                  |
| wd-Q1891631       | Battle for The Hague                              | landing    | ww2-battle-of-france                   | Other site        | —                  |
| wd-Q4871136       | Battle of Graveney Marsh                          | air        | ww2-occupied-france                    | Separate action   | —                  |
| wd-Q270517        | Dieppe Raid                                       | raid       | ww2-occupied-france                    | Other site        | —                  |
| wd-Q690197        | Scuttling of the French fleet in Toulon           | water      | ww2-occupied-france                    | Separate action   | —                  |
| wd-Q125748052     | Battle of Douch                                   | resistance | ww2-occupied-france                    | Other site        | —                  |
| wd-Q54945425      | Operation Garlic                                  | air        | ww2-occupied-france                    | Separate action   | —                  |
| wd-Q18330893      | Battle of Sept-Îles                               | water      | ww2-occupied-france                    | Separate action   | —                  |
| wd-Q16516605      | Biarritz Bombing                                  | air        | ww2-occupied-france                    | Separate action   | —                  |
| wd-Q2890796       | Battle of Mont Mouchet                            | resistance | ww2-occupied-france, ww2-western-front | Other site        | —                  |
| wd-Q15918532      | Action at Mechili, 24 January 1941                | field      | ww2-western-desert                     | Front or handover | 1941-01-24         |
| wd-Q60524439      | Battle of Porta                                   | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q115816255     | Battle of Sarantaporos                            | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q29530237      | Battle of Trahili                                 | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q115991026     | Battle of Arachov                                 | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q4870912       | Battle of Drashovica                              | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q2344279       | Battle of Leros                                   | island     | ww2-greece                             | Other site        | —                  |
| wd-Q1752889       | Battle of Kos                                     | island     | ww2-greece                             | Other site        | —                  |
| wd-Q20981909      | Raid on Santorini                                 | raid       | ww2-greece                             | Other site        | —                  |
| wd-Q16331867      | Battle at Achladokampos inn                       | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q12880416      | Battle of Chora - Agorelitsa                      | resistance | ww2-greece                             | Other site        | —                  |
| wd-Q31083490      | Siege of Kraljevo                                 | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q3636629       | Battle of Suursaari                               | island     | ww2-eastern-front, ww2-finnish-front   | Other site        | —                  |
| wd-Q2985697       | Kozara Offensive                                  | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q4845406       | Fight at the Saints Cyril and Methodius Cathedral | raid       | ww2-eastern-front                      | Other site        | —                  |
| wd-Q117730161     | Night operation                                   | raid       | ww2-eastern-front                      | Other site        | —                  |
| wd-Q2065606       | Przebraże Defence                                 | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q5950459       | Defense of Huta Stepańska and Wyrka               | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q113409402     | Battle of Radovychi                               | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q24945173      | Skirmish near Sadkówka                            | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q4871829       | Battle of Murowana Oszmianka                      | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q4872095       | Battle of Porytowe Wzgórze                        | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q4871958       | Battle of Osuchy                                  | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q20034893      | Skirmish at Mokre                                 | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q20034940      | Battle of Młodzawy                                | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q9172653       | Battle of Surkonty                                | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q1875790       | Air battle over the Ore Mountains                 | air        | ww2-eastern-front, ww2-western-front   | Separate action   | —                  |
| wd-Q11222871      | Fight at the Golden Deer grove                    | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q16989003      | Battle of Kiauneliškis                            | separate   | ww2-eastern-front                      | Separate action   | —                  |
| wd-Q11222701      | The Long Fight                                    | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q1259926       | Battle of Lijevče Field                           | resistance | ww2-eastern-front                      | Other site        | —                  |
| wd-Q3501165       | Battle of Odžak                                   | pocket     | ww2-eastern-front                      | Other site        | —                  |
| wd-Q1497922       | Battle of Kuryłówka                               | separate   | ww2-eastern-front                      | Separate action   | —                  |
| wd-Q696557        | Bombing of Darwin                                 | air        | ww2-pacific                            | Separate action   | —                  |
| wd-Q2659473       | Attack on Sydney Harbour                          | water      | ww2-pacific                            | Separate action   | —                  |
| wd-Q543075        | Battle of Dutch Harbor                            | air        | ww2-pacific                            | Separate action   | —                  |
| wd-Q696479        | Battle of the Eastern Solomons                    | water      | ww2-pacific                            | Separate action   | —                  |
| wd-Q4871126       | Battle of Goodenough Island                       | island     | ww2-pacific                            | Front or handover | 1942-10-22         |
| wd-Q699669        | Battle of the Santa Cruz Islands                  | water      | ww2-pacific                            | Separate action   | —                  |
| wd-Q2026016       | Operation Cartwheel                               | operation  | ww2-pacific                            | Other site        | —                  |
| wd-Q4871386       | Battle of Karavia Bay                             | water      | ww2-pacific                            | Separate action   | —                  |
| wd-Q4870924       | Battle of Driniumor River                         | field      | ww2-pacific                            | Front or handover | 1944-07-10         |
| wd-Q16207303      | Battle of the Sittang Bend                        | field      | ww2-pacific                            | Front or handover | 1945-07-02         |
| wd-Q717511        | Battle of Sagami Bay                              | water      | ww2-pacific                            | Separate action   | —                  |
| hist-pearl-harbor | Attack on Pearl Harbor                            | air        | ww2-pacific                            | Separate action   | —                  |
| wd-Q1748629       | Battle of Skerki Bank                             | water      | ww2-tunisian-campaign                  | Separate action   | —                  |
| wd-Q16207310      | Battle of the Gulf of Gabes                       | water      | ww2-tunisian-campaign                  | Separate action   | —                  |
| wd-Q3844257       | German occupation of Rome                         | internal   | ww2-italian-front                      | Other site        | —                  |
| wd-Q3636650       | Valibona                                          | resistance | ww2-italian-front                      | Other site        | —                  |
| wd-Q18639121      | Battle of Ist                                     | water      | ww2-italian-front                      | Separate action   | —                  |
| wd-Q15728772      | Battle of the Ligurian Sea                        | water      | ww2-italian-front, ww2-western-front   | Separate action   | —                  |
| wd-Q15889808      | Battle of Tulle                                   | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q88849674      | Battle of la Truyère                              | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q99238349      | Battle of Roquefixade                             | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q2890791       | Battle of Mount Gargan                            | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q2888061       | Battle of Égletons                                | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q21043582      | Battle of the Bagni di Craveggia                  | resistance | ww2-western-front                      | Other site        | —                  |
| wd-Q14303815      | Battle of Castle Itter                            | field      | ww2-western-front                      | Front or handover | 1945-05-05         |
| wd-Q15913566      | Battle of O͘-gû-lân                                | uprising   | chinese-civil-war                      | Other site        | —                  |
| wd-Q4927240       | Blockade of Wonsan                                | water      | korean-war                             | Separate action   | —                  |
| wd-Q2887781       | Battle of Sunchon                                 | air        | korean-war                             | Separate action   | —                  |
| wd-Q60524462      | Battle of Tri Phap                                | field      | vietnam-war-1972-1975                  | Front or handover | 1974-02-12         |
| wd-Q85760415      | Fall of Phnom Penh                                | change     | phnom-penh-1975                        | Front or handover | 1975-04-17         |
| wd-Q371476        | Operation Scorch Sword                            | air        | iran-iraq-war                          | Separate action   | —                  |
| wd-Q2354422       | Battle of the Dalmatian channels                  | water      | yugoslav-wars                          | Separate action   | —                  |

## 28 records without a verified day

The calendar retains the available evidence. No daily marker is inferred from a month, an alternative date, or a report received after an event. See the [early](scripts/lib/research-early.md), [middle](scripts/lib/research-middle.md) and [late](scripts/lib/research-late.md) research notes. The separate Baltic campaign has a date range but no verified day at its offshore point.

- [Battle of Tsuntua](https://en.wikipedia.org/wiki/Battle_of_Tsuntua) (Q3379716). The battle at Tsuntsua is dated only to December 1804 during the campaign against Gobir.
- [Battle of Mole Lake](https://en.wikipedia.org/wiki/Battle_of_Mole_Lake) (Q4871765). The fighting over the Mole Lake rice beds is dated only to 1806.
- [Moremonui](https://teara.govt.nz/en/zoomify/38073/battle-at-moremonui) (Q6911363). Te Ara places Moremonui around 1807–08. Even the year is uncertain.
- [Battle of Yanbu](<https://en.wikipedia.org/wiki/Capture_of_Yanbu_(1811)>) (Q3656327). The account gives October 1811 for both the landing at Yanbu and the surrender, without a specific day.
- [Battle of Al-Safra](https://saudiency.kapl.org.sa/regions/makkah/topics/01a2143e-2045-741c-9631-51a979b48480) (Q3623007). The Saudi encyclopedia dates the defeat of Tusun at Wadi al-Safra to December 1811, in the last ten days of Dhu al-Qidah 1226. It gives no single day.
- [Battle of Shela](https://en.wikipedia.org/wiki/Battle_of_Shela) (Q17110449). The accounts place the battle on Lamu Island around 1812 or 1813 without a day.
- [Battle of Mhlatuze River](https://sahistory.org.za/place/mhlathuze-river) (Q3289977). South African History Online places the engagement at the Mhlathuze River in 1820 without a month or day.
- [Battle of Erzurum](https://www.ttk.gov.tr/wp-content/uploads/2022/03/57-NigarGozalova.pdf#page=7) (Q4870984). The account dates operations on the Erzurum front by month and gives no specific day for the battle itself.
- [Battle of Paouingnan](https://en.wikipedia.org/wiki/Battle_of_Paouingnan) (Q137049577). The battle at Paouingnan is placed in 1823 without a month or day.
- [Battle of Fort Vredeburg](https://ojs.unm.ac.id/pattingalloang/article/download/63647/pdf_1#page=4) (Q133286997). The reported June attack has no known day. A garrison account dates a later siege and relief to 20 July–25 September 1825. These cannot establish the date of the earlier attack.
- [Siege of Akre](https://www.institutkurde.org/en/conferences/kurdish_studies_irbil_2006/Birgit%2BAMMANN.html) (Q136734512). Ross places the capture of Akre in spring 1833. The dated July visit to the barracks was after the siege.
- [Siege of Herat](https://www.iranicaonline.org/articles/herat-vi/) (Q131325158). The siege was lifted after news of the death of Abbas Mirza reached Herat. The account gives no precise day of withdrawal.
- [Siege of Al-Karak](<https://en.wikipedia.org/wiki/Siege_of_Al-Karak_(1834)>) (Q25303310). The account gives a duration of 17 days and a breach in late August 1834 without exact dates.
- [Battle of Òsogbo](https://en.wikipedia.org/wiki/Battle_of_%C3%92sogbo) (Q130288419). The account places the battle at Òsogbo around 1840 and identifies alternative dating to 1838.
- [Battle of Tizi Ouzou](<https://en.wikipedia.org/wiki/Battle_Of_Tizi_Ouzou_(1845)>) (Q28717532). The account places the clash near Boukhalfa in early June 1845 without a day.
- [Battle of Oued Aslaf](https://en.wikipedia.org/wiki/Battle_of_Oued_Aslaf) (Q105356832). The account dates the encounter at Oued Aslaf to July 1847 without a day.
- [Battle of Dabarki](https://en.wikipedia.org/wiki/Battle_of_Dabarki) (Q105298180). The account places the attack on the fortified post at Dabarki in March 1848 without a day.
- [Battle of Cookes Canyon](https://www.truewestmagazine.com/article/cookes-canyon-ambush/) (Q4870786). True West places the Ake–Wadsworth ambush on 27 August 1861. Other accounts put it in July or early August. The conflicting chronologies leave the day uncertain.
- [Battle of the Florida Mountains](https://en.wikipedia.org/wiki/Battle_of_the_Florida_Mountains) (Q4872915). The pursuit followed the ambush at Cookes Canyon in mid-August 1861. Neither event has a firm day.
- [Siege of Tubac](https://irma.nps.gov/DataStore/FileSource/Get/2208285?filename=Rushforth%2C_S._2010._Ethnographic_Overview_and_Assessment_of_Chiricahua_National_Monument_and_Fort_Bowie_National_Historic_Site.pdf#page=131) (Q7510471). The National Park Service chronology gives 3 or 4 August 1861 as alternatives for the attack. Neither day is certain.
- [Battle of Huraymila](https://sde.uoc.ac.in/sites/default/files/sde_videos/II-%20History%20of%20Contemporary%20Arab%20World.pdf#page=152) (Q133255302). The University of Calicut history places the encounter near Huraymila in Safar 1309 AH (September 1891) without a day.
- [Battle of Amja](https://en.wikipedia.org/wiki/Battle_of_Amja) (Q136483662). The sources place the fighting at Amja in late May 1893 without identifying a day.
- [Battle of Al-Rakhima](https://ar.wikipedia.org/wiki/%D9%85%D8%B9%D8%B1%D9%83%D8%A9_%D8%A7%D9%84%D8%B1%D8%AE%D9%8A%D9%85%D8%A9) (Q12244114). Accounts disagree between 1900 and 1901. The dated order dispatched troops to Al-Rakhima before the raid.
- [Battle of Zaragoza](<https://en.wikipedia.org/wiki/Battle_of_Zaragoza_(1913)>) (Q117075167). The raid near Zaragoza followed Tierra Blanca by several days in late November 1913. The account gives no day.
- [Siege of Sollum](https://it.wikipedia.org/wiki/Assedio_di_Sollum) (Q3625524). The Italian account gives only May 1915 for this siege. The November Senussi attack was a separate event.
- [Battle of Nakhchivan](https://anl.az/el/emb/Cumhuriyyet/kitablar_az/Ar2010-1751.pdf#page=63) (Q129315338). A telegram received on 21 June reports Armenian control. Vratsian describes an unopposed entry on 20 May. Neither dates fighting in the city.
- [Battle of Cerro de las Papas](https://es.wikipedia.org/wiki/Batalla_del_Cerro_de_las_Papas) (Q116821394). The account places the battle at Cerro de las Papas in early June 1928 without identifying a specific day.
- [Siege of Almadén](https://documat.unirioja.es/descarga/libro/779910.pdf#page=145) (Q61054185). The local history describes a strike at Almadén in October 1934. It gives no dates for a siege there.

## Conflict labels with no overlapping markers

This list checks 374 war, invasion, rebellion, revolution, insurgency or uprising labels in the bundled Wikidata records. For each entry below, none of its events matched a reconstruction by date, position and conflict. The years describe the events in the catalogue. They are not complete war dates. Labels overlap and may include alternative names, battles at sea or civil unrest. Even a match in another group does not mean that a whole war is covered.

| Source label                                           | Records | Earliest start | Latest start |
| ------------------------------------------------------ | ------: | -------------- | ------------ |
| Greek War of Independence                              |      47 | 1821           | 1829         |
| January Uprising                                       |      43 | 1863           | 1864         |
| African theater of World War I                         |      40 | 1914           | 1918         |
| Second Boer War                                        |      37 | 1896           | 1902         |
| War of the Fifth Coalition                             |      32 | 1809           | 1811         |
| Finnish War                                            |      30 | 1808           | 1809         |
| Hungarian Revolution of 1848                           |      26 | 1848           | 1849         |
| War in the Sahel                                       |      25 | 2011           | 2024         |
| Austro-Prussian War                                    |      23 | 1866           | 1866         |
| Third Carlist War                                      |      22 | 1872           | 1876         |
| Western Sahara War                                     |      19 | 1976           | 1989         |
| Russian Civil War                                      |      18 | 1918           | 1922         |
| First Opium War                                        |      17 | 1839           | 1842         |
| French Revolutionary Wars                              |      17 | 1800           | 1803         |
| November Uprising                                      |      17 | 1831           | 1831         |
| Venezuelan War of Independence                         |      17 | 1812           | 1823         |
| Boshin War                                             |      16 | 1868           | 1869         |
| Falklands War                                          |      16 | 1982           | 1982         |
| Yemeni Civil War                                       |      15 | 2015           | 2020         |
| War in Donbas                                          |      14 | 2014           | 2017         |
| Neapolitan War                                         |      13 | 1815           | 1815         |
| Second Anglo-Maratha War                               |      13 | 1802           | 1805         |
| Argentine War of Independence                          |      12 | 1811           | 1825         |
| Gaza War                                               |      12 | 2023           | 2024         |
| Spanish–American War                                   |      12 | 1898           | 1898         |
| Tenth Russo-Turkish War                                |      12 | 1877           | 1878         |
| Texas Revolution                                       |      12 | 1835           | 1836         |
| Bolivian War of Independence                           |      11 | 1809           | 1825         |
| Chilean War of Independence                            |      11 | 1813           | 1824         |
| Cold War                                               |      11 | 1956           | 2018         |
| Italo-Turkish War                                      |      11 | 1911           | 1912         |
| Second Opium War                                       |      11 | 1856           | 1860         |
| Caucasian War                                          |      10 | 1807           | 1864         |
| Great Sioux War of 1876                                |      10 | 1876           | 1877         |
| Sioux Wars                                             |      10 | 1854           | 1873         |
| War on Terrorism                                       |      10 | 2004           | 2017         |
| Algerian War                                           |       9 | 1955           | 1962         |
| Cisplatine War                                         |       9 | 1825           | 1828         |
| First Boer War                                         |       9 | 1880           | 1881         |
| Mahdist War                                            |       9 | 1883           | 1898         |
| Paraguayan War                                         |       9 | 1865           | 1870         |
| Second Schleswig War                                   |       9 | 1864           | 1864         |
| Argentine Civil Wars                                   |       8 | 1820           | 1861         |
| Black Hawk War                                         |       8 | 1832           | 1832         |
| First Sino-Japanese War                                |       8 | 1894           | 1895         |
| Mexican Revolution                                     |       8 | 1835           | 1919         |
| Mexican War of Independence                            |       8 | 1810           | 1821         |
| Sino-French War                                        |       8 | 1884           | 1885         |
| Boko Haram insurgency                                  |       7 | 2014           | 2021         |
| Chaco War                                              |       7 | 1932           | 1935         |
| Colombian War of Independence                          |       7 | 1815           | 1822         |
| Dakota War of 1862                                     |       7 | 1862           | 1862         |
| First Indochina War                                    |       7 | 1946           | 1954         |
| First Italian War of Independence                      |       7 | 1848           | 1849         |
| Lower Canada Rebellion                                 |       7 | 1837           | 1838         |
| Nez Perce War                                          |       7 | 1877           | 1877         |
| Peruvian War of Independence                           |       7 | 1821           | 1824         |
| Philippine Revolution                                  |       7 | 1896           | 1898         |
| Second Anglo-Afghan War                                |       7 | 1878           | 1880         |
| Somali Civil War                                       |       7 | 1993           | 2017         |
| Banana Wars                                            |       6 | 1912           | 1928         |
| Brazilian War of Independence                          |       6 | 1822           | 1823         |
| Chincha Islands War                                    |       6 | 1865           | 1866         |
| Creek War                                              |       6 | 1813           | 1814         |
| First Serbian Uprising                                 |       6 | 1804           | 1810         |
| Greco-Italian War                                      |       6 | 1940           | 1941         |
| Philippine–American War                                |       6 | 1899           | 1900         |
| Second Italian War of Independence                     |       6 | 1859           | 1859         |
| Second Seminole War                                    |       6 | 1835           | 1838         |
| Spanish American wars of independence                  |       6 | 1811           | 1823         |
| Uruguayan Civil War                                    |       6 | 1842           | 1852         |
| War in Somalia                                         |       6 | 2006           | 2008         |
| 1982 Lebanon War                                       |       5 | 1982           | 1982         |
| Afghan–Sikh Wars                                       |       5 | 1813           | 1837         |
| Caucasian campaign of the Crimean War                  |       5 | 1853           | 1854         |
| Estonian War of Independence                           |       5 | 1918           | 1919         |
| Farroupilha Revolution                                 |       5 | 1835           | 1844         |
| First Barbary War                                      |       5 | 1801           | 1805         |
| First Chechen War                                      |       5 | 1994           | 1996         |
| Hispano-Moroccan War                                   |       5 | 1859           | 1860         |
| Islamic State insurgency in Tunisia                    |       5 | 2013           | 2016         |
| Kosovo War                                             |       5 | 1998           | 1999         |
| Modoc War                                              |       5 | 1872           | 1873         |
| Ninth Russo-Turkish War                                |       5 | 1828           | 1829         |
| Second Balkan War                                      |       5 | 1913           | 1913         |
| Sri Lankan civil war                                   |       5 | 1997           | 2009         |
| War in the Vendée                                      |       5 | 1815           | 1815         |
| War of Dominican Independence                          |       5 | 1844           | 1849         |
| War of the Confederation                               |       5 | 1837           | 1839         |
| 2006 Lebanon War                                       |       4 | 2006           | 2006         |
| Anglo-Spanish War                                      |       4 | 1807           | 1807         |
| Baden Revolution                                       |       4 | 1848           | 1848         |
| Cantonal revolution                                    |       4 | 1873           | 1873         |
| Cristero War                                           |       4 | 1926           | 1928         |
| Cuban Revolution                                       |       4 | 1953           | 1958         |
| Ecuadorian War of Independence                         |       4 | 1820           | 1822         |
| Eighth Russo-Turkish War                               |       4 | 1807           | 1811         |
| First Anglo-Sikh War                                   |       4 | 1845           | 1846         |
| Java War of 1825-1830                                  |       4 | 1825           | 1828         |
| Myanmar Civil War                                      |       4 | 2023           | 2024         |
| Ottoman–Wahhabi war                                    |       4 | 1811           | 1813         |
| Russo-Georgian War                                     |       4 | 2008           | 2008         |
| Russo-Persian War of 1804–13                           |       4 | 1804           | 1813         |
| Second Chechen War                                     |       4 | 1999           | 2001         |
| War in Abkhazia                                        |       4 | 1992           | 1994         |
| 1948 Palestine war                                     |       3 | 1948           | 1948         |
| 2012–2013 escalation of the Syrian civil war           |       3 | 2012           | 2013         |
| Anglo-Nepalese War                                     |       3 | 1814           | 1815         |
| April Uprising of 1876                                 |       3 | 1876           | 1876         |
| Asian and Pacific theater of World War I               |       3 | 1914           | 1914         |
| Bangladesh Liberation War                              |       3 | 1971           | 1971         |
| Comanche Wars                                          |       3 | 1857           | 1858         |
| First Anglo-Afghan War                                 |       3 | 1841           | 1842         |
| First Congo War                                        |       3 | 1997           | 1997         |
| Flagstaff War                                          |       3 | 1845           | 1845         |
| Franco-Turkish War                                     |       3 | 1920           | 1920         |
| Gunboat War                                            |       3 | 1808           | 1812         |
| Houthi insurgency                                      |       3 | 2011           | 2014         |
| Indonesian National Revolution                         |       3 | 1945           | 1949         |
| Liberal Wars                                           |       3 | 1832           | 1834         |
| Rif War                                                |       3 | 1921           | 1921         |
| Royalist War                                           |       3 | 1823           | 1823         |
| Russo-Persian War of 1826–28                           |       3 | 1826           | 1827         |
| Saudi–Rashidi War                                      |       3 | 1904           | 1907         |
| Sino-Indian War                                        |       3 | 1962           | 1962         |
| Syrian revolution                                      |       3 | 2011           | 2012         |
| Third Anglo-Maratha War                                |       3 | 1817           | 1818         |
| Turkish invasion of Cyprus                             |       3 | 1974           | 1974         |
| Turkish–Armenian War                                   |       3 | 1920           | 1920         |
| Uganda–Tanzania War                                    |       3 | 1979           | 1979         |
| Upper Canada Rebellion                                 |       3 | 1837           | 1838         |
| Wars of Italian Independence                           |       3 | 1860           | 1860         |
| 1815 War in Vendée and Chouannerie                     |       2 | 1815           | 1815         |
| 1947–1948 Civil War in Mandatory Palestine             |       2 | 1948           | 1948         |
| Al-Qaeda insurgency in Yemen                           |       2 | 2010           | 2017         |
| Boxer Rebellion                                        |       2 | 1900           | 1900         |
| Central Plains War                                     |       2 | 1930           | 1930         |
| Coeur d'Alene War                                      |       2 | 1858           | 1858         |
| Colorado War                                           |       2 | 1865           | 1865         |
| Congo Civil War                                        |       2 | 2017           | 2025         |
| Dakota-Ojibwe War                                      |       2 | 1806           | 1858         |
| early insurgency phase of the Syrian Civil War         |       2 | 2012           | 2012         |
| Eritrean War of Independence                           |       2 | 1977           | 1988         |
| First Italo-Ethiopian War                              |       2 | 1896           | 1896         |
| First Nagorno-Karabakh War                             |       2 | 1991           | 1992         |
| Greco-Turkish War                                      |       2 | 1919           | 1919         |
| Greek Civil War                                        |       2 | 1949           | 1949         |
| Hungarian Independence War                             |       2 | 1848           | 1849         |
| Indo-Pakistani War of 1947–1948                        |       2 | 1947           | 1948         |
| Indo-Pakistani War of 1965                             |       2 | 1965           | 1965         |
| Indo-Pakistani War of 1971                             |       2 | 1971           | 1971         |
| Indo-Pakistani wars and conflicts                      |       2 | 1999           | 1999         |
| inter-rebel conflict during the Syrian Civil War       |       2 | 2014           | 2016         |
| Kuwaiti–Rashidi War                                    |       2 | 1900           | 1901         |
| Lebanese Civil War                                     |       2 | 1976           | 1991         |
| Mexican Border War                                     |       2 | 1916           | 1918         |
| Navajo Wars                                            |       2 | 1860           | 1864         |
| naval warfare of World War I                           |       2 | 1914           | 1916         |
| Ottoman Wars in Europe                                 |       2 | 1877           | 1911         |
| Paiute War                                             |       2 | 1860           | 1860         |
| Palatine Uprising                                      |       2 | 1849           | 1849         |
| Polish–Austrian War                                    |       2 | 1809           | 1809         |
| Red Cloud's War                                        |       2 | 1866           | 1867         |
| Red River War                                          |       2 | 1874           | 1874         |
| Reform War                                             |       2 | 1859           | 1860         |
| Satsuma Rebellion                                      |       2 | 1877           | 1877         |
| Second Anglo-Sikh war                                  |       2 | 1848           | 1848         |
| Second Barbary War                                     |       2 | 1815           | 1815         |
| South Sudanese Civil War                               |       2 | 2013           | 2016         |
| Sudanese civil war                                     |       2 | 2023           | 2023         |
| Swedish-Norwegian War 1814                             |       2 | 1814           | 1814         |
| Texas–Indian Wars                                      |       2 | 1840           | 1840         |
| Third Italian War of Independence                      |       2 | 1866           | 1867         |
| Toyota War                                             |       2 | 1987           | 1987         |
| Turkish War of Independence                            |       2 | 1920           | 1920         |
| Uruguayan War                                          |       2 | 1864           | 1864         |
| Yakima War                                             |       2 | 1855           | 1858         |
| Yavapai War                                            |       2 | 1872           | 1873         |
| Yugoslav Wars                                          |       2 | 2001           | 2001         |
| 1832 War in the Vendée and Chouannerie                 |       1 | 1832           | 1832         |
| 1838 Mormon War                                        |       1 | 1838           | 1838         |
| 2011 Yemeni revolution                                 |       1 | 2011           | 2011         |
| 2014 Gaza War                                          |       1 | 2014           | 2014         |
| 2026 Lebanon war                                       |       1 | 2026           | 2026         |
| Afghan Civil War (1928–1929)                           |       1 | 1928           | 1928         |
| Allied intervention in the Russian Civil War           |       1 | 1919           | 1919         |
| Anglo-Afghan War                                       |       1 | 1897           | 1897         |
| Anglo-Ashanti wars                                     |       1 | 1874           | 1874         |
| Anglo-Egyptian War                                     |       1 | 1882           | 1882         |
| Anti-Partisan War in Spain                             |       1 | 1946           | 1946         |
| Arab Cold War                                          |       1 | 1972           | 1972         |
| Aras War                                               |       1 | 1919           | 1919         |
| attacks on health facilities during the Gaza war       |       1 | 2024           | 2024         |
| Balkan Wars                                            |       1 | 1913           | 1913         |
| Barrios' War of Reunification                          |       1 | 1885           | 1885         |
| Belgian Revolution                                     |       1 | 1830           | 1830         |
| Belgian–Dutch War                                      |       1 | 1831           | 1831         |
| Buffalo Hunters' War                                   |       1 | 1877           | 1877         |
| Cambodian–Vietnamese War                               |       1 | 1990           | 1990         |
| Central African Republic Civil War                     |       1 | 2013           | 2013         |
| Chadian–Libyan War                                     |       1 | 1987           | 1987         |
| Chilean Civil War of 1891                              |       1 | 1891           | 1891         |
| Civil War between Centralists and Federalists          |       1 | 1815           | 1815         |
| Coal Wars                                              |       1 | 1921           | 1921         |
| Coalition Wars                                         |       1 | 1814           | 1814         |
| Cuban War of Independence                              |       1 | 1896           | 1896         |
| Dano-Swedish War of 1808-1809                          |       1 | 1808           | 1808         |
| Donghak Peasant Revolution                             |       1 | 1894           | 1894         |
| Ecuadorian–Peruvian War                                |       1 | 1941           | 1941         |
| Eelam War III                                          |       1 | 1996           | 1996         |
| Eighth Xhosa War                                       |       1 | 1852           | 1852         |
| English Wars                                           |       1 | 1807           | 1807         |
| Escobar Rebellion                                      |       1 | 1929           | 1929         |
| Federalist Riograndense Revolution                     |       1 | 1894           | 1894         |
| Fifth Xhosa War                                        |       1 | 1819           | 1819         |
| First Anglo-Burmese War                                |       1 | 1825           | 1825         |
| First Franco-Dahomean War                              |       1 | 1890           | 1890         |
| First Italo-Senussi War                                |       1 | 1913           | 1913         |
| First Kurdish–Iraqi War                                |       1 | 1966           | 1966         |
| First Matabele War                                     |       1 | 1893           | 1893         |
| First Schleswig War                                    |       1 | 1849           | 1849         |
| Franco-Moroccan War                                    |       1 | 1844           | 1844         |
| Franco-Syrian War                                      |       1 | 1920           | 1920         |
| French West Africa in World War II                     |       1 | 1940           | 1940         |
| Fulbe War                                              |       1 | 1902           | 1902         |
| Glorious Revolution                                    |       1 | 1868           | 1868         |
| Gran Colombia–Peru War                                 |       1 | 1828           | 1828         |
| Greco-Turkish War of 1897                              |       1 | 1897           | 1897         |
| Herero Wars                                            |       1 | 1904           | 1904         |
| Herzegovina Uprising                                   |       1 | 1876           | 1876         |
| Hezbollah involvement in the Syrian civil war          |       1 | 2015           | 2015         |
| Indian Ocean in World War II                           |       1 | 1942           | 1942         |
| Insurgency in Northern Chad                            |       1 | 2021           | 2021         |
| Iraqi Civil War of 2006–2008                           |       1 | 2006           | 2006         |
| Irish Civil War                                        |       1 | 1922           | 1922         |
| Islamist revolution in Syria                           |       1 | 1980           | 1980         |
| Jicarilla War                                          |       1 | 1854           | 1854         |
| Kraków Uprising                                        |       1 | 1846           | 1846         |
| Kurdistan Workers' Party insurgency                    |       1 | 1992           | 1992         |
| Laotian Civil War                                      |       1 | 1961           | 1961         |
| Lapland War                                            |       1 | 1944           | 1944         |
| Latvian War of Independence                            |       1 | 1919           | 1919         |
| Mexican drug war                                       |       1 | 2019           | 2019         |
| military operations in North Africa during World War I |       1 | 1916           | 1916         |
| Montenegrin–Ottoman War of 1876–78                     |       1 | 1876           | 1876         |
| naval warfare in the Mediterranean during World War I  |       1 | 1918           | 1918         |
| New Zealand Wars                                       |       1 | 1846           | 1846         |
| Ninth Xhosa War                                        |       1 | 1878           | 1878         |
| North Yemen civil war                                  |       1 | 1967           | 1967         |
| Ottoman–Persian War of 1821–23                         |       1 | 1821           | 1821         |
| Pastry War                                             |       1 | 1838           | 1838         |
| Patriot War                                            |       1 | 1838           | 1838         |
| Pemmican War                                           |       1 | 1816           | 1816         |
| Platine War                                            |       1 | 1851           | 1851         |
| Puget Sound War                                        |       1 | 1856           | 1856         |
| Quasi-War                                              |       1 | 1800           | 1800         |
| Revolution of 1880                                     |       1 | 1880           | 1880         |
| Revolution of 1893, Argentina                          |       1 | 1893           | 1893         |
| Revolution of the sons of Sidi Sheikh                  |       1 | 1871           | 1871         |
| Rhodesian Bush War                                     |       1 | 1966           | 1966         |
| Romanian War of Independence                           |       1 | 1878           | 1878         |
| Russian-Kokand War                                     |       1 | 1853           | 1853         |
| Russo-Tlingit War                                      |       1 | 1804           | 1804         |
| Second Anglo-Burmese War                               |       1 | 1852           | 1852         |
| Second Egyptian-Ottoman War                            |       1 | 1839           | 1839         |
| Second Liberian Civil War                              |       1 | 2003           | 2003         |
| Second Nagorno-Karabakh War                            |       1 | 2020           | 2020         |
| Second Samoan Civil War                                |       1 | 1899           | 1899         |
| Second Serbian Uprising                                |       1 | 1815           | 1815         |
| Second Sudanese Civil War                              |       1 | 1992           | 1992         |
| Seminole Wars                                          |       1 | 1816           | 1816         |
| Serbian–Ottoman Wars                                   |       1 | 1876           | 1876         |
| Serbo-Bulgarian War                                    |       1 | 1885           | 1885         |
| Sicilian revolution of 1848                            |       1 | 1848           | 1848         |
| Sierra Leone Civil War                                 |       1 | 1997           | 1997         |
| Sokoto Revolution                                      |       1 | 1804           | 1804         |
| Soninke-Marabout Wars                                  |       1 | 1867           | 1867         |
| South African Border War                               |       1 | 1978           | 1978         |
| Syrian intervention in the Lebanese Civil War          |       1 | 1980           | 1980         |
| Taiping Rebellion                                      |       1 | 1864           | 1864         |
| Tajikistani Civil War                                  |       1 | 1993           | 1993         |
| Te Kooti's War                                         |       1 | 1868           | 1868         |
| Tecumseh's War                                         |       1 | 1811           | 1811         |
| Ten Years' War                                         |       1 | 1874           | 1874         |
| Third Anglo–Asante War                                 |       1 | 1874           | 1874         |
| Thousand Days' War                                     |       1 | 1901           | 1901         |
| timeline of events leading to the American Civil War   |       1 | 1856           | 1856         |
| Tuareg rebellion                                       |       1 | 2008           | 2008         |
| Turkish involvement in the Syrian civil war            |       1 | 2018           | 2018         |
| Uruguayan revolution of 1904                           |       1 | 1904           | 1904         |
| Victorio's War                                         |       1 | 1880           | 1880         |
| War of Attrition                                       |       1 | 1968           | 1968         |
| War of Dagestan                                        |       1 | 1999           | 1999         |
| West Virginia coal wars                                |       1 | 1920           | 1920         |
| Zaian War                                              |       1 | 1914           | 1914         |
