import type { TheatreSource } from './types';

/**
 * The Soviet invasion of eastern Poland, 17 September – 6 October 1939 (the Red Army crossed
 * the frontier sixteen days after Germany; the two met on the line of the Narew, Bug and San).
 * Side A is the Soviet Union. Towns the Germans had reached first and handed over (Brest,
 * Białystok, Lwów's surroundings) count from the day the Red Army took them over.
 */
export const WW2_POLAND_SOVIET: TheatreSource = {
  id: 'ww2-soviet-invasion-of-poland',
  name: 'Soviet invasion of Poland',
  war: 'Second World War',
  conflictId: 'conflict-world-war-ii',
  sideA: 'Soviet Union',
  sideB: 'Poland',
  start: '1939-09-17',
  end: '1939-10-06',
  horizonDays: 6,
  maxEdgeKm: 380,
  colorA: 'ussr',
  colorB: 'poland',
  // This campaign models control inside prewar Poland. Uncaptured
  // positions must not project Poland across the Soviet frontier.
  politiesA: '^$',
  politiesB: '^poland$',
  note: 'Soviet troops held places west of the eventual boundary for part of the campaign. Frontier sectors use the dates by which troops had deployed. Transfers within towns and scattered Polish resistance are approximate.',
  sources: [
    'https://militera.lib.ru/research/meltyukhov2/03.html',
    'https://www.puz.suwalki.pl/aktualnosci/17-wrzesnia-pamietamy%2Cart1422/',
    'https://archiwum.ipn.gov.pl/pl/aktualnosci/204036%2C85-rocznica-agresji-ZSRS-na-Polske-Warszawa-17-wrzesnia-2024.pdf#page=4',
    'https://lublin.ipn.gov.pl/download/83/471323/InwazjazeWschodu.pdf#page=3',
    'https://bialapodlaska.um.gov.pl/artykul/4740/81-rocznica-wybuchu-ii-wojny-swiatowej',
    'https://sztetl.org.pl/pl/miejscowosci/c/41-chelm/96-historia-miejscowosci/68266-historia-miejscowosci',
    'https://zpe.gov.pl/a/mapa-interaktywna/D14oDky0D',
    'https://rcin.org.pl/Content/248199/WA303_284724_A507-DN-R-57-3_Kastory.pdf#page=6',
    'https://cw.kul.lublin.pl/Content/30162/33251__Zych--Slawomir--1973_0000.pdf#page=61',
    'https://www.szukajwarchiwach.gov.pl/zespol?_Zespol_id_zespolu=125899&_Zespol_javax.portlet.action=zmienWidok&p_p_id=Zespol&p_p_lifecycle=1&p_p_mode=view&p_p_state=normal',
    'https://en.wikipedia.org/wiki/Soviet_invasion_of_Poland',
    'https://en.wikipedia.org/wiki/German%E2%80%93Soviet_Boundary_and_Friendship_Treaty',
  ],
  places: `
# --- 3rd Army. The mobile column reached Święciany on 18 September.
# Patrols reached the Lithuanian frontier before the rifle divisions
# secured the Latvian and Lithuanian sectors on 23–25 September.
Postawy | @55.115,26.844 | 1939-09-18..>
Święciany | @55.134,26.159 | 1939-09-18..>
Mejszagoła | @54.868,25.067 | 1939-09-21..>
~Dukszty sector | @55.52,26.31 | 1939-09-25..>
~Brasław sector | @55.64,27.04 | 1939-09-25..>
~Druja sector | @55.78,27.44 | 1939-09-25..>
~Druskieniki sector | @54.012,23.98 | 1939-09-25..>
Ejszyszki | @54.17,24.998 | 1939-09-21..>
~Kaunas | @54.899,23.903 | n
~Alytus | @54.396,24.044 | n
~Utena | @55.498,25.601 | n
~Rēzekne | @56.51,27.333 | n
# --- The Suwałki salient stayed in Soviet hands beyond this campaign.
Suwałki | @54.1,22.93 | 1939-09-24..>
Augustów | @53.843,22.979 | 1939-09-23..>
~Sejny sector | @54.106,23.348 | 1939-09-24..>
~Wiżajny frontier | @54.365,22.868 | 1939-09-26..>
Goniądz | @53.49,22.734 | 1939-09-24..>
Rajgród | @53.732,22.694 | 1939-09-25..>
Grajewo | @53.648,22.455 | 1939-09-25..>
Osowiec | @53.472,22.645 | 1939-09-25..>
Wysokie Mazowieckie | @52.917,22.517 | 1939-09-26..>
Zambrów | @52.985,22.243 | 1939-09-27..>
Czyżew | @52.798,22.312 | 1939-09-27..>
Łomża | @53.183,22.083 | 1939-09-29..>
# --- Taken by the Red Army
Wilno | @54.69,25.28 | 1939-09-19..>
Lida | @53.89,25.3 | 1939-09-19..>
Grodno | @53.68,23.83 | 1939-09-22..>
Nowogródek | @53.6,25.83 | 1939-09-18..>
Baranowicze | @53.13,26.02 | 1939-09-18..>
Wołkowysk | @53.16,24.45 | 1939-09-19..>
Białystok | @53.13,23.16 | 1939-09-22..>
Brześć | @52.1,23.7 | 1939-09-22..>
Kobryń | @52.21,24.36 | 1939-09-23..>
Pińsk | @52.12,26.1 | 1939-09-20..>
Sarny | @51.34,26.6 | 1939-09-21..>
Kowel | @51.21,24.71 | 1939-09-20..>
Włodzimierz | @50.85,24.32 | 1939-09-20..>
Łuck | @50.75,25.34 | 1939-09-19..>
Równe | @50.62,26.25 | 1939-09-18..>
Dubno | @50.39,25.74 | 1939-09-18..>
Tarnopol | @49.55,25.59 | 1939-09-17..>
Lwów | @49.84,24.03 | 1939-09-22..>
Stanisławów | @48.92,24.71 | 1939-09-19..>
Kołomyja | @48.53,25.04 | 1939-09-19..>
# The Romanian evacuation route closed at Kuty on 20 September.
# The 13th Rifle Corps deployed along the Romanian and Hungarian
# frontiers from the Zbruch to the Beskids on 21 September.
~Kuty northern approach | @48.275,25.172 | 1939-09-20..>
~Zbruch mouth | @48.55,26.28 | 1939-09-21..>
~Śniatyn frontier | @48.41,25.54 | 1939-09-21..>
~Upper Cheremosh sector | @47.84,24.873 | 1939-09-21..>
~Tatar Pass sector | @48.32,24.47 | 1939-09-21..>
~Wyszków Pass sector | @48.71,23.69 | 1939-09-21..>
~Beskid sector | @48.79,23.3 | 1939-09-21..>
~Cernăuți | @48.29,25.94 | n
~Sighet | @47.93,23.89 | n
Stryj | @49.26,23.85 | 1939-09-22..>
Drohobycz | @49.35,23.51 | 1939-09-24..>
Borysław | @49.286,23.421 | 1939-09-24..>
Turka | @49.154,23.03 | 1939-09-26..>
Sambor | @49.52,23.2 | 1939-09-26..>
Jaworów | @49.942,23.387 | 1939-09-27..>
Lubaczów | @50.157,23.123 | 1939-09-28..>
Przemyśl | @49.78,22.773 | 1939-09-28..>
# --- The advance across the Bug preceded the new partition agreement.
Biała Podlaska | @52.03,23.12 | 1939-09-27..>
Chełm | @51.133,23.483 | 1939-09-25..1939-10-05
Hrubieszów | @50.8,23.89 | 1939-09-24..>
Zamość | @50.721,23.259 | 1939-09-25..>
# --- Outside the Soviet advance
Ostrołęka | @53.08,21.57 | -
Warsaw | @52.23,21.01 | -
Siedlce | @52.17,22.29 | -
Lublin | @51.25,22.57 | -
Kock | @51.641,22.448 | -
Jarosław | @50.02,22.68 | -
Zasanie northern approaches | @49.817,22.748 | -
Sanok | @49.56,22.205 | -
Rzeszów | @50.04,22.0 | -
# --- Soviet ground
Polotsk | @55.49,28.79 | <..>
Minsk | @53.9,27.57 | <..>
Slutsk | @53.02,27.55 | <..>
Mozyr | @52.05,29.24 | <..>
Novograd-Volynsky | @50.59,27.62 | <..>
Zhitomir | @50.25,28.66 | <..>
Proskurov | @49.42,26.98 | <..>
Kamenets-Podolsk | @48.68,26.58 | <..>
`,
};
