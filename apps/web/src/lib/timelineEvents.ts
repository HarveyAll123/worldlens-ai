import {
  battlesOnDay,
  inPeriod,
  isBattleMarker,
  periodAt,
  type Resolution,
} from '@worldlens/shared';
import type { EventsResponse } from './api';

/**
 * The part of an events response that belongs on screen at the selected time.
 *
 * The last response stays up while the next period loads, and the timeline can move on again
 * before that lands, so the response on hand is often for another period. Its events outside
 * the selected period are dropped here; they used to stay on the globe until a request for
 * the new period finished. "Outside" is the server's own test (inPeriod): a year's response
 * shown for one of its days drops the events known only to the year or the month.
 */
export function eventsAt(
  data: EventsResponse,
  mode: 'live' | 'historical',
  timeMs: number,
  resolution: Resolution,
  frontDay = false,
  battles = true,
): EventsResponse {
  let events = data.events;
  if (mode === 'live') {
    // The LIVE window follows the server's clock, so only a dated response is out of place.
    if (!data.live) events = [];
  } else {
    const period = periodAt(timeMs, resolution);
    const battleDay = frontDay ? battlesOnDay(timeMs) : null;
    events = events.filter((e) => {
      if (!battles && e.id.startsWith('wd-')) return false;
      if (battleDay && isBattleMarker(e.id)) return battleDay(e);
      return inPeriod(e.time, period, resolution);
    });
  }
  // Same object when nothing was dropped, so the globe does not rebuild its markers.
  if (events.length === data.events.length) return data;
  return { ...data, events, total: events.length, truncated: false };
}
