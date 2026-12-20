import type { TheatreSource } from './types';

/**
 * The June armistice ends the military campaign. The two Norwegian records
 * in occupations.ts carry the fully occupied mainland beyond the mesh.
 * In Finnmark, a German withdrawal could precede an Allied arrival by weeks.
 */
export const WW2_NORWAY: TheatreSource = {
  id: 'ww2-norway',
  name: 'Invasion, occupation and liberation of Norway',
  war: 'Second World War',
  conflictId: 'conflict-world-war-ii',
  sideA: 'Germany',
  sideB: 'Norway and the Allies',
  start: '1940-04-09',
  end: '1945-05-08',
  horizonDays: 8,
  maxEdgeKm: 420,
  colorA: 'germany',
  colorB: 'allies',
  politiesA: '^$',
  politiesB: '^norway$',
  note: 'The northern campaign ended on 10 June 1940. German garrisons arrived later in some places. The retreat across Finnmark left large areas between the armies. West of the Tana, dates are estimates of the withdrawal or the first confirmed Norwegian presence. Remaining German control ended on 8 May 1945.',
  sources: [
    'https://snl.no/kampene_i_Midt-_og_Nord-Norge_i_1940',
    'https://snl.no/slaget_om_Narvik',
    'https://snl.no/Ivar_Hyldmo',
    'https://stadnamn.kartverket.no/fakta/807437',
    'https://malselvhistorielag.no/documents/PDFFileListDiverseHistorisk/Krigshistorisk_Landskap_-_monumenter.pdf#page=4',
    'https://www.regjeringen.no/no/dokumenter/nou-1998-12/id375416/?ch=7',
    'https://fauskeslektshistorielag.no/Lokalhistorie/fauske%25252525252520under%252525252525202.%25252525252520verdenskrig/da-krigen-kom-til-fauske.html',
    'https://www.sulisavisa.no/historielag/Bibliotk/Fra%20krig%20til%20krise.pdf#page=5',
    'https://www.arkivportalen.no/api/digital-asset/download/no-AIN_arkiv_000000168647-2.pdf#page=4',
    'https://krigsseilerregisteret.no/sjofolk/48388',
    'https://snl.no/Norges_forsvar_under_andre_verdenskrig',
    'https://snl.no/frigj%C3%B8ringen_av_%C3%98st-Finnmark_under_andre_verdenskrig',
    'https://snl.no/Operasjon_Nordlicht',
    'https://snl.no/Lyngenlinjen',
    'https://www.tandfonline.com/doi/full/10.1080/13518046.2021.1992707',
    'https://www.varangermuseum.no/vadso-for-krigen/',
    'https://osthavet.no/historie/2019/10/30/75-ar-siden-de-siste-tyske-soldatene-forlot-vardo/',
    'https://snefjellet.no/tana/hosten1944/',
    'https://www.regjeringen.no/no/dokumenter/nou-1998-12/id375416/?ch=26',
    'https://munin.uit.no/bitstream/handle/10037/33595/thesis.pdf?isAllowed=y&sequence=8#page=144',
    'https://munin.uit.no/bitstream/10037/2507/2/thesis.pdf#page=43',
    'https://fala.no/Dokumentasjon/protect-sapmi-d20-del1-inngrepskartlegging-2021.pdf#page=36',
    'https://nordkapp.club/21-evakueringstid/',
    'https://en.wikipedia.org/wiki/Norwegian_campaign',
    'https://en.wikipedia.org/wiki/German_occupation_of_Norway',
    'https://en.wikipedia.org/wiki/Liberation_of_Finnmark',
    'https://en.wikipedia.org/wiki/Battle_of_Vinjesvingen',
  ],
  places: `
# --- Landings of 9 April 1940
Oslo | @59.91,10.75 | 1940-04-09..1945-05-08
Kristiansand | @58.15,8.0 | 1940-04-09..1945-05-08
Arendal | @58.46,8.77 | 1940-04-09..1945-05-08
Egersund | @58.45,6.0 | 1940-04-09..1945-05-08
Stavanger | @58.97,5.73 | 1940-04-09..1945-05-08
Bergen | @60.39,5.32 | 1940-04-09..1945-05-08
Trondheim | @63.43,10.4 | 1940-04-09..1945-05-08
Narvik | @68.44,17.43 | 1940-04-09..1940-05-28, 1940-06-08..1945-05-08
# The Bjerkvik landings preceded the recapture of Narvik. Dietl still held
# Bjørnfjell on the railway to Sweden while the Allies held the port.
Bjerkvik | @68.556,17.554 | 1940-04-09..1940-05-13, 1940-06-10..1945-05-08
Bjørnfjell station | @68.432,18.073 | 1940-04-16..1945-05-08
Fossbakken | @68.689,17.981 | 1940-06-10..1945-05-08
# The eastern flank of the Narvik fighting ran up to Sweden. Keep the
# Norwegian rear in Bardu from inheriting Dietl's Bjørnfjell position.
# Innset and the ground south of Altevatn extend this regional control,
# without implying any local surrender before the general armistice.
Setermoen | @68.859,18.346 | 1940-06-10..1945-05-08
~Bardu at Innset | @68.659,18.812 | 1940-06-10..1945-05-08
~Bardu south of Altevatn | @68.520,19.350 | 1940-06-10..1945-05-08
Skjomnes | @68.400,17.271 | 1940-06-10..1945-05-08
# --- The south and the valleys, April and May
Haugesund | @59.41,5.27 | 1940-04-11..1945-05-08
Fredrikstad | @59.22,10.93 | 1940-04-12..1945-05-08
Halden | @59.12,11.39 | 1940-04-13..1945-05-08
Kongsberg | @59.67,9.65 | 1940-04-13..1945-05-08
Hønefoss | @60.17,10.26 | 1940-04-14..1945-05-08
Kongsvinger | @60.19,12.0 | 1940-04-16..1945-05-08
Hamar | @60.79,11.07 | 1940-04-18..1945-05-08
Elverum | @60.88,11.56 | 1940-04-18..1945-05-08
Lillehammer | @61.12,10.47 | 1940-04-21..1945-05-08
Steinkjer | @64.01,11.5 | 1940-04-22..1945-05-08
Voss | @60.63,6.42 | 1940-04-26..1945-05-08
Geilo | @60.53,8.21 | 1940-04-28..1945-05-08
Fagernes | @60.99,9.23 | 1940-04-29..1945-05-08
Røros | @62.57,11.38 | 1940-04-30..1945-05-08
Støren | @63.04,10.28 | 1940-04-30..1945-05-08
Dombås | @62.07,9.12 | 1940-04-30..1945-05-08
Florø | @61.6,5.03 | 1940-05-01..1945-05-08
Sogndal | @61.23,7.1 | 1940-05-01..1945-05-08
Åndalsnes | @62.57,7.69 | 1940-05-02..1945-05-08
Molde | @62.74,7.16 | 1940-05-02..1945-05-08
Kristiansund | @63.11,7.73 | 1940-05-02..1945-05-08
Ålesund | @62.47,6.15 | 1940-05-03..1945-05-08
Rjukan | @59.88,8.59 | 1940-05-03..1945-05-08
Vinjesvingen | @59.62,7.81 | 1940-05-05..1945-05-08
Namsos | @64.47,11.5 | 1940-05-04..1945-05-08
Grong | @64.46,12.31 | 1940-05-05..1945-05-08
# --- Northwards to Narvik
Brønnøysund | @65.47,12.21 | 1940-05-10..1945-05-08
Mosjøen | @65.84,13.19 | 1940-05-11..1945-05-08
Mo i Rana | @66.31,14.14 | 1940-05-18..1945-05-08
Rognan | @67.100,15.391 | 1940-05-27..1945-05-08
Fauske | @67.26,15.39 | 1940-05-29..1945-05-08
Røsvik | @67.478,15.462 | 1940-05-30..1945-05-08
Bodø | @67.28,14.4 | 1940-06-01..1945-05-08
# Sulitjelma's mine history gives June only. Use the general surrender
# for this inland limit. The small relief patrol crossing the mountains
# above Hellmobotn did not connect the two German forces before then.
~Sulitjelma district | @67.138,16.045 | 1940-06-10..1945-05-08
~Hellmobotn | @67.814,16.516 | 1940-06-10..1945-05-08
Lødingen | @68.414,15.996 | 1940-06-10..1945-05-08
Harstad | @68.8,16.54 | 1940-06-09..1945-05-08
Svolvær | @68.23,14.57 | 1940-06-10..1945-05-08
Bardufoss | @69.06,18.54 | 1940-06-10..1945-05-08
Tromsø | @69.65,18.96 | 1940-06-10..1945-05-08
Skibotn | @69.39,20.27 | 1940-06-10..1945-05-08
# --- Soviet offensive. A German departure and the arrival of Allied
# troops are distinct events, especially on the Varanger peninsula.
Korpfjellet | @69.56029,30.86858 | 1940-06-10..1944-10-19
Tårnet | @69.67416,30.44282 | 1940-06-10..1944-10-22
Bjørnevatn | @69.66733,29.98761 | 1940-06-10..1944-10-24
Kirkenes | @69.73,30.05 | 1940-06-10..1944-10-25
Neiden | @69.69583,29.3775 | 1940-06-10..1944-10-27
Vadsø | @70.07,29.75 | 1940-06-10..1944-10-28
Vardø | @70.37,31.11 | 1940-06-10..1944-10-31
Tana bru | @70.19833,28.19944 | 1940-06-10..1944-11-06
# --- The withdrawal west of Tana. Dates in November and early December
# approximate local withdrawals across the coast and inland plateau.
Honningsvåg | @70.98,25.97 | 1940-06-10..1944-11-15
Lakselv | @70.05,24.97 | 1940-06-10..1944-11-20
Kautokeino | @69.01,23.04 | 1940-06-10..1944-12-01
# Extend the Kautokeino estimate to the southern corner of the district.
# This is an interpolation point, without an independently dated transfer.
~Kautokeino border | @68.718,22.376 | 1940-06-10..1944-12-01
Karasjok | @69.47,25.51 | 1940-06-10..1944-12-01
Hammerfest | @70.66,23.68 | 1940-06-10..1945-02-10
# Norwegian troops still encountered German patrols outside Alta in April.
# The report of 30 April confirms Norwegian troops in both localities.
Alta | @69.97,23.27 | 1940-06-10..1945-04-30
Repparfjord | @70.47,24.27 | 1940-06-10..1945-04-30
# --- Cut the Norwegian theatre off at Sweden, Finland and Petsamo.
# The Finnish and Soviet campaigns are mapped separately.
Strömstad | @58.94,11.17 | n
Ed | @58.912,11.93 | n
Årjäng | @59.39,12.13 | n
Charlottenberg | @59.885,12.302 | n
Torsby | @60.134,13.009 | n
Sysslebäck | @60.729,12.87 | n
Sälen | @61.16,13.268 | n
Idre | @61.86,12.727 | n
Funäsdalen | @62.546,12.54 | n
Storlien | @63.316,12.106 | n
Gäddede | @64.504,14.143 | n
Tärnaby | @65.71,15.267 | n
Arjeplog | @66.05,17.89 | n
Kvikkjokk | @66.951,17.72 | n
~Riksgränsen | @68.43,18.12 | n
Abisko | @68.35,18.83 | n
Karesuando | @68.44,22.49 | n
Kilpisjärvi | @69.05,20.8 | n
Hetta | @68.385,23.64 | n
Inari | @68.906,27.03 | n
Utsjoki | @69.905,27.03 | n
Nuorgam | @70.08,27.87 | n
Näätämö | @69.67,29.1 | n
Boris Gleb | @69.65,30.13 | n
Kolosjoki | @69.41,30.22 | n
Liinahamari | @69.64,31.34 | n
`,
};
