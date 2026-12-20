import type { TheatreSource } from './types';

export const KOLCHAK: TheatreSource = {
  id: 'russian-civil-war-east',
  name: 'Russian Civil War, the Volga to Omsk',
  war: 'Russian Civil War',
  conflictId: 'conflict-russian-civil-war',
  sideA: 'Red Army',
  sideB: 'Kolchak’s White armies',
  start: '1919-03-04',
  end: '1919-11-14',
  horizonDays: 12,
  maxEdgeKm: 390,
  colorA: 'ussr',
  colorB: 'russia',
  politiesA: '^russian soviet federative',
  politiesB: '^$',
  sources: [
    'https://ganin-hist.ru/articles_files/KolchakRGWR.pdf',
    'https://tatarica.org/ru/razdely/voennoe-delo/voinskie-formirovaniya/vostochnyj-front',
    'https://zlatmuseum.ru/the_battle_of_zlatoust',
    'https://www.pravperm.ru/istoriya-eparhii/porazhenie-belyh/',
    'https://hisnet.ru/PressRelease/PressReleaseShow.asp?id=771109',
    'https://journals.narfu.ru/index.php/gum/article/download/890/560/2796#page=6',
    'https://old.tonb.ru/activities_and_events/detail.php?ELEMENT_ID=15716&SECTION_ID=323',
    'https://www.litres.ru/book/v-v-ivlev-26814222/sterlitamakskaya-byl-63629446/chitat-onlayn/',
    'https://gorodufa.ru/city/Путеводитель по Республике Башкортостан.pdf#page=96',
    'https://ural-meridian.ru/news/42036/',
    'https://history.kurgan.pro/glava-17-2-osvobozhdenie-kurgana-ot-armii-a-v-kolchaka/',
    'https://iaoo.ru/files/articles/2025/Taryane_18.pdf#page=13',
    'https://www.zaimka.ru/wp-content/uploads/2014/01/zaimka-ru_larkov-shishkin-partisans.pdf#page=17',
  ],
  note: 'Eastern Front from Kolchak’s spring offensive to the fall of Omsk. Towns and rail junctions anchor an approximate line. Isolated partisan groups and the later retreat across Siberia are outside this reconstruction.',
  places: `
# Fixed western rear. The advance stalled short of Kazan, Samara and
# Orenburg. The Orenburg garrison held through the siege.
Vyatka | @58.604,49.668 | <..>
Kazan | @55.796,49.108 | <..>
Simbirsk | @54.315,48.403 | <..>
Samara | @53.195,50.101 | <..>
Buzuluk | @52.789,52.264 | <..>
Orenburg | @51.767,55.098 | <..>

# Ganin, The Advance and Defeat of Kolchak, pp. 106–107. Follow the
# operational dates of entry where local accounts differ by a day.
Sarapul | @56.461,53.807 | <..1919-04-10, 1919-06-02..>
Votkinsk | @57.051,53.987 | <..1919-04-07, 1919-06-11..>
Izhevsk | @56.852,53.205 | <..1919-04-13, 1919-06-07..>
Chistopol | @55.369,50.628 | <..1919-04-25, 1919-05-04..>
Bugulma | @54.536,52.789 | <..1919-04-10, 1919-05-13..>
Buguruslan | @53.652,52.433 | <..1919-04-15, 1919-05-04..>
Belebey | @54.104,54.12 | <..1919-04-07, 1919-05-17..>
Sterlitamak | @53.632,55.951 | <..1919-04-05, 1919-05-25..>
Ufa | @54.735,55.96 | <..1919-03-13, 1919-06-09..>

# Urals, then the pursuit along the railways across the Tobol and Ishim.
Perm | @58.01,56.25 | 1919-07-01..>
Zlatoust | @55.173,59.672 | 1919-07-13..>
Yekaterinburg | @56.839,60.606 | 1919-07-14..>
Chelyabinsk | @55.164,61.438 | 1919-07-24..>
Shadrinsk | @56.086,63.633 | 1919-08-04..>
Tyumen | @57.153,65.535 | 1919-08-08..>
Kurgan | @55.441,65.342 | 1919-08-14..>
Petropavlovsk | @54.875,69.162 | 1919-10-30..>
Ishim | @56.112,69.49 | 1919-11-05..>
Omsk | @54.985,73.369 | 1919-11-14..>
Tara | @56.895,74.372 | -
Tatarsk | @55.218,75.973 | -
Barabinsk | @55.357,78.35 | -
Pavlodar | @52.286,76.967 | -
`,
};
