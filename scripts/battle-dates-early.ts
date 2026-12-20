/**
 * Day-level corrections to battles recorded only by month or year, 1800–1855.
 * Dates use the Gregorian calendar. An entry without a separate citation uses
 * the English article linked from the battle record.
 */
export const earlyDates = {
  // Battle of Jeddah
  Q3656242: {
    start: '1813-01-13',
    why: 'The Egyptian campaign records date the entry into Jeddah through the Mecca Gate to 10 Muharram 1228, given as 13 January 1813.',
    source: {
      title: 'Egyptian expedition to the Hejaz, campaign records, p. 31',
      publisher: 'Egyptian Knowledge Bank',
      url: 'https://jsh.journals.ekb.eg/article_29482_1541d23be38db854331d1110d21b21b3.pdf#page=31',
      kind: 'scholarly',
    },
  },
  // Battle of Möerskirch
  Q4871838: {
    start: '1800-05-05',
    why: 'The linked Möerskirch article redirects to the battle at Messkirch on 5 May.',
  },
  // Siege of Cairo
  Q24962366: {
    start: '1801-06-21',
    end: '1801-06-27',
    why: 'The allies had completely surrounded Cairo by 21 June and agreed capitulation terms on 27 June. The advance began in May.',
    source: {
      title: 'TAS Review, Spring 2017',
      url: 'https://batas.org.uk/files/2017/05/TASR-No29.pdf#page=49',
      publisher: 'British Association for Turkish Area Studies',
      kind: 'scholarly',
    },
  },
  // Siege of Port-au-Prince
  Q3485996: {
    start: '1803-09-23',
    end: '1803-10-08',
    why: 'Ardouin dates the blockade of Port-au-Prince to 23 September and the embarkation of the French garrison to 8 October. The ships left the next morning.',
    source: {
      title: 'Beaubrun Ardouin, Études sur l’histoire d’Haïti, volume 5, chapter 13',
      url: 'https://fr.wikisource.org/wiki/%C3%89tudes_sur_l%E2%80%99histoire_d%E2%80%99Ha%C3%AFti/Tome_5/5.13',
      publisher: 'Wikisource (French)',
      kind: 'scholarly',
    },
  },
  // Battle of Sitka
  Q1648550: {
    start: '1804-10-01',
    end: '1804-10-04',
    why: 'The four days of fighting at Sitka followed the Russian landing in September.',
  },
  // Action of 10 August 1805
  Q22935873: {
    start: '1805-08-10',
    why: 'The naval engagement is explicitly dated in the title and the account.',
  },
  // Siege of Amantea
  Q3625434: {
    start: '1806-12-29',
    end: '1807-02-07',
    why: 'The account dates the decisive siege of Amantea separately from the earlier fighting in 1806.',
  },
  // Battle of Braniewo
  Q25409278: {
    start: '1807-02-26',
    why: 'The local history dates the fighting in Braniewo between the French and allied Prussian and Russian forces to 26 February.',
    source: {
      title: 'Bitwa o Braniewo',
      url: 'https://www.historiabraniewa.hekko.pl/',
      publisher: 'Historia Braniewa',
      kind: 'other',
    },
  },
  // Battle of the Dardanelles
  Q25544: {
    start: '1807-05-22',
    why: 'The Gregorian equivalent of the Russian date of 10 May is 22 May 1807.',
  },
  // Battle of Quilon
  Q18619147: {
    start: '1809-01-15',
    why: 'Travancore forces attacked the British at Quilon on 15 January.',
  },
  // Battle of Kock
  Q9173091: {
    start: '1809-05-05',
    why: 'POLIN dates the death of Berek Joselewicz in the fighting at Kock to 5 May.',
    source: {
      title: 'Joselewicz Berek',
      url: 'https://sztetl.org.pl/pl/biogramy/4859-joselewicz-berek',
      publisher: 'POLIN Museum of the History of Polish Jews',
      kind: 'other',
    },
  },
  // Battle of Molins de Rey
  Q18004898: {
    start: '1809-03-05',
    why: 'The Catalan account dates the French sortie against the bridge defenders to 5 March, after a separate battle in December 1808.',
    source: {
      title: 'Batalla de Molins de Rei (1809)',
      url: 'https://ca.wikipedia.org/wiki/Batalla_de_Molins_de_Rei_(1809)',
      publisher: 'Viquipèdia (Catalan)',
      kind: 'encyclopedia',
    },
  },
  // Siege of Santa Maura
  Q112629145: {
    start: '1810-04-08',
    end: '1810-04-16',
    why: 'The siege of the fortress began on 8 April and ended with surrender eight days later. The British landed on the island in March.',
    source: {
      title: 'The British Rule',
      url: 'https://www.santamauracastle.gr/en/the-british-rule/',
      publisher: 'Santa Maura Castle',
      kind: 'other',
    },
  },
  // Battle of San Quintín
  Q8244434: {
    start: '1810-10-21',
    why: 'Cardona dates the battle on the hill of Sant Quintí to Sunday, 21 October.',
    source: {
      title: 'Cardona celebra la diada de Sant Jordi amb llibres i activitats per als més petits',
      url: 'https://www.cardona.cat/comunicacio/hemeroteca/cardona-celebra-la-diada-de-sant-jordi-amb-llibres-i-activitats-per-als-mes-petits.html',
      publisher: 'Ajuntament de Cardona',
      kind: 'government',
    },
  },
  // Battle of La Victoria
  Q17622613: {
    start: '1812-06-20',
    end: '1812-06-29',
    why: 'The Spanish assaults on La Victoria took place on 20 and 29 June only.',
  },
  // Siege of Riga
  Q7510345: {
    start: '1812-07-24',
    end: '1812-12-18',
    why: 'The siege of Riga ran from 24 July until the withdrawal in December.',
  },
  // Battle of Arnhem
  Q25185008: {
    start: '1813-11-30',
    why: 'The attack on French-held Arnhem took place on 30 November.',
  },
  // Battle of Mecca
  Q3608484: {
    start: '1813-01-23',
    why: 'Campaign records put the first entry into Mecca on 23 January, one day later than the linked article. Tusun arrived the following day.',
    source: {
      title: 'Egyptian expedition to the Hejaz, campaign records, pp. 31–32',
      publisher: 'Egyptian Knowledge Bank',
      url: 'https://jsh.journals.ekb.eg/article_29482_1541d23be38db854331d1110d21b21b3.pdf#page=31',
      kind: 'scholarly',
    },
  },
  // Action of 5 November 1813
  Q4677372: {
    start: '1813-11-05',
    why: 'The title and the account both date the naval action to 5 November.',
  },
  // Battle of Kalisz
  Q9173070: {
    start: '1813-02-13',
    why: 'The order of battle dates the engagement at Kalisch, now Kalisz, to 13 February.',
    source: {
      title: 'Battle of Kalisch, Russian Forces',
      url: 'https://www.napoleon-series.org/nafzigger/813BBD.pdf#page=1',
      publisher: 'The Napoleon Series',
      kind: 'other',
    },
  },
  // Battle of Frenchtown
  Q586801: {
    start: '1813-01-18',
    end: '1813-01-22',
    why: 'The two actions at Frenchtown were fought on 18 and 22 January only.',
  },
  // Battle of Jit Gadhi
  Q109849716: {
    start: '1815-01-03',
    why: 'The Gurkha history dates the British attack on the Jitghar stockade to 3 January. It describes a separate demonstration at Butwal in April.',
    description: '1815 battle between Nepal and the East India Company',
    source: {
      title: 'Gurkhas, p. 34',
      url: 'https://gsl.lbsnaa.gov.in/opac-tmpl/bootstrap/Books/103347.pdf#page=48',
      publisher: 'Government Printing, India',
      kind: 'government',
    },
  },
  // Battle of Mâcon
  Q25183674: {
    start: '1814-03-11',
    why: 'The battle at Mâcon is dated to 11 March during the campaign in France.',
  },
  // Nder resistance
  Q30739723: {
    start: '1820-03-07',
    why: 'The conventional date of the Nder resistance is 7 March 1820. Some histories give 5 March or place the raid in 1819.',
    description: 'Resistance to a slave raid on Nder in the Kingdom of Waalo',
    source: {
      title: 'Près de 200 ans après le suicide des femmes de Ndarer, une mémoire à vau-l’eau',
      url: 'https://www.ndarinfo.com/Reportage-Pres-de-200-ans-apres-le-suicide-des-femmes-de-Ndarer-une-memoire-a-vau-l-eau_a8062.html',
      publisher: 'Ndarinfo',
      kind: 'news',
    },
  },
  // Battle of Prome
  Q4872109: {
    start: '1825-12-01',
    end: '1825-12-05',
    why: 'The British attacks on the three Burmese divisions outside Prome took place on 1, 2 and 5 December after raids in November.',
  },
  // Battle of Bougie
  Q15973864: {
    start: '1835-11-27',
    end: '1835-11-29',
    why: 'Édouard Lapène records three days of attacks on Fort Clauzel at Bougie, beginning on 27 November.',
    source: {
      title: 'Vingt-six mois à Bougie, Édouard Lapène',
      url: 'https://media.electre-ng.com/extraits/extrait-id/ac4de1b11bf1658633a2519f1a114b248aca0a3c45cf8d97553eb495e1740005.pdf#page=55',
      publisher: 'Electre (digitized edition)',
      kind: 'primary',
    },
  },
  // Battle of Ademuz
  Q20875372: {
    start: '1836-05-23',
    why: 'Vicente Gómez Morales dates the encounter between Serrador and government troops at Ademuz to 23 May 1836, a year earlier than the imported record.',
    description: '1836 battle between Carlist and government forces at Ademuz',
    source: {
      title: 'Asedio carlista en Landete, antecedentes',
      url: 'https://contandohistoriasdeaqui.blogspot.com/2019/10/ano-1836-julio-asedio-carlista-en.html',
      publisher: 'Vicente Gómez Morales, Contando historias del Rincón de Ademuz',
      kind: 'other',
    },
  },
  // Battle of Islay
  Q2984729: {
    start: '1838-01-12',
    end: '1838-01-13',
    why: 'The naval action off Islay is dated to 12 and 13 January.',
  },
  // Battle of Oued El Alleug
  Q28717517: {
    start: '1839-12-31',
    why: 'The Library of Congress catalog and the Arabic account both date this particular action at Oued-Alleg to 31 December.',
    source: {
      title: 'Combat d’Oued-Alleg, 31 Décembre 1839',
      url: 'https://www.loc.gov/pictures/item/90711502/',
      publisher: 'Library of Congress',
      kind: 'government',
    },
  },
  // Aden Expedition
  Q4682165: {
    start: '1839-01-19',
    why: 'The British assault and capture of Aden occurred on 19 January.',
  },
  // Battle of Mazagran
  Q2889297: {
    start: '1840-02-03',
    end: '1840-02-06',
    why: 'The account distinguishes scouts on 1 and 2 February from four days of assaults on the garrison.',
    source: {
      title: 'Manuel patriotique du citoyen et du soldat, Massy',
      url: 'https://gallica.bnf.fr/ark%3A/12148/bpt6k15056178.pdf#page=82',
      publisher: 'Bibliothèque nationale de France',
      kind: 'other',
    },
  },
  // Battle of Ammal
  Q28717525: {
    start: '1840-04-18',
    end: '1840-04-19',
    why: 'The account dates the fighting at Ammal to 18 and 19 April.',
  },
  // Battle of Salado Creek
  Q4872241: {
    start: '1842-09-17',
    why: 'The engagement on Salado Creek outside San Antonio occurred on 17 September.',
  },
  // Battle of Dargo
  Q4530556: {
    start: '1845-06-12',
    end: '1845-08-02',
    why: 'The Russian campaign dates of 31 May through 21 July are Old Style. Adding 12 days places the Dargo expedition in June through August on the Gregorian calendar.',
  },
  // Battle of Ohaeawai
  Q949495: {
    start: '1845-07-01',
    why: 'The assault at Ōhaeawai and the Māori raid on an artillery battery are both dated to 1 July, after a week of bombardment.',
    source: {
      title: 'The Northern War, Ōhaeawai',
      url: 'https://nzhistory.govt.nz/war/northern-war/ohaeawai',
      publisher: 'Manatū Taonga, New Zealand Ministry for Culture and Heritage',
      kind: 'government',
    },
  },
  // Siege of Messina
  Q16529026: {
    start: '1848-09-03',
    end: '1848-09-07',
    why: 'The Bourbon counterattack at Messina began on 3 September and the last stronghold fell on 7 September.',
    description: 'Bourbon siege and recapture of Messina in September 1848',
    source: {
      title: 'La città di Messina subì un assedio nel settembre 1848?',
      url: 'https://universome.unime.it/2020/09/29/la-citta-di-messina-subi-un-assedio-nel-settembre-1848/',
      publisher: 'UniversiMe, Università degli Studi di Messina',
      kind: 'news',
    },
  },
  // First Battle of Vác
  Q1461361: {
    start: '1849-04-10',
    why: 'The first battle at Vác took place on 10 April during the Spring Campaign.',
  },
  // Battle of Ludwigshafen
  Q15116941: {
    start: '1849-06-15',
    end: '1849-06-18',
    why: 'The engagement at Ludwigshafen lasted from 15 through 18 June.',
  },
  // Battle of Grand Coteau
  Q16208736: {
    start: '1851-07-13',
    end: '1851-07-14',
    why: 'The attacks on the Métis camp at Grand Coteau occurred on 13 and 14 July.',
  },
  // Battle of Dimawe
  Q4870875: {
    start: '1852-08-30',
    why: 'Jeff Ramsay dates the day of fighting at Dimawe to 30 August, distinguishing it from the wider 1852–53 war.',
    source: {
      title: 'The Bakgatla Baga Mmanaana (Part 6)',
      url: 'https://www.mmegi.bw/back-4d-future/the-bakgatla-baga-mmanaana-part-6/news',
      publisher: 'Mmegi',
      kind: 'news',
    },
  },
  // Battle of Bomarsund
  Q2091915: {
    start: '1854-08-03',
    end: '1854-08-16',
    why: 'The August siege of Bomarsund is distinct from the preliminary naval encounter on 21 June.',
  },
  // Battle of Kaba
  Q4087428: {
    start: '1855-04-07',
    why: 'The account dates the battle at Kaba in Fiji to 7 April.',
  },
} as const;

/** Partial evidence stays separate from the full event dates. */
export const earlyUnresolved = {
  // Batalla de Kellola
  Q2888885: {
    reason:
      'The opening of the fighting near Port-de-Paix is unclear. The account dates the surrender of Maurepas to 25 February 1802.',
    url: 'https://fr.wikipedia.org/wiki/Bataille_de_Kellola',
    confirmed: '1802-02-25',
  },
  // Battle of Tsuntua
  Q3379716: {
    reason:
      'The battle at Tsuntsua is dated only to December 1804 during the campaign against Gobir.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Tsuntua',
  },
  // Battle of Mole Lake
  Q4871765: {
    reason: 'The fighting over the Mole Lake rice beds is dated only to 1806.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Mole_Lake',
  },
  // Moremonui
  Q6911363: {
    reason: 'Te Ara places Moremonui around 1807–08. Even the year is uncertain.',
    url: 'https://teara.govt.nz/en/zoomify/38073/battle-at-moremonui',
  },
  // Siege of Erivan
  Q48804713: {
    start: '1808-10',
    end: '1808-12',
    reason:
      'The account dates the Russian assault to 29 November 1808 and describes a phased withdrawal in December. The siege boundaries differ between accounts.',
    url: 'https://ru.wikipedia.org/wiki/%D0%9E%D1%81%D0%B0%D0%B4%D0%B0_%D0%AD%D1%80%D0%B8%D0%B2%D0%B0%D0%BD%D0%B8_(1808)',
    confirmed: '1808-11-29',
  },
  // Battle of Yanbu
  Q3656327: {
    start: '1811-10',
    reason:
      'The account gives October 1811 for both the landing at Yanbu and the surrender, without a specific day.',
    url: 'https://en.wikipedia.org/wiki/Capture_of_Yanbu_(1811)',
  },
  // Battle of Shela
  Q17110449: {
    reason: 'The accounts place the battle on Lamu Island around 1812 or 1813 without a day.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Shela',
  },
  // Battle of Al-Safra
  Q3623007: {
    start: '1811-12',
    description: '1811 battle at Wadi al-Safra between Saudi and Ottoman forces',
    reason:
      'The Saudi encyclopedia dates the defeat of Tusun at Wadi al-Safra to December 1811, in the last ten days of Dhu al-Qidah 1226. It gives no single day.',
    url: 'https://saudiency.kapl.org.sa/regions/makkah/topics/01a2143e-2045-741c-9631-51a979b48480',
  },
  // Battle of Medina
  Q3656325: {
    start: '1812-11',
    end: '1812-12',
    reason:
      'The siege began on an unspecified day in November 1812. The account dates its end to 2 December.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Medina_(1812)',
    confirmed: '1812-12-02',
  },
  // Battle of Mhlatuze River
  Q3289977: {
    reason:
      'South African History Online places the engagement at the Mhlathuze River in 1820 without a month or day.',
    url: 'https://sahistory.org.za/place/mhlathuze-river',
  },
  // Battle of Erzurum
  Q4870984: {
    reason:
      'The account dates operations on the Erzurum front by month and gives no specific day for the battle itself.',
    url: 'https://www.ttk.gov.tr/wp-content/uploads/2022/03/57-NigarGozalova.pdf#page=7',
  },
  // Battle of Paouingnan
  Q137049577: {
    reason: 'The battle at Paouingnan is placed in 1823 without a month or day.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Paouingnan',
  },
  // Battle of Fort Vredeburg
  Q133286997: {
    reason:
      'The reported June attack has no known day. A garrison account dates a later siege and relief to 20 July–25 September 1825. These cannot establish the date of the earlier attack.',
    url: 'https://ojs.unm.ac.id/pattingalloang/article/download/63647/pdf_1#page=4',
  },
  // Siege of Akre
  Q136734512: {
    reason:
      'Ross places the capture of Akre in spring 1833. The dated July visit to the barracks was after the siege.',
    url: 'https://www.institutkurde.org/en/conferences/kurdish_studies_irbil_2006/Birgit%2BAMMANN.html',
  },
  // Siege of Herat
  Q131325158: {
    reason:
      'The siege was lifted after news of the death of Abbas Mirza reached Herat. The account gives no precise day of withdrawal.',
    url: 'https://www.iranicaonline.org/articles/herat-vi/',
  },
  // Siege of Al-Karak
  Q25303310: {
    start: '1834-08',
    reason:
      'The account gives a duration of 17 days and a breach in late August 1834 without exact dates.',
    url: 'https://en.wikipedia.org/wiki/Siege_of_Al-Karak_(1834)',
  },
  // Siege of Gandesa
  Q20875964: {
    start: '1836-03',
    end: '1836-07',
    reason:
      'This record combines four sieges. The account dates the first assault and the opening of two more sieges. The final siege is dated only to July 1836.',
    url: 'https://ca.wikipedia.org/wiki/Setge_de_Gandesa_(1836)',
    confirmed: ['1836-03-07', '1836-06-21', '1836-07-06'],
  },
  // Battle of Òsogbo
  Q130288419: {
    reason:
      'The account places the battle at Òsogbo around 1840 and identifies alternative dating to 1838.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_%C3%92sogbo',
  },
  // Battle of Caribou
  Q4870656: {
    confirmed: '1838-12-29',
    reason:
      'Both accounts date the initial encounter to 29 December. The linked article dates the armed confrontation to New Year’s Eve, while the historical society describes it with the initial encounter.',
    url: 'https://newenglandhistoricalsociety.com/the-high-comedy-of-the-bloodless-aroostook-war/',
  },
  // Battle of Tizi Ouzou
  Q28717532: {
    reason: 'The account places the clash near Boukhalfa in early June 1845 without a day.',
    url: 'https://en.wikipedia.org/wiki/Battle_Of_Tizi_Ouzou_(1845)',
  },
  // Battle of Oued Aslaf
  Q105356832: {
    reason: 'The account dates the encounter at Oued Aslaf to July 1847 without a day.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Oued_Aslaf',
  },
  // Battle of Dabarki
  Q105298180: {
    start: '1848-03',
    reason:
      'The account places the attack on the fortified post at Dabarki in March 1848 without a day.',
    url: 'https://en.wikipedia.org/wiki/Battle_of_Dabarki',
  },
} as const;
