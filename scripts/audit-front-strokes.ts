/**
 * Forward check of every visible front, including maritime campaigns.
 * The reverse test (painted boundaries without a stroke) is audit-front-coverage.
 *
 * Defaults to every day at noon UTC. --changes uses the same transfer,
 * occupation and country-change dates as the coverage audit. --step-km
 * controls the search index only. Every segment is checked end to end.
 *
 *   pnpm exec tsx scripts/audit-front-strokes.ts --daily --web-land --json
 *   pnpm exec tsx scripts/audit-front-strokes.ts --changes --theatre 'ww2-(western-desert|norway)'
 *   pnpm exec tsx scripts/audit-front-strokes.ts --date 1940-05-06 --hour 0 --detail
 */
import { frontAudit, parts, wrap, type Point, type Zone } from './lib/front-audit';

const { days, frames, campaigns, json, hour, spacing, land } = await frontAudit('strokes');

// Allow tiny rounding differences from subdividing, wrapping and clipping
// coordinates. At the equator 1e-8 degrees is about one millimetre.
const epsilon = 1e-8;
type Edge = { x: number; y: number; dx: number; dy: number; touched: boolean };
const band = (lat: number) => Math.floor((lat * 111.2) / spacing);

function onEdge(edge: Edge, p: Point) {
  const x = wrap(p[0] - edge.x),
    y = p[1] - edge.y;
  const { dx, dy } = edge;
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
  return (x - t * dx) ** 2 + (y - t * dy) ** 2 <= epsilon ** 2;
}

// A visible piece may be a fraction of a longer edge in either direction.
// Both endpoints must lie on the SAME edge. Nearby vertices alone cannot
// validate a chord across a bend or a jump between disconnected lines.
class Edges {
  private rows = new Map<number, Edge[]>();
  private long: Edge[] = [];
  untouched = 0;

  add(a: Point, b: Point) {
    const dx = wrap(b[0] - a[0]),
      dy = b[1] - a[1];
    if (!Number.isFinite(dx + dy) || (!dx && !dy)) return;
    const edge = { x: a[0], y: a[1], dx, dy, touched: false };
    this.untouched++;
    const lo = band(Math.min(a[1], b[1]) - epsilon);
    const hi = band(Math.max(a[1], b[1]) + epsilon);
    // Bound memory even with a one-metre index spacing.
    if (hi - lo > 128) this.long.push(edge);
    else
      for (let i = lo; i <= hi; i++) {
        let row = this.rows.get(i);
        if (!row) this.rows.set(i, (row = []));
        row.push(edge);
      }
  }

  match(a: Point, b: Point) {
    const test = (e: Edge) => {
      if (!onEdge(e, a) || !onEdge(e, b)) return false;
      if (!e.touched) {
        e.touched = true;
        this.untouched--;
      }
      return true;
    };
    return this.rows.get(band(a[1]))?.some(test) || this.long.some(test);
  }
}

// Intersect the two fills' actual edge sets within one zone. A boundary
// of a detached post or of just one side cannot support a front stroke.
function sharedEdges(zone: Zone | undefined) {
  const index = new Edges();
  if (!zone) return index;
  const left = new Map<number, [Point, Point][]>();
  for (const fill of [zone.a, zone.b]) {
    for (const ring of fill) {
      let prev = ring.at(-1)!;
      for (const point of ring) {
        const forward = prev[0] < point[0] || (prev[0] === point[0] && prev[1] < point[1]);
        const a = forward ? prev : point,
          b = forward ? point : prev;
        const candidates = left.get(a[0]);
        if (fill === zone.a) {
          if (candidates) candidates.push([a, b]);
          else left.set(a[0], [[a, b]]);
        } else if (candidates?.some(([u, v]) => u[1] === a[1] && v[0] === b[0] && v[1] === b[1])) {
          index.add(a, b);
        }
        prev = point;
      }
    }
  }
  return index;
}

const counts = () => ({
  campaignDays: 0,
  rawFronts: 0,
  visibleFronts: 0,
  hiddenFronts: 0,
  rawSegments: 0,
  visibleSegments: 0,
  hiddenSegments: 0,
  invalidSegments: 0,
  unsupportedSegments: 0,
});
type Counts = ReturnType<typeof counts>;
type Issue = { id: string; date: string; reason: string; count: number; from: Point; to: Point };
const issues: Issue[] = [];
const totals = new Map<string, Counts>();
for await (const { day, date, scene, raw, shown } of frames()) {
  for (const { id, start, end } of campaigns) {
    if (day < start || day > end) continue;
    let n = totals.get(id);
    if (!n) totals.set(id, (n = counts()));
    n.campaignDays++;
    const original = parts(raw, id),
      visible = parts(shown, id);
    if (original.length) n.rawFronts++;
    if (visible.length) n.visibleFronts++;
    else if (original.length) n.hiddenFronts++;

    // Clipping can split one raw segment into several visible pieces.
    // Count a segment as hidden only if no visible portion survives.
    const source = new Edges();
    for (const line of original)
      for (let i = 1; i < line.length; i++) {
        n.rawSegments++;
        source.add(line[i - 1]!, line[i]!);
      }
    const zone = scene.zones.find((z) => z.id === id);
    const shared = visible.length ? sharedEdges(zone) : undefined;
    const examples = new Map<string, Issue>();
    for (const line of visible)
      for (let i = 1; i < line.length; i++) {
        const from = line[i - 1]!,
          to = line[i]!;
        n.visibleSegments++;
        const dx = wrap(to[0] - from[0]),
          dy = to[1] - from[1];
        let reason: string;
        if (!Number.isFinite(dx + dy) || (!dx && !dy)) {
          n.invalidSegments++;
          reason = Number.isFinite(dx + dy) ? 'zero length' : 'non-finite coordinates';
        } else {
          source.match(from, to);
          if (shared?.match(from, to)) continue;
          n.unsupportedSegments++;
          reason = zone ? 'no shared fill edge' : 'no matching zone';
        }
        // Retain one reproducible example per reason, campaign and date.
        const previous = examples.get(reason);
        if (previous) previous.count++;
        else examples.set(reason, { id, date, reason, count: 1, from, to });
      }
    n.hiddenSegments += source.untouched;
    issues.push(...examples.values());
  }
}

const checked = [...totals].map(([id, n]) => ({ id, ...n }));
const sum = counts();
for (const n of totals.values())
  for (const k of Object.keys(sum) as (keyof Counts)[]) sum[k] += n[k];
const summary = {
  hourUTC: hour,
  stepKm: spacing,
  land,
  dates: days.length,
  campaigns: totals.size,
  ...sum,
};
if (json) console.log(JSON.stringify({ summary, campaigns: checked, issues }));
else {
  const countOf = (n: number, label: string) => `${n} ${label}${n === 1 ? '' : 's'}`;
  console.log(
    `${countOf(summary.campaigns, 'campaign')}, ${countOf(days.length, 'date')} at ${hour}:00 UTC, ${countOf(sum.campaignDays, 'campaign-day')}, ${land} land mask.`,
  );
  console.log(
    `${countOf(sum.rawFronts, 'raw front')}, ${sum.visibleFronts} visible, ${sum.hiddenFronts} hidden.`,
  );
  console.log(
    `${countOf(sum.rawSegments, 'raw segment')}, ${sum.visibleSegments} after clipping, ${sum.hiddenSegments} fully hidden.`,
  );
  console.log(
    `${countOf(sum.invalidSegments, 'invalid segment')}, ${sum.unsupportedSegments} without shared fill edges.`,
  );
  for (const { id, date, reason, count, from, to } of issues.slice(0, 20))
    console.log(`${id} ${date}  ${count} ${reason}  ${from.join(',')} to ${to.join(',')}`);
}
if (issues.length) process.exitCode = 1;
