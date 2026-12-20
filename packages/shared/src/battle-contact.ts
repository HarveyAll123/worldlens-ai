import type { EventSummary, Frontline } from './schemas';
import { dayNumber, theatreActive, type FrontTheatre } from './fronts';
import { battleContexts } from './data/battle-context';
import { isBattleMarker } from './data/battle-markers';

export const CONTACT_KM = 30;
// Distance to the nearest segment in a local projection around the marker. A long
// segment of an island perimeter may pass nearby with both endpoints far away.
export function nearestKm(
  { lat, lon }: Pick<EventSummary['location'], 'lat' | 'lon'>,
  lines: number[][][],
) {
  const scale = Math.cos((lat * Math.PI) / 180);
  let best = Infinity;
  for (const line of lines) {
    let x0 = NaN,
      y0 = NaN;
    for (const [u, v] of line) {
      const x = (((u! - lon + 540) % 360) - 180) * scale;
      const y = v! - lat;
      const dx = x - x0,
        dy = y - y0;
      // Skip the first vertex and edges wrapping behind the marker.
      if (Math.abs(dx) < 180 * scale) {
        const t = Math.max(0, Math.min(1, -(dx * x0 + dy * y0) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, (x0 + t * dx) ** 2 + (y0 + t * dy) ** 2);
      }
      x0 = x;
      y0 = y;
    }
  }
  return 111.2 * Math.sqrt(best);
}

export type TheatreLinks = {
  links: Record<string, string[]>;
  changes: Record<string, number>;
  naval: string[];
};

/** Only applies to the map. The list, search, and calendar retain separately dated
 * actions. Compare to the same hourly geometry drawn by the globe. A surrender
 * can remove the last perimeter at midnight on the documented day of the change. */
export function contactFilter(
  ms: number,
  theatres: FrontTheatre[],
  fronts: Frontline[],
  data: TheatreLinks,
) {
  const day = dayNumber(ms);
  const active = new Set(theatres.filter((t) => theatreActive(t, day)).map((t) => t.id));
  const lines = new Map(
    fronts.map(({ id, geometry: g }) => [
      id,
      g.type === 'LineString' ? [g.coordinates] : g.coordinates,
    ]),
  );
  const naval = new Set(data.naval);
  return (e: Pick<EventSummary, 'id' | 'location'>) => {
    const relevant = data.links[e.id]?.filter((id) => active.has(id));
    const kind = battleContexts.get(e.id)?.kind;
    // An independently identified air, naval or unrelated action does not
    // become a frontline battle when a neighbouring theatre is revised.
    if (kind === 'water' || kind === 'air' || kind === 'separate') return false;
    // With Frontlines on, an uncovered battle goes to Other battle sites.
    // Keep ordinary history markers visible, even outside the campaign dates.
    if (!relevant?.length) return !isBattleMarker(e.id);
    if (naval.has(e.id)) return false;
    if (data.changes[e.id] === Math.floor(day)) return true;
    return relevant.some(
      (id) => nearestKm(e.location, lines.get('front-' + id) ?? []) <= CONTACT_KM,
    );
  };
}
