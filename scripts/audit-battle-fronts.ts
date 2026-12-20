/**
 * pnpm data:audit-battles [--write] [--spatial [--details]]
 * Check the date boundaries of the whole battle layer and build the much smaller set of
 * city marker windows. Run after rebuilding either the battles or the fronts. A marker window
 * is a display rule for the moving map, never a correction to the battle's historical dates.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { BATTLE_EVENTS, BATTLE_DATE_REVIEWS } from '../packages/shared/src/data/battles';
import { HISTORICAL_EVENTS } from '../packages/shared/src/data/historical-events';
import { FRONT_THEATRES, isLand } from '../packages/shared/src/data/fronts';
import { isBattleMarker } from '../packages/shared/src/data/battle-markers';
import {
  dayNumber,
  dayToMs,
  frontAt,
  holderAt,
  unnamed,
  type FrontPlace,
  type FrontTheatre,
} from '../packages/shared/src/fronts';
import { CONTACT_KM, nearestKm, type TheatreLinks } from '../packages/shared/src/battle-contact';
import { haversineKm } from '../packages/shared/src/geo';
import type { WorldEvent } from '../packages/shared/src/schemas';
import { listedSpan, temporalSpan } from '../packages/shared/src/temporal';

const out = new URL('../packages/shared/src/data/fronts/battle-windows.json', import.meta.url);
const battles = [...BATTLE_EVENTS, ...HISTORICAL_EVENTS.filter((e) => isBattleMarker(e.id))];
const iso = (day: number) => new Date(dayToMs(day)).toISOString().slice(0, 10);
const norm = (s: string) =>
  ' ' +
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() +
  ' ';

// Explicitly named sites where the display title names a campaign, or uses another spelling.
const sites: Record<string, string> = {
  'wd-Q42663589': 'Anah',
  'wd-Q4870995': 'Failaka Island',
  'wd-Q12082703': 'Lwów centre',
  'wd-Q2889318': 'Mazar-i-Sharif',
  'wd-Q108088280': 'Lashkar Gah',
  'hist-invasion-of-poland': 'Westerplatte',
  'wd-Q492880': 'Daejeon',
  'wd-Q3077958': 'Šiauliai',
  'wd-Q2653174': 'Bobruisk',
  'wd-Q662961': 'Vittorio',
};
// A landing, bridgehead, or the garrison coming under siege can *open* the fighting.
// An island or a mountain pass is a different feature from a town with the same name.
const exceptions = new Set([
  'Q752564', // Oviedo
  'Q715182', // Salla
  'Q477095', // Suomussalmi
  'Q20312942', // Fismes and Fismette
  'Q60270', // Dukla Pass
  'Q696844', // Anzio
  'Q2694984', // Remagen
  'Q116252514', // Chios
  'Q5454119', // Wonju
  'Q298614', // Asiago
  'Q7879625', // Seelow Heights
  'Q718805', // Ormoc Bay
  'Q2890419', // Yenangyaung, fighting to relieve troops after the oilfields fell
  'Q22115500', // Bobdubi Ridge, two distinct phases
  'Q15193698', // Air attacks on the Sui-ho Dam
]);

interface Window {
  place: string;
  from: string;
  through: string;
  confirmed?: true;
}
const windows: Record<string, Window[]> = {};
const contact: TheatreLinks = { links: {}, changes: {}, naval: [] };
let linked = 0;
const named = FRONT_THEATRES.map((t) => ({
  t,
  places: t.places.filter((p) => !p.neutral && !unnamed(p) && p.held.length),
}));

const naval = (e: WorldEvent) => e.tags.includes('naval-battle') || e.tags.includes('naval');
function match(e: WorldEvent, start: number, end: number) {
  if (naval(e) || exceptions.has(e.id.slice(3))) return;
  const title = norm(e.title);
  const site = sites[e.id];
  const hits: { t: FrontTheatre; p: FrontPlace; change: number }[] = [];
  for (const { t, places } of named) {
    if (t.end < start || t.start > end || (e.conflictId && e.conflictId !== t.conflictId)) continue;
    for (const p of places) {
      if (Math.abs(p.lat - e.location.lat) > 0.5) continue;
      if (site ? site !== p.name : !title.includes(norm(p.name))) continue;
      if (haversineKm(p.lat, p.lon, e.location.lat, e.location.lon) > (site ? 50 : 15)) continue;
      // Do not bind a city's fall to an unrelated nearby raid, an earlier occupation,
      // or a later liberation. A first-day landing need not end the battle.
      const changes = p.held.flat().filter((d) => d >= start && d <= end);
      if (changes.length) hits.push({ t, p, change: changes.at(-1)! });
    }
  }
  // Specific names take precedence ("Brest Fortress" rather than "Brest").
  const hit = hits.sort((a, b) => b.p.name.length - a.p.name.length)[0];
  if (!hit || hits.some((h) => h.t !== hit.t)) return;
  if (
    hit.change === start &&
    start !== end &&
    !/offensive/i.test(e.title) &&
    e.id !== 'wd-Q4315653' &&
    e.id !== 'wd-Q2889318' // The city fell on 9 November. Fighting continued outside it.
  )
    return;
  return hit;
}

// Within a mapped campaign, avoid putting a city on the map while the fighting is still
// well away from it. 30 km allows for a city's outskirts and the line's interpolation.
// Sample the approach at noon UTC. A capture can erase the last pocket, so its recorded
// date always counts. Only estimate the approach for a regional operation. A local
// battle or siege already dates the fighting at the site, even if the mesh is sparse.
const regional = new Set([
  'wd-Q162284',
  'wd-Q700960', // Kyiv, 1941 and 1943
  'wd-Q162357',
  'wd-Q275019', // Smolensk, 1941 and 1943
  'wd-Q1378270', // Jerusalem, including the advance through the hills
  'wd-Q714192', // Ancona, including the advance from the south
]);
function firstContact(
  e: WorldEvent,
  t: FrontTheatre,
  p: FrontPlace,
  start: number,
  change: number,
) {
  if (!t.clipToLand || !(regional.has(e.id) || /campaign|offensive/i.test(e.title))) return start;
  for (let d = start; d < change; d++) {
    const { lines } = frontAt(t, d + 0.5, isLand);
    if (nearestKm(p, lines) <= CONTACT_KM) return d;
  }
  return change;
}

for (const e of battles) {
  // A source can cover several years of separate operations with no date
  // for the marked position. Interior calendar years are not evidence here.
  if (BATTLE_DATE_REVIEWS[e.id.slice(3)]) continue;
  const span = listedSpan(e.time, 'day');
  if (!span) continue; // a month or year alone does not establish a day
  const start = dayNumber(span.startMs),
    end = dayNumber(span.endMs) - 1;
  const hit = match(e, start, end);
  if (!hit) continue;
  linked++;
  contact.changes[e.id] = hit.change;
  const { t, p, change } = hit;
  const from = firstContact(e, t, p, start, change);
  if (change !== end || from !== start)
    windows[e.id] = [{ place: p.name, from: iso(from), through: iso(change) }];
}

// A campaign's representative location can be a specific action, rather than a city
// changing sides. Guard these entries against future source-date or identity changes.
function local(id: string, place: string, ...ranges: [string, string][]) {
  const e = battles.find((e) => e.id === id);
  if (!e) throw new Error('Missing local battle ' + id);
  const whole = temporalSpan(e.time);
  windows[id] = ranges.map(([from, through]) => {
    if (
      ![from, through].every(
        (d) => Number.isFinite(Date.parse(d)) && iso(dayNumber(Date.parse(d))) === d,
      ) ||
      Date.parse(from) < whole.startMs ||
      Date.parse(through) >= whole.endMs ||
      through < from
    )
      throw new Error('Review local dates for ' + id);
    return { place, from, through };
  });
}
// The Neman crossing marks the start of the invasion, not the December retreat.
// Keep separate assaults separate. The city's later siege and the pockets
// beyond Baghdad's capture are recorded on the full event cards.
local('wd-Q12082703', 'Lwów centre', ['1918-11-01', '1918-11-22']);
local('wd-Q2776646', 'Nitzanim', ['1948-06-06', '1948-06-07'], ['1948-06-10', '1948-06-10']);
local('wd-Q2896682', 'Fort Budapest', ['1973-10-06', '1973-10-06'], ['1973-10-15', '1973-10-15']);
// https://history.army.mil/Research/Reference-Topics/Army-Birthdays/Chronology-of-Army-History/
local('wd-Q1804983', 'Baghdad', ['2003-04-03', '2003-04-09']);
// Each local marker follows its own sector of a larger offensive.
// https://media.defense.gov/2018/Feb/27/2001883197/-1/-1/1/FY2017_LIG_OCO_OIR_Q1_REPORT_DEC2016V2.PDF#page=10
// https://en.wikipedia.org/wiki/Battle_of_Mosul_(2016%E2%80%932017)
local('wd-Q27429856', 'Mosul', ['2016-11-01', '2017-07-10']);
local('wd-Q56408394', 'East Mosul', ['2016-11-01', '2017-01-24']);
// https://www.voanews.com/amp/iraq-tal-afar/4002669.html
local('wd-Q37426009', 'Tal Afar', ['2017-08-20', '2017-08-27']);
// https://ctc.westpoint.edu/the-hawija-offensive-a-liberation-exposes-faultlines/
local('wd-Q40532579', 'Hawija', ['2017-10-04', '2017-10-05']);
// The spring occupation and autumn withdrawal are distinct episodes.
// https://www.pravda.com.ua/news/2022/10/01/7369991/
local('wd-Q112132985', 'Lyman', ['2022-05-23', '2022-05-27'], ['2022-09-30', '2022-10-01']);
local('wd-Q114350880', 'Lyman', ['2022-09-30', '2022-10-01']);
// https://www.aljazeera.com/news/2024/12/8/taking-syria-the-oppositions-battles-shown-in-11-maps-for-11-days
local('wd-Q131355384', 'Aleppo', ['2024-11-29', '2024-11-30']);
local('wd-Q131392292', 'Homs', ['2024-12-06', '2024-12-07']);
// Capturing the dam was followed by counterattacks on the garrison.
// https://media.defense.gov/2023/May/05/2003216672/-1/-1/0/3667.PDF#page=134
local('wd-Q40889886', 'Haditha Dam', ['2003-04-01', '2003-04-10']);
// https://www.iraqinews.com/iraq-war/iraqi-army-says-anbars-held-annah-totally-recaptured/
local('wd-Q42663589', 'Anah', ['2017-09-19', '2017-09-21']);
// https://www.rudaw.net/english/categories/kurdistan/1012117/iraqi-forces-take-kirkuk-lower-kurdistan-flag
local('wd-Q42103453', 'Kirkuk city', ['2017-10-15', '2017-10-16']);
// The linked articles distinguish the assault, counterattack and separate
// return to the crossing. Keep the gap between the March phases at Ajdabiya.
local('wd-Q506595', 'Ajdabiya', ['2011-03-15', '2011-03-17'], ['2011-03-21', '2011-03-26']);
local(
  'wd-Q3477179',
  'Wazin crossing',
  ['2011-04-21', '2011-04-21'],
  ['2011-04-24', '2011-04-29'],
  ['2011-05-04', '2011-05-04'],
  ['2011-05-07', '2011-05-07'],
  ['2011-07-29', '2011-07-29'],
);
// https://arrecaballo.es/guerras-carlistas/primera-guerra-carlista-en-el-norte/operaciones-de-villareal-julio-a-diciembre-de-1836/
local('wd-Q3756025', 'Bilbao', ['1836-10-23', '1836-10-27'], ['1836-11-05', '1836-12-25']);
local('hist-french-invasion-of-russia', 'Kovno', ['1812-06-24', '1812-06-24']);
local('wd-Q2502519', 'Sabine Crossroads near Mansfield', ['1864-04-08', '1864-04-08']);
local('wd-Q130861', 'Ponyri railway station', ['1943-07-05', '1943-07-13']);
// Occupation of the headquarters at Yanzidong, before pursuit continued elsewhere.
// https://www.people.com.cn/24hour/n/2012/1211/c25408-19855596.html
local('wd-Q4870405', 'Bamianshan, Yanzidong headquarters', ['1950-01-19', '1950-01-22']);
local('wd-Q482979', 'Hill 303 near Waegwan', ['1950-08-15', '1950-08-17']);
local('wd-Q7737862', 'Yongsan counterattack', ['1950-09-01', '1950-09-05']);
// Evacuation from the southern beaches on 26 June followed the loss of the town.
local('wd-Q26757', 'Ongjin town', ['1950-06-25', '1950-06-25']);
local('wd-Q21030182', 'Kunduz city', ['2015-09-28', '2015-10-13']);
// Galeotti, Afghanistan 1979–88, chronology, p. 8. The intervals between
// these operations include a long truce. Do not show a continuous siege.
local(
  'wd-Q2382760',
  'Panjshir Valley',
  ['1980-04-09', '1980-04-12'],
  ['1980-08-28', '1980-09-20'],
  ['1980-11-08', '1980-11-16'],
  ['1981-09-06', '1981-09-11'],
  ['1982-05-16', '1982-06-01'],
  ['1982-08-28', '1982-09-10'],
  ['1984-04-19', '1984-05-05'],
  ['1984-09-05', '1984-09-16'],
  ['1985-06-16', '1985-07-16'],
);
for (const w of windows['wd-Q2382760']!) w.confirmed = true;
local('wd-Q4872492', 'Takur Ghar summit', ['2002-03-04', '2002-03-04']);
local('wd-Q1476042', 'Shah-i-Kot Valley', ['2002-03-02', '2002-03-13']);
local('wd-Q843588', 'Marjah district centre', ['2010-02-13', '2010-02-25']);
// Use the separately documented actions at the two campaign markers.
// https://npgallery.nps.gov/pdfhost/docs/NRHP/Text/66000100.pdf#page=5
local('wd-Q862443', 'Vicksburg', ['1863-05-18', '1863-07-04']);
// https://www.nps.gov/civilwar/search-battles-detail.htm?battleCode=pa002
local('wd-Q1377639', 'Gettysburg', ['1863-07-01', '1863-07-03']);
// Separate engagements under a single title in the linked histories.
// https://en.wikipedia.org/wiki/Battle_of_Dijon_(1870)
local(
  'wd-Q2744931',
  'Dijon',
  ['1870-10-29', '1870-10-30'],
  ['1870-12-18', '1870-12-18'],
  ['1871-01-21', '1871-01-23'],
);
// https://en.wikipedia.org/wiki/Battle_of_Mulhouse
// The Germans reoccupied the city on 25 August before the wider withdrawal ended.
local('wd-Q541958', 'Mulhouse', ['1914-08-07', '1914-08-10'], ['1914-08-14', '1914-08-25']);
// Only the closest approach to Moscow (within 40 km of the centre, pinned by the
// Moscow north line). The fighting across the region continued into spring.
local('wd-Q151290', 'Moscow', ['1941-11-28', '1941-12-08']);
// Assault on the outer defences through the surrender of the Arsenal.
// https://history.army.mil/portals/143/Images/Publications/catalog/70-58.pdf#page=45
local('wd-Q516202', 'Cherbourg', ['1944-06-22', '1944-06-27']);
// The Berlin offensive opened on the Oder. Soviet forces reached the city on 21 April.
local('hist-battle-of-berlin', 'Berlin', ['1945-04-21', '1945-05-02']);
// The city fell before the wider offensive ended. See the linked Manbij offensive article.
local('wd-Q23701421', 'Manbij', ['2016-06-18', '2016-08-12']);

// Mark the opening sector only during the breakthrough, then the encirclement
// continued east of both towns. The full campaign stays on the card.
local('wd-Q670489', 'Gorlice–Tarnów', ['1915-05-02', '1915-05-06']);
local('wd-Q2311799', 'Santander', ['1937-08-14', '1937-08-26']);
local('wd-Q22115500', 'Bobdubi Ridge', ['1943-04-22', '1943-05-29'], ['1943-06-30', '1943-08-19']);
local('wd-Q22115503', 'Mubo', ['1943-04-22', '1943-05-29'], ['1943-07-07', '1943-07-14']);
local('wd-Q2890569', 'Bielsa', ['1938-04-14', '1938-06-06']);
// The Ruhr marker is in Dortmund. The remaining pocket lay farther west.
local('wd-Q699093', 'Dortmund', ['1945-04-01', '1945-04-13']);
local('wd-Q2889635', 'Poljana', ['1945-05-14', '1945-05-15']);
// Local fighting in southern Hunan continued after Changsha fell.
local('wd-Q471955', 'Changsha', ['1944-06-16', '1944-06-18']);
local('wd-Q700646', 'Guilin', ['1944-11-01', '1944-11-11']);
local('wd-Q709303', 'Changsha', ['1942-01-01', '1942-01-04']);
// First attack on the 57th Division's outpost through the Chinese recapture.
// https://www.mnd.gov.tw/File/17490#page=6
// https://www.saac.gov.cn/zt/2014-09/15/content_67051.htm
local('wd-Q712505', 'Changde', ['1943-11-18', '1943-12-09']);
local('wd-Q371298', 'Meiktila', ['1945-02-28', '1945-03-03']);

// Individual phases in the event references. Keep the periods between actions empty.
local('wd-Q17622613', 'La Victoria', ['1812-06-20', '1812-06-20'], ['1812-06-29', '1812-06-29']);
local('wd-Q586801', 'Frenchtown', ['1813-01-18', '1813-01-18'], ['1813-01-22', '1813-01-22']);
local('wd-Q4872109', 'Prome', ['1825-12-01', '1825-12-02'], ['1825-12-05', '1825-12-05']);
local('wd-Q54740407', 'The Bluff', ['1916-02-14', '1916-02-15'], ['1916-03-02', '1916-03-02']);
local('wd-Q4808216', 'Oltu', ['1920-06-18', '1920-06-25'], ['1920-09-03', '1920-09-05']);
local('wd-Q4849818', 'Balaguer', ['1938-04-12', '1938-04-15'], ['1938-05-22', '1938-05-29']);
local('wd-Q15193698', 'Sui-ho Dam', ['1952-06-23', '1952-06-24'], ['1952-06-26', '1952-06-27']);
local('wd-Q65149601', 'Timimoun', ['1957-11-21', '1957-11-21'], ['1957-12-07', '1957-12-07']);
local('wd-Q15233581', 'Timbuktu', ['2012-06-13', '2012-06-13'], ['2012-06-29', '2012-06-29']);
local('wd-Q23021953', 'Butig', ['2016-02-20', '2016-03-01'], ['2016-11-26', '2016-11-30']);
local('wd-Q111032428', 'Balakliia', ['2022-02-26', '2022-03-03'], ['2022-09-06', '2022-09-08']);

for (const e of BATTLE_EVENTS) {
  const review = BATTLE_DATE_REVIEWS[e.id.slice(3)];
  if (!review) continue;
  const { confirmed } = review;
  if (!confirmed) {
    windows[e.id] = [];
    continue;
  }
  const days = typeof confirmed === 'string' ? [confirmed] : confirmed;
  const ranges: [string, string][] = [];
  for (const day of [...new Set(days)].sort()) {
    const last = ranges.at(-1);
    if (last && Date.parse(day) === Date.parse(last[1]) + dayToMs(1)) last[1] = day;
    else ranges.push([day, day]);
  }
  local(e.id, e.location.name, ...ranges);
  for (const w of windows[e.id]!) w.confirmed = true;
}

const json =
  '{\n' +
  Object.entries(windows)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, w]) => '  ' + JSON.stringify(id) + ': ' + JSON.stringify(w))
    .join(',\n') +
  '\n}\n';
if (process.argv.includes('--write')) await writeFile(out, json);
else if ((await readFile(out, 'utf8')).replace(/\r\n/g, '\n') !== json)
  throw new Error(
    'City marker dates changed. Review the data and run pnpm data:audit-battles --write.',
  );

// Import the production predicate only after generating its data, including on a clean build.
const { battlesOnDay, battleSiteWindows, battleContexts, battleAliases } =
  await import('../packages/shared/src/battle-timing');
const intervals = battles.flatMap((e) =>
  (battleSiteWindows(e.id) ?? [e.time]).flatMap((time) => {
    const span = listedSpan(time, 'day');
    return span ? [{ e, span }] : [];
  }),
);
for (const { e, span } of intervals) {
  const on = (ms: number) => battlesOnDay(ms)(e);
  if (on(span.startMs - 1) || !on(span.startMs) || !on(span.endMs - 1) || on(span.endMs))
    throw new Error('Invalid battle boundaries for ' + e.id);
}
const dated = new Set(intervals.map(({ e }) => e.id)).size;
console.log(
  battles.length +
    ' battle records, ' +
    dated +
    ' with at least one dated action, ' +
    (battles.length - dated) +
    ' without a playable day, ' +
    linked +
    ' linked to control changes in ' +
    FRONT_THEATRES.length +
    ' theatres, ' +
    Object.values(windows).filter((sites) => sites.length > 0).length +
    ' markers with local dates.',
);

// Review candidates only. The mesh also covers raids, uprisings, sea and air actions,
// and nearby conflicts. Never suppress an event on distance alone.
{
  const spatial = process.argv.includes('--spatial');
  const nearest = new Map<WorldEvent, { theatre: string; km: number }>();
  for (const t of FRONT_THEATRES) {
    const days = new Map<number, WorldEvent[]>();
    for (const { e, span } of intervals) {
      if (e.conflictId && t.conflictId !== e.conflictId) continue;
      const first = Math.max(t.start, dayNumber(span.startMs));
      const last = Math.min(t.end, dayNumber(span.endMs) - 1);
      if (last < first) continue;
      // The front build stores vertices to three decimal places. Include a
      // battlefield on a rim vertex (Mora) even if the extra decimal in the
      // event places it just outside. Keep full precision for the distance.
      const { lon, lat } = e.location;
      if (
        !holderAt(t, first, lon, lat, isLand) &&
        !t.places.some((p) => !p.neutral && p.lon === +lon.toFixed(3) && p.lat === +lat.toFixed(3))
      )
        continue;
      const links = (contact.links[e.id] ??= []);
      if (!links.includes(t.id)) links.push(t.id);
      if (naval(e)) {
        if (!contact.naval.includes(e.id)) contact.naval.push(e.id);
        continue;
      }
      if (!spatial) continue;
      for (let d = first; d <= last; d++) {
        if (!days.has(d)) days.set(d, []);
        days.get(d)!.push(e);
      }
    }
    for (const [d, records] of days) {
      const { lines } = frontAt(t, d + 0.5, isLand);
      for (const e of records) {
        const km = nearestKm(e.location, lines);
        const prev = nearest.get(e);
        if (!prev || km < prev.km) nearest.set(e, { theatre: t.id, km });
      }
    }
  }
  const path = new URL('battle-theatres.json', out);
  const saved = JSON.stringify(contact) + '\n';
  if (process.argv.includes('--write')) await writeFile(path, saved);
  else if ((await readFile(path, 'utf8')).replace(/\r\n/g, '\n') !== saved)
    throw new Error('Battle coverage changed. Run pnpm data:audit-battles --write.');
  if (spatial) {
    const far = [...nearest].filter(([, n]) => n.km > 70);
    const details = process.argv.includes('--details');
    for (const [e, n] of details ? nearest : far)
      console.log(
        [
          n.theatre,
          e.id,
          e.title,
          Number.isFinite(n.km) ? Math.round(n.km) + ' km' : 'no line',
          ...(details
            ? [
                n.km > 70 ? 'distant' : 'near',
                battleContexts.get(e.id)?.kind ?? '',
                battleAliases.get(e.id) ?? '',
              ]
            : []),
        ].join('\t'),
      );
    console.log(
      nearest.size +
        ' overlapping the control mesh, ' +
        far.length +
        ' never within 70 km at noon UTC. ' +
        far.filter(([e]) => !battleContexts.has(e.id)).length +
        ' without a review note. ' +
        far.filter(([e]) => battleAliases.has(e.id)).length +
        ' duplicates in the source data.',
    );
  }
}
