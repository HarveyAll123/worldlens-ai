/**
 * Keep the palette stable over time while separating countries whose automatic
 * colours look alike. Only contemporaries sharing a non-maritime way constrain
 * each other. The historic powers and their dependencies retain fixed colours.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseOhmIndex, type OhmWays } from '../apps/web/src/globe/ohm';
import { colorGroup, groupColor } from '../apps/web/src/globe/territoryColors';

const data = new URL('../apps/web/public/data/ohm/', import.meta.url);
const read = async (file: string) => JSON.parse(await readFile(new URL(file, data), 'utf8'));
const { polities } = parseOhmIndex(await read('polities.json'));
const { classes } = (await read('ways-coarse.json')) as OhmWays;
const groups = polities.map((p) => colorGroup(p.name));
const neighbours = new Map<string, Set<string>>();
const link = (a: string, b: string) => {
  let list = neighbours.get(a);
  if (!list) neighbours.set(a, (list = new Set()));
  list.add(b);
};
const day = (d: string) => (d + '-01-01').slice(0, 10);
const owners = new Map<number, number[]>();
polities.forEach((p, i) => {
  for (const w of p.ways) {
    if (classes[w] === '0') continue;
    const seen = owners.get(w) ?? [];
    for (const j of seen) {
      const q = polities[j]!;
      if (
        groups[i] === groups[j] ||
        (q.end && day(q.end) <= day(p.start)) ||
        (p.end && day(p.end) <= day(q.start))
      )
        continue;
      link(groups[i]!, groups[j]!);
      link(groups[j]!, groups[i]!);
    }
    seen.push(i);
    owners.set(w, seen);
  }
});

function rgb(css: string) {
  if (css.startsWith('#')) return [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
  const [h, s, l] = css.match(/\d+/g)!.map(Number) as [number, number, number];
  const a = (s * Math.min(l, 100 - l)) / 10000;
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  });
}

// Handle groups with many neighbours first. Keep the original if possible.
// Otherwise choose the most distinct of a deterministic set of muted colours.
const corrections: Record<string, string> = {};
const palette = new Map([...neighbours.keys()].map((key) => [key, rgb(groupColor(key))]));
const ordered = [...neighbours].sort(([a, x], [b, y]) => y.size - x.size || (a < b ? -1 : 1));
for (const [key, others] of ordered) {
  if (key.startsWith('#')) continue;
  const adjacent = [...others].map((n) => palette.get(n)!);
  const distance = (color: number[]) =>
    Math.min(...adjacent.map((v) => Math.hypot(...v.map((c, i) => c - color[i]!))));
  let score = distance(palette.get(key)!);
  if (score >= 40) continue;
  for (let i = 0; i < 48; i++) {
    const candidate = groupColor(key + ' ' + i);
    const next = distance(rgb(candidate));
    if (next <= score) continue;
    score = next;
    corrections[key] = candidate;
    palette.set(key, rgb(candidate));
  }
}
const file = new URL('../apps/web/src/globe/territory-hues.json', import.meta.url);
await writeFile(file, JSON.stringify(corrections, null, 2) + '\n');
console.log(
  Object.keys(corrections).length +
    ' colour adjustments across ' +
    ordered.length +
    ' neighbouring groups.',
);
