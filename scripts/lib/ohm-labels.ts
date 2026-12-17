/**
 * Label points of OpenHistoricalMap polities (`label` in polities.json): where the globe writes
 * a country's name and flies to for it, and where it looks for the country holding that land
 * when the timeline moves on. Made by scripts/build-ohm-borders.ts from the coarse way geometry
 * (`pnpm data:ohm-labels` redoes only these, offline).
 *
 * A polity's boundary ways are joined end to end into rings, and the rings grouped into parts:
 * an outline and the holes in it (Lesotho in South Africa). The name goes at the pole of
 * inaccessibility of one part (packages/shared/src/geo.ts): the point of its land farthest from
 * its borders and coasts. The mean of all the boundary's vertices, used before, fell in the sea
 * for a country with islands far away (the Kingdom of the Netherlands in the Bay of Biscay,
 * pulled there by its Caribbean islands), on the far side of the world for one across ±180
 * (Fiji in Namibia) and outside a C-shaped or hollow one.
 *
 * Land: OpenHistoricalMap draws many states out to sea — territorial waters, and for some a
 * 200-mile claim (Ecuador 1966–2012 around the Galápagos, Chile 1952–1986) — so the parts are
 * ranked by the land in them and the point is kept on land, by Natural Earth's countries
 * (`Land`). Islands too small for that data are ranked by area, which is mostly their waters.
 * Land in Antarctica ranks after land anywhere else: no state's home is there (Madagascar's
 * Adélie Land).
 *
 * Which part: the state's home. For most that is its largest part, but not for an empire whose
 * colonies were part of the state itself: the Netherlands with Suriname, France with Algeria,
 * Portugal with Angola, Denmark with Greenland. Every version of a state (polities with the same
 * name) offers the pole of its largest part; an offer scores the years of all the versions it
 * lies in. Each version labels its largest part holding an offer kept (nearly) as long as the
 * best one it holds, so a colony held for a while does not take the name from the land the
 * state kept throughout, while a part held about as long does not outweigh a much larger one.
 * A few states that rule gets wrong are labelled on the part holding their seat (`HOME_AT`),
 * and so is a territory made only of islands too small for the land data, whose largest waters
 * are often around a far atoll: the part holding its capital (Wikidata's, in flags.json, found
 * among Natural Earth's place names: `seatsFrom`), the Cook Islands on Rarotonga.
 *
 * Where the point falls on the land of a smaller polity of another name, in force for most of
 * the period (OpenHistoricalMap maps claims over each other: New Spain over Comancheria), the
 * name moves off that land if the part has room for it (RIVAL_SHARE, CLEAR_KM).
 *
 * Last, the point must pass the app's own inside test (polityAt: bbox, then crossings of the
 * ways); where the ways read differently from the rings made of them, the nearest point that
 * does is used. With it goes the land of the part it is on (`LabelPlace`).
 */
import {
  haversineKm,
  insidePolygon,
  polygonAreaKm2,
  poleOfInaccessibility,
  ringAreaKm2,
  unwrapPolygon,
  unwrapLonLatRing,
  wrapLon,
  type LonLat,
  type Poly,
} from '../../packages/shared/src/geo';

const key = (p: LonLat) => `${p[0]},${p[1]}`;

/**
 * Lines joined end to end, in either direction, into closed rings (a closed line is a ring on
 * its own). A ring left open by a gap in the data is closed straight across the gap.
 */
export function joinRings(lines: LonLat[][]): LonLat[][] {
  const rings: LonLat[][] = [];
  const open: LonLat[][] = [];
  for (const line of lines) {
    if (line.length < 2) continue;
    if (key(line[0]!) === key(line[line.length - 1]!)) rings.push(line);
    else open.push(line);
  }
  const byEnd = new Map<string, number[]>();
  open.forEach((line, i) => {
    for (const k of [key(line[0]!), key(line[line.length - 1]!)]) {
      const at = byEnd.get(k);
      if (at) at.push(i);
      else byEnd.set(k, [i]);
    }
  });
  const used = new Uint8Array(open.length);
  for (let i = 0; i < open.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let ring = open[i]!.slice();
    const first = key(ring[0]!);
    for (;;) {
      const end = key(ring[ring.length - 1]!);
      if (end === first) break;
      const next = byEnd.get(end)?.find((j) => !used[j]);
      if (next === undefined) break;
      used[next] = 1;
      const line = open[next]!;
      ring = ring.concat(key(line[0]!) === end ? line.slice(1) : line.slice(0, -1).reverse());
    }
    if (key(ring[ring.length - 1]!) !== first) ring.push(ring[0]!);
    rings.push(ring);
  }
  return rings;
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boxOf(ring: LonLat[]): Box {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const [x, y] of ring) {
    b.minX = Math.min(b.minX, x);
    b.maxX = Math.max(b.maxX, x);
    b.minY = Math.min(b.minY, y);
    b.maxY = Math.max(b.maxY, y);
  }
  return b;
}

/** Whole turns of the globe that bring longitude `x` nearest the middle of `b`. */
const turn = (x: number, b: Box) => 360 * Math.round(((b.minX + b.maxX) / 2 - x) / 360);

/**
 * Rings without roles — an OpenHistoricalMap boundary lists outer and inner ways alike — as
 * polygons: a ring inside an odd number of others is a hole in the smallest one around it.
 */
export function polygonsFromRings(rings: LonLat[][]): Poly[] {
  const items = rings
    .filter((r) => r.length >= 4)
    .map((r) => {
      const ring = unwrapLonLatRing(r);
      return { ring, area: ringAreaKm2(ring), box: boxOf(ring) };
    })
    .filter((it) => it.area > 0)
    .sort((a, b) => b.area - a.area);
  // Ring a lies inside ring b when most of a few of its vertices do (rings may touch at one).
  const within = (a: (typeof items)[number], b: (typeof items)[number]) => {
    const t = turn((a.box.minX + a.box.maxX) / 2, b.box);
    if (a.box.minX + t < b.box.minX || a.box.maxX + t > b.box.maxX) return false;
    if (a.box.minY < b.box.minY || a.box.maxY > b.box.maxY) return false;
    const n = Math.min(5, a.ring.length - 1);
    let votes = 0;
    for (let k = 0; k < n; k++) {
      const [x, y] = a.ring[Math.floor((k * (a.ring.length - 1)) / n)]!;
      if (insidePolygon(x, y, [b.ring])) votes++;
    }
    return votes * 2 > n;
  };
  const parent: number[] = [];
  const depth: number[] = [];
  items.forEach((it, i) => {
    parent[i] = -1;
    depth[i] = 0;
    // Larger rings come first: the nearest one before it that holds it is the smallest.
    for (let j = i - 1; j >= 0; j--)
      if (within(it, items[j]!)) {
        parent[i] = j;
        depth[i] = depth[j]! + 1;
        break;
      }
  });
  const polys = new Map<number, Poly>();
  items.forEach((it, i) => {
    if (depth[i]! % 2 === 0) polys.set(i, [it.ring]);
  });
  items.forEach((it, i) => {
    if (depth[i]! % 2 === 1) polys.get(parent[i]!)?.push(it.ring);
  });
  return [...polys.values()];
}

/** A part of a polity: its polygon, area (km²) and extent. */
export interface Part {
  poly: Poly;
  area: number;
  /** Its land (km²) by `Land`; 0 without one. */
  land: number;
  box: Box;
}

/**
 * Antarctica as the Antarctic Treaty has it: south of 60°S. No state's home lies there, but a
 * wedge of it can hold more land than the colony that claimed it: France's Adélie Land (891,000
 * km² in the land data) was governed from Madagascar (566,000 km²) from 1924 to 1955.
 */
const ANTARCTIC_LAT = -60;

/** A part's land as a claim to be the polity's home: none for a part wholly in Antarctica. */
const homeLand = (p: Part) => (p.box.maxY < ANTARCTIC_LAT ? 0 : p.land);

/** A polity's parts, largest first, from its ways' coarse geometry ([lon, lat, lon, lat …]). */
export function polityParts(ways: number[], coarse: number[][], land?: Land): Part[] {
  const lines: LonLat[][] = [];
  for (const w of ways) {
    const flat = coarse[w];
    if (!flat || flat.length < 4) continue;
    const line: LonLat[] = [];
    for (let k = 0; k + 1 < flat.length; k += 2) line.push([flat[k]!, flat[k + 1]!]);
    lines.push(line);
  }
  const parts = polygonsFromRings(joinRings(lines)).map((poly) => ({
    poly,
    area: polygonAreaKm2(poly),
    land: land?.areaIn(poly) ?? 0,
    box: boxOf(poly[0]!),
  }));
  // Most land first where there is any — a part drawn out to sea for a maritime claim is as
  // large as its claim, not its land — and otherwise (islands too small for the land data)
  // the largest. Land in Antarctica comes after land anywhere else: a territory lying only
  // there is still labelled on its own land.
  return parts.sort((a, b) => homeLand(b) - homeLand(a) || b.land - a.land || b.area - a.area);
}

/** The part holding a point, or -1. */
function partAt(parts: Part[], [lon, lat]: LonLat): number {
  return parts.findIndex((p) => {
    if (lat < p.box.minY || lat > p.box.maxY) return false;
    const x = lon + turn(lon, p.box);
    return x >= p.box.minX && x <= p.box.maxX && insidePolygon(lon, lat, p.poly);
  });
}

/** "1941", "1941-04" or "1941-04-14" as a year with its fraction. */
function yearOf(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return y + (m - 1) / 12 + (d - 1) / 365;
}

/* ------------------------------------------------------------------------------------ land */

/**
 * Where the land is, so that a polity drawn out to sea — OpenHistoricalMap includes territorial
 * waters and, for some states, 200-mile claims (Ecuador 1966–2012 around the Galápagos, Chile
 * 1952–1986) — is labelled on its land rather than out at sea.
 */
export interface Land {
  /** Kilometres to the nearest coast: positive on land, negative at sea. */
  depth(lon: number, lat: number): number;
  /** Land inside a polygon (km²). */
  areaIn(poly: Poly): number;
}

const RES = 0.1;
const W = Math.round(360 / RES);
const H = Math.round(180 / RES);
const KM_PER_DEG = (6371.0088 * Math.PI) / 180;

/** Row crossings of a polygon's rings at each row's centre latitude (even–odd spans). */
function scanRows(rings: LonLat[][], visit: (row: number, x0: number, x1: number) => void): void {
  const rows = new Map<number, number[]>();
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[j]!;
      const [x2, y2] = ring[i]!;
      if (y1 === y2) continue;
      const r0 = Math.max(0, Math.ceil((Math.min(y1, y2) + 90) / RES - 0.5));
      const r1 = Math.min(H - 1, Math.floor((Math.max(y1, y2) + 90) / RES - 0.5));
      for (let r = r0; r <= r1; r++) {
        const y = (r + 0.5) * RES - 90;
        if (y < Math.min(y1, y2) || y >= Math.max(y1, y2)) continue;
        const xs = rows.get(r);
        const x = x1 + ((y - y1) * (x2 - x1)) / (y2 - y1);
        if (xs) xs.push(x);
        else rows.set(r, [x]);
      }
    }
  for (const [r, xs] of rows) {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) visit(r, xs[k]!, xs[k + 1]!);
  }
}

/** Cells (columns, any number of turns round the globe) whose centres lie in [x0, x1]. */
function columns(x0: number, x1: number): [number, number] {
  return [Math.ceil((x0 + 180) / RES - 0.5), Math.floor((x1 + 180) / RES - 0.5)];
}

/** Chamfer distance (km) from every cell to the nearest cell where `dist` is 0. */
function chamfer(dist: Float32Array): void {
  const dy = RES * KM_PER_DEG;
  const dx = new Float32Array(H);
  const dd = new Float32Array(H);
  for (let r = 0; r < H; r++) {
    dx[r] = dy * Math.cos(((r + 0.5) * RES - 90) * (Math.PI / 180));
    dd[r] = Math.hypot(dx[r]!, dy);
  }
  // Twice round, for paths across ±180.
  for (let round = 0; round < 2; round++) {
    for (let r = 0; r < H; r++) {
      const row = r * W;
      const up = row - W;
      for (let c = 0; c < W; c++) {
        const cl = c === 0 ? W - 1 : c - 1;
        const cr = c === W - 1 ? 0 : c + 1;
        let v = Math.min(dist[row + c]!, dist[row + cl]! + dx[r]!);
        if (r > 0)
          v = Math.min(v, dist[up + c]! + dy, dist[up + cl]! + dd[r]!, dist[up + cr]! + dd[r]!);
        dist[row + c] = v;
      }
    }
    for (let r = H - 1; r >= 0; r--) {
      const row = r * W;
      const down = row + W;
      for (let c = W - 1; c >= 0; c--) {
        const cl = c === 0 ? W - 1 : c - 1;
        const cr = c === W - 1 ? 0 : c + 1;
        let v = Math.min(dist[row + c]!, dist[row + cr]! + dx[r]!);
        if (r < H - 1)
          v = Math.min(
            v,
            dist[down + c]! + dy,
            dist[down + cl]! + dd[r]!,
            dist[down + cr]! + dd[r]!,
          );
        dist[row + c] = v;
      }
    }
  }
}

/** Land from polygons (Natural Earth's countries, say), on a 0.1° grid. */
export function landFrom(polys: Poly[]): Land {
  const land = new Uint8Array(W * H);
  for (const poly of polys)
    scanRows(poly, (r, x0, x1) => {
      const [c0, c1] = columns(x0, x1);
      for (let c = c0; c <= c1; c++) land[r * W + (((c % W) + W) % W)] = 1;
    });
  // Signed distance between cell centres: to the nearest sea on land, to the nearest land at sea.
  const toSea = new Float32Array(W * H);
  const toLand = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    toSea[i] = land[i] ? Infinity : 0;
    toLand[i] = land[i] ? 0 : Infinity;
  }
  chamfer(toSea);
  chamfer(toLand);
  const signed = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) signed[i] = land[i] ? toSea[i]! : -toLand[i]!;
  // Land cells per row so far, for land inside a span in one step.
  const before = new Int32Array(H * (W + 1));
  for (let r = 0; r < H; r++)
    for (let c = 0; c < W; c++)
      before[r * (W + 1) + c + 1] = before[r * (W + 1) + c]! + land[r * W + c]!;
  const count = (r: number, c0: number, c1: number): number => {
    // Columns may run past ±180 (an unwrapped polygon): split at the grid's edges.
    let n = 0;
    for (let c = c0; c <= c1;) {
      const base = Math.floor(c / W) * W;
      const end = Math.min(c1, base + W - 1);
      n += before[r * (W + 1) + end - base + 1]! - before[r * (W + 1) + c - base]!;
      c = end + 1;
    }
    return n;
  };
  return {
    depth(lon, lat) {
      const fx = (lon + 180) / RES - 0.5;
      const fy = Math.min(H - 1, Math.max(0, (lat + 90) / RES - 0.5));
      const c0 = Math.floor(fx);
      const r0 = Math.min(H - 2, Math.floor(fy));
      const tx = fx - c0;
      const ty = fy - r0;
      const at = (r: number, c: number) => signed[r * W + (((c % W) + W) % W)]!;
      return (
        (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - ty) +
        (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * ty
      );
    },
    areaIn(poly) {
      let km2 = 0;
      scanRows(unwrapPolygon(poly), (r, x0, x1) => {
        const [c0, c1] = columns(x0, x1);
        if (c1 < c0) return;
        const cell = (RES * KM_PER_DEG) ** 2 * Math.cos(((r + 0.5) * RES - 90) * (Math.PI / 180));
        km2 += count(r, c0, c1) * cell;
      });
      return km2;
    },
  };
}

/* ---------------------------------------------------------------------------------- labels */

export interface LabelledPolity {
  name: string;
  start: string;
  end: string | null;
  ways: number[];
  /** [west, south, east, north] as polities.json has it: the app looks no further (polityAt). */
  bbox: [number, number, number, number];
  /** Places named like its capital (`seatsFrom`); only one inside it counts. */
  seats?: LonLat[];
}

/**
 * Inside the polity by the app's own test (polityAt in apps/web/src/globe/ohm.ts, used for
 * clicks and for following a country through time): its bbox, then even–odd crossings of its
 * ways, a way's step across ±180 skipped.
 */
export function insideOwn(p: LabelledPolity, coarse: number[][], [lon, lat]: LonLat): boolean {
  const [w, s, e, n] = p.bbox;
  if (lon < w || lon > e || lat < s || lat > n) return false;
  let inside = false;
  for (const way of p.ways) {
    const c = coarse[way];
    if (!c) continue;
    for (let k = 0; k + 3 < c.length; k += 2) {
      const x1 = c[k]!;
      const y1 = c[k + 1]!;
      const x2 = c[k + 2]!;
      const y2 = c[k + 3]!;
      if (Math.abs(x2 - x1) > 180) continue;
      if (y1 > lat !== y2 > lat && lon < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1))
        inside = !inside;
    }
  }
  return inside;
}

/** How many decimals label points keep (about a kilometre); more for a speck that needs it. */
const round = (v: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

/** Where a polity's name is written, and the land it is written on. */
export interface LabelPlace {
  at: LonLat;
  /**
   * The land of the part the name is on (km², two significant figures; 0 for islands too small
   * for the land data): where two names run into each other on screen, the one with less land
   * gives way. A bbox is no measure of it: the Kingdom of the Netherlands' runs to Aruba.
   */
  land: number;
}

/**
 * Label points for polities (see the top of this file), in their order, rounded; null for one
 * without any area. `today` ends the periods still running.
 */
export function polityLabelPoints(
  polities: LabelledPolity[],
  coarse: number[][],
  today: string,
  land?: Land,
): Array<LonLat | null> {
  return polityLabelPlaces(polities, coarse, today, land).map((l) => l && l.at);
}

/** polityLabelPoints, with the land each name is written on. */
export function polityLabelPlaces(
  polities: LabelledPolity[],
  coarse: number[][],
  today: string,
  land?: Land,
): Array<LabelPlace | null> {
  const parts = polities.map((p) => polityParts(p.ways, coarse, land));
  // Versions of a state often share a part unchanged: find each pole once.
  const poles = new Map<string, LonLat>();
  const pole = (part: Part): LonLat => {
    const ring = part.poly[0]!;
    const key = `${part.area.toFixed(4)}|${ring.length}|${ring[0]}|${ring[ring.length >> 1]}`;
    let at = poles.get(key);
    if (!at) {
      if (land && part.land > 0) {
        at = poleOfInaccessibility(part.poly, 1, land.depth);
        // No point of it both inside and on land after all (a sliver of coast): any point.
        if (!(land.depth(at[0], at[1]) > 0)) at = poleOfInaccessibility(part.poly, 1);
      } else at = poleOfInaccessibility(part.poly, 1);
      poles.set(key, at);
    }
    return at;
  };
  const years = (p: LabelledPolity) => Math.max(0, yearOf(p.end ?? today) - yearOf(p.start));
  const rivalsAt = rivalsOf(polities, coarse, today);
  const versions = new Map<string, number[]>();
  polities.forEach((p, i) => {
    const list = versions.get(p.name);
    if (list) list.push(i);
    else versions.set(p.name, [i]);
  });
  const home: number[] = polities.map(() => 0);
  for (const members of versions.values()) {
    const offers = members
      .filter((i) => parts[i]!.length > 0)
      .map((i) => {
        const at = pole(parts[i]![0]!);
        let held = 0;
        for (const j of members) if (partAt(parts[j]!, at) >= 0) held += years(polities[j]!);
        return { at, held };
      });
    for (const i of members) {
      const own = parts[i]!;
      if (own.length < 2) continue;
      const seat = seatPart(polities[i]!, own);
      if (seat >= 0) {
        home[i] = seat;
        continue;
      }
      const held = offers.map((o) => ({ k: partAt(own, o.at), held: o.held }));
      const most = Math.max(0, ...held.filter((h) => h.k >= 0).map((h) => h.held));
      // The largest part holding an offer kept (nearly) as long as the longest-kept one.
      home[i] = Math.min(
        ...held.filter((h) => h.k >= 0 && h.held >= HOME_SHARE * most).map((h) => h.k),
      );
      if (!Number.isFinite(home[i])) home[i] = 0;
    }
  }
  return polities.map((p, i) => {
    const own = parts[i]!;
    if (!own.length) return null;
    const part = own[home[i]!]!;
    const km2 = Number(part.land.toPrecision(2));
    const seat = seatIn(p, own, part);
    const at = clearOf(
      rivalsAt(i),
      part,
      pole(part),
      coarse,
      land,
      seat?.land ? seat.at : undefined,
    );
    const ok = (q: LonLat) =>
      insideOwn(p, coarse, q) &&
      insidePolygon(q[0], q[1], part.poly) &&
      (!land || !(part.land > 0) || land.depth(q[0], q[1]) > 0);
    for (const decimals of [2, 3]) {
      const q: LonLat = [round(at[0], decimals), round(at[1], decimals)];
      if (ok(q)) return { at: q, land: km2 };
    }
    // Ways the app reads differently from the rings made of them (a gap, a bbox rounded inside
    // a speck of a polity): the point nearest the pole that passes both, else the app's test.
    const app = (q: LonLat) => insideOwn(p, coarse, q);
    const q =
      nearestPassing(part, at, ok) ??
      nearestPassing(part, at, app) ??
      nearestPassing(boxOfWays(p.ways, coarse), at, app) ??
      ([round(at[0], 3), round(at[1], 3)] as LonLat);
    return { at: q, land: km2 };
  });
}

/**
 * Another polity's land under a name reads as that polity's: a click there opens it (polityAt
 * prefers the smaller), and its own name is written beside. OpenHistoricalMap maps claims over
 * each other: the Viceroyalty of New Spain of 1795–1803 holds Louisiana and the Comanche lands,
 * and the pole of that part was in Comancheria, 136 km from Comancheria's own name, with
 * Mexico unnamed; the Republic of Texas was named there too, Bolivia in Paraguay. A rival is a
 * polity of another name with a smaller bbox (the one polityAt picks) in force for at least
 * this share of a version's period — so a state's name stays put over a brief occupation.
 */
const RIVAL_SHARE = 0.5;

/**
 * How far from its rivals' land a name must move to (km), and from the coast where it has land;
 * otherwise it stays: an umbrella over its colonies (the British Western Pacific Territories
 * over the Solomon Islands, French Indochina over Tonkin) has no land of its own to move to,
 * and the two names share one spot (countryNames in the web app).
 */
const CLEAR_KM = 50;

/** How far from its seat a name labelled by HOME_AT may move off its rivals' land (km). */
const SEAT_KM = 1000;

/** For polity `i`, its rivals holding a point (RIVAL_SHARE). */
function rivalsOf(
  polities: LabelledPolity[],
  coarse: number[][],
  today: string,
): (i: number) => (at: LonLat) => LabelledPolity[] {
  const span = polities.map((p) => [yearOf(p.start), yearOf(p.end ?? today)] as const);
  const size = polities.map((p) => (p.bbox[2] - p.bbox[0]) * (p.bbox[3] - p.bbox[1]));
  return (i) =>
    ([lon, lat]) => {
      const p = polities[i]!;
      const [a0, a1] = span[i]!;
      return polities.filter((q, j) => {
        const [w, s, e, n] = q.bbox;
        if (q.name === p.name || lon < w || lon > e || lat < s || lat > n) return false;
        if (!(size[j]! < size[i]!)) return false;
        const [b0, b1] = span[j]!;
        if (Math.min(a1, b1) - Math.max(a0, b0) < RIVAL_SHARE * (a1 - a0)) return false;
        return insideOwn(q, coarse, [lon, lat]);
      });
    };
}

/** How far a point is from a polity's ways (km, flat about the point): negative inside it. */
function outside(p: LabelledPolity, coarse: number[][], [lon, lat]: LonLat): number {
  const kx = KM_PER_DEG * Math.cos(lat * (Math.PI / 180));
  let best = Infinity;
  for (const way of p.ways) {
    const c = coarse[way];
    if (!c) continue;
    for (let k = 0; k + 3 < c.length; k += 2) {
      if (Math.abs(c[k + 2]! - c[k]!) > 180) continue;
      const ax = (c[k]! - lon) * kx;
      const ay = (c[k + 1]! - lat) * KM_PER_DEG;
      const dx = (c[k + 2]! - lon) * kx - ax;
      const dy = (c[k + 3]! - lat) * KM_PER_DEG - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      best = Math.min(best, (ax + t * dx) ** 2 + (ay + t * dy) ** 2);
    }
  }
  const d = Math.sqrt(best);
  return insideOwn(p, coarse, [lon, lat]) ? -d : d;
}

/**
 * The name kept off its rivals' land (RIVAL_SHARE): the pole searched again without the land
 * of each rival it falls in, until it falls in none — within SEAT_KM of the seat for a state
 * labelled by HOME_AT (New Spain off Comancheria went to Arizona, Mexico still unnamed). It
 * stays where it was when no point of the part is CLEAR_KM from them all.
 */
function clearOf(
  rivalsAt: (at: LonLat) => LabelledPolity[],
  part: Part,
  at: LonLat,
  coarse: number[][],
  land?: Land,
  seat?: LonLat,
): LonLat {
  const avoid = rivalsAt(at);
  for (let round = 0; avoid.length && round < 4; round++) {
    const depth = (lon: number, lat: number) => {
      let d = land && part.land > 0 ? land.depth(lon, lat) : Infinity;
      if (seat) d = Math.min(d, SEAT_KM - haversineKm(seat[1], seat[0], lat, lon));
      for (const r of avoid) d = Math.min(d, outside(r, coarse, [lon, lat]));
      return d;
    };
    const next = poleOfInaccessibility(part.poly, 1, depth);
    if (!(depth(next[0], next[1]) >= CLEAR_KM)) return at;
    const more = rivalsAt(next).filter((r) => !avoid.includes(r));
    if (!more.length) return next;
    avoid.push(...more);
  }
  return at;
}

/**
 * The point HOME_AT sets for a polity, if its home part holds it (`land`: a state with land,
 * whose name moves off a rival's land only so far from it).
 */
function seatIn(p: LabelledPolity, own: Part[], part: Part): { at: LonLat; land: boolean } | null {
  const hint = HOME_AT[p.name];
  if (!hint || !insidePolygon(hint[0], hint[1], part.poly)) return null;
  return { at: hint, land: own.some((o) => homeLand(o) > 0) };
}

/** The extent of a polity's ways, for searching them all. */
function boxOfWays(ways: number[], coarse: number[][]): { box: Box } {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const w of ways) {
    const c = coarse[w] ?? [];
    for (let k = 0; k + 1 < c.length; k += 2) {
      b.minX = Math.min(b.minX, c[k]!);
      b.maxX = Math.max(b.maxX, c[k]!);
      b.minY = Math.min(b.minY, c[k + 1]!);
      b.maxY = Math.max(b.maxY, c[k + 1]!);
    }
  }
  return { box: b };
}

/** Share of the longest-kept offer that an offer in a larger part needs to win. */
const HOME_SHARE = 0.9;

/**
 * The part holding a polity's seat, or -1: the point HOME_AT sets for its name, else for a
 * polity of islands too small for the land data its capital. Such parts are ranked by area,
 * which is mostly their territorial waters, so an atoll with a wide lagoon, or a chain of
 * islets whose waters join, outranked the island the territory was ruled from: the Cook
 * Islands were named on Penrhyn, 1,371 km from Avarua, the Seychelles on Aldabra.
 */
function seatPart(p: LabelledPolity, own: Part[]): number {
  const hint = HOME_AT[p.name];
  const hinted = hint ? partAt(own, hint) : -1;
  if (hinted >= 0 || own.some((part) => homeLand(part) > 0)) return hinted;
  for (const at of p.seats ?? []) {
    const k = partAt(own, at);
    if (k >= 0) return k;
  }
  return -1;
}

/**
 * A place's name for matching Wikidata's spelling to Natural Earth's: "St. George's" is "Saint
 * George's", "Nukuʻalofa" is "Nuku'alofa" (no accents, marks or punctuation).
 */
export function placeKey(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\bst\.?\s/g, 'saint ')
    .replace(/[^\p{L}\p{N}]|\p{Lm}/gu, '');
}

/** A row of places/names.json: id, name, lat, lon, label zoom, kind, another name. */
export type PlaceRow = [string, string, number, number, number, string, string?];

/**
 * Where each polity was ruled from: the places named like its capitals (Wikidata P36, as
 * flags.json has them) among Natural Earth's cities and islands (places/names.json; the
 * capital of the Italian Islands of the Aegean is listed as Rhodes, which Natural Earth has as
 * an island). Every place of the name is kept (Natural Earth has five cities called Victoria);
 * a polity's own parts pick the one in them.
 */
export function seatsFrom(
  capitals: Record<string, { capitals?: string[] } | undefined>,
  places: PlaceRow[],
): (wikidata: string | null) => LonLat[] {
  const at = new Map<string, LonLat[]>();
  for (const [, name, lat, lon, , kind, alt] of places) {
    if (kind !== 'C' && kind !== 'c' && kind !== 'i') continue;
    for (const key of new Set([name, alt ?? name].map(placeKey))) {
      const list = at.get(key);
      if (list) list.push([lon, lat]);
      else at.set(key, [[lon, lat]]);
    }
  }
  return (wikidata) => {
    const names = (wikidata && capitals[wikidata]?.capitals) || [];
    return names.flatMap((c) => at.get(placeKey(c)) ?? []);
  };
}

/**
 * The few states the rule above labels away from their seat, with a point of the land that was
 * their home: the part holding it is labelled while the state holds it; a version without such
 * a part is left to the rule. Vichy's French State held Algeria as long as France itself;
 * Denmark–Norway's largest land was Greenland; OpenHistoricalMap keeps the name Viceroyalty of
 * New Spain for Cuba until 1899, much longer than for Mexico (from 1821 the point is no longer
 * in it). OpenHistoricalMap's Kingdom of Sardinia of 1796–1815 holds only its island (the
 * court sat in Cagliari from 1798 to 1814), so the rule kept the name there after the court
 * went back to Turin. The United Kingdom of Portugal, Brazil and the Algarves was ruled from
 * Rio de Janeiro until 1821, but the name stayed with Portugal alone until 1825. Saint Helena,
 * Ascension and Tristan da Cunha has a single version under that name, Tristan da Cunha's
 * waters are its largest part, and the place names have no Jamestown on Saint Helena to find
 * its capital by (seatsFrom).
 */
const HOME_AT: Record<string, LonLat> = {
  'French State': [3.43, 46.13], // Vichy
  'Denmark–Norway': [9.5, 61], // Norway, the larger of its two kingdoms in Europe
  'Viceroyalty of New Spain': [-99.13, 19.43], // Mexico City
  'Kingdom of Sardinia': [7.69, 45.07], // Turin
  'United Kingdom of Portugal, Brazil and the Algarves': [-43.3, -22.9], // Rio de Janeiro
  'Saint Helena, Ascension and Tristan da Cunha': [-5.72, -15.92], // Jamestown
};

/** The grid point of an extent nearest `at` that passes `ok`, rounded; null if none does. */
function nearestPassing(
  { box }: { box: Box },
  at: LonLat,
  ok: (q: LonLat) => boolean,
): LonLat | null {
  if (!Number.isFinite(box.minX)) return null;
  const { minX, maxX, minY, maxY } = box;
  for (const [n, decimals] of [
    [40, 2],
    [160, 3],
  ] as const) {
    let best: LonLat | null = null;
    let dist = Infinity;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const lon = wrapLon(minX + ((maxX - minX) * i) / n);
        const lat = minY + ((maxY - minY) * j) / n;
        const q: LonLat = [round(lon, decimals), round(lat, decimals)];
        const d = haversineKm(at[1], at[0], q[1], q[0]);
        if (d < dist && ok(q)) [best, dist] = [q, d];
      }
    if (best) return best;
  }
  return null;
}
