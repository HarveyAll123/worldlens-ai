import type { TheatreSource } from './types';

/**
 * Northern front only. Positions outside the capitals were often field
 * camps rather than permanent garrisons. The siege of Bilbao did not
 * transfer the city to the Carlists, even when outlying forts fell.
 */
export const CARLIST_NORTH: TheatreSource = {
  id: 'first-carlist-war-north',
  name: 'First Carlist War in the Basque provinces and Navarre',
  war: 'First Carlist War',
  conflictId: 'conflict-first-carlist-war',
  sideA: 'Carlists',
  sideB: 'Isabelinos and their allies',
  start: '1834-03-16',
  end: '1837-09-14',
  horizonDays: 4,
  maxEdgeKm: 78,
  colorA: 'carlists',
  colorB: 'spain',
  politiesA: '^$',
  politiesB: '^spain$',
  note: 'From the attempted capture of Vitoria to the battle of Andoain. The early front follows mobile columns and their mountain bases. For several towns the map uses a later documented position of the front, including the June 1835 advances and the November blockade of San Sebastián. Campaigns beyond the northern provinces are omitted.',
  sources: [
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/frente-norte-operaciones-de-zumalacarregui-en-1834/',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/andoain-14-ix-1837',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/ormaiztegi-03-i-1835',
    'https://www.ordizia.eus/es/ordizia/historia',
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-de-zumalacarregui-en-1835/',
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-de-villareal-julio-a-diciembre-de-1836/',
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-del-infante-sebastian-enero-a-mayo-de-1837/',
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-de-eguia-octubre-de-1835-a-julio-de-1836/',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/mendigorria-16-vii-1835',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/oriamendi-16-iii-1837',
    'https://museotik.euskadi.eus/historia/-/zumalakarregi-sitio-bilbao/',
    'https://itsasmuseoa.eus/wp-content/uploads/pdf/ITSASMEMORIA_5.pdf#page=437',
    'https://www.defensa.gob.es/documents/2073105/2077100/presencia_britanica_milicia_espanola.pdf/d97ca6e4-8a89-183b-9f49-806d5850f298?t=1749035745826#page=171',
    'https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-de-guergue-septiembre-de-1837-a-mayo-de-1838/',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/arlaban-24-v-1836?set_language=es',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/amescoas-19-24-iv-1835',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/irun-17-v-1837',
    'https://ondarea.hernani.eus/hernani/liburuak/2017.pdf#page=25',
    'https://www.zumalakarregimuseoa.eus/es/blog/el-sitio-de-ordizia?set_language=es',
    'https://www.eusko-ikaskuntza.eus/PDFAnlt/vasconia/vas10/10009036.pdf#page=4',
    'https://cofradia-anaka.com/Cofradia/Batallas%201833-1876/Cap1-3.htm',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/descarga-02-vi-1835',
    'https://legionetrangere.fr/la-fsale/actualites-de-la-fsale/4374-jean-balazuc-fiche-144-24-au-26-avril-1836-la-bataille-de-terapeguin.html',
    'https://www.boe.es/gazeta/dias/1835/01/14/pdfs/GMD-1835-14.pdf#page=3',
    'https://histagra.usc.gal/storage/publications/7Eq3MM0sJTJjpVuQdXmvhKnjFbGEZNCkrVY7o6ai.pdf#page=434',
    'https://amesete.es/wp-content/uploads/2026/11/AMESETE_RMOSF_CAB_SUBOf_LAUREADOS_ET.-v.2026-2.pdf#page=90',
    'https://www.zumalakarregimuseoa.eus/es/actividades/investigacion-y-documentacion/historia-del-siglo-xix-en-el-pais-vasco/batallas-y-acciones/luchana-24-xii-1836/',
  ],
  places: `
# The liberal garrisons of the four capitals and the supply roads to the Ebro.
Bilbao | @43.257,-2.924 | -
~Vitoria garrison | @42.847,-2.673 | -
Pamplona | @42.818,-1.644 | -
San Sebastián | @43.323,-1.981 | -
Miranda de Ebro | @42.686,-2.947 | -
Logroño | @42.466,-2.446 | -
Portugalete | @43.32,-3.019 | -
Castro Urdiales | @43.383,-3.217 | -
Puente la Reina | @42.672,-1.816 | -
Larraga | @42.556,-1.849 | -
Artajona | @42.589,-1.766 | -
Tafalla | @42.527,-1.674 | -
~French border at Hendaye | @43.357,-1.774 | n
~French border near Ainhoa | @43.307,-1.498 | n
~French border at Saint-Jean-Pied-de-Port | @43.163,-1.237 | n
# Zumalacárregui used the Améscoa valley as a base between sorties.
# In 1834 he withdrew from Vitoria the same day, leaving the garrison intact.
~Améscoa base at Zudaire | @42.771,-2.128 | <..>
~Approach to Vitoria | @42.847,-2.64 | 1834-03-16..1834-03-17
~Abárzuza | @42.727,-2.021 | 1834-03-29..1834-03-30
~Alsasua road | @42.894,-2.164 | 1834-04-22..1834-04-23
~Chinchetru | @42.85,-2.419 | 1834-10-27..1834-10-28
~Heights over Venta de Echávarri | @42.87,-2.502 | 1834-10-28..1834-10-29
~Mendaza slopes | @42.638,-2.248 | 1834-12-12..1834-12-13
~Arquijas bridge | @42.646,-2.413 | 1834-12-15..1834-12-16, 1835-02-05..1835-02-06
~Mutiloa ridge above Ormaiztegi | @43.031,-2.269 | 1835-01-02..1835-01-04
# The spring offensive and collapse of the interior garrisons.
Echarri-Aranaz | @42.909,-2.066 | 1835-03-19..>
~Artaza pass | @42.771,-2.109 | 1835-04-22..>
Treviño | @42.734,-2.747 | 1835-05-11..>
~Ordizia siege line | @43.049,-2.211 | 1835-05-25..>
Descarga pass | @43.092,-2.332 | 1835-06-02..>
Ordizia | @43.054,-2.179 | 1835-06-03..>
Tolosa | @43.137,-2.074 | 1835-06-03..>
# The museum dates the fall of Bergara, Eibar and Durango to the days
# following Ordizia. Carlist forces had passed Durango by the Bilbao siege.
~Bergara | @43.116,-2.413 | 1835-06-10..>
~Eibar | @43.184,-2.47 | 1835-06-10..>
~Durango | @43.169,-2.632 | 1835-06-10..>
# Two sieges in this reconstruction. The October batteries withdrew
# before Eguía began his renewed investment in November.
~Deusto | @43.271,-2.95 | 1835-06-10..1835-07-01
~Abando | @43.261,-2.935 | 1835-06-10..1835-07-01
~Begoña batteries | @43.259,-2.915 | 1835-06-12..1835-07-01
~Artagán | @43.259,-2.912 | 1836-10-23..1836-10-28
~Eguía at Galdácano | @43.23,-2.843 | 1836-11-05..1836-12-25
~Banderas batteries | @43.288,-2.962 | 1836-11-07..1836-12-25
~Fort Banderas | @43.282,-2.957 | 1836-11-09..1836-12-25
~Fort San Mamés | @43.264,-2.95 | 1836-11-10..1836-12-25
~Luchana bridge | @43.293,-2.971 | 1836-12-01..1836-12-25
# Don Carlos was in Mendigorría on the battle day. The Isabelinos made
# a brief incursion into Estella in November but withdrew via Montejurra.
~Moreno at Mendigorría | @42.623,-1.837 | 1835-07-16..1835-07-17
~Estella base from Guergué's departure | @42.67,-2.029 | 1835-08-08..1835-11-15, 1835-11-16..>
~Eguía above Montejurra | @42.636,-2.042 | 1835-11-16..1835-11-17
~Arlabán heights | @42.977,-2.571 | 1836-01-16..>
~Carlist woods near Mendíjur | @42.897,-2.513 | 1836-01-16..1836-01-17
~Carlist approach to Zubiri | @42.926,-1.513 | 1836-04-24..1836-04-27
# San Sebastián remained a liberal port. Use the November blockade to
# represent the surrounding lines, and the end of June as the upper bound
# on the earlier Carlist advance to the border. The Oriamendi redoubt changed
# hands twice in March. At Andoain the Oria separated the two armies.
~Ayete line | @43.303,-1.995 | 1835-11-23..1836-05-05
~Pasajes | @43.323,-1.928 | 1835-11-23..1836-05-29
~Oriamendi redoubt | @43.276,-1.979 | 1835-11-23..1837-03-15, 1837-03-16..1837-05-09
~Irún from end of June | @43.339,-1.79 | 1835-06-30..1837-05-17
~Fuenterrabía | @43.363,-1.793 | 1835-06-30..1837-05-18
~Hernani | @43.267,-1.976 | 1835-11-23..1837-05-09
~Andoain town | @43.22,-2.021 | 1835-11-23..1837-09-09, 1837-09-14..>
~Andoain west bank | @43.219,-2.029 | 1835-11-23..>
`,
};
