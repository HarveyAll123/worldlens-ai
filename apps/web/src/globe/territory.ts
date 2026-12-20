/**
 * The Territories layer: countries of the day filled with their colours, and — where a war's
 * front is reconstructed (packages/shared fronts.ts) — the ground each side holds inside the
 * other's countries in the holder's colour, so occupation shows and moves with the front.
 *
 * OpenHistoricalMap gives each country the ways that bound it, not a polygon: its rings are
 * stitched here from those ways (they share end points). Everything is painted to map tiles
 * on a canvas (painted over one another, then shown at one opacity, so overlapping countries
 * never add up) and kept to the land (land.ts): a country is bounded by its waters, and its
 * colour belongs on its ground. Up close the tiles are painted from the detailed ways and the
 * detailed coast; from far away, from the coarse ones.
 */
import {
  ringArea,
  ringFrom,
  stitchOrder,
  unwrapRing,
  type FrontTheatre,
  type LonLat,
} from '@worldlens/shared';
import type { LandRing, LandSource, TileLand } from './land';
import type { OhmPolity } from './ohm';
import { polityColor, sideColor } from './territoryColors';

export { stitchOrder, stitchRings } from '@worldlens/shared';

/* -------------------------------------------------------------------- shapes */

/** LIVE and historical outlines share the tile renderer. A LIVE outline has
 * no event dates. Short strokes extend the underpaint to small offshore islands. */
export type CountryOutline = Pick<OhmPolity, 'name' | 'tier' | 'ways' | 'clip'> & {
  islets?: number[][];
};

export interface PolityShape {
  name: string;
  tier: 2 | 3;
  color: string;
  /** Closed rings as flat [lon, lat, …]; longitudes run on past ±180 where a ring crosses it. */
  rings: number[][];
  /** West, south, east, north of the rings (east may exceed 180). */
  bbox: [number, number, number, number];
  area: number;
  /** Its boundary where that is a coast or lies at sea (lines, not rings). */
  coast: number[][];
  /**
   * How far past that boundary (degrees) its colour reaches on land that no country is mapped
   * as holding: islands and headlands just outside the line drawn for it.
   */
  reach: number;
  /** The same shape from the detailed ways loaded so far (null: none of this country's). */
  fine: { rings: number[][]; coast: number[][] } | null;
}

/** Twelve nautical miles, a state's territorial sea: land inside it is taken as the state's. */
const REACH_DEG = 0.2;

interface Outline {
  coarse: number[][];
  classes: string | undefined;
  base: PolityShape | null;
  /** The exact detailed ways used for the last rebuild, in the order of the polity's ways. */
  detail?: Array<number[] | undefined>;
  shape: PolityShape | null;
}

const outlines = new WeakMap<CountryOutline, Outline>();

function unwrapLine(line: number[]): number[] {
  const out = line.slice();
  let shift = 0;
  for (let k = 2; k < out.length; k += 2) {
    const step = line[k]! - line[k - 2]!;
    if (step > 180) shift -= 360;
    else if (step < -180) shift += 360;
    out[k] = line[k]! + shift;
  }
  return out;
}

/** Rings cut to the part of a shape that counts (carried ground), still closed on their first point. */
function kept(rings: number[][], clip: OhmPolity['clip']): number[][] {
  if (!clip) return rings;
  const out: number[][] = [];
  for (const ring of rings)
    for (const turn of [0, 360, -360]) {
      const cut = clipRing(ring, turn, clip);
      if (cut) out.push([...cut, cut[0]!, cut[1]!]);
    }
  return out;
}

function keptLines(lines: number[][], clip: OhmPolity['clip']): number[][] {
  if (!clip) return lines;
  return lines.flatMap((line) => [0, 360, -360].flatMap((turn) => clipLine(line, turn, clip)));
}

function assemble(
  p: CountryOutline,
  lines: Array<number[] | undefined>,
  classes?: string,
): PolityShape | null {
  const rings = kept(
    stitchOrder(lines)
      .map((steps) => ringFrom(steps, (i) => lines[i]!))
      .filter((ring) => ring.length >= 8)
      .map(unwrapRing)
      .filter((r): r is number[] => !!r),
    p.clip,
  );
  if (!rings.length) return null;
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  let area = 0;
  for (const r of rings) {
    area += ringArea(r);
    for (let k = 0; k < r.length; k += 2) {
      w = Math.min(w, r[k]!);
      e = Math.max(e, r[k]!);
      s = Math.min(s, r[k + 1]!);
      n = Math.max(n, r[k + 1]!);
    }
  }
  const coast: number[][] = [];
  for (const line of p.islets ?? []) {
    coast.push(line);
    w = Math.min(w, line[0]!);
    s = Math.min(s, line[1]!);
    e = Math.max(e, line[2]!);
    n = Math.max(n, line[3]!);
  }
  if (classes)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line && line.length >= 4 && classes[p.ways[i]!] !== '2') coast.push(unwrapLine(line));
    }
  return {
    name: p.name,
    tier: p.tier,
    color: polityColor(p.name),
    rings,
    bbox: [w, s, e, n],
    area,
    coast: keptLines(coast, p.clip),
    // LIVE islet rows cover a tenth of a degree each. Allow a small overlap.
    // Historical city states need less reach than large territories.
    reach: p.islets ? 0.055 : Math.min(REACH_DEG, 0.25 * Math.sqrt(area)),
    fine: null,
  };
}

/**
 * A country's fillable shape from its boundary ways (kept per country). Simplification
 * can collapse a short border or an entire city state to one point, so the detailed ways
 * must be joined afresh when they arrive.
 */
export function polityShape(
  p: CountryOutline,
  coarse: number[][],
  classes?: string,
  fine?: Map<number, number[]>,
): PolityShape | null {
  let outline = outlines.get(p);
  // Picking only needs the rings. Reuse a painted outline with its coastline
  // when the caller omits classes, keeping its detailed tile cache intact.
  if (
    !outline ||
    outline.coarse !== coarse ||
    (classes !== undefined && outline.classes !== classes)
  ) {
    const base = assemble(
      p,
      p.ways.map((w) => coarse[w]),
      classes,
    );
    outline = { coarse, classes, base, shape: base };
    outlines.set(p, outline);
  }
  const { base, detail } = outline;
  if (!fine?.size) return base;
  const available = (way: number) => {
    const line = fine.get(way);
    return line && line.length >= 4 ? line : undefined;
  };
  if (p.ways.every((way, i) => available(way) === detail?.[i])) return outline.shape;
  const next = p.ways.map(available);
  outline.detail = next;
  const precise = next.some(Boolean)
    ? assemble(
        p,
        p.ways.map((way, i) => next[i] ?? coarse[way]),
        classes,
      )
    : null;
  if (precise) {
    // Tiles are culled before choosing a detail level. Include any newly visible land in
    // the coarse bounds, without changing the coarse rings or previously cached tiles.
    const [w, s, e, n] = (base ?? precise).bbox;
    const [x0, y0, x1, y1] = precise.bbox;
    outline.shape = {
      ...(base ?? precise),
      bbox: [Math.min(w, x0), Math.min(s, y0), Math.max(e, x1), Math.max(n, y1)],
      fine: { rings: precise.rings, coast: precise.coast },
    };
  } else outline.shape = base;
  return outline.shape;
}

export interface WarZone {
  id: string;
  maritime?: boolean;
  colorA: string;
  colorB: string;
  /** Countries that are each side's own: ground the other side holds in them is recoloured. */
  politiesA: RegExp;
  politiesB: RegExp;
  /** The ground each side holds (small polygons of [lon, lat]). */
  a: LonLat[][];
  b: LonLat[][];
  /** Unpaired land edges of the model, in unwrapped degrees. */
  limits?: number[][];
  limitWidth?: number;
  bbox: [number, number, number, number];
}

export function warZone(
  theatre: FrontTheatre,
  areas: { a: LonLat[][]; b: LonLat[][]; limits?: number[][] },
): WarZone | null {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of [...areas.a, ...areas.b])
    for (const [x, y] of poly) {
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
  if (w === Infinity) return null;
  return {
    id: theatre.id,
    maritime: !theatre.clipToLand,
    colorA: sideColor(theatre.colorA),
    colorB: sideColor(theatre.colorB),
    politiesA: new RegExp(theatre.politiesA, 'i'),
    politiesB: new RegExp(theatre.politiesB, 'i'),
    a: areas.a,
    b: areas.b,
    limits: areas.limits,
    limitWidth: Math.min(0.16, theatre.maxEdgeKm / 1800),
    bbox: [w, s, e, n],
  };
}

export interface TerritoryScene {
  /** The lighter tint for present-day land belongs to the Borders toggle. */
  live?: boolean;
  /** Changes whenever what is painted does. */
  key: string;
  /** Changes whenever the countries' own picture does (the war zones aside). */
  baseKey: string;
  /** In painting order: occupation regimes first, then states from the largest down. */
  polities: PolityShape[];
  /** Polity masks on which to show each side's colour where it holds ground. */
  zones: Array<WarZone & { paintA: PolityShape[]; paintB: PolityShape[] }>;
  /** Absent until it has loaded: the colours then reach territorial waters. */
  land: LandSource | null;
}

export function territoryScene(input: {
  active: CountryOutline[];
  /** Ground carried where nobody is mapped (OhmIndex.carried): painted under the countries. */
  carried?: OhmPolity[];
  coarse: number[][];
  /** One character per way: '2' inland, otherwise coastal or at sea. */
  classes?: string;
  /** Detailed lines of the ways loaded so far. */
  fine?: Map<number, number[]>;
  zones: WarZone[];
  land: LandSource | null;
  /** Names the set of countries (and the detail loaded); `zonesKey` the war zones' state. */
  baseKey: string;
  zonesKey: string;
}): TerritoryScene {
  const shapes = (list: CountryOutline[]) =>
    list
      .map((p) => polityShape(p, input.coarse, input.classes, input.fine))
      .filter((s): s is PolityShape => !!s)
      // Occupation regimes lie under the states (a state mapped over one wins); among states
      // the small ones are painted last, so enclaves and city states show.
      .sort((x, y) => (x.tier === y.tier ? y.area - x.area : y.tier - x.tier));
  // Carried ground under everything: whoever is mapped there is painted over it.
  const polities = [...shapes(input.carried ?? []), ...shapes(input.active)];
  const baseKey = `${input.baseKey}|${input.land ? 'land' : ''}`;
  // Keep home colours unless they are the opponent's. For instance, OHM still maps
  // a German military administration over parts of Belgium as the Allies liberate them.
  const mask = (home: RegExp, opposing: RegExp, opposingColor: string) =>
    polities.filter(
      (p) => opposing.test(p.name) || (p.color === opposingColor && home.test(p.name)),
    );
  return {
    key: `${baseKey}|${input.zonesKey}`,
    baseKey,
    polities,
    zones: input.zones.map((z) => ({
      ...z,
      paintA: mask(z.politiesA, z.politiesB, z.colorB),
      paintB: mask(z.politiesB, z.politiesA, z.colorA),
    })),
    land: input.land,
  };
}

/* ------------------------------------------------------------------ painting */

export interface TileRect {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** The detailed cell a close-up tile lies in (land.ts): shapes are cut to it once, then reused. */
export interface TileCell {
  key: number;
  rect: [number, number, number, number];
}

/** The whole-degree turns (…, -360, 0, 360) at which a box meets a rectangle. */
function turns(
  bbox: [number, number, number, number],
  west: number,
  south: number,
  east: number,
  north: number,
  pad = 0,
): number[] {
  if (bbox[3] + pad < south || bbox[1] - pad > north) return [];
  const out: number[] = [];
  for (const t of [-360, 0, 360])
    if (bbox[2] + pad + t >= west && bbox[0] - pad + t <= east) out.push(t);
  return out;
}

/** Whether anything of the scene falls in the tile. */
export function tileHasTerritory(scene: TerritoryScene, rect: TileRect): boolean {
  // In historical mode the land mask also supplies a background where
  // no surviving outline covers the tile. The land source culls the sea.
  if (!scene.live && scene.land) return true;
  return scene.polities.some(
    (p) => turns(p.bbox, rect.west, rect.south, rect.east, rect.north, p.reach).length > 0,
  );
}

/**
 * The land a tile's colours are kept to: of a shape, the rings (and lakes) whose box meets the
 * tile. A tile that no ring reaches is open sea, even in a cell with an island in it: the
 * island's country is mapped with its waters, and none of that belongs on this tile. (Keeping
 * the colours to an empty outline does not wipe them: Chromium draws nothing for an empty path,
 * so the sea round St Helena stayed painted.)
 */
export function landOnTile(land: TileLand, rect: TileRect): TileLand {
  if (land === 'sea' || land === 'land') return land;
  const meets = ({ bbox: [w, s, e, n] }: LandRing) =>
    e >= rect.west && w <= rect.east && n >= rect.south && s <= rect.north;
  const rings = land.land.filter(meets);
  return rings.length ? { land: rings, lakes: land.lakes.filter(meets) } : 'sea';
}

/** Sutherland–Hodgman on a flat closed ring: the part on the kept side of one straight line. */
function clipHalf(ring: number[], axis: 0 | 1, at: number, keepGreater: boolean): number[] {
  const out: number[] = [];
  const n = ring.length;
  for (let k = 0; k < n; k += 2) {
    const j = (k + 2) % n;
    const a = ring[k + axis]!;
    const b = ring[j + axis]!;
    const ain = keepGreater ? a >= at : a <= at;
    const bin = keepGreater ? b >= at : b <= at;
    if (ain) out.push(ring[k]!, ring[k + 1]!);
    // A corner on the boundary is already emitted as an inside vertex.
    if (ain !== bin && a !== at && b !== at) {
      const t = (at - a) / (b - a);
      if (axis === 0) out.push(at, ring[k + 1]! + t * (ring[j + 1]! - ring[k + 1]!));
      else out.push(ring[k]! + t * (ring[j]! - ring[k]!), at);
    }
  }
  return out;
}

/** A closed flat ring (its last point repeating the first), moved `turn` degrees east, cut to a box. */
export function clipRing(
  ring: number[],
  turn: number,
  [w, s, e, n]: [number, number, number, number],
): number[] | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < ring.length; k += 2) {
    const x = ring[k]! + turn;
    const y = ring[k + 1]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 <= w || x0 >= e || y1 <= s || y0 >= n) return null;
  let r = ring.slice(0, -2);
  if (turn) for (let k = 0; k < r.length; k += 2) r[k] = r[k]! + turn;
  if (x0 < w) r = clipHalf(r, 0, w, true);
  if (x1 > e) r = clipHalf(r, 0, e, false);
  if (y0 < s) r = clipHalf(r, 1, s, true);
  if (y1 > n) r = clipHalf(r, 1, n, false);
  return r.length >= 6 ? r : null;
}

/** The runs of a line that pass through a box (a point to either side kept, so strokes run on). */
export function clipLine(
  line: number[],
  turn: number,
  [w, s, e, n]: [number, number, number, number],
): number[][] {
  const out: number[][] = [];
  let run: number[] | null = null;
  for (let k = 2; k < line.length; k += 2) {
    const x = line[k - 2]! + turn;
    const y = line[k - 1]!;
    const u = line[k]! + turn;
    const v = line[k + 1]!;
    // A long segment can cross an entire cell without a vertex inside. After rejecting
    // disjoint boxes, test whether the longitude and latitude intervals overlap along it.
    let hit = !((x < w && u < w) || (x > e && u > e) || (y < s && v < s) || (y > n && v > n));
    if (hit && x !== u && y !== v) {
      const a = (w - x) / (u - x);
      const b = (e - x) / (u - x);
      const c = (s - y) / (v - y);
      const d = (n - y) / (v - y);
      hit = Math.max(Math.min(a, b), Math.min(c, d)) <= Math.min(Math.max(a, b), Math.max(c, d));
    }
    if (hit) {
      if (!run) out.push((run = [x, y]));
      run.push(u, v);
    } else run = null;
  }
  return out;
}

interface Paths {
  /** Flattened control polygons, closed once and reused across nearby cells. */
  rings?: number[][];
  fill?: Path2D;
  coast?: Path2D;
  /** Cut to a detailed cell, turns applied: by the cell's key. */
  cells?: Map<number, { fill: Path2D | null; coast: Path2D | null }>;
}

const paths = new WeakMap<object, Paths>();
const pathsOf = (o: object): Paths => {
  let p = paths.get(o);
  if (!p) paths.set(o, (p = {}));
  return p;
};

function ringsPath(rings: number[][]): Path2D {
  const path = new Path2D();
  for (const r of rings) {
    if (r.length < 6) continue;
    path.moveTo(r[0]!, r[1]!);
    for (let k = 2; k < r.length; k += 2) path.lineTo(r[k]!, r[k + 1]!);
    path.closePath();
  }
  return path;
}

function linesPath(lines: number[][]): Path2D {
  const path = new Path2D();
  for (const l of lines) {
    if (l.length < 4) continue;
    path.moveTo(l[0]!, l[1]!);
    for (let k = 2; k < l.length; k += 2) path.lineTo(l[k]!, l[k + 1]!);
  }
  return path;
}

/** Past a cell's edges, so a tile on the edge is painted whole. */
const CELL_PAD = 0.05;

/** A country's shape inside one detailed cell, from its detailed ways where they are loaded. */
function inCell(shape: PolityShape, cell: TileCell): { fill: Path2D | null; coast: Path2D | null } {
  const kept = pathsOf(shape);
  kept.cells ??= new Map();
  let piece = kept.cells.get(cell.key);
  if (piece) return piece;
  const [w, s, e, n] = cell.rect;
  const box: [number, number, number, number] = [
    w - CELL_PAD,
    s - CELL_PAD,
    e + CELL_PAD,
    n + CELL_PAD,
  ];
  const rings: number[][] = [];
  for (const t of turns(shape.bbox, box[0], box[1], box[2], box[3]))
    for (const ring of shape.fine?.rings ?? shape.rings) {
      const cut = clipRing(ring, t, box);
      if (cut) rings.push(cut);
    }
  const pad = shape.reach + CELL_PAD;
  const far: [number, number, number, number] = [w - pad, s - pad, e + pad, n + pad];
  const lines: number[][] = [];
  if (shape.reach > 0)
    for (const t of turns(shape.bbox, far[0], far[1], far[2], far[3], shape.reach))
      for (const line of shape.fine?.coast ?? shape.coast) lines.push(...clipLine(line, t, far));
  piece = {
    fill: rings.length ? ringsPath(rings) : null,
    coast: lines.length ? linesPath(lines) : null,
  };
  kept.cells.set(cell.key, piece);
  return piece;
}

// Reuse one local path for all close-up tiles in a cell. Transforming the
// entire campaign mesh on every tile was particularly costly on long fronts.
function areaPath(polys: LonLat[][], cell: TileCell | null): Path2D | null {
  const kept = pathsOf(polys);
  kept.rings ??= polys.map((poly) => [...poly.flat(), ...poly[0]!]);
  if (!cell) {
    kept.fill ??= ringsPath(kept.rings);
    return kept.fill;
  }
  kept.cells ??= new Map();
  const cached = kept.cells.get(cell.key);
  if (cached) return cached.fill;
  const [w, s, e, n] = cell.rect;
  const box: TileCell['rect'] = [w - CELL_PAD, s - CELL_PAD, e + CELL_PAD, n + CELL_PAD];
  const rings: number[][] = [];
  for (const ring of kept.rings) {
    for (const turn of [-360, 0, 360]) {
      const cut = clipRing(ring, turn, box);
      if (cut) rings.push(cut);
    }
  }
  const fill = rings.length ? ringsPath(rings) : null;
  kept.cells.set(cell.key, { fill, coast: null });
  return fill;
}

function landPath(ring: LandRing): Path2D {
  const kept = pathsOf(ring);
  kept.fill ??= ringsPath([ring.flat]);
  return kept.fill;
}

type Ctx = CanvasRenderingContext2D;

function frame(rect: TileRect, size: number) {
  const sx = size / (rect.east - rect.west);
  const sy = size / (rect.north - rect.south);
  return {
    sx,
    sy,
    place: (c: Ctx, turn = 0) =>
      c.setTransform(sx, 0, 0, -sy, (turn - rect.west) * sx, rect.north * sy),
    matrix: (turn = 0) => new DOMMatrix([sx, 0, 0, -sy, (turn - rect.west) * sx, rect.north * sy]),
    reset: (c: Ctx) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
    },
  };
}

/** Fill one polity at a time. Its own rings can enclose holes, in either winding order. */
function fillPolity(
  ctx: Ctx,
  f: ReturnType<typeof frame>,
  shape: PolityShape,
  cell: TileCell | null,
  at: number[],
): boolean {
  if (!at.length) return false;
  if (cell) {
    const piece = inCell(shape, cell).fill;
    if (!piece) return false;
    f.place(ctx);
    ctx.fill(piece, 'evenodd');
  } else {
    const kept = pathsOf(shape);
    kept.fill ??= ringsPath(shape.rings);
    for (const t of at) {
      f.place(ctx, t);
      ctx.fill(kept.fill, 'evenodd');
    }
  }
  return true;
}

function nearbyPolities(scene: TerritoryScene, rect: TileRect) {
  const near: Array<{ shape: PolityShape; at: number[] }> = [];
  for (const shape of scene.polities) {
    const at = turns(shape.bbox, rect.west, rect.south, rect.east, rect.north, shape.reach);
    if (at.length) near.push({ shape, at });
  }
  return near;
}

// Country colour and occupation masks need the very same ordering, including
// the coastal underpaint for headlands and islands outside the mapped rings.
function paintPolities(
  ctx: Ctx,
  f: ReturnType<typeof frame>,
  near: ReturnType<typeof nearbyPolities>,
  cell: TileCell | null,
  eligible?: PolityShape[],
  color?: string,
): boolean {
  let any = false;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  for (const { shape, at } of near) {
    if (shape.reach <= 0 || !(shape.fine?.coast ?? shape.coast).length) continue;
    const include = !eligible || eligible.includes(shape);
    if (!include && !any) continue;
    ctx.globalCompositeOperation = include ? 'source-over' : 'destination-out';
    ctx.strokeStyle = color ?? shape.color;
    ctx.lineWidth = shape.reach * 2;
    if (cell) {
      const piece = inCell(shape, cell).coast;
      if (!piece) continue;
      f.place(ctx);
      ctx.stroke(piece);
    } else {
      const kept = pathsOf(shape);
      kept.coast ??= linesPath(shape.coast);
      for (const t of at) {
        f.place(ctx, t);
        ctx.stroke(kept.coast);
      }
    }
    if (include) any = true;
  }
  for (const { shape, at } of near) {
    const include = !eligible || eligible.includes(shape);
    if (!include && !any) continue;
    ctx.globalCompositeOperation = include ? 'source-over' : 'destination-out';
    ctx.fillStyle = color ?? shape.color;
    if (fillPolity(ctx, f, shape, cell, at) && include) any = true;
  }
  return any;
}

/**
 * Paints the countries of one map tile (a plain latitude/longitude rectangle) onto a square
 * canvas: each country's reach past its coast first, the countries over that, and all of it
 * kept to the land (a tile with no land on it is left empty). `cell` is given for close-up
 * tiles: shapes are then cut to it (and come from the detailed ways).
 */
export function paintCountries(
  ctx: Ctx,
  scene: TerritoryScene,
  rect: TileRect,
  size: number,
  land: TileLand,
  cell: TileCell | null,
): void {
  const f = frame(rect, size);
  f.reset(ctx);
  ctx.clearRect(0, 0, size, size);
  const ground = landOnTile(land, rect);
  if (ground === 'sea') return;
  // Underpaint only once the coastline is available. This neutral tint
  // neither assigns a country nor participates in occupation masks.
  if (scene.land && !scene.live) {
    ctx.fillStyle = '#b4b2a8';
    ctx.fillRect(0, 0, size, size);
  }
  paintPolities(ctx, f, nearbyPolities(scene, rect), cell);
  f.reset(ctx);
  if (ground === 'land') return;
  // Keep only what is on land (at least one ring reaches the tile), and off the great lakes.
  const onTile = f.matrix();
  const shore = new Path2D();
  for (const ring of ground.land) shore.addPath(landPath(ring), onTile);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fill(shore, 'evenodd');
  if (ground.lakes.length) {
    const water = new Path2D();
    for (const ring of ground.lakes) water.addPath(landPath(ring), onTile);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(water, 'evenodd');
  }
  f.reset(ctx);
}

// Fade only the interpolated overlay at its unsupported inland rim.
// World coordinates keep the transition stable across tile boundaries
// and zoom levels. Neither country paint nor the contact line is erased.
function softenLimit(
  ctx: Ctx,
  f: ReturnType<typeof frame>,
  rect: TileRect,
  zone: WarZone,
  at: number[],
) {
  if (!zone.limits?.length) return;
  const width = zone.limitWidth!;
  for (const turn of at) {
    const near = zone.limits.filter(
      ([x, y, u, v]) =>
        Math.min(x!, u!) + turn <= rect.east + width &&
        Math.max(x!, u!) + turn >= rect.west - width &&
        Math.min(y!, v!) <= rect.north + width &&
        Math.max(y!, v!) >= rect.south - width,
    );
    if (!near.length) continue;
    const path = linesPath(near);
    f.place(ctx, turn);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    const steps = Math.min(32, Math.max(1, Math.ceil(width * Math.max(f.sx, f.sy))));
    // Successive strokes leave (k-1)/steps of the original overlay
    // at the kth band. One path per band prevents darker corners.
    for (let k = steps; k > 0; k--) {
      ctx.lineWidth = (2 * width * (k - 0.5)) / steps;
      ctx.globalAlpha = 1 / k;
      ctx.stroke(path);
    }
    ctx.lineCap = 'butt';
  }
  f.reset(ctx);
}

/** Whether a war zone of the scene reaches the tile (it is then painted over the countries). */
export function tileHasZones(scene: TerritoryScene, rect: TileRect): boolean {
  return scene.zones.some(
    (z) => turns(z.bbox, rect.west, rect.south, rect.east, rect.north).length > 0,
  );
}

/**
 * Paints the war zones of a tile over its countries (`ctx` already holds them; `countries` is
 * that same picture, untouched): ground one side holds inside the other's countries, in the
 * holder's colour. `scratch` is a second canvas of the same size.
 */
export function paintZones(
  ctx: Ctx,
  scratch: Ctx,
  scene: TerritoryScene,
  countries: CanvasImageSource,
  rect: TileRect,
  size: number,
  cell: TileCell | null,
): void {
  const f = frame(rect, size);
  const near = nearbyPolities(scene, rect);
  for (const zone of scene.zones) {
    const at = turns(zone.bbox, rect.west, rect.south, rect.east, rect.north);
    if (!at.length) continue;
    for (const [polities, held, color] of [
      [zone.paintA, zone.a, zone.colorA],
      [zone.paintB, zone.b, zone.colorB],
    ] as Array<[PolityShape[], LonLat[][], string]>) {
      if (!held.length || !near.some(({ shape }) => polities.includes(shape))) continue;
      const path = areaPath(held, cell);
      if (!path) continue;
      f.reset(scratch);
      scratch.clearRect(0, 0, size, size);
      if (!paintPolities(scratch, f, near, cell, polities, color)) continue;
      // Cell paths have already been shifted across the date line.
      scratch.setTransform(1, 0, 0, 1, 0, 0);
      scratch.globalCompositeOperation = 'destination-in';
      const mask = new Path2D();
      if (cell) mask.addPath(path, f.matrix());
      else for (const t of at) mask.addPath(path, f.matrix(t));
      scratch.fill(mask);
      // … and to what is painted at all: the land.
      scratch.drawImage(countries, 0, 0);
      softenLimit(scratch, f, rect, zone, at);
      f.reset(ctx);
      ctx.drawImage(scratch.canvas, 0, 0);
    }
  }
  f.reset(ctx);
}
