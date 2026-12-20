import { countryName, decodeArc, type BorderTile } from './liveBorders';
import { territoryScene, type CountryOutline, type TerritoryScene } from './territory';
import type { LandSource } from './land';

/** The first arcs of the overview correspond in order to the runs of
 * the border tiles. Every inland arc is shared by both adjoining shapes. */
export interface FillIndex {
  scale: number;
  offsets: Record<string, number>;
  inland: number;
  arcs: number[][];
  names: Record<string, string>;
  ways: Record<string, number[]>;
  islets: Record<string, number[]>;
}

export function prepareLiveFills(index: FillIndex) {
  const { scale, offsets, inland, ways, names } = index;
  const coarse = index.arcs.map((arc) => decodeArc(arc, scale));
  const classes = '2'.repeat(inland) + '1'.repeat(coarse.length - inland);
  const active = Object.entries(ways).map(([id, arcs]): CountryOutline => {
    const cells = index.islets[id] ?? [];
    const islets: number[][] = [];
    for (let i = 0; i < cells.length; i += 3) {
      const y = (cells[i + 2]! + 0.5) / 10;
      islets.push([cells[i]! / 10, y, cells[i + 1]! / 10, y]);
    }
    return { name: countryName(id, names), ways: arcs, tier: 2, islets };
  });
  return { scale, offsets, coarse, classes, active };
}

export type FillDetail = Array<[string, BorderTile]>;

/** A new scene is needed only when entering a new group of tiles.
 * Use the complete runs of those tiles, including any part outside the
 * camera rectangle, so no ring closes with a chord across the screen. */
export function liveFillScene(
  base: ReturnType<typeof prepareLiveFills>,
  tiles: FillDetail,
  land: LandSource,
): TerritoryScene {
  const fine = new Map<number, number[]>();
  for (const [key, tile] of tiles) {
    const offset = base.offsets[key];
    if (offset === undefined) continue;
    for (const [i, run] of tile.entries()) {
      const id = offset + i;
      const arc = decodeArc(run[7], base.scale);
      const low = base.coarse[id];
      // Guard against a browser holding a tile from a different release.
      if (
        low &&
        low[0] === arc[0] &&
        low[1] === arc[1] &&
        low.at(-2) === arc.at(-2) &&
        low.at(-1) === arc.at(-1)
      )
        fine.set(id, arc);
    }
  }
  const scene = territoryScene({
    ...base,
    fine,
    zones: [],
    land,
    baseKey: 'live/' + tiles.map(([key]) => key).join('/'),
    zonesKey: '',
  });
  scene.live = true;
  return scene;
}
