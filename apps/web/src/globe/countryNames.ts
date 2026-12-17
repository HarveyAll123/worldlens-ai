/**
 * Which country names the globe writes (pure; BordersLayer draws them).
 *
 * One name per country, at its largest part, for parts large enough to name; the largest
 * countries first, up to the quality tier's budget. And one name per spot: where two polities
 * are named on (nearly) the same point, the two names were one unreadable smudge. That happens
 * where OpenHistoricalMap maps one polity over another's land — an umbrella territory over its
 * colonies (the British Western Pacific Territories over the Solomon Islands), a state over its
 * occupation zone (Denmark, 1943–1945), or the same land twice under two names — as both are
 * named at the heart of the same land. The smaller polity's name is written, the one a click
 * there opens (polityAt prefers the smallest), in the larger one's place in the order.
 *
 * On screen, with every frame (`giveWay`): names further apart than one spot can still run into
 * each other when they are long and the view is wide — "United Kingdom" into "Kingdom of the
 * Netherlands" on a phone, "Electorate of Hesse" into "Kingdom of Saxony" in 1815. The name of
 * the country with less land gives way (`claimOrder`), and is back once the view is close
 * enough to part them.
 */
import { haversineKm } from '@worldlens/shared';

export interface NameCandidate {
  name: string;
  lon: number;
  lat: number;
  /** Size (degrees²): a part's area, or a polity's bbox; larger countries are named first. */
  area: number;
  /**
   * The land the name is written on (km²), where known (OpenHistoricalMap's label points): on
   * screen, the name with less land gives way (claimOrder).
   */
  land?: number;
}

/** Parts smaller than this (degrees²) get no name. */
export const LABEL_MIN_AREA = 4;

/**
 * Names closer than this share a spot. Label points are the heart of their land — each as far
 * from its own borders as it can be — so two countries side by side are named further apart
 * than this unless both are tiny: in the bundled OpenHistoricalMap borders, every pair of
 * names closer than 70 km on any date is one polity mapped over another.
 */
export const SAME_SPOT_KM = 50;

const sameSpot = (a: NameCandidate, b: NameCandidate) =>
  Math.abs(a.lat - b.lat) < 1 && haversineKm(a.lat, a.lon, b.lat, b.lon) < SAME_SPOT_KM;

/** The names to write, in order (most important first). */
export function countryNames<T extends NameCandidate>(
  candidates: readonly T[],
  budget: number,
  minArea = LABEL_MIN_AREA,
): T[] {
  // One per name: its largest part, if that is large enough.
  const named: T[] = [];
  const seen = new Set<string>();
  for (const c of [...candidates].sort((a, b) => b.area - a.area)) {
    if (seen.has(c.name) || c.area < minArea) continue;
    seen.add(c.name);
    named.push(c);
  }
  // Smallest first, so a name meets the smaller ones already on its spot and gives them its
  // place in the order; between two of one size, the one listed first stays (as in polityAt).
  const order = named.map((c, i) => ({ c, i })).sort((a, b) => a.c.area - b.c.area || a.i - b.i);
  const spots: Array<{ name: T; place: number }> = [];
  for (const { c, i } of order) {
    const spot = spots.find((s) => sameSpot(s.name, c));
    if (!spot) spots.push({ name: c, place: i });
    else spot.place = Math.min(spot.place, i);
  }
  return spots
    .sort((a, b) => a.place - b.place)
    .slice(0, Math.max(0, budget))
    .map((s) => s.name);
}

/** A box on screen, CSS px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Room round a country name (px): one written gives way when something comes this close, and
 * one that gave way comes back only with `NAME_RETURN` — so it does not flicker on the edge.
 */
export const NAME_LEAVE = 1;
export const NAME_RETURN = 6;

const near = (a: Box, b: Box, pad: number) =>
  a.x < b.x + b.width + pad &&
  a.x + a.width + pad > b.x &&
  a.y < b.y + b.height + pad &&
  a.y + a.height + pad > b.y;

/**
 * The order in which names claim their place on screen: the most land first. By bbox, the
 * order countryNames gives, the Kingdom of the Netherlands — whose box runs to Aruba — came
 * before the United Kingdom, and the United Kingdom's name gave way to it. Names without a
 * known land (modern borders, whose `area` is their part's own) keep that order, after any with.
 */
export function claimOrder<T extends NameCandidate>(names: readonly T[]): T[] {
  return names
    .map((n, i) => ({ n, i }))
    .sort((a, b) => (b.n.land ?? -1) - (a.n.land ?? -1) || a.i - b.i)
    .map(({ n }) => n);
}

/**
 * Which names on screen are written: sets `covered` on those that give way. In claimOrder, a
 * name is written when it is clear of `obstacles` (event markers and titles: a name half under
 * an event's plate read as a mistake) and of the names written before it.
 */
export function giveWay(
  names: ReadonlyArray<{ box: Box; covered: boolean }>,
  obstacles: readonly Box[],
): void {
  const written: Box[] = [];
  for (const n of names) {
    const pad = n.covered ? NAME_RETURN : NAME_LEAVE;
    const hit = (o: Box) => near(n.box, o, pad);
    n.covered = obstacles.some(hit) || written.some(hit);
    if (!n.covered) written.push(n.box);
  }
}
