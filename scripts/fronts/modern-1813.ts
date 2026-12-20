import type { TheatreSource } from './types';

export const GERMAN_CAMPAIGN: TheatreSource = {
  id: 'german-campaign-1813',
  name: 'German campaign from the Elbe to Leipzig and Hanau',
  war: 'War of the Sixth Coalition',
  conflictId: 'conflict-napoleonic-wars',
  sideA: 'France and its allies',
  sideB: 'Sixth Coalition',
  start: '1813-04-01',
  end: '1813-11-11',
  horizonDays: 3,
  maxEdgeKm: 185,
  colorA: 'france',
  colorB: 'germany',
  politiesA:
    '^(french empire|kingdom of (westphalia|saxony)|grand duchy of (hesse|berg|frankfurt$)|duchy of anhalt-)',
  politiesB: '^(kingdom of prussia|russian empire|austrian empire)$',
  sources: [
    'https://www.lagis-hessen.de/en/subjects/browse/current/87/section/0/sn/edb',
    'https://www.napoleon.org/en/history-of-the-two-empires/timelines/38920/',
    'https://www.napoleon-empire.org/en/battles/campaign-saxony-1813-day-by-day.php',
    'https://www.historyofwar.org/articles/war_of_liberation_1813.html',
    'https://www.historyofwar.org/articles/combat_weissenfels.html',
    'https://www.historyofwar.org/articles/battles_lutzen_1813.html',
    'https://www.historyofwar.org/articles/campaign_leipzig.html',
    'https://www.historyofwar.org/articles/battles_leipzig_16_october.html',
    'https://www.historyofwar.org/articles/battles_dennewitz.html',
    'https://www.historyofwar.org/articles/battles_grossbeeren.html',
    'https://www.retrobibliothek.de/retrobib/seite.html?id=110309',
    'https://geschichtsbuch.hamburg.de/epochen/franzosenzeit/',
    'https://halle.de/kultur-tourismus/stadtgeschichte/chronik',
    'https://ufdcimages.uflib.ufl.edu/AA/00/09/81/76/00421/1813121101.pdf#page=3',
    'https://www.archiv.sachsen.de/archiv/bestand.jsp?bestandid=11267',
    'https://www.historyofwar.org/articles/siege_dresden.html',
    'https://www.historyofwar.org/articles/siege_torgau.html',
    'https://www.historyofwar.org/articles/battles_leipzig_19_october.html',
    'https://www.historyofwar.org/articles/battles_katzbach.html',
    'https://www.historyofwar.org/articles/combat_bischofswerda.html',
    'https://www.historyofwar.org/articles/battles_hanau.html',
    'https://de.wikipedia.org/wiki/Generalgouvernement_Frankfurt',
    'https://archivdatenbank.gsta.spk-berlin.de/midosasearch-gsta/MidosaSEARCH/i_ha_rep_172/xml/inhalt/1e46c504-9832-4bd7-895b-150c64e3cb7c.htm',
    'https://stadtarchiv-aschaffenburg.de/wp-content/uploads/2019/04/Mitteilungen_2_4_09_1988.pdf#page=23',
    'https://www.e-rara.ch/download/pdf/25726916.pdf#page=11',
    'https://jlupub.ub.uni-giessen.de/server/api/core/bitstreams/946251b9-2355-4ad1-8774-1457d42559cb/content#page=1',
    'https://upload.wikimedia.org/wikipedia/commons/7/7e/The_Leipzig_campaign%2C_1813_%28IA_cu31924024321782%29.pdf#page=187',
    'https://www.degruyterbrill.com/document/doi/10.1515/mgzs-2016-0099/pdf#page=1',
    'https://www.historyofwar.org/articles/battles_kulm.html',
    'https://www.historyofwar.org/articles/combat_peterswalde.html',
    'https://www.historyofwar.org/articles/combat_nollendorf.html',
    'https://www.historyofwar.org/articles/siege_hamburg.html',
  ],
  note: 'Field positions in Germany and Silesia from April to the surrender of Dresden. Held ground during the summer armistice is approximate. Several French fortresses remained isolated after Leipzig and held out into 1814.',
  places: `
# Eugène had fallen back to the Elbe before April. Isolated French
# garrisons remained on the Oder. Spandau surrendered on 24 April.
Berlin | @52.517,13.405 | -
Spandau citadel | @52.542,13.212 | <..1813-04-24
Küstrin fortress | @52.578,14.637 | <..>
Stettin fortress | @53.426,14.552 | <..>
Glogau fortress | @51.665,16.094 | <..>
Frankfurt an der Oder | @52.343,14.551 | -
Landsberg an der Warthe | @52.732,15.24 | -
Posen | @52.408,16.934 | -
Kalisch | @51.762,18.09 | -
Schweidnitz | @50.844,16.488 | -
Neisse | @50.473,17.333 | -
Glatz | @50.438,16.653 | -
Magdeburg fortress | @52.129,11.629 | <..>
Wittenberg fortress | @51.866,12.644 | <..>
# Thielmann refused entry to both armies until the Saxon king admitted the French.
# The garrison was still inside Torgau at the close of this reconstruction.
~French access to Torgau | @51.56,13.005 | 1813-05-10..>
Hamburg | @53.55,9.992 | 1813-05-30..>
Schwerin | @53.63,11.416 | -
Strelitz | @53.332,13.097 | -
Rostock | @54.089,12.137 | -

# The Saale crossings, Lauriston at Leipzig, then the French advance to the Spree.
# The city chronology dates the withdrawal from Halle to May 2.
Weißenfels | @51.202,11.971 | 1813-04-29..1813-10-21
Halle an der Saale | @51.482,11.969 | 1813-05-02..1813-10-12
Leipzig | @51.34,12.375 | 1813-05-02..1813-10-19
Dresden | @51.052,13.738 | 1813-05-08..1813-11-11
Bautzen | @51.182,14.424 | 1813-05-20..1813-09-12
# The Silesian army's report places the retreat from Görlitz on the 9th,
# the entry into Hochkirch on the 10th and the evacuation of Bautzen on the 12th.
~Hochkirch heights | @51.149,14.571 | 1813-05-22..1813-09-10
~Görlitz Neisse crossing | @51.156,14.995 | 1813-05-23..1813-09-09
# Macdonald's army fell back across the Bober after the Katzbach.
~Bunzlau crossing | @51.262,15.55 | 1813-05-25..1813-08-27
~Plagwitz east of the Bober | @51.113,15.614 | 1813-08-21..1813-08-29
~Katzbach west bank | @51.145,16.112 | 1813-05-27..1813-08-26

# The attacks on Berlin failed. These are forward positions only.
~Reynier at Großbeeren | @52.354,13.304 | 1813-08-23..1813-08-24
~Reynier at Gölsdorf | @51.947,12.972 | 1813-09-06..1813-09-07
# On the Bohemian approaches the fighting moved back and forth across the passes.
Teplitz | @50.64,13.824 | -
~Vandamme at Kulm | @50.713,13.957 | 1813-08-29..1813-08-30
~Peterswalde heights | @50.786,13.977 | 1813-09-11..1813-09-14, 1813-09-16..1813-09-19

# Blücher crossed the Elbe in October. Outside Leipzig the northwestern
# approaches were lost three days before the city itself.
Wartenburg crossing | @51.811,12.782 | <..1813-10-03
~Möckern outside Leipzig | @51.367,12.346 | 1813-05-02..1813-10-16
~Probstheida | @51.301,12.431 | 1813-05-02..1813-10-19

# The retreat west. Erfurt remained a French fortress. Wrede's troops
# recovered Hanau on the afternoon of October 31 after a brief French entry.
Erfurt citadel | @50.98,11.018 | <..>
Fulda | @50.554,9.676 | <..1813-10-29
Hanau | @50.134,8.917 | <..1813-10-28
Frankfurt am Main | @50.111,8.682 | <..1813-11-02
Mainz | @50.001,8.271 | <..>
Koblenz | @50.359,7.595 | <..>
`,
};
