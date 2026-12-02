/** TanStack Query hooks. Only what the camera/time/layers need is requested. */
import { keepPreviousData, queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import {
  CityLookupSchema,
  decodePlaceNames,
  floorTo,
  toIso,
  type Frontline,
  type PlaceNameRaw,
  type Resolution,
} from '@worldlens/shared';
import type * as FrontsModule from '@worldlens/shared/fronts-data';
import { useEffect, useMemo, useState } from 'react';
import type { BorderLineLike } from '../globe/GeometryLayers';
import { parseOhmIndex, type Succession } from '../globe/ohm';
import { LandSource, decodeLand, type LandCellIndex, type LandJson } from '../globe/land';
import { api } from '../lib/api';
import { eventsAt } from '../lib/timelineEvents';
import { useAppStore } from '../state/store';
import { useThrottled } from './useThrottled';

export function useConfig() {
  return useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 60_000, retry: 1 });
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useVisibleEvents(limit: number) {
  const mode = useAppStore((s) => s.mode);
  const timeMs = useAppStore((s) => s.timeMs);
  const resolution = useAppStore((s) => s.resolution);
  const bbox = useAppStore((s) => s.camera.bbox);
  const layers = useAppStore((s) => s.layers);
  const kindFilter = useAppStore((s) => s.kindFilter);
  const period = mode === 'live' ? 'live' : toIso(floorTo(timeMs, resolution));
  // Mode travels with the period so a request never mixes "live" and a date. Throttled, not
  // debounced: a dragged timeline changes the period every ~160 ms, so a debounce only fired
  // once the drag stopped and the map kept the events of the period the drag started in.
  const wanted = useMemo(
    () => ({ mode, period, resolution, bbox }),
    [mode, period, resolution, bbox],
  );
  const key = useThrottled(wanted, mode === 'live' ? 0 : 150);

  const kinds = [
    layers.news && kindFilter !== 'historical' ? 'news' : null,
    layers.history && kindFilter !== 'news' && key.mode === 'historical' ? 'historical' : null,
  ].filter(Boolean) as string[];
  const query = useQuery({
    queryKey: [
      'events',
      key.mode,
      key.period,
      key.resolution,
      key.bbox,
      kinds.join(','),
      layers.demo,
      layers.battles,
      limit,
    ],
    queryFn: ({ signal }) =>
      kinds.length === 0
        ? Promise.resolve({
            events: [],
            total: 0,
            truncated: false,
            window: { start: '', end: '' },
            finestPrecision: null,
          })
        : api.events(
            {
              mode: key.mode,
              ...(key.mode === 'historical' ? { t: key.period } : {}),
              res: key.resolution as Resolution,
              bbox: key.bbox,
              kinds: kinds.join(','),
              demo: layers.demo,
              battles: layers.battles,
              limit,
            },
            signal,
          ),
    placeholderData: keepPreviousData,
    refetchInterval: key.mode === 'live' ? 60_000 : false,
    staleTime: key.mode === 'live' ? 30_000 : 5 * 60_000,
  });
  // Only the events of the selected time, even while the response is for an earlier one.
  const data = useMemo(
    () => query.data && eventsAt(query.data, mode, timeMs, resolution),
    [query.data, mode, timeMs, resolution],
  );
  // Getters, not a spread: reading every field would re-render callers on any query change.
  return {
    data,
    get isFetching() {
      return query.isFetching;
    },
    get isError() {
      return query.isError;
    },
  };
}

export function useEventDetail(id: string | null) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: () => api.event(id!),
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useSources(id: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['sources', id],
    queryFn: () => api.sources(id!),
    enabled: !!id && enabled,
    staleTime: 60_000,
  });
}

export function useRelated(id: string | null) {
  return useQuery({
    queryKey: ['related', id],
    queryFn: () => api.context(id!),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export function useWikipedia(title: string | undefined) {
  return useQuery({
    queryKey: ['wiki', title],
    queryFn: () => api.wikipedia(title!),
    enabled: !!title,
    staleTime: 24 * 3_600_000,
    retry: 0,
  });
}

export function useBorders(enabled: boolean, detail: 'low' | 'medium' | 'high') {
  const mode = useAppStore((s) => s.mode);
  const timeMs = useAppStore((s) => s.timeMs);
  const year = new Date(mode === 'live' ? Date.now() : timeMs).getUTCFullYear();
  const debounced = useDebounced(year, 250);
  // LIVE asks for this year at once: through the debounce, going back to LIVE first asked for
  // the historical year just left — a whole snapshot loaded on the server for nothing.
  const asked = mode === 'live' ? year : debounced;
  return useQuery({
    queryKey: ['borders', asked, detail],
    queryFn: ({ signal }) => api.borders(String(asked).padStart(4, '0'), detail, signal),
    enabled,
    staleTime: 24 * 3_600_000,
    placeholderData: keepPreviousData,
    retry: 0,
  });
}

export function useFrontlines(enabled: boolean) {
  const mode = useAppStore((s) => s.mode);
  const timeMs = useAppStore((s) => s.timeMs);
  const day = toIso(floorTo(mode === 'live' ? Date.now() : timeMs, 'day'));
  return useQuery({
    queryKey: ['frontlines', day],
    queryFn: () => api.frontlines(day),
    enabled,
    staleTime: 3_600_000,
  });
}

/**
 * The land's outline, for keeping territory colours on land (globe/land.ts): the coarse
 * world at once, the detailed cells as tiles inside them are painted.
 */
export function useLandOutline(enabled: boolean) {
  return useQuery({
    queryKey: ['land-outline'],
    queryFn: async () => {
      const get = async <T>(name: string): Promise<T> => {
        const res = await fetch(`/data/land/${name}.json`);
        if (!res.ok) throw new Error('land outline unavailable');
        return (await res.json()) as T;
      };
      const [low, cells] = await Promise.all([
        get<LandJson>('low'),
        // Without the list of cells, close-up tiles use the coarse outline too.
        get<LandCellIndex>('cells').catch(() => null),
      ]);
      return new LandSource(decodeLand(low), cells, (name) => get<LandJson>(name));
    },
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
}

export type FrontsData = typeof FrontsModule;

/**
 * The reconstructed fronts' data and code (packages/shared fronts.ts): a separate chunk,
 * loaded when a layer that shows them is first on.
 */
export function useFrontsData(enabled: boolean): FrontsData | null {
  const [data, setData] = useState<FrontsData | null>(null);
  useEffect(() => {
    if (!enabled || data) return;
    let stale = false;
    void import('@worldlens/shared/fronts-data').then((m) => {
      if (!stale) setData(m);
    });
    return () => {
      stale = true;
    };
  }, [enabled, data]);
  return data;
}

/** The timeline's moment, to the hour (now, in LIVE mode). */
export function useTimelineHour(): number {
  const mode = useAppStore((s) => s.mode);
  const timeMs = useAppStore((s) => s.timeMs);
  return floorTo(mode === 'live' ? Date.now() : timeMs, 'hour');
}

/**
 * Front lines reconstructed in the browser for the timeline's moment: they move with every
 * hour of the timeline and need no request.
 */
export function useReconstructedFronts(data: FrontsData | null, enabled: boolean): Frontline[] {
  const hour = useTimelineHour();
  return useMemo(
    () => (enabled && data ? data.reconstructedFrontlines(hour) : []),
    [enabled, data, hour],
  );
}

export type BorderLineScale = '110m' | '50m' | '10m';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} unavailable`);
  return (await res.json()) as T;
}

/**
 * The globe's place names (Natural Earth: cities, rivers, lakes, seas, mountains, deserts) —
 * loaded once, when the Place names layer is on or a place is marked.
 */
export const placeNamesQuery = queryOptions({
  queryKey: ['place-names'],
  queryFn: async () =>
    decodePlaceNames((await fetchJson('/data/places/names.json')) as { places: PlaceNameRaw[] }),
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

/** Shapes of places (river courses, coasts, outlines) — loaded on the first marked place. */
export const placeShapesQuery = queryOptions({
  queryKey: ['place-shapes'],
  queryFn: async () =>
    (await fetchJson('/data/places/shapes.json')) as Record<string, number[][][]>,
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

export function usePlaceNames(enabled: boolean) {
  return useQuery({ ...placeNamesQuery, enabled });
}

/**
 * A marked city's limits — its boundary in OpenStreetMap, through the API — as lines of
 * [lon, lat] (closed rings, or open where limits far out at sea were left out); null when
 * OpenStreetMap has none for it, or the lookup is switched off there (it stays a pin). A lookup that could not
 * be made is an error, so it is tried again the next time the city is marked rather than
 * remembered as "no limits".
 */
export const cityLimitsQuery = (city: { name: string; lat: number; lon: number }) =>
  queryOptions({
    queryKey: ['city-limits', city.name, city.lat.toFixed(2), city.lon.toFixed(2)],
    queryFn: async ({ signal }): Promise<number[][][] | null> => {
      const raw = await api.city(city.name, city.lat, city.lon, signal);
      // Switched off on the server (its default): no limits — not a failure to try again.
      if ((raw as { off?: unknown } | null)?.off === true) return null;
      const answer = CityLookupSchema.safeParse(raw);
      if (!answer.success) throw new Error('The city lookup answered something else');
      if (answer.data.status === 'unavailable')
        throw new CityLookupUnavailable('The city lookup is unavailable');
      return answer.data.status === 'found' ? (answer.data.city.boundary?.lines ?? null) : null;
    },
    staleTime: Number.POSITIVE_INFINITY,
    // A request that failed on the way is tried once more. An answer that the lookup cannot be
    // made just now is not asked for again at once (the camera would wait on it): the next
    // mark of the city asks again.
    retry: (failures, error) => failures < 1 && !(error instanceof CityLookupUnavailable),
  });

/** The server answered that it cannot look the city up just now. */
class CityLookupUnavailable extends Error {}

/** OpenHistoricalMap dated borders: polity index (names, dates, ways) — loaded once. */
export const ohmIndexQuery = queryOptions({
  queryKey: ['ohm-index'],
  queryFn: async () => parseOhmIndex(await fetchJson('/data/ohm/polities.json')),
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

/** Simplified (~2 km) geometry of every OHM way and where it lies (inland / coast / sea). */
export const ohmCoarseQuery = queryOptions({
  queryKey: ['ohm-ways-coarse'],
  queryFn: () => fetchJson<{ ways: number[][]; classes: string }>('/data/ohm/ways-coarse.json'),
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

export interface FlagsEntry {
  label: string | null;
  related?: string[];
  wiki: string | null;
  description: string | null;
  capitals: string[];
  flags: Array<[string, string | null, string | null, boolean]>;
}

/** Flags (with the dates each was in use) and facts per Wikidata id (scripts/build-flags.ts). */
export const ohmFlagsQuery = queryOptions({
  queryKey: ['ohm-flags'],
  queryFn: async () =>
    (await fetchJson<{ items: Record<string, FlagsEntry> }>('/data/ohm/flags.json')).items,
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

/** Which country comes before / after which (Wikidata), for a selection following the date. */
export const ohmSuccessionQuery = queryOptions({
  queryKey: ['ohm-succession'],
  queryFn: async () => (await fetchJson<{ items: Succession }>('/data/ohm/succession.json')).items,
  staleTime: Number.POSITIVE_INFINITY,
  retry: 1,
});

export function useOhmIndex(enabled: boolean) {
  return useQuery({ ...ohmIndexQuery, enabled });
}

export function useOhmCoarseWays(enabled: boolean) {
  return useQuery({ ...ohmCoarseQuery, enabled });
}

export function useOhmFlags(enabled: boolean) {
  return useQuery({ ...ohmFlagsQuery, enabled });
}

/** Detailed (~100 m) OHM way geometry for the tiles in view; merged into one map. */
export function useOhmDetail(tiles: string[]): Map<number, number[]> {
  const results = useQueries({
    queries: tiles.map((tile) => ({
      queryKey: ['ohm-ways', tile],
      queryFn: async () => {
        const res = await fetch(`/data/ohm/ways-${tile}.json`);
        if (!res.ok) throw new Error('detail tile unavailable');
        return ((await res.json()) as { ways: Record<string, number[]> }).ways;
      },
      staleTime: Number.POSITIVE_INFINITY,
      retry: 1,
    })),
  });
  // Rebuild the merged map only when a tile finishes loading or the tile set changes.
  const key = `${tiles.join(',')}|${results.map((r) => r.dataUpdatedAt).join(',')}`;
  return useMemo(() => {
    const out = new Map<number, number[]>();
    for (const r of results)
      if (r.data) for (const [k, v] of Object.entries(r.data)) out.set(Number(k), v);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Natural Earth land boundary lines (public domain) for modern borders, by map scale. */
export function useBorderLines(scale: BorderLineScale, enabled: boolean) {
  return useQuery({
    queryKey: ['border-lines', scale],
    queryFn: async () => {
      const res = await fetch(`/data/borders-${scale}.json`);
      if (!res.ok) throw new Error('border lines unavailable');
      return (await res.json()) as { features: BorderLineLike[] };
    },
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    // Keep drawing the previous scale while a finer one loads.
    placeholderData: keepPreviousData,
  });
}

/** Natural Earth outlines (public domain), loaded lazily for highlights and modern labels. */
export function useCountryOutlines(enabled: boolean) {
  return useQuery({
    queryKey: ['countries-110m'],
    queryFn: async () => {
      const res = await fetch('/data/countries-110m.json');
      if (!res.ok) throw new Error('outlines unavailable');
      return (await res.json()) as {
        features: Array<{
          properties: { iso3: string; name: string };
          geometry:
            | { type: 'Polygon'; coordinates: number[][][] }
            | { type: 'MultiPolygon'; coordinates: number[][][][] };
        }>;
      };
    },
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
