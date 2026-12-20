import type { TheatreSource } from './types';
import { CARLIST_NORTH } from './early-carlist';
import { MARENGO } from './early-marengo';
import { JENA, ULM_AUSTERLITZ, WATERLOO } from './early-napoleonic';

const PENINSULAR: TheatreSource = {
  id: 'peninsular-war',
  name: 'Peninsular War',
  war: 'Napoleonic Wars',
  conflictId: 'conflict-napoleonic-wars',
  sideA: 'France and its allies',
  sideB: 'Portugal, Spain and Britain',
  start: '1807-11-19',
  end: '1814-05-28',
  horizonDays: 12,
  maxEdgeKm: 285,
  // Marches and ambushes only locate the opposing troops during the action.
  // A French column's departure does not establish a permanent Spanish post.
  temporaryPositions: [
    ['~Lefebvre at Durango'],
    ['~French advance at Bubierca'],
    ['~French advance at Cacabelos'],
    ['~Arlabán convoy road', '~Mina above the Arlabán road'],
    ['~Valletaux at Cogorderos', "~Taboada's line near Villamejil"],
    ['~Montserrat assault'],
    ['~Cervera French column leaving for Lleida', '~Lacy before Cervera university'],
    ['~French convoy at Osonilla', "~Durán's approach from the east"],
    ["~Mathieu's column in the Penedès", '~Copons at La Bisbal del Penedès'],
    ["~French camp at L'Esquirol"],
    ['~Retreat up the road to La Salut'],
  ],
  colorA: 'france',
  colorB: 'spain',
  politiesA: '^(french republic|french empire|kingdom of france)',
  politiesB: '^(spain|kingdom of portugal)$',
  note: 'Major garrisons and army positions. Spain initially allowed French transit to Portugal. The first occupation of Lisbon ends here with the Convention of Sintra. Positions between towns are approximate, especially in guerrilla areas. Brief raids are omitted. The withdrawal from Teruel is known to March 1813 only.',
  sources: [
    'https://ayamonte.es/wp-content/uploads/2022/05/XV-1.-A-Guerra-da-Independencia-no-Algarve-Antonio-Rosa-Mendes.pdf#page=3',
    'https://cm-castromarim.pt/site/sites/cm-castromarim.pt/files/catalogo_-_castro_marim_baluarte_defensivo_do_algarve.pdf#page=48',
    'https://www.illesbalears.cat/sites/espaisnaturalsprotegits/f/518718#page=15',
    'https://www.planete-napoleon.com/docs/1814_Orthez-Armee_des_Pyrenees.pdf#page=122',
    'https://www.gutenberg.org/cache/epub/69964/pg69964-images.html',
    'https://www.cultura.gob.es/ca/cultura/areas/archivos/mc/archivos/acv/actividades/doc-destacados/diario-basanta/puente-mayor.html',
    'https://www.agustinosvalladolid.es/estudio/investigacion/archivoagustiniano/archivofondos/archivo2007/archivo_2007_06.pdf#page=3',
    'https://www.tribunavalladolid.com/noticias/407232/valladolid-4-de-junio-de-1813-el-dia-en-que-termino-la-pesadilla-napoleonica',
    'https://www.emiliomartinserna.com/uploads/4/2/7/1/4271287/salamanca_ocupada_1808-1813_2.pdf#page=3',
    'https://revistasonline.inap.es/index.php/REALA/article/download/9364/9413#page=3',
    'https://www.realacademiatoledo.es/downloads/publicaciones_cont1/1669/talavera-en-el-transito-a-la-epoca-contemporanea.pdf#page=6',
    'https://www.consorciomerida.org/sites/default/files/general/archivos/HistMer_v2_cap19.pdf#page=25',
    'https://patrimoniomanzanares.es/prueba/',
    'https://gd.aragon.es/cgi-bin/IDOT/BRSCGI?CMD=VEROBJ&MLKOB=839716940707#page=129',
    'https://www.alhambra-patronato.es/elemento-del-mes/la-alhambra-durante-la-invasion-napoleonica',
    'https://lamarina.eldiario.es/2020/12/25/cuando-los-soldados-de-napoleon-fueron-derrotados-en-denia-durante-otro-terrible-diciembre/',
    'https://www.guerra-historia-publica.es/recursos/2017',
    'https://www.ddgi.cat/quiosc/recursos/publicacio/exemplarDigital/031-Hostalric.pdf#page=34',
    'https://mairie-le-perthus.com/fort-de-bellegarde/',
    'https://cerdanya.org/wp-content/uploads/2019/01/ART-I-PATRIMONI-FR.pdf#page=4',
    'https://en.wikipedia.org/wiki/Battle_of_Villafranca_(1809)',
    'https://www.historyofwar.org/articles/skirmish_lugo.html',
    'https://www.historyofwar.org/articles/battles_corunna.html',
    'https://en.wikipedia.org/wiki/Battle_of_the_Monterrey_Valley',
    'https://www.revistamilitar.pt/artigo/509',
    'https://sitioszaragoza.es/?jet_download=7f170abe78dc72a81c427c77c18c96ea861b4aff#page=2',
    'https://www.historyofwar.org/articles/siege_saguntum.html',
    'https://www.historyofwar.org/articles/siege_lerida_1810.html',
    'https://www.inh.cat/data/files/files/conquesta_montserrat.pdf#page=1',
    'https://www.boe.es/diario_gazeta/comun/pdf.php?do=1&p=1811%2F11%2F26%2Fpdfs%2FGEI-1811-154.pdf#page=4',
    'https://www.tardelcuende.es/node/9475',
    'https://www.boe.es/gazeta/dias/1813/08/07/pdfs/GRE-1813-100.pdf#page=5',
    'https://bisbalpenedes.com/web/historia/',
    'https://elrincondebyron.com/2020/05/17/accion-de-la-bisbal-del-penedes-17-de-mayo-de-1813/',
    'https://www.boe.es/diario_gazeta/comun/pdf.php?do=1&p=1814%2F06%2F18%2Fpdfs%2FGMD-1814-87.pdf#page=9',
    'https://www.boe.es/gazeta/dias/1811/09/19/pdfs/GMD-1811-262.pdf#page=4',
    'https://es.wikipedia.org/wiki/Batalla_de_Cogorderos',
    'https://www.boe.es/gazeta/dias/1811/06/20/pdfs/GEI-1811-82.pdf#page=3',
    'https://en.wikipedia.org/wiki/Battle_of_Arlab%C3%A1n_%281811%29',
    'https://www.historyofwar.org/battleindex_f.html',
    'https://www.historyofwar.org/articles/battles_oporto_1809_2.html',
    'https://www.historyofwar.org/articles/combat_peso_de_regoa.html',
    'https://www.historyofwar.org/articles/siege_burgos_1812.html',
    'https://www.historyofwar.org/articles/combat_casal_novo.html',
    'https://www.historyofwar.org/articles/combat_foz_de_arouce.html',
    'https://www.historyofwar.org/articles/action_cacabellos_defile.html',
    'https://www.historyofwar.org/articles/siege_hostalrich.html',
    'https://en.wikipedia.org/wiki/Siege_of_Tarragona_%281813%29',
    'https://www.historyofwar.org/articles/siege_fort_san_felipe_de_balaguer.html',
    'https://www.historyofwar.org/articles/battles_zornoza.html',
    'https://publicaciones.defensa.gob.es/media/downloadable/files/links/R/E/REVISTAS_PDF589.pdf#page=115',
    'https://www.gutenberg.org/cache/epub/60387/pg60387-images.html',
    'https://www.bilbao.eus/bld/bitstream/handle/123456789/31377/05.pdf?sequence=1#page=1',
    'https://egu.xunta.gal/es/termo/169974/pontesampaio-batalla-de',
    'https://www.worcestershireandmercianregimentmuseum.org/the-battle-of-orthez-27th-february-1814/',
    'https://www.historyofwar.org/articles/siege_olivenza_1811_1st.html',
    'https://www.historyofwar.org/articles/siege_olivenza_1811_2nd.html',
    'https://drac.cultura.gencat.cat/bitstream/handle/20.500.12368/1157/EL%20CASTILLO%20DE%20SAN%20FERNANDO%20DE%20FIGUERES.pdf?isAllowed=y&sequence=1#page=117',
    'https://empresa.gencat.cat/web/.content/20_-_turisme/publicacions/documents/arxius/Guerra-del-Frances_es.pdf#page=13',
    'https://servicios.elcorreo.com/especiales/guerra-de-la-independencia-1808/pdfs-anuales/1810.pdf#page=8',
    'https://www.revistaesmas.com/portada_ballesteros/Libro_Lopez_Ballesteros_Guerra_Independecia_Galicia.pdf#page=375',
    'https://en.wikipedia.org/wiki/Battle_of_the_Gebora',
    'https://ifc.dpz.es/recursos/publicaciones/38/05/_ebook.pdf#page=44',
    'https://www.historyofwar.org/articles/combat_villa_muriel.html',
    'https://www.eusko-ikaskuntza.eus/PDFAnlt/lankidetzan/23/23193218.pdf#page=11',
    'https://hoxe.vigo.org/movemonos/phistorico_reconquista.php?lang=es',
    'https://www.historyofwar.org/articles/siege_chaves_1809.html',
    'https://www.historyofwar.org/articles/combat_chaves.html',
    'https://www.historyofwar.org/articles/campaign_junot_portugal.html',
    'https://digital.library.mcgill.ca/napoleon/english/timeline-peninsular.htm',
    'https://en.wikipedia.org/wiki/Timeline_of_the_Peninsular_War',
    'https://www.historyofwar.org/articles/wars_peninsular.html',
    'https://www.nam.ac.uk/explore/peninsular-war',
    'https://www.historyofwar.org/articles/siege_cadiz.html',
    'https://napoctep.eu/en/colibri-6896/',
    'https://www.napoleon.org/en/history-of-the-two-empires/timelines/38920/',
    'https://www.historyofwar.org/articles/combat_sobral2.html',
    'https://pares.mcu.es/GuerraIndependencia/portal/viaje/cronologia/cronologia',
    'https://www.asociacionlossitios.com/wp-content/uploads/2023/07/Sitios_Peninsula-Iberica_1808-14.pdf#page=26',
    'https://archivohispalense.dipusevilla.es/1974/1974_175-175_2.pdf#page=11',
    'https://publicaciones.defensa.gob.es/media/downloadable/files/links/r/h/rhm_extra_1_2013.pdf#page=76',
    'https://api.pageplace.de/preview/DT0400.9781472802781_A26610050/preview-9781472802781_A26610050.pdf#page=9',
    'https://www.historyofwar.org/articles/combat_redinha.html',
    'https://www.historyofwar.org/articles/passage_of_misarella.html',
    'https://ifc.dpz.es/recursos/publicaciones/32/03/_ebook.pdf#page=47',
    'https://publicaciones.defensa.gob.es/media/downloadable/files/links/r/h/rhm_extra_1_2013.pdf#page=30',
    'https://oai.e-spacio.uned.es/server/api/core/bitstreams/c8b3ef4c-ce57-4a4d-aaad-aceb38b5c46d/content#page=173',
    'https://repositorio-aberto.up.pt/server/api/core/bitstreams/aee1d595-5424-4fd6-8719-dde62023591b/content#page=23',
    'https://publicaciones.defensa.gob.es/media/downloadable/files/links/m/e/memorial_infanteria_66.pdf#page=126',
  ],
  places: `
# Portugal. Separate Junot, Soult and Masséna, with no continuous French occupation.
~Beira Baixa crossing | @39.76,-6.94 | 1807-11-19..1807-11-24
~Abrantes march | @39.46,-8.2 | 1807-11-23..1807-11-28
Lisbon | @38.72,-9.14 | 1807-11-30..1808-08-30
# France's Spanish allies arrived first. Maurin replaced them on 22 February.
Faro | @37.015,-7.935 | 1808-01-22..1808-06-19
~Roliça | @39.31,-9.17 | 1808-08-17..1808-08-18
~Vimeiro | @39.18,-9.32 | 1808-08-21..1808-08-22
Chaves | @41.74,-7.47 | 1809-03-11..1809-03-25
~Braga advance | @41.55,-8.43 | 1809-03-20..1809-03-29
Porto | @41.15,-8.61 | 1809-03-29..1809-05-12
# Soult had already cut the bridge. His column reached Baltar on the evening of the 12th.
~Wellesley's south-bank position | @41.132,-8.609 | -
~Soult at Baltar | @41.192,-8.386 | 1809-05-12..1809-05-13
Almeida | @40.725,-6.906 | 1810-08-27..1811-05-10
~Buçaco western ridge | @40.38,-8.39 | -
~Sobral north | @39.024,-9.14 | 1810-10-12..1810-11-15
~Lines of Torres Vedras | @38.953,-9.174 | -
~Santarém winter quarters | @39.234,-8.686 | 1810-11-19..1811-03-06
~Pombal rearguard | @39.916,-8.628 | 1811-03-11..1811-03-12
~Ney at Casal Novo | @40.117,-8.5 | 1811-03-14..1811-03-15
~Ney on the Ceira | @40.117,-8.25 | 1811-03-15..1811-03-16
# Moore's retreat. The defenders fought at Lugo and Elviña before embarking.
~Soult before Lugo | @42.99,-7.541 | 1809-01-07..1809-01-09
Villafranca | @42.607,-6.808 | 1809-03-16..1809-03-17
~Mendizábal at Villafranca | @42.604,-6.816 | -
~Lugo British position | @43.012,-7.556 | -
~French ridge facing Elviña | @43.326,-8.409 | 1809-01-15..1809-01-18
~Moore's line at Elviña | @43.342,-8.413 | -
~A Coruña harbour | @43.369,-8.394 | -
~Soult in the Monterrei valley | @41.949,-7.439 | 1809-03-06..1809-03-08
~Trepa crossing | @41.968,-7.337 | 1809-03-06..1809-03-07
# Central and southern Spain
# Basanta records the two summers' withdrawals from Valladolid in 1812.
Valladolid | @41.652,-4.729 | 1808-11-13..1812-07-29, 1812-08-14..1812-09-07, 1812-10-29..1813-06-04
# The town changed hands before the last Salamanca forts capitulated.
Salamanca | @40.964,-5.664 | 1809-11-28..1812-06-17, 1812-11-15..1813-05-24
Talavera de la Reina | @39.961,-4.831 | 1808-12-11..1809-01-06, 1809-08-06..1812-12-03
# The 1809 garrison held the Alcazaba even when Spanish troops entered the town.
# Only dated spells shown for 1811. The November occupation was reported on the 11th.
~Mérida garrison on the Guadiana | @38.914,-6.347 | 1809-03-26..1809-06-13, 1811-03-10..1811-04-08, 1811-11-11..1811-12-30
Manzanares | @38.998,-3.372 | 1809-12-12..1812-06-24
# The Aragon account gives December 20 for the entry and only March
# for the withdrawal. April is the first month certainly clear.
Teruel | @40.344,-1.107 | 1809-12-20..1813-04-01
Granada | @37.177,-3.59 | 1810-01-28..1812-09-17
Madrid | @40.417,-3.704 | 1808-03-23..1808-08-01, 1808-12-04..1812-08-12, 1812-11-02..1813-05-27
# Wellington's siege guns overlooked the castle. Dubreton retained the citadel.
Burgos castle | @42.344,-3.706 | 1808-11-10..1813-06-13
~San Miguel hornwork | @42.349,-3.707 | 1808-11-10..1812-09-19, 1812-10-22..1813-06-13
~Burgos town | @42.34,-3.699 | 1808-11-10..1812-09-19, 1812-10-22..1813-06-13
Astorga | @42.458,-6.057 | 1810-04-22..1812-08-19
Ciudad Rodrigo | @40.598,-6.534 | 1810-07-10..1812-01-19
Badajoz | @38.88,-6.97 | 1811-03-11..1812-04-06
Olivenza | @38.684,-7.101 | 1811-01-22..1811-04-15
~Olivenza siege lines | @38.669,-7.092 | 1811-01-11..1811-04-09
~Soult's lines south of Badajoz | @38.861,-6.969 | 1811-01-26..1812-03-16
Seville | @37.39,-5.99 | 1810-02-01..1812-08-27
~Siege of Cádiz | @36.46,-6.155 | 1810-02-05..1812-08-24
Cádiz | @36.53,-6.29 | -
Tarifa | @36.015,-5.605 | -
Gibraltar | @36.14,-5.35 | -
# The Pyrenees and the Mediterranean. Forts can outlast the main army.
Vitoria | @42.846,-2.673 | <..1813-06-21
# Bilbao's municipal history dates the evacuation and re-entry in August 1812
# separately from the fighting at Bolueta and on the approaches to the town.
Bilbao | @43.257,-2.924 | 1808-08-16..1808-09-20, 1808-09-26..1808-10-11, 1808-11-01..1812-08-09, 1812-08-28..1812-09-08, 1812-12-31..1813-06-21
# Mina ambushed the marching column from both sides of the pass.
~Arlabán convoy road | @42.974,-2.575 | 1811-05-25..1811-05-26
~Mina above the Arlabán road | @42.974,-2.581 | -
~Taboada's line near Villamejil | @42.552,-6.047 | -
~Valletaux at Cogorderos | @42.539,-6.035 | 1811-06-23..1811-06-24
~French convoy at Osonilla | @41.585,-2.678 | 1811-11-30..1811-12-01
~Durán's approach from the east | @41.589,-2.653 | -
Vigo | @42.238,-8.723 | 1809-01-31..1809-03-28
~Lefebvre at Durango | @43.168,-2.634 | 1808-10-11..1808-11-01
~French advance at Bubierca | @41.315,-1.833 | 1808-11-29..1808-11-30
~French advance at Cacabelos | @42.599,-6.714 | 1809-01-03..1809-01-04
~Maucune at Casal do Eirigo | @42.673,-8.635 | 1809-04-27..1809-04-28
~Ney facing Ponte Sampaio | @42.353,-8.608 | 1809-06-07..1809-06-09
~Ponte Sampaio south bank | @42.343,-8.606 | -
Pamplona | @42.81,-1.65 | 1808-02-16..1813-10-31
San Sebastián | @43.32,-1.985 | 1808-03-05..1813-09-08
~First siege of Zaragoza, western approach | @41.651,-0.911 | 1808-06-15..1808-08-15, 1809-02-20..1813-07-11
~Lleida siege works | @41.601,0.675 | 1810-04-23..1814-02-14
~Saguntum siege line | @39.69,-0.288 | 1811-09-23..1814-05-22
Zaragoza | @41.655,-0.88 | 1809-02-20..1813-07-11
Girona | @41.98,2.824 | 1809-12-11..1814-03-10
# The blockade gave way to a French garrison, still present in May 1814.
~Hostalric siege lines and garrison | @41.753,2.646 | 1810-01-16..>
~Spanish route to Vic | @41.82,2.45 | -
~O'Donnell at La Bisbal | @41.961,3.038 | 1809-12-11..1810-09-14, 1810-09-15..1814-03-10
Figueras | @42.273,2.951 | 1808-03-18..1811-04-10, 1811-08-19..1814-05-27
~Figueres siege lines | @42.267,2.965 | 1808-03-18..1814-05-27
~Montserrat assault | @41.593,1.837 | 1811-07-25..1811-07-26
~Cervera French column leaving for Lleida | @41.667,1.251 | 1811-10-10..1811-10-11
~Lacy before Cervera university | @41.668,1.273 | -
# The 1813 engagement at La Bisbal del Penedès was south of Barcelona,
# distinct from the 1810 action at La Bisbal d'Empordà.
~Mathieu's column in the Penedès | @41.276,1.487 | 1813-05-17..1813-05-18
~Copons at La Bisbal del Penedès | @41.284,1.491 | -
~French camp at L'Esquirol | @42.035,2.369 | 1813-07-08..1813-07-09
~Retreat up the road to La Salut | @42.045,2.425 | 1813-07-09..1813-07-10
Barcelona citadel | @41.387,2.187 | 1808-02-29..1814-05-28
Lleida | @41.617,0.625 | 1810-05-14..1814-02-14
Tortosa | @40.814,0.522 | 1811-01-02..1814-05-18
Tarragona | @41.117,1.255 | 1811-06-28..1813-08-19
~Murray's investment west of Tarragona | @41.117,1.209 | 1811-06-28..1813-06-03, 1813-06-12..1813-08-19
Peñíscola | @40.36,0.407 | 1812-02-04..1814-05-25
Sagunto | @39.677,-0.277 | 1811-10-26..1814-05-22
Valencia | @39.47,-0.376 | 1812-01-09..1813-07-05
Dénia castle | @38.842,0.106 | 1812-01-19..1813-12-07
Alicante | @38.35,-0.48 | -
Cartagena | @37.6,-0.98 | -
# The Balearics stayed outside the fighting across the channel.
Ibiza | @38.909,1.436 | -
Palma | @39.57,2.65 | -
Bayonne | @43.49,-1.47 | <..>
~Orthez | @43.488,-0.771 | <..1814-02-27
~Soult's retreat towards Sault-de-Navailles | @43.55,-0.671 | <..1814-02-28
Perpignan | @42.698,2.894 | <..>
Fort de Bellegarde | @42.458,2.859 | <..>
Mont-Louis | @42.51,2.121 | <..>
# Soult halted at Castelnaudary. The Allied advance stopped short of him.
Castelnaudary | @43.318,1.955 | <..>
# Loverdo's bridgehead on the Tarn stood beyond Wellington's line.
Montauban | @44.018,1.355 | <..>
Toulouse | @43.604,1.444 | <..1814-04-12
`,
};

const WAR_1812: TheatreSource = {
  id: 'war-1812-great-lakes',
  name: 'War of 1812 on the Great Lakes',
  war: 'War of 1812',
  conflictId: 'conflict-war-of-1812',
  sideA: 'United States',
  sideB: 'Britain, Canadian militia and Indigenous allies',
  start: '1812-06-18',
  end: '1814-12-24',
  horizonDays: 4,
  maxEdgeKm: 175,
  colorA: 'usa',
  colorB: 'uk',
  politiesA: '^united states',
  politiesB: '^province of (upper|lower) canada',
  note: 'The Great Lakes frontiers through the signing of the Treaty of Ghent. Siege batteries, expedition landings and field positions are separate from the forts. The lines do not show naval control of the lakes.',
  sources: [
    'https://www.in.gov/history/about-indiana-history-and-trivia/indiana-almanac/',
    'https://www.nps.gov/places/river-raisin.htm',
    'https://www.nps.gov/articles/riverraisin.htm',
    'https://fortmeigs.org/a-history-of-fort-meigs/',
    'https://parks.ny.gov/visit/historic-sites/sackets-harbor-battlefield-state-historic-site?ms=home&ms=nav&ms=navso',
    'https://www.hmdb.org/m.asp?m=75733',
    'https://www.battlefields.org/learn/war-1812/battles/fort-ontario',
    'https://www.hydroone.com/abouthydroone/CorporateInformation/majorprojects/Longwood-to-Lakeshore/Documents/Final_ESR_LxL_Appendix_C2.pdf#page=82',
    'https://www.veterans.gc.ca/en/remembrance/memorials/canada/battle-malcolms-mills-plaque',
    'https://www.hmdb.org/m.asp?m=18093',
    'https://resources.ohiohistory.org/ohj/browse/displaypages.php?display%5B%5D=0023&display%5B%5D=34&display%5B%5D=48',
    'https://www.officialmilitaryribbons.com/pdf/publications/the_war_of_1812_the_canadian_theater_1813.pdf#page=31',
    'https://ss.sites.mtu.edu/mhugl/2017/10/21/fort-meigs-and-the-war-of-1812/',
    'https://en.wikipedia.org/wiki/Siege_of_Fort_Wayne',
    'https://www.battlefields.org/learn/articles/historical-significance-horse-island',
    'https://www.fortwayneparks.org/images/stories/Facilities/Fort_Wayne_Historical_Markers_complete.pdf#page=13',
    'https://en.wikipedia.org/wiki/Timeline_of_the_War_of_1812',
    'https://parks.canada.ca/lhn-nhs/on/fortgeorge/visit/guide?wbdisable=true',
    'https://parks.canada.ca/lhn-nhs/on/malden/culture/histoire-history',
    'https://www.canada.ca/en/department-national-defence/services/military-history/history-heritage/battle-honours-honorary-distinctions/niagara.html',
    'https://upload.wikimedia.org/wikipedia/commons/b/b6/History_of_the_United_States_of_America_during_the_first_administration_of_Thomas_Jefferson_%28to_the_second_administration_of_James_Madison%29_%28IA_cu31924092892680%29.pdf#page=145',
    'https://cdm17538.contentdm.oclc.org/digital/api/collection/p17538coll17/id/1734/download#page=1',
    'https://exhibits.library.brocku.ca/s/war-of-1812/page/military-engagements',
    'https://publications.gc.ca/collections/collection_2017/pc/R62-492-1980-eng.pdf#page=52',
    'https://historyoftoronto.ca/history/overview2',
    'https://history.army.mil/Research/Reference-Topics/Army-Campaigns/Brief-Summaries/War-of-1812-Campaigns/',
    'https://www.archives.gov.on.ca/en/education/lessons/Gr7_1812_Advantage_Kit_En.pdf#page=13',
  ],
  places: `
# Detroit River. The British destroyed Fort Amherstburg before Harrison arrived.
Fort Detroit | @42.33,-83.05 | <..1812-08-16, 1813-09-29..>
Sandwich | @42.299,-83.076 | 1812-07-12..1812-08-08, 1813-09-29..>
Amherstburg | @42.107,-83.112 | 1813-09-27..>
~Thames battlefield | @42.554,-81.934 | 1813-10-05..1813-10-06
# US troops held Frenchtown for four days between the two River Raisin battles.
Frenchtown | @41.914,-83.378 | <..1812-08-16, 1813-01-18..1813-01-22, 1813-09-29..>
~Procter's approach north of the Raisin | @41.936,-83.375 | <..1812-08-16, 1813-09-29..>
# British batteries across the Maumee and forces besieging forts which never fell.
~Maumee rapids | @41.557,-83.652 | <..>
~Fort Meigs north-bank batteries | @41.568,-83.66 | <..1813-04-28, 1813-05-09..>
~Fort Meigs southeast battery | @41.55,-83.647 | <..1813-05-03, 1813-05-09..>
~Fort Wayne | @41.08,-85.14 | <..>
~Fort Wayne eastern stockade | @41.08,-85.129 | <..>
~Fort Wayne siege at the river forks | @41.088,-85.129 | <..1812-09-05, 1812-09-12..>
~Fort Stephenson | @41.347,-83.116 | <..>
~Procter's approach to Fort Stephenson | @41.352,-83.121 | <..1813-08-01, 1813-08-03..>
Sandusky | @41.45,-82.71 | <..>
Cleveland | @41.5,-81.69 | <..>
Erie | @42.129,-80.085 | <..>
# Niagara frontier. Fort Niagara itself was in British hands at the peace.
~Fort Niagara | @43.263,-79.064 | <..1813-12-19
~Fort George | @43.246,-79.061 | 1813-05-27..1813-12-10
~Stoney Creek encampment | @43.217,-79.767 | 1813-06-05..1813-06-06
~Beaver Dams | @43.124,-79.208 | -
Fort Erie | @42.894,-78.923 | 1814-07-03..1814-11-05
Chippawa | @43.057,-79.05 | 1814-07-05..1814-07-26
~Lundy's Lane heights | @43.09,-79.097 | -
Burlington Heights | @43.278,-79.896 | -
Brantford | @43.14,-80.27 | -
~American hilltop at Longwoods | @42.694,-81.705 | 1814-03-03..1814-03-05
~British approach from Delaware | @42.713,-81.659 | -
~McArthur at Malcolm's Mills | @43.029,-80.33 | 1814-11-06..1814-11-07
York (Upper Canada) | @43.652,-79.38 | 1813-04-27..1813-05-02
Kingston | @44.23,-76.48 | -
Buffalo | @42.88,-78.875 | <..>
Batavia | @42.998,-78.187 | <..>
Canandaigua | @42.875,-77.28 | <..>
Sackets Harbor | @43.948,-76.12 | <..>
# The British landed at Horse Island and advanced across the causeway.
~Sackets Harbor western approach | @43.942,-76.142 | <..1813-05-29, 1813-05-30..>
~Oswego and Fort Ontario | @43.468,-76.508 | <..1814-05-06, 1814-05-07..>
~Oswego Falls | @43.323,-76.416 | <..>
~British landing at Sandy Creek | @43.71,-76.196 | <..1814-05-30, 1814-05-31..>
~American ambush on Sandy Creek | @43.71,-76.18 | <..>
`,
};

const CRIMEA: TheatreSource = {
  id: 'crimea-sevastopol',
  name: 'Crimean War in western Crimea',
  war: 'Crimean War',
  conflictId: 'conflict-crimean-war',
  sideA: 'British, French, Ottoman and Sardinian allies',
  sideB: 'Russian Empire',
  start: '1854-09-14',
  end: '1855-09-09',
  horizonDays: 2,
  maxEdgeKm: 95,
  colorA: 'uk',
  colorB: 'russia',
  politiesA: '^$',
  politiesB: '^russian empire',
  note: 'The march from Kalamita Bay and siege of Sevastopol, using Gregorian dates. The Russian army evacuated the southern city but held the north shore.',
  sources: [
    'https://www.nam.ac.uk/explore/crimean-war',
    'https://militariamuseum.co.uk/wp-content/uploads/2022/08/Table-of-Battles-and-Engagements-of-the-Crimean-War.pdf#page=2',
    'https://upload.wikimedia.org/wikipedia/commons/0/0d/The_Economist_1854-10-14-_Vol_12_Iss_581_%28IA_sim_economist_1854-10-14_12_581%29.pdf#page=4',
    'https://www.gbps.org.uk/information/downloads/postage-stamps/Penny%20Red%20Stars%20Used%20Abroad%20-%20Mike%20Batty%20%2811th%20edition%2C%202024%29.pdf#page=182',
    'https://en.wikipedia.org/wiki/Yevpatoria',
    'https://www.rct.uk/collection/2500691/malakoff-from-the-mamelon',
    'https://www.nam.ac.uk/explore/battle-balaklava',
    'https://www.nam.ac.uk/explore/crimean-war?trk=public_post_comment-text',
  ],
  places: `
Yevpatoria | @45.191,33.373 | 1854-09-14..>
~Kalamita Bay landing | @45.054,33.589 | 1854-09-14..1854-09-20
~Bulganak camp | @44.953,33.621 | 1854-09-19..1854-09-20
~Alma heights | @44.824,33.659 | 1854-09-20..1854-09-23
~Kacha crossing | @44.773,33.654 | 1854-09-23..1854-09-24
~Belbek crossing | @44.696,33.647 | 1854-09-24..1854-09-25
~Mackenzie's farm | @44.635,33.683 | 1854-09-25..1854-09-26
Balaklava | @44.502,33.6 | 1854-09-26..>
~Sapun ridge | @44.552,33.58 | 1854-10-17..>
~Chersonese plateau | @44.573,33.452 | 1854-10-17..>
~Siege lines south | @44.579,33.537 | 1854-10-17..>
~Inkerman camp | @44.592,33.58 | 1854-10-17..>
~Causeway Heights eastern redoubts | @44.53,33.638 | 1854-10-17..1854-10-25
~Malakoff | @44.606,33.566 | 1855-09-08..>
~Great Redan | @44.602,33.554 | 1855-09-09..>
Sevastopol (south) | @44.614,33.524 | 1855-09-09..>
~North Fort | @44.637,33.534 | -
Inkerman | @44.612,33.613 | -
Chorgun | @44.55,33.68 | -
Bakhchysarai | @44.75,33.88 | -
Simferopol | @44.953,34.102 | -
Alushta | @44.676,34.406 | -
Yalta | @44.498,34.169 | -
Perekop | @46.16,33.69 | -
`,
};

const ZULU: TheatreSource = {
  id: 'anglo-zulu-1879',
  name: 'Anglo-Zulu War through the battle of Ulundi',
  war: 'Anglo-Zulu War',
  conflictId: 'conflict-anglo-zulu-war',
  sideA: 'British and colonial forces',
  sideB: 'Zulu Kingdom',
  start: '1879-01-11',
  end: '1879-07-04',
  horizonDays: 2,
  maxEdgeKm: 74,
  colorA: 'uk',
  colorB: 'zulu',
  politiesA: '^(colony of natal|transvaal colony)$',
  politiesB: 'zulu',
  note: 'The invasion columns, relief of Eshowe and advance on Ulundi. Camps and supply posts mark the British positions. The surrounding countryside often remained outside their control. The subsequent pursuit of Cetshwayo is omitted.',
  sources: [
    'https://www.nam.ac.uk/explore/zulu-war',
    'https://collection.nam.ac.uk/detail.php?acc=1972-03-1-11',
    'https://www.samilitaryhistory.org/lectures/rorkes.html',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=150',
    'https://www.anglozuluwar.com/images/Journal_21/Brit_Tactics_in_Zulu_War.pdf#page=8',
    'https://www.anglozuluwar.com/about-the-anglo-zulu-war-of-1879/',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=147',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=105',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=148',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=146',
    'https://www.anglozuluwar.com/images/Journal_21/Brit_Tactics_in_Zulu_War.pdf#page=3',
    'https://mapcarta.com/14353500',
    'https://mapcarta.com/14353514',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=258',
    'https://sahistory.org.za/article/zulu-kingdom-and-colony-natal',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=138',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=159',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=104',
    'https://sahistory.org.za/sites/default/files/archive-files/john_laband_historical_dictionary_of_the_zulu_wabook4me.org_.pdf#page=152',
    'https://mapcarta.com/14353490',
  ],
  places: `
# Northern column and convoy route. The Zulu overran the northern laager at Intombe.
Newcastle | @-27.757,29.933 | <..>
Utrecht | @-27.657,30.322 | <..>
Lüneburg | @-27.318,30.613 | <..>
Myer's Drift north bank | @-27.233,30.611 | <..1879-03-12, 1879-03-13..>
Tafelberg above the ford | @-27.201,30.647 | -
Khambula | @-27.693,30.673 | 1879-01-27..1879-05-05
Hlobane | @-27.699,30.95 | -
~Buller on Hlobane west | @-27.703,30.929 | 1879-03-28..1879-03-29
~AbaQulusi highlands | @-27.76,31.05 | -
# The central column lost its camp on 22 January but held Rorke's Drift.
Helpmekaar | @-28.435,30.407 | <..>
Rorke's Drift | @-28.358,30.537 | <..>
Isandlwana camp | @-28.356,30.652 | 1879-01-20..1879-01-22
Sihayo's stronghold | @-28.36,30.595 | 1879-01-12..1879-01-23
~Nqutu plateau | @-28.286,30.683 | -
~Nkandla forest | @-28.746,31.14 | -
# Natal coast, first invasion and the relief column.
Pietermaritzburg | @-29.608,30.379 | <..>
Durban | @-29.858,31.025 | <..>
Stanger | @-29.338,31.292 | <..>
~Fort Pearson | @-29.217,31.483 | <..>
~Tugela bridgehead | @-29.21,31.491 | 1879-01-12..>
~Nyezane crossing | @-28.951,31.543 | 1879-01-22..1879-01-23, 1879-04-03..1879-04-05
Fort Eshowe | @-28.908,31.461 | 1879-01-23..1879-04-04
~Gingindlovu laager | @-29.025,31.586 | 1879-04-01..1879-04-07
~Gingindlovu supply camp | @-29.04,31.586 | 1879-04-06..1879-04-21
~Lower Mhlathuze | @-28.807,31.856 | -
# The second invasion advanced via depots to the White Mfolozi.
Fort Newdigate | @-28.18154,30.86275 | 1879-06-06..>
Fort Marshall | @-28.373,30.89826 | 1879-06-18..>
~White Mfolozi crossing at Ulundi | @-28.328,31.397 | 1879-07-01..>
Ulundi | @-28.311,31.426 | 1879-07-04..>
~Mahlabathini heights | @-28.226,31.49 | -
~Black Mfolozi | @-28.101,31.705 | -
`,
};

export const EARLY_ADDITIONS: TheatreSource[] = [
  MARENGO,
  ULM_AUSTERLITZ,
  JENA,
  PENINSULAR,
  WAR_1812,
  WATERLOO,
  CARLIST_NORTH,
  CRIMEA,
  ZULU,
];
