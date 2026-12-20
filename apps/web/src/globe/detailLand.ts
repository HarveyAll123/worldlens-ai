/**
 * Full OSM coastlines, packed by scripts/build-detail-land.py. Download one
 * compressed group for neighbouring tiles. Decode only the small rectangles
 * actually visited, keeping the rest as bytes.
 */
import type { LandCellIndex, LandRing, TileLand } from './land';

export interface DetailIndex extends LandCellIndex {
  sublevel: number;
  scale: number;
}

export async function fetchDetail(name: string): Promise<Uint8Array> {
  const response = await fetch(`/data/land-detail/${name}.bin`);
  if (!response.ok || !response.body) throw new Error('Detailed coast unavailable');
  const bytes = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(bytes).arrayBuffer());
}

type Group = (i: number) => TileLand;

export function decodeDetail(bytes: Uint8Array, count: number, scale: number): Group {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'WLD1') throw new Error('Unknown coastline');
  let at = 4;
  function uint() {
    let value = 0;
    for (let shift = 0; shift <= 28 && at < bytes.length; shift += 7) {
      const byte = bytes[at++]!;
      value |= (byte & 127) << shift;
      if (byte < 128) return value >>> 0;
    }
    throw new Error('Invalid coastline record');
  }
  function delta() {
    const n = uint();
    return (n >>> 1) ^ -(n & 1);
  }

  const offsets: number[] = [];
  for (let i = 0; i < count; i++) {
    offsets.push(at);
    for (let r = uint() - 1; r > 0; r--) {
      // Skip pairs of varints without allocating points.
      let remaining = 2 * uint();
      while (remaining > 0 && at < bytes.length) if (bytes[at++]! < 128) remaining--;
      if (remaining) throw new Error('Truncated coastline');
    }
  }
  if (at !== bytes.length) throw new Error('Unexpected coastline length');
  const decoded = new Map<number, TileLand>();
  return (i) => {
    const hit = decoded.get(i);
    if (hit) return hit;
    at = offsets[i]!;
    const kind = uint();
    if (kind < 2) return kind ? 'land' : 'sea';
    const land: LandRing[] = [];
    for (let r = 1; r < kind; r++) {
      let x = 0,
        y = 0,
        w = Infinity,
        s = Infinity,
        e = -Infinity,
        n = -Infinity;
      const flat: number[] = [];
      for (let j = uint(); j > 0; j--) {
        x += delta();
        y += delta();
        w = Math.min(w, x);
        s = Math.min(s, y);
        e = Math.max(e, x);
        n = Math.max(n, y);
        flat.push(x / scale, y / scale);
      }
      land.push({ flat, bbox: [w / scale, s / scale, e / scale, n / scale] });
    }
    const shape = { land, lakes: [] };
    decoded.set(i, shape);
    return shape;
  };
}

type Box = LandRing['bbox'];

// Full coastline polygons include the interiors of the great lakes. Keep
// the existing separate lake mask, including its holes for lake islands.
function withLakes(land: TileLand, base: TileLand, box: Box): TileLand {
  if (land === 'sea' || typeof base === 'string' || !base.lakes.length) return land;
  const [w, s, e, n] = box;
  const lakes = base.lakes.filter(({ bbox: [x, y, u, v] }) => x <= e && u >= w && y <= n && v >= s);
  if (!lakes.length) return land;
  return {
    land: land === 'land' ? [{ bbox: box, flat: [w, s, e, s, e, n, w, n] }] : land.land,
    lakes,
  };
}

export class DetailLand {
  private readonly groups = new Map<number, Group | Promise<Group>>();
  private readonly side: number;

  constructor(
    readonly index: DetailIndex,
    private readonly load = fetchDetail,
  ) {
    this.side = 2 ** (index.sublevel - index.level);
  }

  private group(key: number): Group | Promise<Group> {
    const hit = this.groups.get(key);
    if (hit) {
      this.groups.delete(key);
      this.groups.set(key, hit);
      return hit;
    }
    const { cols, scale } = this.index;
    const name = `c${key % cols}_${Math.floor(key / cols)}`;
    const promise = this.load(name)
      .then((bytes) => decodeDetail(bytes, this.side ** 2, scale))
      .then(
        (group) => {
          this.groups.set(key, group);
          // Keep pending requests shared, but bound the retained geometry.
          for (const [old, value] of this.groups) {
            if (this.groups.size <= 12) break;
            if (!(value instanceof Promise)) this.groups.delete(old);
          }
          return group;
        },
        (error: unknown) => {
          this.groups.delete(key);
          throw error;
        },
      );
    this.groups.set(key, promise);
    return promise;
  }

  forTile(
    cell: { key: number; rect: Box },
    west: number,
    south: number,
    base: TileLand | Promise<TileLand>,
  ): TileLand | Promise<TileLand> {
    const kind = this.index.kinds[cell.key];
    if (kind === '0') return 'sea';
    const size = this.index.deg / this.side;
    const offset = (d: number) => Math.max(0, Math.min(this.side - 1, Math.floor(d / size + 1e-7)));
    const x = offset(west - cell.rect[0]);
    const y = offset(south - cell.rect[1]);
    const w = cell.rect[0] + size * x;
    const s = cell.rect[1] + size * y;
    const group = kind === '2' ? this.group(cell.key) : null;
    const resolve = (lookup: Group | null, medium: TileLand) =>
      withLakes(lookup ? lookup(x + this.side * y) : 'land', medium, [w, s, w + size, s + size]);
    if (!(base instanceof Promise) && !(group instanceof Promise)) return resolve(group, base);
    return Promise.all([group, base]).then(
      ([g, b]) => resolve(g, b),
      () => base,
    );
  }
}
