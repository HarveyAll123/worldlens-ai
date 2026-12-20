import type { TheatreSource } from './types';

/**
 * The Ligurian front and the Army of the Reserve in the spring of 1800.
 * The armistice ended the fighting before the agreed fortress transfers.
 */
export const MARENGO: TheatreSource = {
  id: 'marengo-1800',
  name: 'Genoa and the Marengo campaign',
  war: 'War of the Second Coalition',
  conflictId: 'conflict-war-second-coalition',
  sideA: 'French Republic and its allies',
  sideB: 'Austria and its allies',
  start: '1800-04-05',
  end: '1800-06-15',
  horizonDays: 4,
  maxEdgeKm: 135,
  colorA: 'france',
  colorB: 'austria',
  // Piedmont is a geographic underlay. The campaign supplies both armies' positions.
  politiesA: '^(french republic|ligurian republic|helvetic republic|cisalpine republic|piedmont)$',
  politiesB: '^(holy roman empire|austria|piedmont$)',
  note: 'The Austrian offensive on the Ligurian coast and the French advance across the Alps to Marengo. The map ends with the Convention of Alessandria, before the scheduled transfer of the Austrian fortresses. The fighting in Germany is outside this reconstruction.',
  sources: [
    'https://napoleon.org/histoire-des-2-empires/chronologies/la-deuxieme-campagne-ditalie-1800-1801-du-passage-du-grand-saint-bernard-au-traite-de-luneville/',
    'https://www.napoleon-empire.org/en/battles/second-campaign-italy-day-by-day.php',
    'https://www.napoleon-series.org/military-info/battles/1800/Italy/Marengo/MarengoBoudet.pdf#page=5',
    'https://www.historyofwar.org/articles/combat_var.html',
    'https://www.napoleon-empire.org/en/battles/genoa.php',
    'https://www.historyofwar.org/articles/battles_casteggio_montebello.html',
    'https://www.historyofwar.org/articles/combat_ivrea.html',
    'https://www.historyofwar.org/articles/battles_marengo.html',
    'https://www.historyofwar.org/articles/campaign_marengo.html',
    'https://www.historyofwar.org/articles/combat_chatillon.html',
    'https://www.fortedibard.it/complesso-monumentale/',
    'https://www.associazionidelrisorgimento.it/wp-content/uploads/2020/04/Focus_163_Turbigo.pdf#page=5',
    'https://fr.wikipedia.org/wiki/Chronologie_de_Nice',
    'https://savoie-savoue-savoy.com/wp-content/uploads/2018/04/La-maison-de-Savoie-de-1343-%C3%A0-1946.pdf#page=22',
    'https://genova.repubblica.it/cronaca/2017/08/18/news/l_assedio_di_savona_dell_aprile_1800_in_un_disegno_inedito-173342987/',
    'https://www.comune.alessandria.it/schede-informative/battaglia-marengo',
    'https://en.wikisource.org/wiki/Armistice_of_Marengo',
    'https://www.historyofwar.org/articles/battles_romano_chiusella.html',
    'https://www.historyofwar.org/articles/combat_borghetto.html',
    'https://www.e-rara.ch/download/pdf/20781244.pdf#page=48',
  ],
  places: `
# Melas split the coastal army at Cadibona. The Savona garrison remained
# in the Priamar fortress for another forty days after leaving the town.
Cadibona | @44.347,8.391 | <..1800-04-06
Savona | @44.308,8.481 | <..1800-04-07
~Priamar fortress | @44.304,8.485 | <..1800-05-16
~Monte Settepani | @44.24599,8.19823 | <..1800-04-12
# The garrison agreed terms on 4 June. Austrian troops entered on 5 June.
Genoa | @44.409,8.931 | <..1800-06-05
~Fort Sperone | @44.44057,8.9304 | <..1800-06-05
~Fort Richelieu | @44.42131,8.99155 | <..1800-06-05
~Ott north of the walls | @44.49,8.93 | -
~Ott east of the Bisagno | @44.435,9.043 | -
Gavi | @44.688,8.803 | -
Novi | @44.761,8.788 | -
# Suchet's retreat to the Var and return along the coast. Use the reunion
# at Finale on 7 June as the upper bound for the reopened coastal route.
Borghetto Santo Spirito | @44.112,8.241 | <..1800-05-02, 1800-06-07..>
Oneglia | @43.888,8.04 | <..1800-05-07, 1800-06-07..>
Nice | @43.698,7.27 | <..1800-05-12, 1800-05-29..>
Saint-Laurent-du-Var | @43.674,7.19 | <..>
Le Broc | @43.809,7.168 | <..>
Entrevaux | @43.949,6.811 | <..>
Col de Tende | @44.151,7.561 | <..1800-05-07, 1800-06-03..>
Cuneo | @44.389,7.546 | -
Ceva | @44.388,8.033 | -
# French bases and passes. The vanguard went ahead of Bonaparte.
Geneva | @46.201,6.148 | <..>
Lausanne | @46.52,6.632 | <..>
Martigny | @46.102,7.074 | <..>
Mont Cenis | @45.261,6.9 | <..>
~Great Saint Bernard hospice | @45.869,7.171 | <..>
~Saint-Rhémy | @45.836,7.183 | 1800-05-16..>
# Rickard dates the occupation of Aosta to 17 May. Fondation Napoléon
# places the advance guard there a day earlier.
Aosta | @45.737,7.319 | 1800-05-17..>
Châtillon | @45.75,7.616 | 1800-05-18..>
# Boudet's journal distinguishes the bypass via Albard and Donnas
# from the isolated Austrian garrison at the fort itself.
~Bard northern approach | @45.621,7.726 | 1800-05-19..>
Fort Bard | @45.609,7.745 | 1800-06-01..>
~Albard bypass | @45.61238,7.75951 | 1800-05-21..>
~Donnas | @45.602,7.771 | 1800-05-21..>
Ivrea | @45.468,7.875 | 1800-05-24..>
Romano Canavese | @45.385,7.867 | 1800-05-26..>
Turin | @45.072,7.686 | -
Chivasso | @45.19,7.886 | 1800-05-28..>
# Boudet reached Vercelli before Bonaparte's headquarters arrived on 30 May.
Santhià | @45.367,8.174 | 1800-05-27..>
Vercelli | @45.324,8.424 | 1800-05-28..>
Palestro | @45.303,8.534 | 1800-05-29..>
Novara | @45.447,8.622 | 1800-05-30..>
Galliate | @45.478,8.697 | 1800-05-31..>
Turbigo | @45.531,8.735 | 1800-05-31..>
Boffalora | @45.469,8.832 | 1800-06-01..>
Milan | @45.465,9.19 | 1800-06-02..>
Pavia | @45.185,9.16 | 1800-06-02..>
Lodi | @45.314,9.503 | 1800-06-04..>
Cremona | @45.134,10.022 | 1800-06-04..>
Mantua | @45.157,10.792 | -
# The Po crossings and the turn west. Marengo village fell the evening
# before the main battle. Melas still held the Bormida bridgehead.
~North bank opposite Piacenza | @45.072,9.694 | 1800-06-05..>
Piacenza | @45.053,9.692 | 1800-06-07..>
Belgioioso | @45.158,9.314 | 1800-06-06..>
Stradella | @45.075,9.301 | 1800-06-08..>
Casteggio | @45.013,9.125 | 1800-06-09..>
~Montebello heights | @44.999,9.102 | 1800-06-09..>
Voghera | @44.992,9.01 | 1800-06-12..>
San Giuliano Nuovo | @44.91,8.762 | 1800-06-13..>
Marengo | @44.887,8.68 | 1800-06-13..>
~Bormida bridgehead | @44.904,8.651 | -
Alessandria | @44.913,8.615 | -
Asti | @44.9,8.206 | -
`,
};
