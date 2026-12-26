/** Regenerate the last-resort publisher comparisons with node scripts/import-crosswire.mjs.
 * Pinned edition. Review the output and methodology before updating the date. */
import { writeFile } from 'node:fs/promises';

const url = 'https://crosswire.online/data/archive/outlets-2026-12-02.json';
const response = await fetch(url);
if (!response.ok) throw new Error('Crosswire returned ' + response.status);
const data = await response.json();
if (
  data.license !== 'https://creativecommons.org/licenses/by/4.0/' ||
  data.attribution !== 'Crosswire (crosswire.online)'
)
  throw new Error('Review licensing before importing');

const entries = new Map();
for (const { outlets } of data.countries) {
  for (const { homepage, id, lean } of outlets) {
    // Center is also the directory's default for unknowns. A section of a site
    // (e.g. /news) cannot vouch for the entire domain, either.
    const site = new URL(homepage);
    if (site.pathname !== '/' || !['left', 'right'].includes(lean)) continue;
    const host = site.hostname.replace(/^www\./, '');
    if (entries.has(host) || !/^[a-z0-9-]+$/.test(id)) throw new Error('Review ' + host);
    entries.set(host, [id, lean]);
  }
}
const rows = [...entries.keys()]
  .sort()
  .map((host) => '  ' + JSON.stringify(host) + ': ' + JSON.stringify(entries.get(host)) + ',');
await writeFile(
  new URL('../apps/api/src/data/crosswire.ts', import.meta.url),
  [
    '/** Crosswire (crosswire.online) news outlet directory, 2 Dec 2026 edition.',
    ' * ' + url,
    ' * Adapted under ' + data.license + ' by scripts/import-crosswire.mjs.',
    ' * Exact domains, outlet IDs and approximate left/right comparisons only.',
    ' * See https://crosswire.online/methodology for limits. */',
    '// prettier-ignore',
    "export const CROSSWIRE: Readonly<Record<string, [string, 'left' | 'right']>> = {",
    ...rows,
    '};',
    '',
  ].join('\n'),
);
