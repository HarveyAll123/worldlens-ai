import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { dayNumber, floorTo, theatreActive, toIso } from '@worldlens/shared';
import { TIER_SETTINGS } from '../perf/tiers';
import type { QualityState } from '../perf/PerformanceManager';
import type { GlobeController } from '../globe/GlobeController';
import type { BorderFeatureLike } from '../globe/GeometryLayers';
import { campaignLabels } from '../globe/campaignLabels';
import { visibleFronts } from '../globe/visibleFronts';
import { liveFillScene } from '../globe/liveFills';
import { territoryScene, warZone, type WarZone } from '../globe/territory';
import {
  activeOn,
  borderLines as ohmLines,
  detailBounds,
  OHM_DETAIL_BELOW_KM,
  landBorders,
  polityLabels,
  tilesInView,
} from '../globe/ohm';
import {
  useBorderLines,
  useBorders,
  useLiveBorders,
  useLiveFills,
  useCountryOutlines,
  useFrontlines,
  useFrontsData,
  useLandOutline,
  useReconstructedFronts,
  useTimelineHour,
  useOhmCoarseWays,
  useOhmDetail,
  useOhmIndex,
  useVisibleEvents,
  type BorderLineScale,
  cityLimitsQuery,
  placeShapesQuery,
  usePlaceNames,
} from '../hooks/useData';
import { useReducedMotion } from '../hooks/useMedia';
import { identifyCountry } from '../lib/countries';
import { isCityMark, markDraw } from '../lib/placeMarks';
import { noteGlobeInput } from '../lib/viewOwner';
import { useAppStore } from '../state/store';
import { Compass } from './Compass';
import { PlacePicker } from './PlacePicker';

/** A cluster click flies three times closer, but no lower than this (km). */
const CLUSTER_FLY_MIN_KM = 200;

const DAY_MS = 86_400_000;

/**
 * Moment the sun is placed for: now in LIVE; the selected hour when the timeline is at hour
 * level; otherwise the selected day at the current time of day (past dates rarely record the
 * hour, and the night side should still show).
 */
function sunTime(): number {
  const { mode, timeMs, resolution } = useAppStore.getState();
  const now = Date.now();
  if (mode === 'live') return now;
  if (resolution === 'hour') return timeMs;
  return floorTo(timeMs, 'day') + (now % DAY_MS);
}

/**
 * Border detail follows the camera: world-scale data looks wrong up close, fine data is
 * wasted (and slow) from orbit. Historical snapshots: API detail levels; modern borders:
 * Natural Earth 1:110m / 1:50m / 1:10m land boundaries.
 */

function historicalDetail(altitudeKm: number): 'low' | 'medium' | 'high' {
  if (altitudeKm < 1_500) return 'high';
  if (altitudeKm < 6_000) return 'medium';
  return 'low';
}
function modernScale(altitudeKm: number): BorderLineScale {
  if (altitudeKm < 3_000) return '10m';
  if (altitudeKm < 8_000) return '50m';
  return '110m';
}

let controllerRef: GlobeController | null = null;
export const getGlobe = () => controllerRef;

/** Each marked city's limits, in the cities' order; null while unknown or where there are none. */
const limitsOf = (results: { data?: number[][][] | null }[]) => results.map((r) => r.data ?? null);

/** Globe updates must never take the rest of the UI down. */
function safely(label: string, fn: () => void): void {
  try {
    fn();
  } catch (err) {
    console.error(`[globe] ${label} failed`, err);
  }
}

export function GlobeView({
  onQuality,
  onNotice,
}: {
  onQuality: (q: QualityState) => void;
  onNotice: (n: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const liveRef = useRef<ReturnType<typeof useLiveBorders>>(undefined);
  const [movingView, setMovingView] = useState<{ bbox: string; altitudeKm: number } | null>(null);
  const detailRef = useRef<Map<number, number[]> | undefined>(undefined);
  const creditsRef = useRef<HTMLDivElement>(null);
  const namesRef = useRef<HTMLCanvasElement>(null);
  const [globe, setGlobe] = useState<GlobeController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const [tier, setTier] = useState<QualityState['tier']>('MEDIUM');

  useEffect(() => {
    if (!containerRef.current || !creditsRef.current) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;
    // CesiumJS (~1 MB gzip) is code-split so the UI shell renders first on slow devices.
    void import('../globe/GlobeController')
      .then(({ GlobeController: Ctor }) => {
        if (disposed || !containerRef.current || !creditsRef.current) return;
        cleanup = start(Ctor);
      })
      .catch((err: unknown) => {
        console.error(err);
        setError('The 3D globe could not be loaded. The event list and timeline still work.');
      });
    const start = (Ctor: typeof GlobeController): (() => void) | null => {
      let gl: GlobeController;
      try {
        gl = new Ctor(
          containerRef.current!,
          creditsRef.current!,
          {
            onPick: (p, at) => {
              const s = useAppStore.getState();
              if (!p) return;
              if (p.kind === 'event') {
                s.setPlacePicker(null);
                s.openEvent(p.id);
                return;
              }
              // A cluster lists its events beside it (news, history, battles) — what people
              // want to see. Zooming in is a button there, unless zooming cannot separate them
              // (one spot, or already as close as it flies).
              const zoomable = !p.samePlace && s.camera.altitudeKm > CLUSTER_FLY_MIN_KM * 1.25;
              s.setPlacePicker({
                ids: p.ids,
                x: at.x,
                y: at.y,
                ...(zoomable
                  ? {
                      zoomTo: {
                        lat: p.lat,
                        lon: p.lon,
                        altitudeKm: Math.max(CLUSTER_FLY_MIN_KM, s.camera.altitudeKm / 3),
                      },
                    }
                  : {}),
              });
            },
            onCameraMoveStart: () => {
              const s = useAppStore.getState();
              if (s.placePicker) s.setPlacePicker(null);
            },
            onGlobeClick: (lon, lat) =>
              void identifyCountry(queryClient, lon, lat, detailRef.current, liveRef.current),
            onUserInput: noteGlobeInput,
            onDetailView: setMovingView,
            onCamera: (c) => {
              setMovingView(null);
              useAppStore.getState().setCamera(c);
            },
            onBaseMapNotice: onNotice,
            onQuality: (q) => {
              setTier(q.tier);
              onQuality(q);
            },
          },
          {
            mapTilerKey: import.meta.env.VITE_MAPTILER_API_KEY,
            quality: useAppStore.getState().quality,
            reducedMotion,
            ...(namesRef.current ? { namesCanvas: namesRef.current } : {}),
          },
        );
      } catch (err) {
        console.error(err);
        setError(
          'Your browser could not start the 3D globe (WebGL unavailable). The event list and timeline still work.',
        );
        return null;
      }
      controllerRef = gl;
      setGlobe(gl);
      setTier(gl.perf.quality.tier);
      onQuality(gl.perf.quality);
      gl.intro();
      (window as unknown as { __worldlens?: unknown }).__worldlens = {
        diagnostics: () => gl.diagnostics(),
        labelCheck: () => gl.labelCheck(),
        eventTitles: () => gl.eventTitles(),
        cityMarks: () => gl.cityMarks(),
        perf: gl.perf,
      };

      const unsubs = [
        useAppStore.subscribe(
          (s) => s.flyRequest,
          (req) => req && gl.flyTo(req.lat, req.lon, req.altitudeKm),
        ),
        useAppStore.subscribe(
          (s) => s.viewRequest,
          (req) => req && gl.requestView(req),
        ),
        useAppStore.subscribe(
          (s) => s.selectedEventId,
          (id) => gl.setSelected(id),
        ),
        useAppStore.subscribe(
          (s) => s.quality,
          (q) => gl.setQualityPreference(q),
        ),
        useAppStore.subscribe(
          (s) => s.scrolling,
          (m) => gl.setScrollMode(m),
          { fireImmediately: true },
        ),
        useAppStore.subscribe(
          (s) => s.layers.labels,
          (on) => gl.setLabels(on),
        ),
        useAppStore.subscribe(
          (s) => [s.dayNight, s.nightLights] as const,
          ([dayNight, nightLights]) => gl.setNightOptions({ dayNight, nightLights }),
          { equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1], fireImmediately: true },
        ),
        useAppStore.subscribe(
          (s) => [s.mode, s.timeMs, s.resolution] as const,
          () => gl.setLightingTime(sunTime()),
          {
            equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2],
            fireImmediately: true,
          },
        ),
      ];
      // Keep the day/night terminator moving with the clock (one render per minute).
      const sun = setInterval(() => {
        const s = useAppStore.getState();
        if (s.mode === 'live' || s.resolution !== 'hour') gl.setLightingTime(sunTime());
      }, 60_000);
      return () => {
        unsubs.forEach((u) => u());
        clearInterval(sun);
        controllerRef = null;
        gl.destroy();
      };
    };
    return () => {
      disposed = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => globe?.setReducedMotion(reducedMotion), [globe, reducedMotion]);

  const settings = TIER_SETTINGS[tier];
  const events = useVisibleEvents(settings.maxEvents);
  const layers = useAppStore((s) => s.layers);
  // Hover previews never replace the mark the user pinned.
  const mark = useAppStore((s) => s.participantPreview ?? s.highlightPolity ?? s.highlightIso3);
  const highlightIso3 = typeof mark === 'string' ? mark : null;
  const markedPolity = typeof mark === 'string' ? null : mark;
  const mode = useAppStore((s) => s.mode);
  const timeMs = useAppStore((s) => s.timeMs);

  const showOther = useAppStore((s) => s.showOffFrontBattles);

  // Place names (cities, rivers, seas, mountains, deserts) and a marked place. The names load
  // with the layer or a mark; shapes (river courses, outlines) with the first mark — until
  // then a mark is a ring at its name.
  const placeMarks = useAppStore((s) => s.placeMarks);
  const marked = placeMarks.length > 0;
  const placeNames = usePlaceNames(layers.places || marked);
  const placeShapes = useQuery({ ...placeShapesQuery, enabled: marked });
  // A marked city's limits (OpenStreetMap, through the API): until they arrive, and where
  // there are none, the city is a pin.
  const cityLimits = useQueries({
    queries: placeMarks.filter(isCityMark).map((m) => cityLimitsQuery(m)),
    combine: limitsOf,
  });
  useEffect(() => {
    if (globe) safely('place names', () => globe.setPlaceNamesVisible(layers.places));
  }, [globe, layers.places]);
  useEffect(() => {
    if (!globe) return;
    if (!marked) return safely('place marks', () => globe.setPlaceMarks([]));
    if (!placeNames.data) return;
    const names = placeNames.data;
    const cities = placeMarks.filter(isCityMark);
    const draws = placeMarks.map(
      (m) => markDraw(m, names, placeShapes.data ?? {}, cityLimits[cities.indexOf(m)]).draw,
    );
    safely('place marks', () => globe.setPlaceMarks(draws));
  }, [globe, marked, placeMarks, placeNames.data, placeShapes.data, cityLimits]);

  // Borders. LIVE uses Natural Earth and detailed Terrae land lines. Historical: OpenHistoricalMap's dated
  // borders (they change on the exact day a state, colony or occupation regime begins or ends),
  // falling back to the API's world-scale snapshots if those files cannot be loaded.
  const altitudeKm = useAppStore((s) => s.camera.altitudeKm);
  const viewBox = useAppStore((s) => s.camera.bbox);
  const historicalBorders = layers.borders && mode === 'historical';
  // Countries filled with their colours on a past date (the Territories layer).
  const territories = layers.territories && mode === 'historical';
  const frontsData = useFrontsData(layers.frontlines || territories);
  const hour = useTimelineHour();
  const campaigns =
    layers.frontlines && frontsData
      ? frontsData.FRONT_THEATRES.filter((t) => theatreActive(t, dayNumber(hour)))
      : [];
  // Rebuild the label index only when entering/leaving a campaign.
  const campaignKey = campaigns.map((t) => t.id).join(',');
  useEffect(() => {
    if (!globe || !placeNames.data) return;
    const names = placeNames.data;
    safely('place names', () => globe.setPlaceNames(campaignLabels(names, campaigns)));
    // The active list is recreated on camera moves. Its ids identify
    // the same immutable sets of town positions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globe, placeNames.data, campaignKey]);
  // Even with fills switched off the red strokes respect the dated country masks.
  const needScene = territories || campaigns.length > 0;
  const koreanWarFront = campaigns.some((t) => t.id === 'korean-war');
  const selectedCountry = useAppStore((s) => s.selectedCountry);
  const needCountry = !!selectedCountry || !!markedPolity;
  const ohmIndex = useOhmIndex(historicalBorders || needScene || needCountry);
  const ohmCoarse = useOhmCoarseWays(historicalBorders || needScene || needCountry);
  const ohm = historicalBorders && !ohmIndex.isError && !ohmCoarse.isError;
  const day = toIso(floorTo(timeMs, 'day')).slice(0, 10);
  // Detailed lines for the area in view, once close: for the borders and for the colours.
  const detailKm = movingView?.altitudeKm ?? altitudeKm;
  const detailView = detailBounds(movingView?.bbox ?? viewBox);
  const ohmCullBox = detailKm < OHM_DETAIL_BELOW_KM ? detailView : null;
  const detailTiles = useMemo(
    () =>
      (ohm || needScene || needCountry) && ohmIndex.data && ohmCullBox
        ? tilesInView(ohmCullBox, ohmIndex.data, ohmCoarse.data?.spill)
        : [],
    [ohm, needScene, needCountry, ohmIndex.data, ohmCoarse.data, ohmCullBox],
  );
  const ohmDetail = useOhmDetail(detailTiles);
  useEffect(() => {
    detailRef.current = ohmDetail;
  }, [ohmDetail]);
  const ohmActive = useMemo(
    () => (ohmIndex.data ? activeOn(ohmIndex.data.polities, day) : null),
    [ohmIndex.data, day],
  );
  // Borders only change when the set of polities does — not on every day scrubbed through.
  const activeKey = ohmActive?.map((p) => `${p.start} ${p.name}`).join('\n') ?? '';
  // Ground the data's corrections carry where nobody is mapped: for the colours only.
  const ohmCarried = useMemo(
    () => (ohmIndex.data && needScene ? activeOn(ohmIndex.data.carried, day) : []),
    [ohmIndex.data, needScene, day],
  );
  const carriedKey = ohmCarried.map((p) => `${p.start} ${p.name}`).join('\n');
  // Border ownership is date-dependent. Zooming only changes visible ways and detail.
  const ohmWays = useMemo(
    () =>
      ohm && ohmActive && ohmCoarse.data
        ? landBorders(
            ohmActive,
            ohmCoarse.data.ways,
            ohmCoarse.data.classes,
            ohmCoarse.data.borderParts,
            koreanWarFront,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ohm, activeKey, ohmCoarse.data, koreanWarFront],
  );
  const ohmLinesToDraw = useMemo(
    () =>
      ohmWays && ohmCoarse.data
        ? ohmLines(ohmWays, ohmCoarse.data.ways, ohmDetail, ohmCullBox)
        : null,
    [ohmWays, ohmCoarse.data, ohmDetail, ohmCullBox],
  );
  const ohmLabels = useMemo(
    () => (ohmActive ? polityLabels(ohmActive, viewBox) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeKey, viewBox],
  );

  const borders = useBorders(layers.borders && !ohm, historicalDetail(altitudeKm));
  const modern =
    layers.borders &&
    borders.data?.selection.available === true &&
    borders.data.selection.source === 'natural-earth';
  const borderLines = useBorderLines(modernScale(altitudeKm), modern);
  const live = useLiveBorders(
    mode === 'live' && detailKm < 900 && (modern || !!selectedCountry || !!highlightIso3)
      ? detailView
      : null,
  );
  const showLiveFills = mode === 'live' && modern && settings.borderFills;
  const fills = useLiveFills(showLiveFills);
  const land = useLandOutline(needScene || showLiveFills);
  const liveTiles = live?.tiles;
  const currentFills = useMemo(
    () =>
      showLiveFills && fills.data && land.data
        ? liveFillScene(fills.data, liveTiles ?? [], land.data)
        : null,
    [showLiveFills, fills.data, land.data, liveTiles],
  );
  useEffect(() => {
    liveRef.current = live;
    globe?.setLiveBorderCredit(!!currentFills || (!!live && live.lines.length > 0));
  }, [globe, live, currentFills]);
  const outlines = useCountryOutlines(!!highlightIso3 || modern);

  useEffect(() => {
    if (!globe) return;
    safely('borders', () => {
      if (ohm) {
        if (ohmLinesToDraw) globe.setBorders([], ohmLinesToDraw, ohmLabels);
        return;
      }
      if (!layers.borders || !borders.data?.selection.available) return globe.setBorders(null);
      const sel = borders.data.selection;
      if (sel.source === 'natural-earth') {
        // Land boundary lines are drawn; the 1:110m polygons only place the country labels.
        const lines = live?.lines ?? borderLines.data?.features;
        if (!outlines.data || !lines) return;
        const feats: BorderFeatureLike[] = outlines.data.features.map((f) => ({
          properties: { name: f.properties.name, certainty: 'CERTAIN' },
          geometry: f.geometry,
        }));
        globe.setBorders(feats, lines);
      } else if (borders.data.features) {
        globe.setBorders(borders.data.features as BorderFeatureLike[]);
      }
    });
    // Labels are refreshed separately below, so camera moves do not rebuild the lines.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    globe,
    ohm,
    ohmLinesToDraw,
    layers.borders,
    borders.data,
    outlines.data,
    borderLines.data,
    live,
    tier,
  ]);

  useEffect(() => {
    if (globe && ohm && ohmLabels) safely('border labels', () => globe.setBorderLabels(ohmLabels));
  }, [globe, ohm, ohmLabels]);

  useEffect(() => {
    if (!globe || markedPolity) return;
    const f = highlightIso3
      ? outlines.data?.features.find((x) => x.properties.iso3 === highlightIso3)
      : null;
    const name = highlightIso3 && live?.byIso[highlightIso3];
    safely('highlight', () => {
      if (name && live)
        return globe.setHighlight({
          type: 'MultiLineString',
          coordinates: live.parts
            .filter((p) => p.left === name || p.right === name)
            .map((p) => p.points),
        });
      globe.setHighlight(f ? f.geometry : null);
    });
  }, [globe, highlightIso3, outlines.data, live, markedPolity]);

  useEffect(() => {
    if (!globe || !markedPolity) return;
    const data = ohmCoarse.data;
    safely('participant outline', () => {
      if (!data) return globe.setHighlight(null);
      const lines = ohmLines(markedPolity.ways, data.ways, ohmDetail);
      globe.setHighlight({
        type: 'MultiLineString',
        coordinates: lines.flatMap(({ geometry }) =>
          geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates,
        ),
      });
    });
  }, [globe, markedPolity, ohmCoarse.data, ohmDetail]);

  // Outline of the selected country: its borders on land (its coast is left to the imagery).
  useEffect(() => {
    if (!globe) return;
    safely('country outline', () => {
      const data = ohmCoarse.data;
      if (!selectedCountry || !data) return globe.setCountryOutline(null);
      if (live?.names.has(selectedCountry.name)) {
        return globe.setCountryOutline(
          live.parts
            .filter((p) => p.left === selectedCountry.name || p.right === selectedCountry.name)
            .map((p) => p.points.flat()),
        );
      }
      globe.setCountryOutline(
        selectedCountry.ways
          .flatMap((w) => (data.classes[w] === '0' ? (data.borderParts?.[w] ?? []) : [w]))
          .filter((w) => data.classes[w] !== '0')
          .map((w) => ohmDetail.get(w) ?? data.ways[w])
          .filter((flat): flat is number[] => !!flat),
      );
    });
  }, [globe, selectedCountry, ohmCoarse.data, ohmDetail, live]);

  const zones = useMemo(
    () =>
      needScene && frontsData
        ? frontsData
            .controlAt(hour)
            .map((control) => warZone(control.theatre, control))
            .filter((z): z is WarZone => !!z)
        : [],
    [needScene, frontsData, hour],
  );
  // The same ground as an hour ago paints the same picture: no repaint.
  const zonesKey = useMemo(() => {
    // An exchange of territory can leave the sum of all vertices unchanged.
    // Hash each side and its polygon boundaries in order.
    let key = 2166136261;
    const mix = (v: number) => {
      key = Math.imul(key ^ v, 16777619);
    };
    for (const z of zones)
      for (const side of [z.a, z.b]) {
        mix(side.length);
        for (const poly of side) {
          mix(poly.length);
          for (const [x, y] of poly) {
            mix(Math.round(x * 1e6));
            mix(Math.round(y * 1e6));
          }
        }
      }
    return `${zones.map((z) => z.id).join(',')}:${key}`;
  }, [zones]);
  // Which detailed lines are loaded: the colours are repainted from them when that changes.
  const detailKey = useMemo(() => {
    let sum = 0;
    for (const way of ohmDetail.keys()) sum = (sum + way * 2654435761) >>> 0;
    return `${ohmDetail.size}:${sum}`;
  }, [ohmDetail]);
  const historicalScene = useMemo(() => {
    if (!needScene || !ohmActive || !ohmCoarse.data) return null;
    return territoryScene({
      active: ohmActive,
      carried: ohmCarried,
      coarse: ohmCoarse.data.ways,
      classes: ohmCoarse.data.classes,
      fine: ohmDetail,
      zones,
      land: land.data ?? null,
      baseKey: `${activeKey}|${carriedKey}|${detailKey}`,
      zonesKey,
    });
    // The keys describe the actual shapes. Advancing by an hour often changes none of them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needScene, activeKey, carriedKey, zonesKey, detailKey, ohmCoarse.data, land.data]);
  const rawFronts = useReconstructedFronts(
    frontsData,
    campaigns.length > 0,
    historicalScene,
    ohmCullBox,
    detailKm < 340,
  );
  const fronts = useMemo(
    () => (historicalScene ? visibleFronts(rawFronts, historicalScene) : rawFronts),
    [historicalScene, rawFronts],
  );
  useEffect(() => {
    if (globe)
      safely('territories', () =>
        globe.setTerritories(territories ? historicalScene : currentFills),
      );
  }, [globe, territories, historicalScene, currentFills, tier]);

  // Ceasefire and control lines from the API, and the fronts of wars reconstructed here for
  // the timeline's moment (they move as it does).
  const frontlines = useFrontlines(layers.frontlines);
  useEffect(() => {
    if (globe)
      safely('frontlines', () =>
        globe.setFrontlines(
          layers.frontlines ? [...(frontlines.data?.frontlines ?? []), ...fronts] : [],
        ),
      );
  }, [globe, layers.frontlines, frontlines.data, fronts]);

  const { mapEvents, offFront } = useMemo(() => {
    const all = events.data?.events ?? [];
    if (mode !== 'historical' || !layers.frontlines) return { mapEvents: all };
    if (!frontsData) return { mapEvents: [] };
    const contact = frontsData.battleOnFront(hour, fronts);
    const offFront = new Set<string>();
    const mapEvents = all.filter((e) => {
      if (contact(e)) return true;
      if (showOther) offFront.add(e.id);
      return showOther;
    });
    return { mapEvents, offFront };
  }, [events.data, mode, layers.frontlines, showOther, frontsData, hour, fronts]);
  useEffect(() => {
    if (globe) safely('events', () => globe.setEvents(mapEvents, offFront));
  }, [globe, mapEvents, offFront]);
  useEffect(() => {
    globe?.setEventsVisible(layers.news || layers.history);
  }, [globe, layers.news, layers.history]);

  return (
    <div className="absolute inset-0" data-mode={mode} data-time={timeMs}>
      <div
        ref={containerRef}
        className="absolute inset-0"
        role="application"
        aria-label="Interactive 3D globe. Use the events list for a text alternative."
        data-testid="globe"
      />
      {/* The globe's text — place names, event titles and counts, country and frontline names,
          a marked place's name: a 2D layer with the screen's own pixels, over the 3D picture
          and under every panel (globe/TextOverlay.ts draws on it). Clicks pass through. */}
      <canvas
        ref={namesRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
        data-testid="place-names"
      />
      {error && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/70">
          <p className="glass max-w-md rounded-xl p-4">{error}</p>
        </div>
      )}
      <PlacePicker events={mapEvents} />
      {globe && <Compass globe={globe} />}
      <div
        ref={creditsRef}
        className="credits pointer-events-auto absolute bottom-[132px] left-3 max-w-[60vw] md:bottom-[118px]"
        aria-label="Map data credits"
      />
    </div>
  );
}
