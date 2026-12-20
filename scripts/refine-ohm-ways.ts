/**
 * Recover compact geometry from the checked-in detailed OHM tiles. Run between
 * data:ohm and the date patches. Polygon rings retain their full ways. A border
 * ending in a maritime limit instead has a separate landward stroke.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { loadLandMask, type LandMask } from './lib/land-mask';
import { simplifyLine, type LonLat } from '../packages/shared/src/geo';

const dir = new URL('../apps/web/public/data/ohm/', import.meta.url);
const file = new URL('ways-coarse.json', dir);
const data = JSON.parse(await readFile(file, 'utf8')) as {
  ways: number[][];
  classes: string;
  originalCount?: number;
  borderParts?: Record<number, number[]>;
  spill?: Record<string, number[][]>;
  caspian?: { old: number[]; replacement: number };
};
const { tiles, tileDeg } = JSON.parse(await readFile(new URL('polities.json', dir), 'utf8')) as {
  tiles: string[];
  tileDeg: number;
};
const fine: number[][] = [];
// Each complete way lives in the tile of its middle vertex. Index those
// which extend into another tile so both ends get the same detail on zoom.
const spill: Record<string, number[][]> = {};
for (const tile of tiles) {
  const { ways } = JSON.parse(await readFile(new URL('ways-' + tile + '.json', dir), 'utf8')) as {
    ways: Record<string, number[]>;
  };
  const [col, row] = tile.split('_').map(Number) as [number, number];
  const west = col * tileDeg - 180,
    south = row * tileDeg - 90;
  for (const [i, line] of Object.entries(ways)) {
    fine[Number(i)] = line;
    let [w, s, e, n] = [180, 90, -180, -90];
    for (let k = 0; k < line.length; k += 2) {
      w = Math.min(w, line[k]!);
      e = Math.max(e, line[k]!);
      s = Math.min(s, line[k + 1]!);
      n = Math.max(n, line[k + 1]!);
    }
    if (w < west || e > west + tileDeg || s < south || n > south + tileDeg)
      (spill[tile] ??= []).push([w, s, e, n]);
  }
}
data.spill = spill;

// Sample along the line, not just at its vertices. A single two-point
// meridian on New Guinea runs over 250 km inland before crossing the shore.
function approach(line: number[], mask: LandMask): number[] {
  const result = line.slice(0, 2);
  if (mask.at(result[0]!, result[1]!) !== 2) return [];
  for (let i = 2; i < line.length; i += 2) {
    const a = line[i - 2]!,
      b = line[i - 1]!,
      dx = line[i]! - a,
      dy = line[i + 1]! - b;
    if (Math.abs(dx) > 180) break;
    const steps = Math.ceil(Math.hypot(dx, dy) / 0.01);
    for (let j = 1; j <= steps; j++) {
      const x = a + (dx * j) / steps,
        y = b + (dy * j) / steps;
      // End just inside the coastal band. A way can then turn down the
      // shore or extend far offshore as a maritime jurisdiction boundary.
      if (mask.at(x, y) !== 2) {
        result.push(+x.toFixed(4), +y.toFixed(4));
        return result;
      }
    }
    result.push(line[i]!, line[i + 1]!);
  }
  return result;
}

function coarseLine(line: number[]): number[] {
  if (line.length <= 8) return line;
  const points: LonLat[] = [];
  for (let i = 0; i < line.length; i += 2) points.push([line[i]!, line[i + 1]!]);
  let reduced = simplifyLine(points, 0.02);
  const [x, y] = points[0]!,
    [u, v] = points[points.length - 1]!;
  // Do not turn an island into a point, or a short curved arc into two
  // coincident edges. Keep the same endpoints in both levels of detail.
  if (reduced.length < 4 && Math.hypot(x - u, y - v) < 0.06) {
    reduced = simplifyLine(points, 0.003);
    if (reduced.length < 4) return line;
  }
  return reduced.flat();
}

const count = data.originalCount ?? data.ways.length;
const mask = await loadLandMask();
const parts: Record<number, number[]> = {};
const ways: number[][] = [];
const cuts: number[][] = [];
let restored = 0;
for (let id = 0; id < count; id++) {
  const line = fine[id];
  if (!line) throw Error('Missing detailed OHM way ' + id);
  if (line.length >= 4 && data.ways[id]!.length < 4) restored++;
  ways.push(coarseLine(line));
  if (line.length < 4 || data.classes[id] === '2') continue;
  const start = approach(line, mask);
  const reverse: number[] = [];
  for (let i = line.length - 2; i >= 0; i -= 2) reverse.push(line[i]!, line[i + 1]!);
  const end = approach(reverse, mask);
  if (start.length < 4 && end.length < 4) continue;
  const strokes =
    start.length === line.length && start.at(-2) === line.at(-2) && start.at(-1) === line.at(-1)
      ? [start]
      : [start, end];
  for (const stroke of strokes) {
    if (stroke.length < 4) continue;
    (parts[id] ??= []).push(count + cuts.length);
    cuts.push(stroke);
  }
}
data.originalCount = count;
data.ways = [...ways, ...cuts];
data.classes = data.classes.slice(0, count) + '2'.repeat(cuts.length);
data.borderParts = parts;
// Kaydak and the Dead Kultuk were bays on the old maps. The inland mask
// now sees dry land here. Preserve the historical boundary wherever two
// different polities meet, but clip a single owner's fill on today's shore,
// like the rest of the imagery. Match endpoints, never volatile OHM indices.
const segment = (x: number, y: number, u: number, v: number) =>
  fine.findIndex((w) => w[0] === x && w[1] === y && w.at(-2) === u && w.at(-1) === v);
const north = segment(52.7145, 46.8092, 53.1462, 45.746);
const bay = segment(53.1462, 45.746, 54.8338, 45.2243);
const south = segment(54.8338, 45.2243, 52.5199, 42.7739);
delete data.caspian;
if (north >= 0 && bay >= 0 && south >= 0) {
  const tail = fine[south]!;
  const west = tail.findIndex((x, i) => i % 2 === 0 && x < 52);
  if (west < 0) throw Error('Recheck the Caspian coast against the current shoreline');
  data.caspian = { old: [north, bay, south], replacement: data.ways.length };
  // The joining segments run through open water, outside the land raster.
  data.ways.push([52.7145, 46.8092, 51.7, 46.4, 51.5, 45.8, ...tail.slice(west)]);
  data.classes += '0';
}
await writeFile(file, JSON.stringify(data));
console.log(
  count +
    ' source ways, ' +
    restored +
    ' collapsed lines restored, ' +
    cuts.length +
    ' inland approaches to the coast.',
);
