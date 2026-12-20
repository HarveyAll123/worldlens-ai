/**
 * Provisional civil territories in eastern Europe after the empires broke up.
 * The map of states cannot represent every change of military control in these wars.
 * Use continuous shared OHM ways for the unsettled regions, without drawing a straight
 * segment across a missing side of Poland or treating the future Riga line as permanent.
 *
 * Sources for the transitions:
 * https://www.gov.pl/web/coe/national-independence-day
 * https://www.lrs.lt/sip/portal.show?p_k=2&p_r=35529
 * https://www.mod.gov.lv/en/about-us/history
 * https://history.state.gov/countries/hungary
 * https://www.parlament.gv.at/verstehen/historisches/1918-1945/ausrufung-republik/index.html
 * https://bialystok.ipn.gov.pl/pl1/aktualnosci/138625%2C102-rocznica-wyzwolenia-Bialegostoku-z-rak-zaborcow-Bialystok-19-lutego-2021.html
 * https://www.encyclopediaofukraine.com/pages%5CU%5CK%5CUkrainian6PolishWarinGalicia1918hD719.htm
 * https://encyclopedia.1914-1918-online.net/article/belarus/
 * https://encyclopedia.1914-1918-online.net/article/riga-treaty-of/
 * https://www.istorija.lt/data/public/uploads/2020/06/lietuvos-ir-lenkijos-santykiai.pdf#page=46
 */
import { stitchOrder } from '../../packages/shared/src/rings';
import type { PolityRow } from './ohm-patches';

const decode = (r: PolityRow) => {
  let id = 0;
  return r[6].map((delta) => (id += delta));
};
const encode = (ids: number[]) => ids.sort((a, b) => a - b).map((id, i) => id - (ids[i - 1] ?? 0));

/** Extract a continuous arc of a country's main perimeter. Vertices are named by
 * their coordinates rounded to 0.01°, never by snapshot way ids.
 * Unless an intermediate point selects the other arc, use the shorter way list.
 */
function perimeter(row: PolityRow, coarse: number[][]) {
  const ids = decode(row);
  const ways = ids.map((id) => coarse[id]!);
  const steps = stitchOrder(ways).sort((a, b) => b.length - a.length)[0]!;
  const path = steps.map(([i]) => ids[i]!);
  const vertices = steps.map(([i, f]) =>
    (f ? ways[i]!.slice(0, 2) : ways[i]!.slice(-2)).map((x) => Number(x.toFixed(2))).join(','),
  );
  const [last, forward] = steps.at(-1)!;
  vertices.push(
    (forward ? ways[last]!.slice(-2) : ways[last]!.slice(0, 2))
      .map((x) => Number(x.toFixed(2)))
      .join(','),
  );
  return (a: string, b: string, via?: string) => {
    const i = vertices.indexOf(a),
      j = vertices.indexOf(b);
    if (i < 0 || j < 0 || (via && !vertices.includes(via)))
      throw new Error(`Missing OHM junction on ${row[0]} ${row[1]} between ${a} and ${b}`);
    const lo = Math.min(i, j),
      hi = Math.max(i, j);
    const direct = via ? vertices.slice(lo, hi).includes(via) : hi - lo <= path.length / 2;
    return direct ? path.slice(lo, hi) : [...path.slice(hi), ...path.slice(0, lo)];
  };
}

/**
 * Use the Latvian takeover of Grīva on 5 July 1920 for the town and the six
 * parishes of Ilūkste on the left bank. Poland dropped its claim in 1929.
 * OHM keeps the claim as a border until Poland disappears in 1939. The
 * ensuing Soviet and Lithuanian outlines already meet the actual Latvian
 * frontier, leaving an apparent gap until OHM switches to the Latvian SSR.
 * https://journal.lu.lv/luzv/article/download/2046/1978/2395#page=7
 * https://enciklopedija.lv/skirklis/22216
 * https://www.apgads.lu.lv/fileadmin/user_upload/lu_portal/apgads/PDF/Monografijas/Karnups_Little_Country/Karnups_LCTC.pdf#page=129
 */
export function patchDaugavpils(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
) {
  const transfer = '1920-07-05';
  const at = (name: string, start: string) => rows.find((r) => r[0] === name && r[1] === start);
  const latvia = at('Latvia', '1918-11-18');
  const ssr = at('Latvian Soviet Socialist Republic', '1940-07-21');
  if (!latvia || !ssr || at('Latvia', transfer)) return;

  // Compare only the inland arc. The two versions have different coastlines.
  const arc = (r: PolityRow) => perimeter(r, coarse)('26.31,55.74', '27.62,55.79');
  const river = arc(latvia);
  const frontier = arc(ssr);
  const claim = river.filter((id) => !frontier.includes(id));
  if (!claim.length) return;
  const strip = [...claim, ...frontier.filter((id) => !river.includes(id))];
  const rings = stitchOrder(strip.map((id) => coarse[id]!));
  if (rings.length !== 1 || rings[0]!.length !== strip.length)
    throw new Error('Check the shared OHM boundaries south of Daugavpils.');

  // On the other side of the river the provisional Belarus outline runs
  // until the October armistice, followed by successive Polish versions.
  // Cancel shared ways to preserve the tripoint as Vilnius changes hands.
  for (const row of rows.slice()) {
    if (row !== latvia && row[0] !== 'Belarus' && row[0] !== 'Poland') continue;
    if (row[1] >= ssr[1] || !row[2] || row[2] <= transfer) continue;
    const ids = new Set(decode(row));
    if (!claim.every((id) => ids.has(id))) continue;
    for (const id of strip) if (!ids.delete(id)) ids.add(id);
    if (row[1] < transfer) {
      const after: PolityRow = [...row];
      after[1] = row[2] = transfer;
      after[6] = encode([...ids]);
      rows.push(after);
      settled.add(row);
    } else row[6] = encode([...ids]);
  }
  log.push(
    'Grīva and the six Ilūkste parishes south of Daugavpils remain on the Latvian side from 5 July 1920 through the partition of Poland.',
  );
}

/**
 * The two unions of 1 December 1918. Both successor outlines are provisional
 * geography. OHM has no separate 1918 demarcation of Banat or the Adriatic,
 * so use its first common boundary, retaining the existing Italy timeline.
 * Keep the older Bulgarian frontier until OHM changes it at Neuilly.
 * https://www.arhivyu.rs/en/izlozbe/stalna-izlozba
 * https://enrs.eu/uploads/media/After_The_Great_War.pdf#page=48
 * https://www.bta.bg/upload/11705624/125-BTA-EN-interactive-pages.pdf#page=53
 */
function patchUnions(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
) {
  const union = '1918-12-01';
  const neuilly = '1919-11-27';
  const kingdom = 'Kingdom of Serbs, Croats and Slovenes';
  const at = (name: string, start: string) => rows.find((r) => r[0] === name && r[1] === start);
  const serbia = at('Kingdom of Serbia', '1913-08-10');
  const montenegro = at('Kingdom of Montenegro', '1913-05-30');
  const state = at('State of Slovenes, Croats and Serbs', '1918-11-24');
  const romania = at('Kingdom of Romania', '1913-08-30');
  const successors = [at(kingdom, union), at('Kingdom of Romania', union)];
  if (!serbia || !montenegro || !state || !romania) return;
  const predecessors = [serbia, montenegro, state, romania];
  if (successors.every(Boolean)) {
    for (const row of predecessors) settled.add(row);
    return;
  }
  const enlarged = at('Kingdom of Romania', '1919');
  const combined = at(kingdom, '1920-11-12');
  if (!enlarged || !combined || successors.some(Boolean)) return;
  // OHM uses a slightly different meeting point on the Danube (~100 m)
  // for the two eras. Both halves use the same old junction before Neuilly.
  const danube = '22.68,44.22';
  for (const [successor, former, other] of [
    [enlarged, romania, '26.36,44.04'],
    [combined, serbia, '22.78,41.33'],
  ] as const) {
    const remove = new Set(perimeter(successor, coarse)(danube, other));
    const saved = perimeter(former, coarse)(danube, other);
    const outline = encode([...decode(successor).filter((id) => !remove.has(id)), ...saved]);
    const provisional: PolityRow = [...successor];
    provisional[1] = union;
    provisional[2] = neuilly;
    provisional[6] = outline;
    rows.push(provisional);
    settled.add(provisional);
    successor[1] = neuilly;
  }
  for (const row of predecessors) {
    row[2] = union;
    settled.add(row);
  }
  log.push(
    'On 1 December 1918 the Kingdom of Serbs, Croats and Slovenes replaces its three predecessors and Transylvania joins Romania. Provisional OHM successor outlines approximate the disputed Adriatic and Banat territories. The earlier Bulgarian frontier remains until 27 November 1919.',
  );
}

export function patch1919(
  rows: PolityRow[],
  coarse: number[][],
  settled: Set<PolityRow>,
  log: string[],
): void {
  patchUnions(rows, coarse, settled, log);
  const at = (name: string, start: string) => rows.find((r) => r[0] === name && r[1] === start);
  const regency = at('Regency Kingdom of Poland', '1916-11-05');
  if (!regency) return;
  settled.add(regency);
  if (at('Poland', '1918-11-11')) return;
  const poland = at('Poland', '1920-01-10');
  const riga = at('Poland', '1922-04-18');
  const ukraine = at('Ukraine', '1918-02-09');
  const sovietUkraine = at('Ukrainian SSR', '1919-03-10');
  const belarus = at("Belarusian People's Republic", '1918-03-25');
  const latvia = at('Latvia', '1920-01-01');
  const lithuania = at('Lithuania', '1920');
  const hungary = at('Kingdom of Hungary', '1921-07-26');
  const austria = at('Austria', '1920-07-16');
  const oldPoland = at('Kingdom of Poland', '1835');
  const bug = at('Poland', '1945-08');
  const vilnius = at('Lithuania', '1939-10-28');
  const modernBelarus = at('Belarus', '1991-08-25');
  const soviet = 'Russian Soviet Federative Socialist Republic';
  const march = at(soviet, '1919-03-10');
  if (
    !poland ||
    !riga ||
    !ukraine ||
    !sovietUkraine ||
    !belarus ||
    !latvia ||
    !lithuania ||
    !hungary ||
    !austria ||
    !oldPoland ||
    !bug ||
    !vilnius ||
    !modernBelarus ||
    !march
  )
    return;

  const shape = (row: PolityRow, ways: number[], label: [number, number]) => {
    let w = Infinity,
      s = Infinity,
      e = -Infinity,
      n = -Infinity;
    for (const id of ways) {
      const xy = coarse[id]!;
      for (let i = 0; i < xy.length; i += 2) {
        w = Math.min(w, xy[i]!);
        s = Math.min(s, xy[i + 1]!);
        e = Math.max(e, xy[i]!);
        n = Math.max(n, xy[i + 1]!);
      }
    }
    row[4] = label;
    row[5] = [w, s, e, n];
    row[6] = encode(ways);
  };
  const add = (
    model: PolityRow,
    name: string,
    start: string,
    end: string,
    ways?: number[],
    label?: [number, number],
  ) => {
    const copy: PolityRow = [
      name,
      start,
      end,
      name === model[0] ? model[3] : null,
      model[4],
      model[5],
      [...model[6]],
    ];
    if (ways && label) shape(copy, ways, label);
    rows.push(copy);
    settled.add(copy);
    return copy;
  };
  const arc = (r: PolityRow) => perimeter(r, coarse);
  const r = arc(riga),
    p = arc(bug),
    c = arc(oldPoland),
    b = arc(modernBelarus);
  const u = arc(sovietUkraine),
    a = arc(ukraine),
    v = arc(vilnius),
    l = arc(lithuania);
  const eastPrussia = '22.79,54.36',
    suwalki = '22.7,53.76';
  // Congress Poland extended to Kaunas. Stop at the Lithuanian boundary
  // when taking its pre-Białystok arc instead of following the old perimeter
  // north into Lithuania and doubling back down the East Prussian border.
  const grodno = '23.79,53.9';
  const brest = '23.18,52.28',
    polesia = '23.62,51.51',
    galicia = '24.31,50.57',
    carpathians = '22.83,49.03';
  const zbruch = '26.19,49.71',
    volhynia = '27.66,51.52',
    gomel = '31.78,52.11';
  const latgale = '28.15,56.17',
    daugava = '26.38,55.71',
    neman = '23.91,53.97';
  const vilnaEast = v(daugava, neman),
    vilnaWest = l(daugava, neman);
  const latvianBorder = r(daugava, '27.62,55.79');
  const easternGalicia = [...a(galicia, zbruch), ...r(zbruch, carpathians)];
  const bugLine = p(galicia, polesia);
  const southBelarus = b(polesia, volhynia);
  const westernUkraine = [...bugLine, ...a(galicia, zbruch), ...southBelarus];
  const easternUkraine = u(zbruch, volhynia, gomel);
  const borderOfPoland = (beforeBialystok: boolean, afterGalicia: boolean) => [
    ...(beforeBialystok
      ? [...r(eastPrussia, grodno), ...c(grodno, brest), ...p(brest, polesia)]
      : p(eastPrussia, polesia)),
    ...bugLine,
    ...(afterGalicia ? easternGalicia : p(galicia, carpathians)),
  ];

  // Proclamation dates. Vienna and Budapest inherit the corresponding OHM cores
  // when the combined imperial polygon ends, well before the peace treaties.
  latvia[1] = '1918-11-18';
  lithuania[1] = '1918-02-16';
  lithuania[2] = '1920-10-12';
  add(lithuania, 'Lithuania', '1920-10-12', '1923-01-23');
  shape(
    lithuania,
    [...decode(lithuania).filter((i) => !vilnaWest.includes(i)), ...vilnaEast],
    [24.1, 55.3],
  );
  add(
    lithuania,
    'Central Lithuania',
    '1920-10-12',
    '1922-04-18',
    [...vilnaWest, ...vilnaEast],
    [25.2, 54.8],
  );
  add(hungary, 'Hungary', '1918-11-05', '1921-07-26');
  add(austria, 'Austria', '1918-11-05', '1920-07-16');
  log.push(
    'Latvia and Lithuania begin at their declarations of independence. The Vilnius district is shown separately as Central Lithuania from 12 October 1920 to incorporation into Poland. Hungary and Austria have provisional outlines from the end of the combined OHM monarchy.',
  );

  // OHM has only the western and southern edges of the three 1920 Polands.
  // Reuse the OHM Bug and Carpathian segments as proxies in the disputed zone.
  // The 1945 Bug and Carpathian ways and the OHM Polesia boundary are geographic
  // approximations only. The changes near Białystok and Eastern Galicia replace
  // them with the appropriate shared section of the earlier or later perimeter.
  const west = (row: PolityRow) => {
    const line = arc(row);
    return line(eastPrussia, carpathians, '18.16,51.17');
  };
  const beforeVersailles = [
    ...arc(poland)(suwalki, '20.42,53.22'),
    ...c('20.42,53.22', '18.16,51.17'),
    ...arc(poland)('18.16,51.17', carpathians),
  ];
  regency[2] = '1918-11-11';
  const warsaw: [number, number] = [20.5, 51.7];
  add(
    poland,
    'Poland',
    '1918-11-11',
    '1919-02-19',
    [...beforeVersailles, ...c(suwalki, eastPrussia), ...borderOfPoland(true, false)],
    warsaw,
  );
  const west1919 = [...beforeVersailles, ...c(suwalki, eastPrussia)];
  add(
    poland,
    'Poland',
    '1919-02-19',
    '1919-07-19',
    [...west1919, ...borderOfPoland(false, false)],
    warsaw,
  );
  add(
    poland,
    'Poland',
    '1919-07-19',
    '1920-01-10',
    [...west1919, ...borderOfPoland(false, true)],
    warsaw,
  );
  add(
    ukraine,
    'Eastern Galicia',
    '1918-11-05',
    '1919-07-19',
    [...p(galicia, carpathians), ...easternGalicia],
    [25, 49.4],
  );
  const armistice = '1920-10-18';
  for (const row of rows.filter(
    (q) => q[0] === 'Poland' && q[1] >= '1920-01-10' && q[1] < '1921-03-18',
  )) {
    const side = west(row);
    if (row[1] === '1920-08-15') {
      row[2] = armistice;
      add(
        row,
        'Poland',
        armistice,
        '1921-03-18',
        [
          ...side,
          ...r(eastPrussia, neman),
          ...vilnaEast,
          ...latvianBorder,
          ...r('27.62,55.79', carpathians, volhynia),
        ],
        [21.5, 51.8],
      );
    }
    shape(row, [...side, ...borderOfPoland(false, true)], warsaw);
  }
  const treaty = at('Poland', '1921-03-18');
  if (treaty) shape(treaty, [...decode(treaty), ...vilnaEast], [21.5, 51.8]);
  log.push(
    'Poland replaces the Regency on 11 November 1918. Białystok returns on 19 February 1919. Eastern Galicia remains a disputed region through the Ukrainian withdrawal on 16–18 July. The eastern settlement is shown from the October 1920 armistice. OHM previously left the entire eastern perimeter open.',
  );

  // Give overlapping Soviet and national polygons the same perimeter. Leave
  // Russia's other borders and islands alone. The 1919 RSFSR follows Ukraine.
  const ukrainianCoast = '33.57,46.03';
  const eastBelarus = b(latgale, gomel);
  const rsfsr = arc(march);
  const rsfsrEast = rsfsr(gomel, ukrainianCoast, '34.56,45.99');
  const originals = rows.filter(
    (q) => q[0] === soviet && q[1] >= '1918-01-24' && q[1] < '1922-12-30',
  );
  for (const q of originals) {
    if (q[1] === '1918-01-24') {
      add(q, soviet, q[1], '1918-02-09');
      q[1] = '1918-02-09';
      const first = add(q, soviet, q[1], '1918-03-25');
      const old = arc(q)(volhynia, ukrainianCoast, zbruch);
      first[6] = encode([
        ...decode(q).filter((i) => !old.includes(i)),
        ...u(volhynia, gomel),
        ...rsfsrEast,
      ]);
      q[1] = '1918-03-25';
    }
    const before = q[1] < '1919-03-10';
    const old = arc(q)(latgale, before ? ukrainianCoast : gomel, volhynia);
    q[6] = encode([
      ...decode(q).filter((i) => !old.includes(i)),
      ...eastBelarus,
      ...(before ? rsfsrEast : []),
    ]);
  }
  // Broad national regions through changes of government during the civil wars.
  const beforeBialystok = [...c(grodno, brest), ...r(grodno, neman), ...p(brest, polesia)];
  const byNorth = [
    ...eastBelarus,
    ...u(gomel, volhynia),
    ...southBelarus,
    ...latvianBorder,
    ...b('27.62,55.79', latgale),
    ...vilnaEast,
  ];
  belarus[2] = '1919-01-01';
  shape(belarus, [...byNorth, ...beforeBialystok], [26, 53.6]);
  add(belarus, 'Belarus', '1919-01-01', '1919-02-19', [...byNorth, ...beforeBialystok], [26, 53.6]);
  add(
    belarus,
    'Belarus',
    '1919-02-19',
    armistice,
    [...byNorth, ...r('23.52,53.96', neman), ...p('23.52,53.96', polesia)],
    [26, 53.6],
  );
  add(
    belarus,
    'Byelorussian SSR',
    armistice,
    '1922-12-30',
    [
      ...eastBelarus,
      ...u(gomel, volhynia),
      ...r(volhynia, '27.62,55.79'),
      ...b('27.62,55.79', latgale),
    ],
    [29, 53.8],
  );
  ukraine[2] = '1919-03-10';
  shape(ukraine, [...westernUkraine, ...easternUkraine], [30, 49.5]);
  add(sovietUkraine, 'Ukrainian SSR', armistice, '1922-12-30');
  sovietUkraine[2] = armistice;
  shape(sovietUkraine, [...westernUkraine, ...easternUkraine], [30, 49.5]);
  log.push(
    'Belarus and Ukraine use shared borders with Soviet Russia. The 1919 transition between the two Ukrainian entries is continuous. Provisional civil outlines west of the Riga line use the Bug, Polesia and Carpathian sectors from neighbouring OHM versions. They generalize changes of administration during the wars.',
  );
}
