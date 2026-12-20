/**
 * Applies WorldLens's corrections (scripts/lib/ohm-patches.ts) to the OpenHistoricalMap
 * countries already built in apps/web/public/data/ohm/, without downloading anything.
 *
 *   pnpm data:ohm-patch            apply and write
 *   pnpm data:ohm-patch --dry-run  list what would change
 *   pnpm data:ohm-patch --carried  also list the ground carried
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { landTestFrom, type LandMaskData } from '../packages/shared/src/fronts';
import { patchPolities, type PolityRow } from './lib/ohm-patches';
import { inlandHoles } from './lib/ohm-holes';
import { resolveInland } from './lib/ohm-inland';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(here, '../apps/web/public/data/ohm');
const dry = process.argv.includes('--dry-run');

const index = JSON.parse(await readFile(path.join(DIR, 'polities.json'), 'utf8')) as {
  polities: PolityRow[];
  inland?: PolityRow[];
  patches?: string[];
  carried?: PolityRow[];
  carriedNotes?: string[];
} & Record<string, unknown>;
const {
  ways: coarse,
  caspian,
  classes,
} = JSON.parse(await readFile(path.join(DIR, 'ways-coarse.json'), 'utf8')) as {
  ways: number[][];
  classes: string;
  caspian?: { old: number[]; replacement: number };
};
const isLand = landTestFrom(
  JSON.parse(
    await readFile(path.resolve(here, '../packages/shared/src/data/fronts/land-mask.json'), 'utf8'),
  ) as LandMaskData,
);

const { log, carried, carriedNotes } = patchPolities(index.polities, coarse, isLand, caspian);
// Review the real outlines first. A provisional carried shape (e.g. a
// sliver of the next British territory in Upper Burma) can otherwise
// prevent recognition of a much larger missing historical district.
const holes = inlandHoles(index.polities, [], coarse, isLand, classes);
const reviewed = holes.flatMap(resolveInland);
// A few decisions cover only the interval between two provisional fills.
// Resolve these against the narrower gap, without adding any loop twice.
const remaining = inlandHoles(index.polities, carried, coarse, isLand, classes);
const extra = remaining
  .flatMap(resolveInland)
  .filter(
    (r) =>
      !reviewed.some(
        (p) =>
          p[1] < (r[2] ?? '9999') && r[1] < (p[2] ?? '9999') && p[6].join(',') === r[6].join(','),
      ),
  );
const inland = [...reviewed, ...extra];
console.log(
  holes.length,
  'inland gap intervals before provisional fills,',
  inland.length,
  'dated additions',
);
for (const line of log) console.log(`- ${line}`);
const before = JSON.stringify(index.carried ?? []);
console.log(
  `${log.length} change(s) to the countries; ${carried.length} stretch(es) of ground carried${dry ? ' (dry run: nothing written)' : ''}`,
);
if (process.argv.includes('--carried')) for (const line of carriedNotes) console.log(`  ~ ${line}`);
if (
  !dry &&
  (log.length ||
    JSON.stringify(carried) !== before ||
    JSON.stringify(index.inland) !== JSON.stringify(inland))
) {
  index.inland = inland;
  index.patches = [...(index.patches ?? []), ...log];
  index.carried = carried;
  index.carriedNotes = carriedNotes;
  await writeFile(path.join(DIR, 'polities.json'), JSON.stringify(index));
}
