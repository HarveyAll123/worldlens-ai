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
 */
import { haversineKm } from '@worldlens/shared';

export interface NameCandidate {
  name: string;
  lon: number;
  lat: number;
  /** Size (degrees²): a part's area, or a polity's bbox; larger countries are named first. */
  area: number;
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
