import type { TheatreSource } from './types';

export const PACIFIC_WAR: TheatreSource = {
  id: 'war-of-the-pacific',
  name: 'Atacama and the coastal advance to Lima',
  war: 'War of the Pacific',
  conflictId: 'conflict-war-of-the-pacific',
  sideA: 'Chile',
  sideB: 'Peru and Bolivia',
  start: '1879-02-14',
  end: '1881-01-17',
  horizonDays: 4,
  maxEdgeKm: 215,
  colorA: 'chile',
  colorB: 'peru',
  politiesA: '^chile$',
  politiesB: '^(peru|bolivia)$',
  sources: [
    'https://www.memoriachilena.gob.cl/602/w3-article-96541.html',
    'https://www.memoriachilena.gob.cl/602/w3-article-693.html',
    'https://www.sociedadfilatelica.cl/pdf/chilefilatelico/213-214.pdf#page=12',
    'https://archivoybibliotecanacionales.org.bo/images/Contenido/Publicaciones/Anuarios/2022.pdf#page=21',
    'https://www.investigacion.patrimoniocultural.gob.cl/sites/www.investigacion.patrimoniocultural.gob.cl/files/2022-05/libro_tocopilla_es_un_paraiso_ctapa_baja%20%281%29.pdf#page=19',
    'https://www.ejercito.cl/descargas/desktop/NTE3#page=41',
    'https://www.scielo.cl/scielo.php?pid=S0719-09482021000100180&script=sci_arttext',
    'https://portalgeo.sernageomin.cl/sia/PDF_Complete/ficha_yacimiento_3088_24122014.pdf#page=2',
    'https://www.armada.cl/tradicion-e-historia/principales-acciones-navales/la-guerra-del-pacifico/asalto-y-toma-de-pisagua-2-de-noviembre-de-1879',
    'https://www.bibliotecanacional.gob.cl/sites/www.bibliotecanacional.gob.cl/files/2022-08/Tragedia%20Andina.pdf#page=200',
    'https://rdahayl.org/index.php/rdahayl/article/download/168/377?inline=1',
    'https://ejercito.cl/efemerides/efemerides-noviembre',
    'https://www.ejercito.cl/descargas/desktop/NzQ2#page=36',
    'https://es.wikipedia.org/wiki/Campa%C3%B1a_de_Tacna_y_Arica',
    'https://www.academiahistoriamilitar.cl/academia/wp-content/uploads/2022/01/BATALLA-DE-TACNA.-26-DE-MAYO-DE-1880.pdf#page=53',
    'https://es.slideshare.net/slideshow/francisco-machuca-las-cuatro-campaas-de-la-guerra-del-pacfico-tomo-3-1929/63750977',
    'https://es.wikipedia.org/wiki/Chara%C3%B1a',
    'https://www.peru-philatelic-study-circle.com/MO/ssl/Books/Ocupacion_de_Mollendo_Carlos_Nicoletti.pdf#page=7',
    'https://www.academiahistoriamilitar.cl/academia/wp-content/uploads/2021/11/Historia-Militar-de-Chile-Tomo-II_compressed.pdf#page=154',
    'https://es.wikipedia.org/wiki/Campa%C3%B1a_de_Lima',
    'https://www.sociedadfilatelica.cl/pdf/chilefilatelico/217-218.pdf#page=6',
    'https://congresoarqueologia.cultura.gob.pe/sites/default/files/acta/archivos/Actas%20del%20IX%20Congreso%20Nacional%20de%20Arqueolog%C3%ADa.pdf#page=334',
    'https://es.wikipedia.org/wiki/Ocupaci%C3%B3n_de_Lima',
  ],
  note: 'Coastal campaign from the landing at Antofagasta to the first Chilean entry into Lima. Lines approximate the limits of occupied ports and inland approaches across sparsely held desert. The naval blockade and subsequent Andean campaigns are outside this reconstruction.',
  places: `
# The opening landings preceded the April declaration of war against Peru.
# The Bolivian archive dates the occupation at Cobija to March 21.
Caldera | @-27.067,-70.82 | <..>
Copiapó | @-27.366,-70.331 | <..>
Chañaral | @-26.348,-70.622 | <..>
Taltal | @-25.407,-70.48 | <..>
Paposo | @-25.01,-70.46 | <..>
Antofagasta | @-23.65,-70.4 | 1879-02-14..>
Caracoles mining district | @-23.053,-68.99 | 1879-02-15..>
Cobija | @-22.56,-70.27 | 1879-03-21..>
Tocopilla | @-22.095,-70.2 | 1879-03-22..>
Calama | @-22.465,-68.93 | 1879-03-23..>

# The main force followed the first railway patrol to Dolores on Nov 6,
# well before the Allied counterattack on Nov 19. Iquique remained in
# Peruvian hands during the blockade and the May naval engagement.
Pisagua | @-19.599,-70.215 | 1879-11-02..>
Junín landing | @-19.67,-70.19 | 1879-11-02..>
Dolores railway station | @-19.667,-69.95 | 1879-11-06..>
Iquique | @-20.217,-70.15 | 1879-11-23..>

# Bolivian plateau and the Peruvian interior beyond the coastal campaign.
# These are geographic limits, not claims of individual garrisons.
~Laguna Colorada north shore | @-22.172,-67.818 | -
~Quetena Chico | @-22.193,-67.34 | -
San Pablo de Lípez | @-21.679,-66.644 | -
San Cristóbal | @-21.158,-67.176 | -
Pulacayo | @-20.385,-66.70 | -
Llica | @-19.85,-68.25 | -
Sabaya | @-19.02,-68.42 | -
Corque | @-18.351,-67.68 | -
Oruro | @-17.966,-67.11 | -
Viacha | @-16.65,-68.30 | -
# Machuca, vol. III, ch. II. Campero's column reached Bolivian ground
# at Charaña on 30 May 1880 and left for the Río Mauri on the 31st.
# This marks the inland side of the Tacna route throughout the campaign.
~Charaña | @-17.593,-69.446 | -
Desaguadero | @-16.565,-69.04 | -
Puno | @-15.841,-70.021 | -
Arequipa | @-16.4,-71.53 | -

# Use the main landing at Ilo, not the earlier railway reconnaissance.
# Mollendo was briefly occupied before the expedition re-embarked.
# The march on Tacna concentrated on the Sama by May 11.
Ilo | @-17.64,-71.34 | 1880-02-26..>
Mollendo | @-17.026,-72.014 | 1880-03-09..1880-03-12
Cerro Los Ángeles | @-17.151,-70.898 | 1880-03-22..>
~Sama valley camps | @-17.847,-70.54 | 1880-05-11..>
Tacna | @-18.01,-70.25 | 1880-05-26..>
Arica | @-18.48,-70.317 | 1880-06-07..>

# Separate landings north of the desert. Keep the two defensive lines
# south of Lima distinct from the subsequent entry into the capital.
Pisco | @-13.71,-76.204 | 1880-11-20..>
Curayacu | @-12.39,-76.773 | 1880-12-22..>
Lurín | @-12.274,-76.87 | 1880-12-23..>
San Juan | @-12.176,-76.956 | 1881-01-13..>
Chorrillos | @-12.175,-77.026 | 1881-01-13..>
Miraflores | @-12.122,-77.03 | 1881-01-15..>
Lima | @-12.047,-77.03 | 1881-01-17..>
Callao | @-12.06,-77.146 | 1881-01-17..>
Huancayo | @-12.067,-75.21 | -
Tarma | @-11.42,-75.69 | -
Canta | @-11.467,-76.624 | -
Matucana | @-11.845,-76.39 | -
Huancavelica | @-12.787,-74.973 | -
Ayacucho | @-13.16,-74.224 | -
`,
};
