import type { TheatreSource } from './types';

/**
 * Germany's invasion of Poland, 1 September – 6 October 1939. Side A is Germany. The Soviet
 * Union invaded from the east on 17 September; the places it took (and those Germany handed
 * over to it) are tracked in the companion theatre. The armies initially reached
 * positions beyond the line agreed on 28 September.
 */
export const WW2_POLAND_1939: TheatreSource = {
  id: 'ww2-invasion-of-poland',
  name: 'German invasion of Poland',
  war: 'World War II',
  conflictId: 'conflict-world-war-ii',
  sideA: 'Germany',
  sideB: 'Poland (from 17 September, also the Soviet zone)',
  start: '1939-09-01',
  end: '1939-10-06',
  horizonDays: 8,
  maxEdgeKm: 420,
  colorA: 'germany',
  colorB: 'poland',
  // The Free City outline still covers both Danzig and the Polish depot in OHM.
  // German staging positions shape the advance. They do not establish
  // Polish occupation behind the old East Prussian or Slovak border.
  politiesA: '^free city of danzig$',
  politiesB: '^(poland|free city of danzig)$',
  sources: [
    'https://www.muzeum1939.pl/aktualnosci/-wojennydzien-kapitulacja-polskiego-garnizonu-na-helu--11894',
    'https://lgd-bdn.pl/grajewo-miasto/',
    'https://samorzad.gov.pl/attachment/9951a40b-2eba-43dc-95f5-722d7b0a9f80#page=172',
    'https://archiwum.ipn.gov.pl/pl/aktualnosci/204036%2C85-rocznica-agresji-ZSRS-na-Polske-Warszawa-17-wrzesnia-2024.pdf#page=4',
    'https://www.puz.suwalki.pl/aktualnosci/17-wrzesnia-pamietamy%2Cart1422/',
    'https://www.w.powiat-sanok.pl/strona-3368-rys_historyczny.html',
    'https://cw.kul.lublin.pl/Content/30162/33251__Zych--Slawomir--1973_0000.pdf#page=61',
    'https://www.szukajwarchiwach.gov.pl/zespol?_Zespol_id_zespolu=125899&_Zespol_javax.portlet.action=zmienWidok&p_p_id=Zespol&p_p_lifecycle=1&p_p_mode=view&p_p_state=normal',
    'https://zpe.gov.pl/a/mapa-interaktywna/D14oDky0D',
    'https://sztetl.org.pl/pl/miejscowosci/c/41-chelm/96-historia-miejscowosci/68266-historia-miejscowosci',
    'https://bialapodlaska.um.gov.pl/artykul/4740/81-rocznica-wybuchu-ii-wojny-swiatowej',
    'https://militera.lib.ru/research/meltyukhov2/03.html',
    'https://encyclopedia.ushmm.org/content/en/article/danzig',
    'https://en.wikipedia.org/wiki/Invasion_of_Poland',
    'https://www.muzeum1939.pl/aktualnosci/-wojennydzien-zakonczenie-walk-na-westerplatte-11859',
    'https://en.wikipedia.org/wiki/Soviet_invasion_of_Poland',
  ],
  places: `
# --- Germany and Slovakia
Stettin | Szczecin | <..>
Schneidemühl | Piła | <..>
Frankfurt (Oder) | | <..>
Breslau | Wrocław | <..>
Oppeln | Opole | <..>
Gleiwitz | Gliwice | <..>
Ostrava | | <..>
Žilina | | <..>
Prešov | | <..>
Königsberg | Kaliningrad | <..>
Allenstein | Olsztyn | <..>
Elbing | Elbląg | <..>
Danzig | Gdańsk | <..>
# The Polish depot held out separately from Danzig.
Westerplatte | @54.4075,18.6714 | 1939-09-07..>
# --- Poland
Częstochowa | | 1939-09-03..>
Grudziądz | | 1939-09-04..>
Katowice | | 1939-09-04..>
Mława | | 1939-09-04..>
Bydgoszcz | | 1939-09-05..>
Kielce | | 1939-09-05..>
Kraków | | 1939-09-06..>
Toruń | | 1939-09-07..>
Tarnów | | 1939-09-07..>
Łódź | | 1939-09-08..>
Radom | | 1939-09-08..>
Płock | | 1939-09-08..>
Rzeszów | | 1939-09-09..>
Poznań | | 1939-09-10..>
Ostrołęka | | 1939-09-10..>
Sandomierz | | 1939-09-10..>
Jarosław | | 1939-09-11..>
Łomża | | 1939-09-11..1939-09-29
Siedlce | | 1939-09-12..>
Zamość | | 1939-09-13..1939-09-25
Lauenburg | @54.54,17.75 | <..>
Memel | @55.71,21.13 | <..>
Tilsit | @55.08,21.88 | <..>
Insterburg | @54.63,21.8 | <..>
Gumbinnen | @54.59,22.2 | <..>
Lyck | @53.83,22.36 | <..>
# The East Prussian border stopped the Soviet occupation of the salient.
~Kaunas | @54.899,23.903 | n
~Alytus | @54.396,24.044 | n
~Marijampolė | @54.559,23.35 | n
Suwałki | @54.1,22.93 | -
Augustów | @53.843,22.979 | -
Grajewo | @53.648,22.455 | 1939-09-07..1939-09-25
Zambrów | @52.985,22.243 | 1939-09-10..1939-09-27
Stolp | @54.46,17.03 | <..>
Bütow | @54.17,17.49 | <..>
Gdynia | | 1939-09-14..>
# Oksywie and the Hel garrison continued resisting after Gdynia fell.
Kępa Oksywska | @54.574,18.55 | 1939-09-19..>
Hel | @54.608,18.8 | 1939-10-02..>
# The San split Przemyśl. The Germans kept the left bank after handing
# the old town to Soviet forces. The Galician oilfields also changed hands.
Sanok | @49.56,22.205 | 1939-09-09..>
Zasanie northern approaches | @49.817,22.748 | 1939-09-15..>
Przemyśl | | 1939-09-15..1939-09-28
Sambor | @49.52,23.2 | 1939-09-11..1939-09-26
Drohobycz | @49.35,23.51 | 1939-09-18..1939-09-24
Borysław | @49.286,23.421 | 1939-09-18..1939-09-24
Stryj | @49.26,23.85 | 1939-09-19..1939-09-22
~Uzhhorod | @48.62,22.3 | n
~Mukachevo | @48.44,22.72 | n
Brest | Brest, Belarus | 1939-09-14..1939-09-22
Białystok | | 1939-09-15..1939-09-22
Kutno | | 1939-09-16..>
Lublin | | 1939-09-18..>
Warsaw | | 1939-09-28..>
Modlin | Modlin Fortress | 1939-09-29..>
Chełm | | -
Biała Podlaska | @52.03,23.12 | -
Kock | | 1939-10-06..>
# --- Taken by the Soviet Union
Wilno | Vilnius | -
Grodno | | -
Pińsk | Pinsk | -
Kowel | Kovel | -
Łuck | Lutsk | -
Lwów | Lviv | -
Tarnopol | Ternopil | -
Stanisławów | Ivano-Frankivsk | -
`,
};
