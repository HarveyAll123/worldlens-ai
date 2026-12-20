import type { InlandHole } from './ohm-holes';

/**
 * Dates here bound gaps in the mapped coverage. They are not necessarily
 * dates of constitutional change. Each decision applies to the exact
 * inland loop only. Sample coordinates identify that loop, not a new border.
 */
export function earlyHolder(h: InlandHole): string | undefined {
  if (h.start >= '1900-01-01') return;
  const within = (from: string, until: string) => h.start >= from && h.end <= until;
  const borders = (name: string) => h.neighbors.includes(name);
  const at = (lon: number, lat: number) =>
    Math.abs(h.lon - lon) < 0.002 && Math.abs(h.lat - lat) < 0.002;
  const site = (...locations: [number, number][]) => locations.some(([x, y]) => at(x, y));

  // The remaining Burmese kingdom after the British annexation of Lower
  // Burma. Mandalay fell in November 1885, before formal annexation in 1886.
  // https://www.nam.ac.uk/explore/timeline-burma-army
  // https://www.nam.ac.uk/explore/third-burma-war
  if (
    within('1853-01-20', '1885-11-29') &&
    at(96.963, 21.282) &&
    borders('Manipur State') &&
    borders('Qing')
  )
    return 'Kingdom of Burma';

  // The core of Nepal within the post-Sugauli outline was already
  // Nepalese. The kingdom was larger before the 1816 settlement.
  // https://ifa.gov.np/media/publications/documents/200_Years_of_Nepal-Britain_Relations_A_Way_Forward.pdf#page=32
  if (within('1805-01-01', '1816-03-04') && at(82.231, 28.853) && borders('Awadh')) return 'Nepal';

  // The British controlled the coast before the Kandyan Convention.
  // https://www.archives.gov.lk/online-exhibits/path-to-freedom/1-1815-convention
  // https://tile.loc.gov/storage-services/public/gdc/00530392946/00530392946.pdf#page=25
  if (h.end === '1815-03-02' && at(80.742, 7.242) && borders('British Ceylon'))
    return 'Kingdom of Kandy';

  // This is the group of separate Khasi chiefdoms, not one princely state.
  // https://khadc.nic.in/archive/historical_background.html
  // https://khadc.nic.in/acts_rules_regulations_bills/misc/Khasi%20States%20and%20the%20Shillong%20Municipality.pdf#page=2
  if (within('1826-02-24', '1835-03-15') && at(91.433, 25.4) && borders('Company Raj'))
    return 'Khasi States';

  // The Lochner concession of June 1890 covered Barotseland. In the
  // north-east use the 1893 protectorate, not the earlier charter or
  // the creation of the combined Northern Rhodesia in 1911.
  // https://www.constitution.gov.zm/files/final_report_of_the_constitution_review_commission.pdf#page=104
  // https://www.constitution.gov.zm/files/initial_report_of_the_national_constitutional_conference.pdf#page=45
  if (within('1891-01-01', '1899-11-28') && at(24.429, -16.079) && borders('Portuguese Angola'))
    return 'Barotseland';
  if (
    within('1893-01-01', '1900-01-29') &&
    at(30.873, -11.636) &&
    borders('British Central Africa')
  )
    return 'North Eastern Rhodesia';

  // The Upper Ubangi sultanates on the north bank of the Mbomou came
  // under French protection in the 1890s. Follow the adjacent OHM
  // administration through the December 1899 reorganisation.
  // https://api.pageplace.de/preview/DT0400.9782336355801_A24327786/preview-9782336355801_A24327786.pdf#page=9
  // https://archivesdiplomatiques.diplomatie.gouv.fr/media/faee8287-d8a8-454b-8c4b-1a6b1a0d5d2b.pdf#page=15
  // https://alb-lang.org/library/read/37806
  if (
    within('1899-06-19', '1903-12-29') &&
    at(24.567, 5.422) &&
    borders('Congo Free State') &&
    borders('Sultanate of Dar al Kuti')
  ) {
    if (borders('Upper-Ubangi')) return 'Upper-Ubangi';
    if (borders('French Congo')) return 'French Congo';
  }

  // The protectorate initially included land south of the Molopo. The
  // Crown colony was proclaimed separately in September.
  // https://dailynews.gov.bw/news-detail/91516
  // https://open.uct.ac.za/bitstream/11427/23566/1/Peters_Margaret_T_British_1947.pdf#page=9
  if (
    within('1885-03-31', '1885-09-30') &&
    at(22.443, -27.212) &&
    borders('Bechuanaland Protectorate')
  )
    return 'Bechuanaland Protectorate';

  // Cape administration of Basutoland, 1871 to 1884.
  // https://repository.up.ac.za/bitstreams/4c32cdd3-3d6d-40df-aaee-3c79544d6f92/download#page=183
  // https://sahistory.org.za/article/lesotho-timeline
  if (within('1877-01-01', '1884-03-18') && at(28.175, -29.625) && borders('Cape Colony'))
    return 'Cape Colony';

  // Swaziland was administered under the 1894 convention without
  // incorporation into the South African Republic.
  // https://libsysdigi.library.illinois.edu/ilharvest/Africana/Books2011-05/469190/469190_1925/469190_1925_opt.pdf#page=4
  if (within('1897-01-01', '1902-05-31') && at(31.468, -26.696) && borders('Colony of Natal'))
    return 'Swaziland';

  // The two shrinking Araucanía outlines follow Chile's advance into
  // Mapuche territory. They do not imply a unified Mapuche government.
  // https://www.memoriachilena.gob.cl/602/w3-article-3630.html
  // https://www.memoriachilena.gob.cl/602/w3-article-96470.html
  if (
    within('1862-01-05', '1881-01-01') &&
    site([-72.13, -38.54], [-72.368, -38.896]) &&
    borders('Chile') &&
    borders('Argentina')
  )
    return 'Mapuche territory';

  // Carry the regional name used by the adjoining Marengo campaign.
  // Austrian and then French military control preceded French annexation.
  // https://www.museotorino.it/view/s/cc7902fbfcc041bdb47e567a47b2f55b
  // https://napoleon.org/en/history-of-the-two-empires/timelines/200-years-ago-1801-july-september/
  if (
    within('1800-01-01', '1802-09-11') &&
    site([8.093, 44.86], [8.039, 44.912]) &&
    borders('Ligurian Republic')
  )
    return 'Piedmont';

  // The Garfagnana enclaves stayed with Lucca until the republican
  // government was replaced in June 1805.
  // https://www.treccani.it/enciclopedia/lucca_%28Enciclopedia-Italiana%29/
  // https://www.treccani.it/enciclopedia/cesare-lucchesini_%28Dizionario-Biografico%29/
  if (
    within('1800-01-01', '1805-06-23') &&
    site([10.233, 44.15], [10.459, 44.192], [10.455, 44.1]) &&
    h.bbox[0] > 10
  )
    return 'Republic of Lucca';

  // The Swiss requests for Campione failed. It remained with Lombardy
  // during the changes of government in 1815 and 1859.
  // https://hls-dhs-dss.ch/fr/articles/007038/2003-08-26/
  // https://hls-dhs-dss.ch/fr/articles/006630/2011-03-24/
  if (at(8.967, 45.965) && borders('Switzerland')) {
    if (within('1815-09-07', '1816-05-01')) return 'Austrian Empire';
    if (within('1859-11-10', '1861-03-17')) return 'Kingdom of Sardinia';
  }

  // Tende and La Brigue were excluded from the 1860 cession of Nice.
  // https://patrimoines.savoie.fr/upload/docs/application/pdf/2025-04/la-rubrique-54_web_okok.pdf#page=27
  if (within('1860-03-24', '1861-03-17') && at(7.397, 44.123) && borders('Second French Empire'))
    return 'Kingdom of Sardinia';

  // The two Tuscan exclaves followed the interim government of 1859–60.
  // https://www.treccani.it/enciclopedia/toscana/
  if (
    within('1859-12-08', '1860-03-24') &&
    site([12.206, 43.795], [12.161, 43.889]) &&
    h.before.includes('Grand Duchy of Tuscany')
  )
    return 'United Provinces of Central Italy';

  // Neuchâtel remained a principality through the transfer from the
  // Prussian king to Berthier, before Oudinot entered in March.
  // https://hls-dhs-dss.ch/fr/articles/007397/2017-05-30
  if (within('1805-12-15', '1806-02-25') && at(6.681, 46.935) && borders('Swiss Confederation'))
    return 'Principality of Neuchâtel';

  // The two Neapolitan enclaves were detached by Napoleon from papal
  // government. A French annexation in Pontecorvo and Murat's later
  // intervention make the local name preferable through this interval.
  // https://comune.benevento.it/vivere-il-comune/la-storia/
  // https://www.treccani.it/enciclopedia/pontecorvo_%28Enciclopedia-Italiana%29/
  // https://comune.pontecorvo.fr.it/vivere-il-comune/territorio/cenni-storici/
  if (within('1809-05-17', '1815-06-09') && borders('Kingdom of Naples')) {
    if (at(14.791, 41.128)) return 'Principality of Benevento';
    if (at(13.656, 41.429)) return 'Pontecorvo';
  }

  // The lordship of Rhäzüns changed suzerain during the French occupation
  // of 1809–14. Céligny belonged to the restored Republic of Geneva.
  // https://hls-dhs-dss.ch/fr/articles/008080/2017-03-10/
  // https://hls-dhs-dss.ch/fr/articles/002892/2005-07-05/
  // https://ge.ch/grandconseil/data/divers_publication_pdf/2026_02_12_500_ans_du_parlement_genevois.pdf#page=14
  if (
    within('1800-01-01', '1815-05-15') &&
    at(9.422, 46.809) &&
    (borders('Helvetic Republic') || borders('Swiss Confederation'))
  )
    return 'Lordship of Rhäzüns';
  if (within('1814-05-30', '1815-05-15') && at(6.177, 46.346) && borders('Swiss Confederation'))
    return 'Republic of Geneva';

  // The three Hanseatic cities were distinct states after 1806 and
  // again after the French annexation. The joint Lübeck/Hamburg
  // possessions of Geesthacht and Bergedorf have no single owner here.
  // https://history.state.gov/countries/hanseatic-republics
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Multimedia/Staaten/Luebeck.php
  // https://www.hgisg-ekompendium.ieg-mainz.de/Forschungsergebnisse/Skripte_Materialien/Schriftenreihe-HGISG-Bd-4.pdf#page=128
  if (within('1806-08-06', '1807-07-09') || within('1814-05-30', '1815-06-09')) {
    if (borders('Duchy of Oldenburg') && site([8.82, 53.119], [8.657, 53.156])) return 'Bremen';
    if (
      site(
        [10.168, 53.649],
        [10.148, 53.713],
        [9.925, 53.491],
        [10.279, 53.657],
        [10.115, 53.598],
        [8.675, 53.795],
      )
    )
      return 'Free and Hanseatic City of Hamburg';
    if (
      site(
        [10.681, 53.691],
        [10.572, 53.668],
        [10.607, 53.944],
        [10.589, 53.733],
        [10.609, 53.558],
        [10.543, 53.589],
        [10.556, 53.918],
        [10.653, 53.966],
      )
    )
      return 'Free and Hanseatic City of Lübeck';
  }

  // The northern Eutin territory of Oldenburg survived the annexation
  // of its southern part. The Holstein parcels exchanged for Oldenburg
  // enclaves belonged to Denmark until the 1843 boundary change.
  // https://www.oldenburgische-landschaft.de/medien/digitales-geschichtsbuch/grossherzogtum/
  // https://www.hgisg-ekompendium.ieg-mainz.de/Forschungsergebnisse/Skripte_Materialien/Schriftenreihe-HGISG-Bd-2.pdf#page=44
  if (
    within('1811-01-01', '1815-06-09') &&
    at(10.614, 54.115) &&
    (borders('Denmark') || borders('Denmark–Norway'))
  )
    return 'Duchy of Oldenburg';
  if (
    within('1815-06-09', '1843-01-01') &&
    borders('Denmark') &&
    borders('Oldenburg') &&
    site([10.661, 54.028], [10.635, 54.089])
  )
    return 'Denmark';

  // Schaumburg-Lippe was a county before its entry into the Rhine
  // Confederation. Salm comprised the former Ahaus and Bocholt districts.
  // https://nla.niedersachsen.de/startseite/landesgeschichte/aus_den_magazinen_des_landesarchivs/2013/aus-den-magazinen-des-landesarchivs-oktober-2013-111222.html
  // https://www.deutsche-biographie.de/sfz87190.html
  if (h.end === '1807-04-18' && at(9.15, 52.316) && h.after.includes('Schaumburg-Lippe'))
    return 'Schaumburg-Lippe';
  if (
    within('1807-07-09', '1810-07-09') &&
    at(6.832, 51.807) &&
    borders('Duchy of Arenberg-Meppen')
  )
    return 'Principality of Salm';

  // The settlements of 1807–08 brought Rheda and Limburg under Berg
  // and Thedinghausen into Westphalia. These are the preceding holdings.
  // https://www.rheda-wiedenbrueck.de/freizeit-tourismus/historisches-rhwd/stadtgeschichte/
  // https://www.heimatverein-hohenlimburg.de/pfarrer-moeller/
  // https://www.ekomp.digihist.de/Forschungsergebnisse/Skripte_Materialien/Schriftenreihe-HGISG-Bd-4.pdf#page=107
  if (within('1806-08-06', '1807-07-09') && borders('Kingdom of Prussia')) {
    if (at(8.293, 51.908)) return 'Lordship of Rheda';
    if (at(7.623, 51.396)) return 'County of Limburg';
    if (at(9.025, 52.978)) return 'Brunswick';
  }

  // The Krofdorf-Gleiberg part of the Amt Atzbach was Nassau territory.
  // The larger loop around Wiesbaden includes Frankfurt and Wetzlar too.
  // https://arcinsys.hessen.de/arcinsys/showFondsDetails?fondsId=2280
  // https://de.wikipedia.org/wiki/Amt_Atzbach
  // https://www.lagis-hessen.de/de/subjects/browse/district/412/sn/ol
  if (within('1806-08-13', '1814-05-30') && at(8.65, 50.654) && borders('Grand Duchy of Hesse'))
    return 'Nassau';

  // The Königsberg, Nassach and Erlsdorf exclaves in Bavaria passed
  // from Hildburghausen to Coburg in the Ernestine division.
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Multimedia/Staaten/Sachsen-Hildburghausen.pdf#page=1
  // https://www.hgisg-ekompendium.ieg-mainz.de/Forschungsergebnisse/Skripte_Materialien/Schriftenreihe-HGISG-Bd-4.pdf#page=346
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Grenzaenderungen/Grenzaenderungen_1826.htm
  if (borders('Kingdom of Bavaria') && site([10.621, 50.07], [10.46, 50.183], [10.587, 50.157])) {
    if (within('1816-05-01', '1826-11-12')) return 'Saxe-Hildburghausen';
    if (within('1867-07-01', '1871-05-04')) return 'Saxe-Coburg and Gotha';
  }

  // Article 46 confirmed Frankfurt as a free city. Use the spelling
  // of the successor relation so all detached parts share one colour.
  // https://e-archiv.li/files/1815_06_09_wiener_kongress_akte.pdf#page=26
  // https://frankfurt.de/english/discover-and-experience/about-frankfurt/history
  if (
    within('1815-06-09', '1815-07-09') &&
    h.after.includes('Frankfur') &&
    h.bbox[0] > 8.49 &&
    h.bbox[2] < 8.78 &&
    h.bbox[1] > 50.03 &&
    h.bbox[3] < 50.28
  )
    return 'Frankfur';

  // The September peace treaty ceded the Hessian Hinterland, Vöhl with
  // its two enclaves, Rödelheim and part of Niederursel to Prussia.
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Grenzaenderungen/Grenzaenderungen_1866.htm
  // https://www.verfassungen.de/preussen/gesetze/frieden66-hessen.htm
  if (
    within('1866-09-03', '1866-10-01') &&
    h.before.includes('Grand Duchy of Hesse') &&
    h.after.includes('Kingdom of Prussia') &&
    site(
      [8.488, 50.834],
      [8.911, 51.161],
      [8.986, 51.269],
      [8.694, 51.303],
      [8.602, 50.132],
      [8.631, 50.171],
    )
  )
    return 'Kingdom of Prussia';

  // The Altenburg district, its eastern detached holdings, and the
  // Gotha exclaves of Volkenroda and Neuroda belonged to the same
  // Ernestine duchy until the partition in 1826. Omit the much larger
  // central Thuringian loop spanning several independent duchies.
  // https://tharchiv.thueringen.de/de/archiv/view/id/213
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Multimedia/Staaten/Sachsen-Altenburg.php
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Multimedia/Regierungsbezirke/Herzogtum_Gotha.php
  if (
    within('1806-08-06', '1826-11-12') &&
    site(
      [12.383, 50.941],
      [12.733, 50.848],
      [12.27, 51.058],
      [12.154, 50.818],
      [12.533, 50.875],
      [12.414, 50.837],
      [12.193, 50.932],
      [12.441, 50.84],
      [12.348, 50.859],
      [11.513, 50.618],
      [11.511, 50.607],
      [11.308, 50.737],
      [10.597, 51.228],
      [10.489, 51.321],
      [11.018, 50.752],
    )
  )
    return 'Saxe-Gotha-Altenburg';

  // Allstedt and Bösleben, then the enclaves of the enlarged 1815
  // grand duchy. Exclude Oldisleben, a seniority district until 1821.
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Multimedia/Staaten/Sachsen-Weimar-Eisenach.php
  // https://www.hgisg-ekompendium.ieg-mainz.de/Forschungsergebnisse/Skripte_Materialien/Schriftenreihe-HGISG-Bd-4.pdf#page=650
  // https://www.hgisg-ekompendium.ieg-mainz.de/Dokumentation_Datensaetze/Grenzaenderungen/Grenzaenderungen_1821.htm
  if (
    (within('1806-10-08', '1826-11-12') && site([11.41, 51.424], [11.068, 50.824])) ||
    (within('1815-06-09', '1826-11-12') &&
      site([12.242, 50.722], [11.908, 50.629], [10.187, 50.46], [10.134, 50.556], [10.106, 50.503]))
  )
    return 'Saxe-Weimar-Eisenach';

  // St Wendel (Lichtenberg) came to the duke of Saxe-Coburg-Saalfeld
  // in 1816. Its later cession to Prussia was a separate transaction.
  // https://www.gda.bayern.de/mam/typo3/user_upload/PDFs_fuer_Publikationen/Kleine_Ausstellungen/kl-katalog-18-coburg.pdf#page=29
  // https://sankt-wendel.de/wp-content/uploads/2024/02/1834_der_Verkauf_St._Wendels.pdf#page=1
  if (within('1816-05-01', '1826-11-12') && at(7.422, 49.65) && borders('Oldenburg'))
    return 'Saxe-Coburg-Saalfeld';
}
