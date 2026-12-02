/**
 * Marking a place (the assistant's highlight_place): what is drawn — a river's whole course, the
 * coast of a sea or lake, the outline of a desert or range, a city's limits (a pin where it has
 * none, and from far out), a ring at a peak — and where the camera goes to show all of it.
 */
import { placeShapeId, type PlaceName } from '@worldlens/shared';
import type { PlaceMarkDraw } from '../globe/GeometryLayers';
import type { PlaceMark } from '../state/store';

const KM_PER_DEG = 111.2;
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lon - b.lon) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)), a.lat - b.lat) *
  KM_PER_DEG;

/**
 * The shapes that are this place: a river's stretches of the same name nearby (the Yangtze is
 * stored in two), an ocean's halves ("North" and "South Pacific Ocean", both the Pacific).
 */
export function markShapeIds(mark: PlaceMark, names: PlaceName[]): string[] {
  const self = names.find((n) => n.id === mark.id);
  const alias = self?.alt;
  const ids = new Set([placeShapeId(mark.id)]);
  for (const n of names) {
    if (n.kind !== mark.kind) continue;
    if (mark.kind === 'r' && n.name === mark.name && km(n, mark) < 2500)
      ids.add(placeShapeId(n.id));
    if (mark.kind === 'o' && alias && (n.alt === alias || n.name === alias))
      ids.add(placeShapeId(n.id));
  }
  return [...ids];
}

/** How close the camera comes for a place without a shape. */
const POINT_KM: Partial<Record<PlaceMark['kind'], number>> = { C: 350, c: 250, p: 120 };
/** No closer than this for a shape — except a city's limits, which may be a few km across. */
const SHAPE_MIN_KM = 300;
const CITY_MIN_KM = 5;
/**
 * The camera's height over a shape, in shape widths. A city's limits get more room: seen from
 * this close the top bar, the timeline and the panel beside the globe each cover a good part
 * of them otherwise.
 */
const SHAPE_ROOM = 1.8;
const CITY_ROOM = 2.4;

type Bounds = [west: number, south: number, east: number, north: number];
type View = { lat: number; lon: number; altitudeKm: number };
/** A marked city's limits by the mark's id: rings of [lon, lat]; none (yet): it is a pin. */
export type CityLimits = Record<string, number[][][] | null | undefined>;

export const isCityMark = (mark: Pick<PlaceMark, 'kind'>) => mark.kind === 'C' || mark.kind === 'c';

/** A view that shows the whole of `bounds` (or, across the date line, its point from far). */
function viewOf(
  bounds: Bounds,
  at: { lat: number; lon: number },
  minKm = SHAPE_MIN_KM,
  room = SHAPE_ROOM,
): View {
  const [west, south, east, north] = bounds;
  if (east - west > 180) return { lat: at.lat, lon: at.lon, altitudeKm: 9000 };
  const lat = (south + north) / 2;
  const span = Math.max(north - south, (east - west) * Math.cos(lat * (Math.PI / 180)));
  return {
    lat,
    lon: (west + east) / 2,
    altitudeKm: Math.round(Math.min(9000, Math.max(minKm, span * KM_PER_DEG * room))),
  };
}

function boundsOf(lines: number[][][]): Bounds {
  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const line of lines)
    for (const [lon, lat] of line) {
      bounds[0] = Math.min(bounds[0], lon!);
      bounds[1] = Math.min(bounds[1], lat!);
      bounds[2] = Math.max(bounds[2], lon!);
      bounds[3] = Math.max(bounds[3], lat!);
    }
  return bounds;
}

/**
 * `limits`: a city's boundary, once known (GlobeView fetches it): the city is then drawn by it
 * and framed by it; until then, and where there is none, it is a pin seen from a set height.
 */
export function markDraw(
  mark: PlaceMark,
  names: PlaceName[],
  shapes: Record<string, number[][][]>,
  limits?: number[][][] | null,
): { draw: PlaceMarkDraw; view: View; bounds: Bounds | null } {
  const city = isCityMark(mark);
  const point = city || mark.kind === 'p';
  const lines = point ? [] : markShapeIds(mark, names).flatMap((id) => shapes[id] ?? []);
  const boundary = city && limits?.length ? limits : null;
  const draw: PlaceMarkDraw = {
    id: mark.id,
    name: mark.name,
    lon: mark.lon,
    lat: mark.lat,
    lines,
    closed: mark.kind !== 'r',
    point: point || lines.length === 0,
    ...(city ? { pin: true, boundary } : {}),
  };
  if (boundary) {
    const bounds = boundsOf(boundary);
    return { draw, view: viewOf(bounds, mark, CITY_MIN_KM, CITY_ROOM), bounds };
  }
  if (lines.length === 0)
    return {
      draw,
      view: { lat: mark.lat, lon: mark.lon, altitudeKm: POINT_KM[mark.kind] ?? 600 },
      bounds: null,
    };
  // Frame every point of the shape.
  const bounds = boundsOf(lines);
  return { draw, view: viewOf(bounds, mark), bounds };
}

/** One view for several marks (Lake Victoria and the Sahara together); one mark: its own. */
export function marksView(
  marks: PlaceMark[],
  names: PlaceName[],
  shapes: Record<string, number[][][]>,
  limits: CityLimits = {},
): View | null {
  if (marks.length === 0) return null;
  const drawn = marks.map((m) => markDraw(m, names, shapes, limits[m.id]));
  if (drawn.length === 1) return drawn[0]!.view;
  const all: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  marks.forEach((m, i) => {
    const b = drawn[i]!.bounds ?? [m.lon, m.lat, m.lon, m.lat];
    all[0] = Math.min(all[0], b[0]);
    all[1] = Math.min(all[1], b[1]);
    all[2] = Math.max(all[2], b[2]);
    all[3] = Math.max(all[3], b[3]);
  });
  // Cities alone (neighbouring towns, say) may be framed from closer than a river or a sea.
  const cities = marks.every(isCityMark);
  return viewOf(
    all,
    marks[marks.length - 1]!,
    cities ? 30 : SHAPE_MIN_KM,
    cities ? CITY_ROOM : SHAPE_ROOM,
  );
}
