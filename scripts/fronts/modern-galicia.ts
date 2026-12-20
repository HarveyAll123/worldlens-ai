import type { TheatreSource } from './types';

export const GALICIA: TheatreSource = {
  id: 'polish-ukrainian-war',
  name: 'Eastern Galicia and the siege of Lwów',
  war: 'Polish–Ukrainian War',
  conflictId: 'conflict-polish-ukrainian-war',
  sideA: 'Polish forces',
  sideB: 'Western Ukrainian National Republic',
  start: '1918-11-01',
  end: '1919-07-17',
  horizonDays: 5,
  maxEdgeKm: 96,
  colorA: 'poland',
  colorB: 'west-ukraine',
  // The Galician mesh is already divided on 1 November. OHM retains the imperial
  // boundary here until 5 November, so both local forces need that earlier outline.
  politiesA: '^(poland|regency kingdom of poland|austria-hungary)$',
  politiesB: '^(eastern galicia|austria-hungary)$',
  sources: [
    'https://www.encyclopediaofukraine.com/display.asp?linkpath=pages%5CN%5CO%5CNovemberUprisinginLviv1918.htm',
    'https://www.encyclopediaofukraine.com/display.asp?linkpath=pages%5CU%5CK%5CUkrainian6PolishWarinGalicia1918hD719.htm',
    'https://november1918.lvivcenter.org/en/themes/front-line/',
    'https://edukacja.ipn.gov.pl/download/210/403644/ZbrodniaWolynska.pdf#page=8',
    'https://um.lubaczow.pl/przelom-xix-i-xx-wieku.html',
    'https://www.lodz.ap.gov.pl/co-robimy/wystawy/Lwow-19181919/idn%3A264',
    'https://visnyk-ist.uzhnu.edu.ua/article/download/257002/256431/598246#page=2',
    'https://geography.lnu.edu.ua/wp-content/uploads/2022/07/Baytsar-Vynnyky-turystychni-book-2016.pdf#page=30',
    'https://zbrojownia.cbw.wp.mil.pl/Content/1654/SZ_92658_INW_89588_Z_103_H.pdf#page=8',
    'https://repozytorium.uni.lodz.pl/bitstream/handle/11089/13451/fh65Jacek_Legie%C4%8769_81.pdf?isAllowed=y&sequence=1#page=3',
    'https://repository.ldufk.edu.ua/server/api/core/bitstreams/0ef5105a-133c-4731-a40b-71f2d4950b44/content#page=40',
    'https://tokm.com.ua/novyny/7997.html',
    'https://www.zlmr.gov.ua/index.php/2018-03-20-09-34-16/2018-03-20-09-34-58',
    'https://www.uinp.gov.ua/index.php/istorychnyy-kalendar/cherven/7/1919-pochatok-chortkivskoyi-ofenzyvy',
    'https://dspace.uzhnu.edu.ua/bitstreams/af66df43-1aa4-43d9-9bd5-5fdcd55e6d56/download#page=173',
    'https://www.chortkivrr.gov.ua/37',
    'https://www.encyclopediaofukraine.com/display.asp?linkpath=pages%5CC%5CH%5CChortkivoffensive.htm',
    'https://uk.wikipedia.org/wiki/Городок_(Львівська_область)',
  ],
  note: 'Lwów (Lviv) was divided in November 1918. Polish troops took the centre on 22 November, but the siege continued into May 1919. The line follows the towns and the Galician Army’s retreat across the Zbruch. It omits the separate Romanian occupation of Pokuttia.',
  places: `
# Polish rear and the relief route. The city centre and the western
# airfield are distinct. Control of the railway between the towns varied.
Rzeszów | @50.04,22.005 | <..>
Jarosław | @50.017,22.678 | <..>
Sanok | @49.56,22.205 | <..>
Przemyśl | @49.783,22.77 | 1918-11-11..>
Lubaczów | @50.157,23.123 | 1918-12-06..>
Gródek Jagielloński | @49.783,23.648 | 1918-11-20..>
Lewandówka airfield | @49.846,23.965 | 1918-11-02..>
Lwów centre | @49.842,24.032 | 1918-11-22..>
# The local chronology records the second capture of Vynnyky on 16 April.
# Earlier brief incursions on the eastern approaches are omitted.
Winniki heights | @49.815,24.13 | 1919-04-16..>

# The Polish military history gives the entry into Drohobych on 19 May
# and Stanislaviv on 27 May. Other accounts date their fall earlier.
~Turka sector | @49.155,23.03 | 1919-05-20..>
Drohobycz | @49.352,23.506 | 1919-05-19..>
Stryj | @49.26,23.85 | 1919-05-20..>
~Kamionka Strumiłowa sector | @50.105,24.346 | 1919-05-20..>
Krasne | @49.914,24.611 | 1919-05-23..>
Busk | @49.966,24.628 | 1919-05-23..>
Chodorów | @49.404,24.316 | 1919-05-23..>
Kałusz | @49.025,24.359 | 1919-05-24..>
Stanisławów | @48.923,24.711 | 1919-05-27..>

# Chortkiv offensive. The interval endpoints record Galician recoveries.
# Use the 15 June completion at Ternopil and 22 June at Zolochiv.
Brody | @50.085,25.148 | 1919-05-23..1919-06-24, 1919-06-30..>
Złoczów | @49.807,24.898 | 1919-05-28..1919-06-22, 1919-06-29..>
Tarnopol | @49.553,25.594 | 1919-06-01..1919-06-15, 1919-07-15..>
# The front had reached the southeastern triangle by 6 June. Use that
# limit for sectors where the day of the first entry is uncertain.
~Brzeżany sector | @49.445,24.94 | 1919-06-06..1919-06-21, 1919-06-30..>
~Buczacz sector | @49.063,25.393 | 1919-06-06..1919-06-12, 1919-07-04..>
~Czortków sector | @49.018,25.797 | 1919-06-06..1919-06-08, 1919-07-15..>
Tłuste | @48.852,25.728 | 1919-07-15..>
# The last crossings took place 16–17 July. Keep the Ukrainian bank
# separate from Polish gains and from the Romanian zone in the south.
~Husiatyn crossing | @49.071,26.208 | -
~Skala crossing | @48.851,26.212 | -
~Mielnica crossing | @48.61,26.18 | -
Kołomyja | @48.53,25.04 | n
Śniatyn | @48.45,25.57 | n
`,
};
