/** TanStack Query hooks. Only what the camera/time/layers need is requested. */
import { prepareLiveFills, type FillIndex, type FillDetail } from '../globe/liveFills';
import { tilesForView, liveDetail, type BorderIndex, type BorderTile } from '../globe/liveBorders';
import {
  keepPreviousData,
  queryOptions,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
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
import { parseOhmIndex, type OhmWays, type Succession } from '../globe/ohm';
import type { TerritoryScene } from '../globe/territory';
import { loadShore, shoreSections, shoreWindow } from '../globe/frontShore';
import { DetailLand, type DetailIndex } from '../globe/detailLand';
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
  const frontDay = mode === 'historical' && (layers.frontlines || layers.territories);
  // The painted ground and front move within a month. Keep the actual day in the
  // query key and pass it to the API, which still lists other events by period.
  const unit = frontDay && resolution !== 'hour' ? 'day' : resolution;
  const period = mode === 'live' ? 'live' : toIso(floorTo(timeMs, unit));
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
      frontDay,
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
              frontDay,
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
    () => query.data && eventsAt(query.data, mode, timeMs, resolution, frontDay, layers.battles),
    [query.data, mode, timeMs, resolution, frontDay, layers.battles],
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
      const [low, cells, detail] = await Promise.all([
        get<LandJson>('low'),
        // Without the list of cells, close-up tiles use the coarse outline too.
        get<LandCellIndex>('cells').catch(() => null),
        fetchJson<DetailIndex>('/data/land-detail/cells.json')
          .then((index) => new DetailLand(index))
          .catch(() => undefined),
      ]);
      return new LandSource(decodeLand(low), cells, (name) => get<LandJson>(name), detail);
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

/** Refine the red lines when the same shoreline as the visible fills
 * arrives. A timeline change reuses the loaded coast. */
export function useReconstructedFronts(
  data: FrontsData | null,
  enabled: boolean,
  scene: TerritoryScene | null,
  view: string | null,
  close: boolean,
): Frontline[] {
  const hour = useTimelineHour();
  const source = scene?.land;
  const region = enabled && source ? shoreWindow(view, close, scene.zones) : null;
  const { data: precise } = useQuery({
    queryKey: ['front-shore', region],
    queryFn: () => loadShore(source!, region!),
    enabled: !!region,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 5000,
  });
  const mapped = !!scene;
  return useMemo(() => {
    if (!enabled || !data) return [];
    if (!mapped) return data.reconstructedFrontlines(hour);
    const coarse = source && shoreSections(180, () => source.low);
    return data.reconstructedFrontlines(hour, undefined, {
      shore: (a, b) => precise?.(a, b) ?? coarse?.(a, b),
    });
  }, [enabled, data, hour, mapped, source, precise]);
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
  queryFn: () => fetchJson<OhmWays>('/data/ohm/ways-coarse.json'),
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

const noDetail = new Map<number, number[]>();

/** Keep the previous detail until the new view is ready. Merge each batch once
 * so the lines and fills switch together instead of rebuilding per response. */
export function useOhmDetail(tiles: string[]): Map<number, number[]> {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: ['ohm-view', tiles],
    enabled: !!tiles.length,
    queryFn: async () => {
      const results = await Promise.allSettled(
        tiles.map((tile) =>
          client.fetchQuery({
            queryKey: ['ohm-ways', tile],
            queryFn: async () => {
              const res = await fetch(`/data/ohm/ways-${tile}.json`);
              if (!res.ok) throw new Error('detail tile unavailable');
              return ((await res.json()) as { ways: Record<string, number[]> }).ways;
            },
            staleTime: Infinity,
            retry: 1,
          }),
        ),
      );
      const out = new Map<number, number[]>();
      for (const r of results)
        if (r.status === 'fulfilled')
          for (const [k, v] of Object.entries(r.value)) out.set(Number(k), v);
      return out;
    },
    staleTime: Infinity,
    // Only the individual source tiles need to stay cached.
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  return tiles.length && data ? data : noDetail;
}

export function useLiveFills(enabled: boolean) {
  return useQuery({
    queryKey: ['live-fills'],
    queryFn: async () =>
      prepareLiveFills(await fetchJson<FillIndex>('/data/live-borders/fills.json')),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
}

// Keep the fallback layer intact until every visible tile has arrived. Switching
// an incomplete group would open gaps or mix two different boundary surveys.
export function useLiveBorders(bbox: string | null) {
  const { data: index } = useQuery({
    queryKey: ['live-border-index'],
    queryFn: () => fetchJson<BorderIndex>('/data/live-borders/index.json'),
    enabled: !!bbox,
    staleTime: Infinity,
    retry: 1,
  });
  const tiles = index && bbox ? tilesForView(index, bbox) : [];
  const results = useQueries({
    queries: tiles.map((tile) => ({
      queryKey: ['live-borders', tile],
      queryFn: () => fetchJson<BorderTile>('/data/live-borders/' + tile + '.json'),
      staleTime: Infinity,
      retry: 1,
    })),
  });
  const key = tiles.map((tile, i) => tile + ':' + results[i]!.dataUpdatedAt).join(',');
  const loaded = useMemo((): FillDetail | undefined => {
    if (!index || results.some((r) => !r.data)) return undefined;
    return tiles.map((tile, i) => [tile, results[i]!.data!]);
    // Keep the tile references stable across camera moves inside one region.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, key]);
  return useMemo(() => {
    if (!index || !bbox || !loaded) return undefined;
    return {
      ...liveDetail(
        index,
        loaded.map(([, tile]) => tile),
        bbox,
      ),
      tiles: loaded,
    };
  }, [index, bbox, loaded]);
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
