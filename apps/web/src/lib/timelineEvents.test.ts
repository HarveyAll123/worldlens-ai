import { describe, expect, it } from 'vitest';
import { utcMs, type EventSummary, type Granularity } from '@worldlens/shared';
import type { EventsResponse } from './api';
import { eventsAt } from './timelineEvents';

function event(id: string, start: string, end?: string, precision: Granularity = 'day') {
  return {
    id,
    kind: 'historical',
    isDemo: false,
    title: id,
    category: 'conflict',
    time: { start, ...(end ? { end } : {}), precision, approximate: false },
    location: { name: id, lat: 50, lon: 4, precision: 'exact', confidence: 1 },
    importance: 3,
    confidence: 1,
    articleCount: 0,
    sourceCount: 0,
    hasTakeAction: false,
  } satisfies EventSummary;
}

function response(events: EventSummary[], live = false): EventsResponse {
  return {
    events,
    total: events.length,
    truncated: true,
    window: { start: '', end: '' },
    finestPrecision: 'day',
    ...(live ? { live: { count: 1, lastIngestedAt: null, provider: null, state: 'ok' } } : {}),
  };
}

const ids = (r: EventsResponse) => r.events.map((e) => e.id);

describe('events at the selected time', () => {
  const waterloo = event('waterloo', '1815-06-18');
  const vienna = event('vienna', '1814-09', '1815-06', 'month');
  const leipzig = event('leipzig', '1813-10-16', '1813-10-19');
  const loaded = response([waterloo, vienna, leipzig]);

  it('rechecks a cached month against the map day for battles only', () => {
    const berlin = event('hist-battle-of-berlin', '1945-04-16', '1945-05-02');
    const siege = event('wd-Q664581', '1945-02-13', '1945-05-06');
    const treaty = event('treaty', '1945-04-30');
    const month = response([berlin, siege, treaty]);
    const at = (day: number) =>
      ids(eventsAt(month, 'historical', utcMs(1945, 4, day), 'month', true));
    expect(at(20)).toEqual([siege.id, treaty.id]);
    expect(at(21)).toEqual([berlin.id, siege.id, treaty.id]);
    expect(ids(eventsAt(month, 'historical', utcMs(1945, 5, 3), 'month', true))).toEqual([
      siege.id,
    ]);
    expect(ids(eventsAt(month, 'historical', utcMs(1945, 5, 3), 'month', true, false))).toEqual([]);
    expect(eventsAt(month, 'historical', utcMs(1945, 4, 1), 'month')).toBe(month);
  });

  it('drops the events of a response that fall outside the selected period', () => {
    expect(ids(eventsAt(loaded, 'historical', utcMs(1813), 'year'))).toEqual(['leipzig']);
    expect(ids(eventsAt(loaded, 'historical', utcMs(1815), 'year'))).toEqual([
      'waterloo',
      'vienna',
    ]);
    // A range stays on screen for every day it covers.
    expect(ids(eventsAt(loaded, 'historical', utcMs(1813, 10, 19), 'day'))).toEqual(['leipzig']);
    expect(ids(eventsAt(loaded, 'historical', utcMs(1815, 3, 1), 'day'))).toEqual(['vienna']);
    expect(ids(eventsAt(loaded, 'historical', utcMs(1900), 'year'))).toEqual([]);
  });

  it('lists on a day only the events known to have been on it', () => {
    // The year's response, still on screen when the timeline goes to 18 June 1815: a siege
    // dated only "1815", and a congress dated only to June 1815 for its end (it closed on the
    // 9th), are not that day's events; a siege of 28 May – 8 Aug 1815 is.
    const year = response([
      waterloo,
      vienna,
      event('fort-st-philip', '1815', undefined, 'year'),
      event('gaeta', '1815-05-28', '1815-08-08'),
    ]);
    expect(ids(eventsAt(year, 'historical', utcMs(1815, 6, 18), 'day'))).toEqual([
      'waterloo',
      'gaeta',
    ]);
    expect(ids(eventsAt(year, 'historical', utcMs(1815, 6, 18), 'month'))).toEqual([
      'waterloo',
      'vienna',
      'gaeta',
    ]);
    expect(eventsAt(year, 'historical', utcMs(1815, 6, 18), 'year')).toBe(year);
  });

  it('counts only what is shown', () => {
    const shown = eventsAt(loaded, 'historical', utcMs(1813), 'year');
    expect(shown.total).toBe(1);
    expect(shown.truncated).toBe(false);
    // The precision of the response still decides which resolutions are offered.
    expect(shown.finestPrecision).toBe('day');
  });

  it('returns the response itself when every event is in the period', () => {
    expect(eventsAt(loaded, 'historical', utcMs(1810), 'decade')).toBe(loaded);
  });

  it('keeps LIVE responses and hides dated ones in LIVE mode', () => {
    const live = response([event('today', '2026-10-30')], true);
    expect(eventsAt(live, 'live', 0, 'day')).toBe(live);
    expect(ids(eventsAt(loaded, 'live', 0, 'day'))).toEqual([]);
  });
});
