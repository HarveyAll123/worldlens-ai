import type { EventSummary } from './schemas';
import { inPeriod, intersects, periodAt, temporalSpan } from './temporal';
import windows from './data/fronts/battle-windows.json';

export { isBattleMarker } from './data/battle-markers';
export { battleContexts, battleAliases } from './data/battle-context';

// Kept separate from the full event dates used for cards, search and the calendar.
// A campaign can continue after fighting at the particular city used for its marker.
const sites = new Map(
  Object.entries(windows).map(
    ([id, ranges]) =>
      [
        id,
        ranges.map(
          (site) =>
            ({
              place: site.place,
              start: site.from,
              end: site.through,
              precision: 'day',
              approximate: !('confirmed' in site && site.confirmed),
            }) as const,
        ),
      ] as const,
  ),
);

/** Undefined uses the event interval. An empty array means the evidence
 * supports a calendar entry but no particular day at the marked site. */
export const battleSiteWindows = (id: string) => sites.get(id);

/** Predicate shared by the API (before limiting) and the browser (including stale responses). */
export function battlesOnDay(ms: number) {
  const day = periodAt(ms, 'day');
  return (e: Pick<EventSummary, 'time' | 'id'>): boolean => {
    const ranges = battleSiteWindows(e.id);
    if (!ranges) return inPeriod(e.time, day, 'day');
    // A source can document a specific action even if the event as a whole is
    // dated only to the month or year. Never extrapolate beyond the source range.
    return (
      intersects(temporalSpan(e.time), day) && ranges.some((site) => inPeriod(site, day, 'day'))
    );
  };
}
