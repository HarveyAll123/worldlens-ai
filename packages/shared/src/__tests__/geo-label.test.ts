import { describe, expect, it } from 'vitest';
import {
  haversineKm,
  insidePolygon,
  labelPoint,
  largestPolygon,
  poleOfInaccessibility,
  polygonAreaKm2,
  ringAreaKm2,
  unwrapLonLatRing,
  wrapLon,
  type LonLat,
  type Poly,
} from '../geo';

/** A closed ring from corners. */
const ring = (...pts: LonLat[]): LonLat[] => [...pts, pts[0]!];
const box = (w: number, s: number, e: number, n: number): LonLat[] =>
  ring([w, s], [e, s], [e, n], [w, n]);

/** The mean of an outline's vertices: where country names used to go. */
const vertexMean = (polys: Poly[]): LonLat => {
  const pts = polys.flatMap((p) => p[0]!.slice(0, -1));
  return [
    pts.reduce((a, p) => a + p[0], 0) / pts.length,
    pts.reduce((a, p) => a + p[1], 0) / pts.length,
  ];
};

describe('label points', () => {
  it('measures areas on the globe', () => {
    // 1° × 1° at the equator: 111.2 km × 111.2 km.
    expect(ringAreaKm2(box(0, 0, 1, 1))).toBeCloseTo(12364, -1);
    // Smaller towards the poles, the same whichever way round, and with holes taken out.
    expect(ringAreaKm2(box(0, 60, 1, 61))).toBeCloseTo(6083, -2);
    expect(ringAreaKm2([...box(0, 0, 1, 1)].reverse())).toBeCloseTo(12364, -1);
    expect(polygonAreaKm2([box(0, 0, 2, 2), box(0.5, 0.5, 1.5, 1.5)])).toBeCloseTo(
      ringAreaKm2(box(0, 0, 2, 2)) - ringAreaKm2(box(0.5, 0.5, 1.5, 1.5)),
      3,
    );
    // Across ±180 it is still one degree wide, not 359.
    expect(ringAreaKm2(ring([179.5, 0], [-179.5, 0], [-179.5, 1], [179.5, 1]))).toBeCloseTo(
      12364,
      -1,
    );
  });

  it('unwraps a ring across ±180 and wraps longitudes back', () => {
    expect(
      unwrapLonLatRing([
        [179, 0],
        [-179, 0],
        [-179, 1],
      ] as LonLat[]),
    ).toEqual([
      [179, 0],
      [181, 0],
      [181, 1],
    ]);
    expect(wrapLon(181)).toBe(-179);
    expect(wrapLon(-180)).toBe(-180);
    expect(wrapLon(540)).toBe(-180);
  });

  it('tells inside from outside, holes and the antimeridian included', () => {
    const lake: Poly = [box(0, 0, 4, 4), box(1, 1, 3, 3)];
    expect(insidePolygon(0.5, 0.5, lake)).toBe(true);
    expect(insidePolygon(2, 2, lake)).toBe(false);
    expect(insidePolygon(5, 2, lake)).toBe(false);
    const fiji: Poly = [ring([178, -18], [-179, -18], [-179, -16], [178, -16])];
    expect(insidePolygon(179.5, -17, fiji)).toBe(true);
    expect(insidePolygon(-179.5, -17, fiji)).toBe(true);
    expect(insidePolygon(170, -17, fiji)).toBe(false);
  });

  it('puts a C-shaped country’s point on its land, where its centre would be in the gap', () => {
    // A "C" open to the east: the middle of its box (and its vertex mean) is in the gap.
    const c: Poly = [ring([0, 0], [10, 0], [10, 2], [2, 2], [2, 8], [10, 8], [10, 10], [0, 10])];
    const mean = vertexMean([c]);
    expect(insidePolygon(mean[0], mean[1], c)).toBe(false);
    const [lon, lat] = poleOfInaccessibility(c);
    expect(insidePolygon(lon, lat, c)).toBe(true);
    // In its back, as wide as its arms: about 1° from every edge.
    expect(lon).toBeGreaterThan(0.5);
    expect(lon).toBeLessThan(1.5);
    expect(lat).toBeGreaterThan(0.5);
    expect(lat).toBeLessThan(9.5);
  });

  it('keeps out of a hole', () => {
    // A ring-shaped country around a lake (or Lesotho in South Africa).
    const [lon, lat] = poleOfInaccessibility([box(0, 0, 10, 10), box(2, 2, 8, 8)]);
    expect(insidePolygon(lon, lat, [box(0, 0, 10, 10), box(2, 2, 8, 8)])).toBe(true);
    expect(lon < 2 || lon > 8 || lat < 2 || lat > 8).toBe(true);
  });

  it('finds the middle of a long thin country, not a corner', () => {
    // A Chile-like strip, 2° wide and 30° long, bending east half way down.
    const strip: Poly = [
      ring([-72, -50], [-70, -50], [-70, -35], [-68, -20], [-70, -20], [-72, -35]),
    ];
    const [lon, lat] = poleOfInaccessibility(strip);
    expect(insidePolygon(lon, lat, strip)).toBe(true);
    expect(lat).toBeGreaterThan(-50);
    expect(lat).toBeLessThan(-20);
  });

  it('measures true distances near the poles', () => {
    // 20° of longitude by 4° of latitude at 70°N is about 760 km by 445 km: the point is in
    // the middle, not pushed east or west as it would be on a flat lon/lat grid.
    const [lon, lat] = poleOfInaccessibility([box(0, 68, 20, 72)]);
    expect(lat).toBeCloseTo(70, 0);
    expect(haversineKm(lat, lon, 70, 10)).toBeLessThan(150);
  });

  it('handles a part across the antimeridian (Fiji, Chukotka)', () => {
    const across: Poly = [ring([170, 60], [-170, 60], [-170, 70], [170, 70])];
    const [lon, lat] = poleOfInaccessibility(across);
    expect(Math.abs(lon)).toBeGreaterThan(178);
    expect(lon).toBeGreaterThanOrEqual(-180);
    expect(lon).toBeLessThan(180);
    expect(lat).toBeGreaterThan(60);
    expect(lat).toBeLessThan(70);
    expect(insidePolygon(lon, lat, across)).toBe(true);
  });

  it("labels a country on its largest part, never between its parts (the Netherlands' bug)", () => {
    // The European Netherlands and three small Caribbean islands, 7,500 km apart: the mean of
    // all the vertices was in the Atlantic, off France (the Bay of Biscay on the 1989 globe).
    const netherlands: Poly = [ring([3.4, 51.4], [7.1, 51.4], [7.1, 53.5], [3.4, 53.5])];
    const islands: Poly[] = [
      [box(-70.1, 12.4, -69.8, 12.6)],
      [box(-69.2, 12.0, -68.7, 12.4)],
      [box(-68.4, 12.0, -68.2, 12.3)],
    ];
    const kingdom = [islands[0]!, netherlands, ...islands.slice(1)];
    const mean = vertexMean(kingdom);
    expect(kingdom.some((p) => insidePolygon(mean[0], mean[1], p))).toBe(false);
    expect(largestPolygon(kingdom)).toBe(netherlands);
    const [lon, lat] = labelPoint(kingdom)!;
    expect(insidePolygon(lon, lat, netherlands)).toBe(true);
    expect(labelPoint([])).toBeNull();
  });

  it('can be kept on land by a second distance (a maritime claim drawn out to sea)', () => {
    // A 10° × 10° area of which only the eastern 3° is land; the sea is not allowed.
    const claim: Poly = [box(0, 0, 10, 10)];
    const coastKm = (lon: number) => (lon - 7) * 111.2;
    const [lon, lat] = poleOfInaccessibility(claim, 1, (x) => coastKm(x));
    expect(lon).toBeGreaterThan(7);
    expect(lat).toBeGreaterThan(1);
    expect(lat).toBeLessThan(9);
    // Without it the point is in the middle of the claim, at sea.
    expect(poleOfInaccessibility(claim)[0]).toBeCloseTo(5, 0);
  });
});
