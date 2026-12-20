/**
 * Owns the Cesium Viewer and all globe layers. React mounts it once; afterwards it is driven
 * by store subscriptions and explicit method calls (no per-frame React work).
 */
import * as Cesium from 'cesium';
import { OHM_DETAIL_BELOW_KM } from './ohm';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import {
  OSM_ATTRIBUTION,
  OSM_COPYRIGHT_URL,
  type EventSummary,
  type Frontline,
} from '@worldlens/shared';
import { PerformanceManager, type QualityState } from '../perf/PerformanceManager';
import { TIER_SETTINGS, initialTier, type QualityPreference } from '../perf/tiers';
import { EventLayer, type PickId } from './EventLayer';
import {
  BordersLayer,
  FrontlineLayer,
  HighlightLayer,
  OutlineLayer,
  PlaceMarkLayer,
  type BorderFeatureLike,
  type HighlightGeometry,
  type BorderLabel,
  type BorderLineLike,
  type PlaceMarkDraw,
} from './GeometryLayers';
import { PlaceLabelLayer } from './PlaceLabelLayer';
import { TerritoryLayer, territoryPainting } from './TerritoryLayer';
import type { TerritoryScene } from './territory';
import { TextOverlay } from './TextOverlay';
import { DOUBLE_TAP_MS, SETTLED_MS, TouchGesture } from './touchGesture';
import { TwoFingers, type FingersMove } from './twoFingers';
import {
  ORBIT_RAD_PER_PX,
  PITCH_TOP_DOWN,
  WheelSorter,
  clampPitch,
  deltaPx,
  isTopDown,
  mergeViews,
  movedBy,
  panKm,
  pinchFactor,
  tiltFor,
  wheelTilt,
  type ScrollMode,
  type ViewChange,
  type WheelLike,
  type WheelPlatform,
} from './viewGestures';
import type { PlaceName } from '@worldlens/shared';
import { nightLightsAt, type NightLightsLook } from './nightLights';
import {
  createBaseMap,
  createNightLights,
  createTerrain,
  type ImageryKind,
  type TerrainKind,
} from './providers';

/** A tap this near a marker's edge (CSS px) is a tap on the marker: a finger is not a cursor. */
const FINGER_REACH_PX = 16;
/** A double tap comes no closer to the ground than this (m). */
const DOUBLE_TAP_MIN_M = 1000;
/** How long the view takes to swing to a new heading or tilt (the compass, its keys; s). */
const SWING_S = 0.6;
/** How long the assistant's zoom or pan takes (s). */
const MOVE_S = 1.2;
/** Below this height (m) two fingers turn the view about the ground between them, as a map. */
const TURN_AT_FINGERS_BELOW_M = 1_000_000;

export interface GlobeCallbacks {
  /** A marker click; `at` is the click in CSS pixels from the globe's top-left corner. */
  onPick: (pick: PickId | null, at: { x: number; y: number }) => void;
  /** The camera started moving (drag, zoom, fly) — anchored popups close. */
  onCameraMoveStart?: () => void;
  /** A click on the globe surface that hit no marker. */
  onGlobeClick?: (lon: number, lat: number) => void;
  /** The user put a hand on the globe (pressed, touched or scrolled it): the view is theirs. */
  onUserInput?: () => void;
  /** Border detail can start loading during a zoom, before the settled event query. */
  onDetailView?: (view: { bbox: string; altitudeKm: number }) => void;
  onCamera: (c: { lat: number; lon: number; altitudeKm: number; bbox: string | null }) => void;
  onBaseMapNotice: (notice: string | null) => void;
  onQuality: (q: QualityState) => void;
}

/**
 * Which way the view looks, seen from the ground in its middle (as the compass shows it):
 * heading (radians clockwise from north) and pitch (−π/2 = straight down).
 */
export interface ViewOrientation {
  heading: number;
  pitch: number;
}

/**
 * A view asked for by the app (the assistant's set_view, zoom and pan): 2D or 3D, north up, a
 * turn, closer or farther, moved along the ground (viewGestures.ts).
 */
export type ViewRequest = ViewChange;

/** The browser and system, for reading wheel events (viewGestures.ts). */
function wheelPlatform(): WheelPlatform {
  const mac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints < 2; // not an iPad
  const chromium = /\bChrome\//.test(navigator.userAgent);
  return {
    mac,
    firefox: /\bFirefox\//.test(navigator.userAgent),
    zoomedPage: mac && chromium && devicePixelRatio !== 1 && devicePixelRatio !== 2,
  };
}

/** Safari's own pinch and two-finger-turn events (non-standard: not in TypeScript's DOM types). */
interface SafariGestureEvent extends UIEvent {
  scale: number;
  rotation: number;
  clientX: number;
  clientY: number;
}

export interface GlobeDiagnostics {
  fps: number;
  frameTimeP50: number;
  frameTimeP90: number;
  framesRendered: number;
  tier: string;
  preference: QualityPreference;
  targetFps: number;
  resolutionScale: number;
  effectivePixelRatio: number;
  cameraAltitudeKm: number;
  visibleEvents: number;
  visibleLabels: number;
  clusters: number;
  visiblePolygons: number;
  frontlines: number;
  /** Countries filled by the Territories layer, and wars whose held ground it colours. */
  territories: number;
  warZones: number;
  /** Territory map tiles painted so far, how many reused a kept picture, and the time taken. */
  territoryTiles: number;
  territoryTilesKept: number;
  territoryPaintMs: number;
  networkRequests: number;
  imagery: ImageryKind | 'loading';
  terrain: TerrainKind;
  /** "night side + lights 85 %", "night side", or why the globe is evenly lit. */
  lighting: string;
  canvas: string;
  gpu: string;
  decisions: Array<{ reason: string; tier: string; scale: number; targetFps: number }>;
}

/** Camera altitudes for the night side: full above, fading out below, gone below the second. */
const NIGHT_FULL_ABOVE_M = 6_000_000;
const NIGHT_GONE_BELOW_M = 1_000_000;

function gpuRenderer(canvas: HTMLCanvasElement): string | null {
  try {
    const gl = (canvas.getContext('webgl2') ??
      canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
  } catch {
    return null;
  }
}

/** Below this camera altitude, border and frontline lines are draped on 3D terrain. */
const DRAPE_BELOW_KM = 800;

/**
 * Below this height a flight is measured from the ground under its target, not from sea level.
 * The ground is asked of the terrain at this level of detail (tiles some tens of km across,
 * heights good to tens of metres), waiting this long at most.
 */
const GROUND_RELATIVE_BELOW_KM = 50;
const GROUND_LEVEL = 11;
const GROUND_WAIT_MS = 1500;
/** Places this close (degrees) share the ground's height asked of the terrain… */
const GROUND_SAME_DEG = 0.01;
/** …and a flight's target this close to a place asked about takes that place's. */
const GROUND_NEAR_DEG = 0.15;
const GROUND_KEPT = 32;

export class GlobeController {
  readonly viewer: Cesium.Viewer;
  readonly perf: PerformanceManager;
  private events: EventLayer;
  private borders: BordersLayer;
  private highlight: HighlightLayer;
  private frontlines: FrontlineLayer;
  private territory: TerritoryLayer;
  private countryOutline: OutlineLayer;
  private places: PlaceLabelLayer;
  private placeMark: PlaceMarkLayer;
  /** The 2D layer over the globe that all its text is drawn on. */
  private text: TextOverlay;
  private imagery: ImageryKind | 'loading' = 'loading';
  private terrainKind: TerrainKind = 'ellipsoid';
  private terrainWanted: boolean | null = null;
  private removeListeners: Array<() => void> = [];
  private gpu: string;
  private reducedMotion: boolean;
  private networkRequests = 0;
  private perfObserver: PerformanceObserver | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    creditContainer: HTMLElement,
    private readonly cb: GlobeCallbacks,
    opts: {
      mapTilerKey?: string;
      quality: QualityPreference;
      reducedMotion: boolean;
      /** The 2D canvas over the globe that its text is drawn on (one is made if absent). */
      namesCanvas?: HTMLCanvasElement;
    },
  ) {
    this.reducedMotion = opts.reducedMotion;
    this.mapTilerKey = opts.mapTilerKey;
    const probe = document.createElement('canvas');
    this.gpu = gpuRenderer(probe) ?? 'unknown';
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const tier = initialTier({
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemoryGb: nav.deviceMemory,
      randomizedCounts: 'brave' in nav,
      devicePixelRatio: window.devicePixelRatio || 1,
      isTouch: matchMedia('(pointer: coarse)').matches,
      smallScreen: Math.min(window.innerWidth, window.innerHeight) < 600,
      gpuRenderer: this.gpu,
      saveData: nav.connection?.saveData,
    });
    this.perf = new PerformanceManager(tier, opts.quality, {
      allowHigh: (window.devicePixelRatio || 1) > 1 || window.innerWidth > 1600,
      maxResolution: Math.min(2, window.devicePixelRatio || 1),
    });

    this.viewer = new Cesium.Viewer(container, {
      baseLayer: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      vrButton: false,
      projectionPicker: false,
      scene3DOnly: true,
      requestRenderMode: true,
      maximumRenderTimeChange: Number.POSITIVE_INFINITY,
      creditContainer,
      orderIndependentTranslucency: false,
      useBrowserRecommendedResolution: true,
      msaaSamples: 1,
      shouldAnimate: false,
      contextOptions: { webgl: { powerPreference: 'high-performance', alpha: false } },
    });

    const scene = this.viewer.scene;
    const globe = scene.globe;
    scene.backgroundColor = Cesium.Color.BLACK;
    globe.baseColor = Cesium.Color.fromCssColorString('#0a1626');
    globe.showGroundAtmosphere = true;
    globe.dynamicAtmosphereLighting = true;
    globe.dynamicAtmosphereLightingFromSun = true;
    // The night side fades out as the camera comes close (so zoomed-in maps stay readable).
    // Cesium starts that at ~13,600 km altitude; keep the night down to country-sized views.
    globe.lightingFadeInDistance = globe.ellipsoid.maximumRadius + NIGHT_FULL_ABOVE_M;
    globe.lightingFadeOutDistance = globe.ellipsoid.maximumRadius + NIGHT_GONE_BELOW_M;
    if (scene.moon) scene.moon.show = false;
    scene.fog.enabled = true;
    scene.screenSpaceCameraController.minimumZoomDistance = 800;
    scene.screenSpaceCameraController.maximumZoomDistance = 45_000_000;
    // Cesium's pinch zooms — and also turned and tilted the view with every twist and drift of
    // the fingers, so a zoom swung the map round. It keeps only the zoom: two fingers turn and
    // tilt the view here, and only when they clearly mean to (twoFingers.ts).
    scene.screenSpaceCameraController.tiltEventTypes = [
      Cesium.CameraEventType.MIDDLE_DRAG,
      { eventType: Cesium.CameraEventType.LEFT_DRAG, modifier: Cesium.KeyboardEventModifier.CTRL },
      { eventType: Cesium.CameraEventType.RIGHT_DRAG, modifier: Cesium.KeyboardEventModifier.CTRL },
    ];
    // Start from a calm, far view; the intro fly gives the performance manager real frames.
    this.viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(40, 18, 30_000_000) });

    this.text = new TextOverlay(scene, opts.namesCanvas);
    const sprites = this.text.sprites;
    this.events = new EventLayer(scene, sprites);
    this.borders = new BordersLayer(scene, sprites);
    this.highlight = new HighlightLayer(scene);
    this.frontlines = new FrontlineLayer(scene, sprites);
    this.territory = new TerritoryLayer(this.viewer);
    this.countryOutline = new OutlineLayer(scene);
    this.places = new PlaceLabelLayer(scene, sprites);
    this.placeMark = new PlaceMarkLayer(scene, sprites);
    this.placeMark.reducedMotion = opts.reducedMotion;
    // A city's limits have come in: titles and names are placed again round its name.
    this.placeMark.onSettled = () =>
      setTimeout(() => {
        if (!this.destroyed) this.events.relabel();
      }, 0);
    // All text, bottom to top: country names, place names, frontline names, the marked place,
    // and the events' counts and titles.
    this.text.add((f) => this.borders.paint(f));
    this.text.add((f) => this.places.paint(f));
    this.text.add((f) => this.frontlines.paint(f));
    this.text.add((f) => this.placeMark.paint(f));
    this.text.add((f) => this.events.paint(f));
    // Place names are placed after the event titles, around them — and while the view moves,
    // a name that would run into an event (a marker or its title), a country name, a front's
    // name or a marked place steps aside. Country names stay where their countries are, and
    // give way to events and to a larger country's name.
    this.borders.keepClearOf = () => this.events.obstacles();
    // An event's title does not cover the marked place's name or pin.
    this.events.keepClearOf = () => this.placeMark.rects();
    this.events.onRelabel = () => this.relabelPlaces();
    this.places.liveObstacles = () => [
      ...this.events.obstacles(),
      ...this.borders.labelRects(),
      ...this.frontlines.labelRects(),
      ...this.placeMark.rects(),
    ];
    // A font arrived, or the window moved to a screen with other pixels: every text's width
    // changed, so titles and names are placed again.
    this.text.onInvalidate = () => this.events.relabel();

    this.applyQuality(this.perf.quality);
    this.removeListeners.push(
      this.perf.onChange((q) => {
        this.applyQuality(q);
        cb.onQuality(q);
      }),
    );
    this.removeListeners.push(scene.postRender.addEventListener(() => this.perf.frame()));
    // Two fingers on a touch screen, read together once a frame (twoFingers.ts) — from preUpdate,
    // which comes every frame, before Cesium decides whether to draw it: a turn or a tilt with
    // no zoom is drawn too.
    this.removeListeners.push(
      scene.preUpdate.addEventListener(() => {
        const m = this.fingers.step(performance.now());
        if (m) this.twoFingersMoved(m);
      }),
    );
    this.removeListeners.push(
      scene.preRender.addEventListener(() => {
        this.noteCameraMove();
        this.emitOrientation();
        this.events.update();
        // A marked city: its limits or its pin, by how wide the limits are in this frame —
        // before the place names, which keep clear of whichever it is.
        this.placeMark.update();
        this.places.update();
        this.fadeNightLights();
        // After the layers know where everything is in this frame: their text, in step with
        // the 3D picture.
        this.text.draw();
      }),
    );
    this.removeListeners.push(scene.camera.moveEnd.addEventListener(() => this.reportCamera()));
    this.removeListeners.push(
      scene.camera.moveStart.addEventListener(() => cb.onCameraMoveStart?.()),
    );

    const handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    handler.setInputAction((e: { position: Cesium.Cartesian2 }) => {
      const at = Cesium.Cartesian2.clone(e.position);
      // What the click was (touchGesture.ts): on a touch screen only a real tap opens anything.
      switch (this.touch.click(performance.now(), at.x, at.y)) {
        case 'click':
          return this.select(at, false);
        case 'tap': {
          // Kept a moment: a second tap there makes it a double tap (zoom in), not two taps.
          const run = () => this.select(at, true);
          this.pendingTap = {
            run,
            timer: setTimeout(() => {
              this.pendingTap = null;
              run();
            }, DOUBLE_TAP_MS),
          };
          return;
        }
        case 'double-tap':
          return this.zoomInAt(at);
        default:
          // A drag, a pinch, a press held, the touch that stopped the globe: nothing opens.
          return;
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    handler.setInputAction((e: { endPosition: Cesium.Cartesian2 }) => {
      if (!TIER_SETTINGS[this.perf.quality.tier].hoverPicking) return;
      const picked = scene.pick(e.endPosition) as { id?: unknown } | undefined;
      const over = picked?.id ?? this.events.titleAt(e.endPosition.x, e.endPosition.y);
      scene.canvas.style.cursor = over ? 'pointer' : 'grab';
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
    this.removeListeners.push(() => handler.destroy());
    // A press, a touch or a scroll on the globe: from here the view is the user's (a view the
    // app had flown to is no longer adjusted behind their back). Each finger is followed, to
    // tell a tap from a drag, a pinch or a press held.
    const canvas = scene.canvas;
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      cb.onUserInput?.();
      this.userPressed();
      const now = performance.now();
      const p = local(e);
      if (e.pointerType === 'touch') {
        this.fingers.fingerDown(e.pointerId, p.x, p.y, e.isPrimary);
        // Safari's gesture events from these fingers (on an iPhone), if they came first: not a
        // touchpad's, so not followed (see onSafariGesture).
        this.safariGesture = null;
      }
      const second = this.touch.pointerDown(
        e.pointerId,
        e.pointerType,
        p.x,
        p.y,
        now,
        now - this.cameraMovedAt < SETTLED_MS,
        e.isPrimary,
      );
      // A tap waiting to see whether a second follows: this touch is that second (it decides),
      // or the tap stands and is acted on now.
      const pending = this.pendingTap;
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pendingTap = null;
      if (!second) pending.run();
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      this.touch.pointerMove(e.pointerId, p.x, p.y);
      if (e.pointerType === 'touch') this.fingers.fingerMove(e.pointerId, p.x, p.y);
    };
    const up = (e: PointerEvent) => {
      this.touch.pointerUp(e.pointerId);
      this.fingers.fingerUp(e.pointerId);
    };
    const wheel = () => {
      cb.onUserInput?.();
      this.userPressed();
    };
    canvas.addEventListener('pointerdown', down, { passive: true });
    canvas.addEventListener('pointermove', move, { passive: true });
    canvas.addEventListener('pointerup', up, { passive: true });
    canvas.addEventListener('pointercancel', up, { passive: true });
    canvas.addEventListener('wheel', wheel, { passive: true });
    this.removeListeners.push(() => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      if (this.pendingTap) clearTimeout(this.pendingTap.timer);
    });

    // Laptop touchpads (viewGestures.ts): a two-finger swipe moves the globe, a pinch zooms
    // about the pointer, Shift + swipe tilts and turns. Caught on the way down to the canvas
    // (capture, on its container), because Cesium zooms on every wheel event; a mouse wheel
    // goes on to Cesium and zooms as before.
    const onWheel = (e: WheelEvent) => this.onWheel(e);
    container.addEventListener('wheel', onWheel, { passive: false, capture: true });
    // A touchpad's pinch comes with ctrlKey set but no key pressed: Ctrl is followed to tell.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Control') this.ctrlHeld = e.type === 'keydown';
    };
    const onBlur = () => {
      this.ctrlHeld = false;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    // Safari reports a pinch and a two-finger turn as its own gesture events — and zooms the
    // whole page on them unless they are stopped.
    const onGesture = (e: Event) => this.onSafariGesture(e as SafariGestureEvent);
    const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
    for (const t of gestures) container.addEventListener(t, onGesture, { passive: false });
    this.removeListeners.push(() => {
      container.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
      for (const t of gestures) container.removeEventListener(t, onGesture);
    });

    if (typeof PerformanceObserver !== 'undefined') {
      this.perfObserver = new PerformanceObserver((list) => {
        this.networkRequests += list.getEntries().length;
      });
      try {
        this.perfObserver.observe({ type: 'resource', buffered: true });
      } catch {
        this.perfObserver = null;
      }
    }

    void createBaseMap(opts.mapTilerKey).then((base) => {
      if (this.destroyed) return;
      // At the bottom: the night-lights layer may already be on top of it.
      this.viewer.imageryLayers.add(new Cesium.ImageryLayer(base.provider), 0);
      this.imagery = base.imagery;
      cb.onBaseMapNotice(base.notice);
      scene.requestRender();
    });
    this.syncTerrain();
  }

  private mapTilerKey: string | undefined;

  private syncTerrain(): void {
    const wanted = TIER_SETTINGS[this.perf.quality.tier].terrain && !!this.mapTilerKey;
    if (wanted === this.terrainWanted) return;
    this.terrainWanted = wanted;
    void createTerrain(this.mapTilerKey, wanted).then(({ kind, provider }) => {
      if (this.destroyed || this.terrainWanted !== wanted) return;
      this.viewer.scene.terrainProvider = provider;
      this.terrainKind = kind;
      // Redraw lines so they drape on (or come off) the terrain.
      this.drawBorders();
      this.drawFrontlines();
      this.syncDraping();
      this.viewer.scene.requestRender();
    });
  }

  private applyQuality(q: QualityState): void {
    const s = TIER_SETTINGS[q.tier];
    const scene = this.viewer.scene;
    const globe = scene.globe;
    const dpr = window.devicePixelRatio || 1;
    // useBrowserRecommendedResolution=true renders at CSS pixels; scales above 1 opt into HiDPI.
    this.viewer.useBrowserRecommendedResolution = q.resolutionScale <= 1;
    this.viewer.resolutionScale =
      q.resolutionScale <= 1 ? q.resolutionScale : Math.min(q.resolutionScale, dpr) / dpr;
    globe.maximumScreenSpaceError = s.maximumScreenSpaceError;
    globe.tileCacheSize = s.tileCacheSize;
    globe.preloadSiblings = q.tier === 'HIGH';
    globe.showGroundAtmosphere = s.groundAtmosphere;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = s.skyAtmosphere;
    scene.fog.enabled = s.fog;
    // FXAA smears text and thin lines. High-DPI screens need no anti-aliasing at native
    // resolution; elsewhere the tier's MSAA (geometry only — labels stay sharp) is used.
    scene.postProcessStages.fxaa.enabled = false;
    scene.msaaSamples = dpr >= 1.5 ? 1 : s.msaaSamples;
    scene.highDynamicRange = false;
    this.lighting = s.lighting;
    this.syncLighting();
    this.events.setSettings({
      maxEvents: s.maxEvents,
      maxLabels: s.maxLabels,
      clusterCellPx: s.clusterCellPx,
    });
    this.syncTerrain();
    scene.requestRender();
  }

  /** The quality tier allows lighting (off on LOW). */
  private lighting = true;
  private lightingTimeMs: number | null = null;
  /** User settings: night side, and city lights on it. */
  private dayNight = true;
  private nightLights = true;
  private nightLayer: Cesium.ImageryLayer | null = null;
  private nightLook: NightLightsLook | null = null;

  /** Sun position for lighting. null = uniform lighting (used when the time-of-day is unknown). */
  setLightingTime(ms: number | null): void {
    this.lightingTimeMs = ms;
    if (ms !== null) this.viewer.clock.currentTime = Cesium.JulianDate.fromDate(new Date(ms));
    this.syncLighting();
  }

  /** Night side on/off (off = evenly lit globe) and city lights on the night side. */
  setNightOptions(o: { dayNight: boolean; nightLights: boolean }): void {
    this.dayNight = o.dayNight;
    this.nightLights = o.nightLights;
    this.syncLighting();
  }

  private lightingStatus(): string {
    if (!this.dayNight) return 'evenly lit (setting off)';
    if (!this.lighting) return 'evenly lit (LOW quality)';
    if (this.lightingTimeMs === null) return 'evenly lit (time of day not set)';
    const layer = this.nightLayer;
    return layer?.show
      ? `night side + lights ${Math.round(layer.nightAlpha * 100)} %, cut ${layer.colorToAlphaThreshold.toFixed(2)}`
      : 'night side';
  }

  private syncLighting(): void {
    const time = this.lighting && this.dayNight ? this.lightingTimeMs : null;
    this.viewer.scene.globe.enableLighting = time !== null;
    // No lights before electric lighting; fewer and dimmer further back (nightLights.ts).
    const look = time !== null && this.nightLights ? nightLightsAt(time) : null;
    this.nightLook = look;
    if (look && !this.nightLayer) {
      this.nightLayer = new Cesium.ImageryLayer(createNightLights(), {
        dayAlpha: 0,
        colorToAlpha: Cesium.Color.BLACK,
      });
      this.viewer.imageryLayers.add(this.nightLayer);
    }
    if (this.nightLayer) {
      this.nightLayer.show = !!look;
      if (look) this.nightLayer.colorToAlphaThreshold = look.cut;
    }
    this.fadeNightLights();
    this.viewer.scene.requestRender();
  }

  /**
   * Every frame: the lights fade with the night side as the camera comes close (lights over a
   * daylit-looking map would glare), and are brightened by as much as the night side is
   * darkened (GlobeFS shades full night to 30 %), so they keep the same strength at any zoom.
   */
  private fadeNightLights(): void {
    const layer = this.nightLayer;
    if (!layer?.show || !this.nightLook) return;
    const globe = this.viewer.scene.globe;
    const distance = Cesium.Cartesian3.magnitude(this.viewer.camera.positionWC);
    const fade = Cesium.Math.clamp(
      (distance - globe.lightingFadeOutDistance) /
        (globe.lightingFadeInDistance - globe.lightingFadeOutDistance),
      0,
      1,
    );
    layer.nightAlpha = this.nightLook.alpha * fade;
    layer.brightness = 1 / (1 - 0.7 * fade);
  }

  setQualityPreference(p: QualityPreference): void {
    this.perf.setPreference(p);
    this.applyQuality(this.perf.quality);
    this.cb.onQuality(this.perf.quality);
  }

  setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
    this.placeMark.reducedMotion = v;
  }

  setEvents(events: EventSummary[], offFront?: ReadonlySet<string>): void {
    this.events.setEvents(events, offFront);
  }

  setEventsVisible(v: boolean): void {
    this.events.setVisible(v);
  }

  setLabels(v: boolean): void {
    this.events.setSettings({ labels: v });
  }

  setSelected(id: string | null): void {
    this.events.setSelected(id);
  }

  private bordersState: {
    features: BorderFeatureLike[];
    lines: BorderLineLike[] | null;
    labels: BorderLabel[] | null;
  } | null = null;
  private frontlinesState: Frontline[] = [];

  private altitudeKm = 20_000;

  /**
   * Lines are draped on the ground when 3D terrain is active and the camera is close enough
   * for terrain to shift them visibly; from farther out, plain lines are as good and far cheaper.
   */
  private get clampToGround(): boolean {
    return this.terrainKind !== 'ellipsoid' && this.altitudeKm < DRAPE_BELOW_KM;
  }

  /**
   * `features` drive labels and fills; when `lines` are given (modern Natural Earth land
   * boundaries) they are drawn instead of the polygon outlines.
   */
  setBorders(
    features: BorderFeatureLike[] | null,
    lines: BorderLineLike[] | null = null,
    labels: BorderLabel[] | null = null,
  ): void {
    this.bordersState = features ? { features, lines, labels } : null;
    this.drawBorders();
  }

  /** Update border name labels only (e.g. as the view moves) without rebuilding the lines. */
  setBorderLabels(labels: BorderLabel[]): void {
    if (!this.bordersState) return;
    this.bordersState = { ...this.bordersState, labels };
    this.borders.setLabels(labels, TIER_SETTINGS[this.perf.quality.tier].borderLabels);
    this.relabelPlaces();
  }

  private drawBorders(): void {
    if (!this.bordersState) return this.borders.clear();
    const s = TIER_SETTINGS[this.perf.quality.tier];
    const { features, lines, labels } = this.bordersState;
    this.borders.setFeatures(features, {
      // When explicit lines are supplied, the feature polygons only place labels.
      // TerritoryLayer handles the land colour using those same lines.
      fills: s.borderFills && !lines,
      labelBudget: s.borderLabels,
      outlines: !lines,
      ...(lines ? { lines } : {}),
      ...(labels ? { labels } : {}),
      clampToGround: this.clampToGround,
    });
    this.relabelPlaces();
  }

  setHighlight(geometry: HighlightGeometry | null): void {
    this.highlight.set(geometry, this.clampToGround);
  }

  /** Marks and names follow the terrain: lines draped when close, names on the ground. */
  private syncDraping(): void {
    this.highlight.setClampToGround(this.clampToGround);
    this.placeMark.setClampToGround(this.clampToGround);
    this.places.setClampToGround(this.terrainKind !== 'ellipsoid');
  }

  /** The place names (cities, rivers, seas, mountains, deserts) the globe may label. */
  setPlaceNames(places: PlaceName[]): void {
    this.places.setPlaces(places);
    this.relabelPlaces();
  }

  setPlaceNamesVisible(v: boolean): void {
    this.places.setEnabled(v);
    if (v) this.relabelPlaces();
  }

  /** Marked places (the assistant's highlight_place); [] clears them. */
  setPlaceMarks(marks: PlaceMarkDraw[]): void {
    this.placeMark.set(marks, this.clampToGround);
    // The ground under a marked city, asked now: the flight to it may be a low one.
    for (const m of marks) if (m.pin) void this.groundAt(m.lat, m.lon);
    // A city's limits are OpenStreetMap's, and so is where a city found there is: credited
    // for as long as either is on the globe.
    const credited = marks.some((m) => (m.boundary?.length ?? 0) > 0 || m.id.startsWith('osm-'));
    if (credited !== this.osmCredited) {
      const credits = this.viewer.creditDisplay;
      if (credited) credits.addStaticCredit(this.osmCredit);
      else credits.removeStaticCredit(this.osmCredit);
      this.osmCredited = credited;
    }
    // Titles and names are placed again, clear of the mark.
    this.events.relabel();
  }

  private readonly liveCredit = new Cesium.Credit(
    `Borders <a href="${OSM_COPYRIGHT_URL}" target="_blank" rel="noopener noreferrer">${OSM_ATTRIBUTION}</a>, <a href="https://github.com/terraecore/world-administrative-boundaries" target="_blank" rel="noopener noreferrer">Terrae</a>`,
    true,
  );
  private liveCredited = false;

  setLiveBorderCredit(visible: boolean): void {
    if (visible === this.liveCredited) return;
    const credits = this.viewer.creditDisplay;
    if (visible) credits.addStaticCredit(this.liveCredit);
    else credits.removeStaticCredit(this.liveCredit);
    this.liveCredited = visible;
  }

  private readonly osmCredit = new Cesium.Credit(
    `Marked city <a href="${OSM_COPYRIGHT_URL}" target="_blank" rel="noopener noreferrer">${OSM_ATTRIBUTION}</a>`,
    true,
  );
  private osmCredited = false;

  /** Marked cities as drawn now: limits or pin, and how wide the limits are on screen. */
  cityMarks(): ReturnType<PlaceMarkLayer['cityStates']> {
    return this.placeMark.cityStates();
  }

  /**
   * Re-place the names around everything already on screen: event markers and titles, country
   * names, fronts' names, the marked place and open panels — in the area the top bar and
   * timeline leave free.
   */
  private relabelPlaces(): void {
    const canvas = this.viewer.scene.canvas;
    const frame = canvas.getBoundingClientRect();
    const panels = [...document.querySelectorAll('[data-label-occluder]')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({
        x: r.left - frame.left - 8,
        y: r.top - frame.top - 8,
        width: r.width + 16,
        height: r.height + 16,
      }));
    const wide = window.matchMedia('(min-width: 768px)').matches;
    this.places.relabel(
      [
        ...this.events.obstacles(),
        ...this.borders.labelRects(),
        ...this.frontlines.labelRects(),
        ...this.placeMark.rects(),
        ...panels,
      ],
      { top: 78, bottom: wide ? 128 : 196 },
      this.borders.drawnNames().map((n) => n.text),
    );
  }

  /** Glowing outline of the selected country (null clears it). */
  setCountryOutline(parts: number[][] | null): void {
    this.countryOutline.set(parts);
  }

  setFrontlines(lines: Frontline[]): void {
    this.frontlinesState = lines;
    this.drawFrontlines();
    // Their names have moved (a front moves with the hour): place names keep clear of them.
    this.relabelPlaces();
  }

  private drawFrontlines(): void {
    this.frontlines.set(this.frontlinesState, this.clampToGround);
  }

  /**
   * Countries filled with their colours and, in a war, the ground each side holds
   * (territory.ts); null clears them. Not drawn at the lowest graphics quality.
   */
  setTerritories(scene: TerritoryScene | null): void {
    this.territory.set(TIER_SETTINGS[this.perf.quality.tier].borderFills ? scene : null);
  }

  /** Fingers on the globe, to tell a tap from a drag, a pinch or a press held. */
  private touch = new TouchGesture();
  /** Two fingers on a touch screen: whether they turn or tilt the view (Cesium zooms). */
  private fingers = new TwoFingers();
  /** A tap waiting a moment to see whether it is the first of a double tap. */
  private pendingTap: { timer: ReturnType<typeof setTimeout>; run: () => void } | null = null;
  /** When the camera last moved (performance clock), and where it was then. */
  private lastDetailAt = Number.NEGATIVE_INFINITY;
  private cameraMovedAt = Number.NEGATIVE_INFINITY;
  private cameraWas = { position: new Cesium.Cartesian3(), direction: new Cesium.Cartesian3() };

  /** With every frame: whether the camera moved (a touch on a moving globe stops it, no more). */
  private noteCameraMove(): void {
    const camera = this.viewer.camera;
    const was = this.cameraWas;
    if (
      Cesium.Cartesian3.equalsEpsilon(camera.positionWC, was.position, 0, 0.05) &&
      Cesium.Cartesian3.equalsEpsilon(camera.directionWC, was.direction, 0, 1e-7)
    )
      return;
    this.cameraMovedAt = performance.now();
    Cesium.Cartesian3.clone(camera.positionWC, was.position);
    Cesium.Cartesian3.clone(camera.directionWC, was.direction);
    const altitudeKm = camera.positionCartographic.height / 1000;
    if (
      this.cb.onDetailView &&
      altitudeKm < OHM_DETAIL_BELOW_KM &&
      this.cameraMovedAt - this.lastDetailAt > 200
    ) {
      this.lastDetailAt = this.cameraMovedAt;
      const bbox = this.cameraBounds();
      if (bbox) this.cb.onDetailView({ bbox, altitudeKm });
    }
  }

  /**
   * A click, or a tap, at a point of the globe: the marker or event title there — for a
   * finger, also a marker just beside it — or else the country under it.
   */
  private select(position: Cesium.Cartesian2, finger: boolean): void {
    if (this.destroyed) return;
    const scene = this.viewer.scene;
    const picked = scene.pick(position) as { id?: PickId } | undefined;
    const id =
      (picked?.id && typeof picked.id === 'object' && 'kind' in picked.id ? picked.id : null) ??
      this.events.titleAt(position.x, position.y) ??
      (finger ? this.events.markerNear(position.x, position.y, FINGER_REACH_PX) : null);
    this.cb.onPick(id, { x: position.x, y: position.y });
    if (id) return;
    const hit = scene.camera.pickEllipsoid(position, scene.globe.ellipsoid);
    if (!hit) return;
    const carto = Cesium.Cartographic.fromCartesian(hit);
    this.cb.onGlobeClick?.(
      Cesium.Math.toDegrees(carto.longitude),
      Cesium.Math.toDegrees(carto.latitude),
    );
  }

  /** A double tap: twice as close to the ground, over the point tapped (as maps do). */
  private zoomInAt(position: Cesium.Cartesian2): void {
    if (this.destroyed) return;
    const scene = this.viewer.scene;
    const hit = scene.camera.pickEllipsoid(position, scene.globe.ellipsoid);
    if (!hit) return;
    const at = Cesium.Cartographic.fromCartesian(hit);
    // The ground in view is loaded in detail; a height out of all reason is not taken.
    const measured = scene.globe.getHeight(at) ?? 0;
    const ground = measured > -500 && measured < 9000 ? Math.max(0, measured) : 0;
    const height = this.viewer.camera.positionCartographic.height;
    const destination = Cesium.Cartesian3.fromRadians(
      at.longitude,
      at.latitude,
      ground + Math.max(DOUBLE_TAP_MIN_M, (height - ground) / 2),
    );
    // This, not a flight still waiting for the ground's height (nor a turn waiting for one).
    this.dropAppFlight();
    const camera = this.viewer.camera;
    camera.cancelFlight();
    if (this.reducedMotion) {
      camera.setView({ destination });
      this.reportCamera();
    } else {
      camera.flyTo({
        destination,
        duration: 0.6,
        easingFunction: Cesium.EasingFunction.QUADRATIC_OUT,
      });
    }
  }

  /** Counts flights asked for: one that waited for the ground's height flies if still the last. */
  private flights = 0;
  /** What each wheel event on the globe means (a touchpad swipe, a pinch, a mouse wheel). */
  private wheelSorter = new WheelSorter('auto', wheelPlatform);
  private ctrlHeld = false;

  /** What scrolling on the globe does: guessed per device, or as the user chose (Scrolling). */
  setScrollMode(mode: ScrollMode): void {
    this.wheelSorter.mode = mode;
  }
  /** Safari's pinch or turn under way: its scale and rotation so far, and whether it took the view. */
  private safariGesture: { scale: number; rotation: number; taken: boolean } | null = null;
  private orientationListeners = new Set<(o: ViewOrientation) => void>();
  private shownOrientation: ViewOrientation = { heading: Number.NaN, pitch: Number.NaN };
  /** The app's flight under way (its number in `flights`), or 0. */
  private flying = 0;
  /** That flight while it waits for the ground's height, before it sets off (flyTo); or 0. */
  private waiting = 0;
  /**
   * A view asked for during that flight, made when it arrives — that flight, not another the
   * user or the app set off meanwhile; dropped if the user takes over. Several asked for during
   * one flight are made as one.
   */
  private afterFlight: { flight: number; view: ViewChange } | null = null;
  /** Stops the swing of the view under way (turnAbout), if any. */
  private swing: (() => void) | null = null;
  private scratchFrame = new Cesium.Matrix4();
  private scratchInverse = new Cesium.Matrix4();
  private scratchLocal = new Cesium.Cartesian3();

  /** Which way the view looks now (where its middle is sky: the camera's own heading and pitch). */
  orientation(): ViewOrientation {
    const v = this.viewAtMiddle();
    const camera = this.viewer.camera;
    return v
      ? { heading: v.heading, pitch: v.pitch }
      : { heading: camera.heading, pitch: camera.pitch };
  }

  /**
   * The ground in the middle of the view, and the camera as seen from it: heading and pitch in
   * that ground's own frame, and the distance — or undefined where the middle is sky. (The
   * camera's own heading and pitch are measured at the camera, whose horizon curves away from
   * the middle's: from orbit, a view tilted 45° at the ground reads as about 10° there.)
   * `onTerrain`: the ground as shown, mountains and all (for a turn about it; see surfaceUnder)
   * — else the ellipsoid's, which is quicker to find (the compass asks at every frame).
   */
  private viewAtMiddle(
    onTerrain = false,
  ): { target: Cesium.Cartesian3; heading: number; pitch: number; range: number } | undefined {
    const scene = this.viewer.scene;
    const c = scene.canvas;
    const x = c.clientWidth / 2;
    const y = c.clientHeight / 2;
    const target = onTerrain ? this.surfaceUnder(x, y) : this.groundUnder(x, y);
    if (!target) return undefined;
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(
      target,
      scene.globe.ellipsoid,
      this.scratchFrame,
    );
    const toLocal = Cesium.Matrix4.inverseTransformation(frame, this.scratchInverse);
    const p = Cesium.Matrix4.multiplyByPoint(toLocal, scene.camera.positionWC, this.scratchLocal);
    const range = Cesium.Cartesian3.magnitude(p);
    if (!(range > 1)) return undefined;
    const pitch = -Math.asin(Math.min(1, Math.max(-1, p.z / range)));
    // Looking (nearly) straight down, the look has no direction along the ground to measure:
    // the camera's own heading (from its up) is that of the ground below it.
    const heading = isTopDown(pitch)
      ? scene.camera.heading
      : Cesium.Math.zeroToTwoPi(Math.atan2(-p.x, -p.y));
    return { target, heading, pitch, range };
  }

  /** Calls `fn` now and whenever the camera turns or tilts (for the compass). */
  onOrientation(fn: (o: ViewOrientation) => void): () => void {
    this.orientationListeners.add(fn);
    fn(this.orientation());
    return () => {
      this.orientationListeners.delete(fn);
    };
  }

  private emitOrientation(): void {
    if (this.orientationListeners.size === 0) return;
    const o = this.orientation();
    const was = this.shownOrientation;
    if (Math.abs(o.heading - was.heading) < 1e-3 && Math.abs(o.pitch - was.pitch) < 1e-3) return;
    this.shownOrientation = o;
    for (const fn of this.orientationListeners) fn(o);
  }

  /** The ground at a point of the globe's canvas (CSS px), or undefined where it shows sky. */
  private groundUnder(x: number, y: number): Cesium.Cartesian3 | undefined {
    const scene = this.viewer.scene;
    return scene.camera.pickEllipsoid(new Cesium.Cartesian2(x, y), scene.globe.ellipsoid);
  }

  /**
   * The ground at a point of the canvas as shown: on the terrain, where it is on. A view turned
   * about the ellipsoid's point under a mountain (below its slopes) swung the peak in the middle
   * of the view off to the side.
   */
  private surfaceUnder(x: number, y: number): Cesium.Cartesian3 | undefined {
    const scene = this.viewer.scene;
    if (this.terrainKind !== 'ellipsoid') {
      const ray = scene.camera.getPickRay(new Cesium.Cartesian2(x, y));
      const hit = ray && scene.globe.pick(ray, scene);
      if (hit) return hit;
    }
    return this.groundUnder(x, y);
  }

  /** The ground in the middle of the view — or right below the camera, where the middle is sky. */
  private viewMiddle(): Cesium.Cartesian3 {
    const scene = this.viewer.scene;
    const c = scene.canvas;
    return (
      this.groundUnder(c.clientWidth / 2, c.clientHeight / 2) ??
      scene.globe.ellipsoid.scaleToGeodeticSurface(scene.camera.positionWC) ??
      Cesium.Cartesian3.clone(scene.camera.positionWC)
    );
  }

  /** The user takes the view: no flight the app started carries on behind their back. */
  private takeView(): void {
    this.dropAppFlight();
    this.viewer.camera.cancelFlight();
    this.cb.onUserInput?.();
  }

  /**
   * The app's flight is no longer wanted: one still waiting for the ground's height does not set
   * off, a view asked for after it is not made, a swing stops. (One in the air is the caller's to
   * cancel.)
   */
  private dropAppFlight(): void {
    this.flights++;
    this.flying = 0;
    this.afterFlight = null;
    this.stopSwing();
  }

  /**
   * A press or a scroll on the globe. The app's flight still waiting for the ground's height is
   * dropped; one in the air lands — Cesium holds the mouse till then — but the view asked for
   * after it is not made, and a swing stops. A view asked for later still waits for that landing.
   */
  private userPressed(): void {
    if (this.flying !== 0 && this.flying !== this.waiting) {
      this.afterFlight = null;
      this.stopSwing();
    } else this.dropAppFlight();
  }

  private onWheel(e: WheelEvent): void {
    const intent = this.wheelSorter.sort(
      e as unknown as WheelLike,
      performance.now(),
      this.ctrlHeld,
    );
    // A mouse wheel: on to Cesium, which zooms (and keeps the page from scrolling).
    if (intent === 'wheel' || this.destroyed) return;
    e.preventDefault();
    e.stopPropagation();
    this.takeView();
    const r = this.viewer.scene.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const { dx, dy } = deltaPx(e as unknown as WheelLike);
    if (intent === 'pinch') this.zoomAt(x, y, pinchFactor(dy));
    // Natural scrolling: the ground follows the fingers, as a drag moves it.
    else if (intent === 'pan') this.dragBy(x, y, x - dx, y - dy);
    // Shift + swipe: sideways turns, up and down tilts (fingers up: towards the horizon).
    else if (intent === 'orbit') this.orbit(dx * ORBIT_RAD_PER_PX, dy * ORBIT_RAD_PER_PX);
    // Shift + a mouse wheel: tilts, a few degrees a notch.
    else this.orbit(0, wheelTilt(dx, dy));
    this.viewer.scene.requestRender();
  }

  private onSafariGesture(e: SafariGestureEvent): void {
    e.preventDefault();
    if (this.destroyed) return;
    if (e.type === 'gesturestart') {
      // On an iPhone or iPad, Safari reports a pinch of fingers on the screen this way too, and
      // the globe already follows those fingers (Cesium's touch handling): only a touchpad's
      // pinch and turn are taken from here. The view is taken at the first change, not now:
      // fingers whose own events come after this one would have cut a flight short.
      this.safariGesture = this.touch.touching() ? null : { scale: 1, rotation: 0, taken: false };
      return;
    }
    if (e.type === 'gestureend') {
      this.safariGesture = null;
      return;
    }
    const g = this.safariGesture;
    // Fingers on the screen after all (which of their events comes first is not known): theirs
    // are the two-finger gestures (twoFingers.ts), not this.
    if (!g || this.touch.touching()) {
      this.safariGesture = null;
      return;
    }
    if (!g.taken) {
      g.taken = true;
      this.takeView();
    }
    const r = this.viewer.scene.canvas.getBoundingClientRect();
    if (e.scale > 0 && g.scale > 0)
      this.zoomAt(e.clientX - r.left, e.clientY - r.top, g.scale / e.scale);
    // Fingers turning clockwise turn the map with them (heading goes down).
    const turn = e.rotation - g.rotation;
    if (turn) this.orbit((-turn * Math.PI) / 180, 0);
    g.scale = e.scale;
    g.rotation = e.rotation;
    this.viewer.scene.requestRender();
  }

  /**
   * Two fingers on a touch screen turned or tilted the view (twoFingers.ts; Cesium zooms). Close
   * to the ground a turn goes about the ground between the fingers, as a map's; from farther
   * away about the middle of the view, as the compass's — kept still, ground far from the
   * middle would swing the whole globe round it. A tilt goes about the middle. Not during a
   * flight, which Cesium's own input waits out too.
   */
  private twoFingersMoved(m: FingersMove): void {
    if (this.destroyed || (m.turn === 0 && m.tilt === 0)) return;
    if (!this.viewer.scene.screenSpaceCameraController.enableInputs) return;
    const close = this.viewer.camera.positionCartographic.height < TURN_AT_FINGERS_BELOW_M;
    // Fingers turning clockwise turn the map with them (heading goes down).
    if (m.turn !== 0) this.orbit(-m.turn, 0, close ? m.at : undefined);
    if (m.tilt !== 0) this.orbit(0, m.tilt);
    this.viewer.scene.requestRender();
  }

  /**
   * Moves the globe as a drag from (x0, y0) to (x1, y1) would (CSS px): the ground under the
   * first point ends under the second. North stays where it was — as with Cesium's own drag,
   * the move is made in longitude and latitude, not as a free spin.
   */
  dragBy(x0: number, y0: number, x1: number, y1: number): void {
    const camera = this.viewer.camera;
    const a = this.groundUnder(x0, y0);
    const b = this.groundUnder(x1, y1);
    if (a && b) {
      const from = Cesium.Cartographic.fromCartesian(a);
      const to = Cesium.Cartographic.fromCartesian(b);
      let dLon = from.longitude - to.longitude;
      if (dLon > Math.PI) dLon -= 2 * Math.PI;
      if (dLon < -Math.PI) dLon += 2 * Math.PI;
      camera.rotateRight(dLon);
      camera.rotateDown(from.latitude - to.latitude);
      return;
    }
    // Over the sky (a tilted view's horizon): turn by the pointer's movement at the camera's scale.
    const height = Math.max(1, camera.positionCartographic.height);
    const fovy = (camera.frustum as Cesium.PerspectiveFrustum).fovy ?? 1;
    const perPx =
      (2 * height * Math.tan(fovy / 2)) / Math.max(1, this.viewer.scene.canvas.clientHeight);
    const radius = this.viewer.scene.globe.ellipsoid.maximumRadius;
    // Screen movement turned into the globe's east/north by the heading, so a drag over the sky
    // moves the view the same way at any heading.
    const k = perPx / radius;
    const dx = (x1 - x0) * k;
    const dy = (y1 - y0) * k;
    const h = camera.heading;
    camera.rotateRight(-(dx * Math.cos(h) - dy * Math.sin(h)));
    camera.rotateDown(dx * Math.sin(h) + dy * Math.cos(h));
  }

  /** Zooms about the point (x, y) of the canvas: `factor` < 1 comes closer, > 1 goes away. */
  zoomAt(x: number, y: number, factor: number): void {
    const scene = this.viewer.scene;
    const camera = scene.camera;
    const picked = this.groundUnder(x, y);
    const target = picked ?? this.viewMiddle();
    const toTarget = Cesium.Cartesian3.subtract(target, camera.positionWC, new Cesium.Cartesian3());
    const distance = Cesium.Cartesian3.magnitude(toTarget);
    if (distance < 1 || factor === 1) return;
    const direction = Cesium.Cartesian3.normalize(toTarget, toTarget);
    let move = distance * (1 - factor);
    // Within the limits the mouse has (the controller's): never below its closest, nor past its farthest.
    const limits = scene.screenSpaceCameraController;
    const heightAt = (p: Cesium.Cartesian3) => {
      const c = scene.globe.ellipsoid.cartesianToCartographic(p);
      if (!c) return 0;
      return c.height - Math.max(0, scene.globe.getHeight(c) ?? 0);
    };
    const now = heightAt(camera.positionWC);
    const at = (m: number) =>
      heightAt(
        Cesium.Cartesian3.add(
          camera.positionWC,
          Cesium.Cartesian3.multiplyByScalar(direction, m, new Cesium.Cartesian3()),
          new Cesium.Cartesian3(),
        ),
      );
    const after = at(move);
    if (move > 0 && after < limits.minimumZoomDistance)
      move *= Math.max(0, (now - limits.minimumZoomDistance) / Math.max(1e-6, now - after));
    else if (move < 0 && after > limits.maximumZoomDistance)
      move *= Math.max(0, (limits.maximumZoomDistance - now) / Math.max(1e-6, after - now));
    if (Math.abs(move) < 1e-3) return;
    // Along the line to the point (which keeps it under the pointer), then the camera looks the
    // same way again from where it arrives — north stays up, a straight-down view stays straight
    // down (as Cesium's own wheel zoom does) — and a small move puts the point back under the
    // pointer, which that turn had shifted. Done otherwise, north drifted a few degrees with
    // each halving, or the place pinched at slid away from the fingers.
    const heading = camera.heading;
    const pitch = camera.pitch;
    const roll = camera.roll;
    camera.move(direction, move);
    camera.setView({ orientation: { heading, pitch, roll } });
    // Pinched over space: there is no place under the fingers to keep there, so no correction
    // (it used to drag the view sideways, turning the globe at each step).
    if (!picked) return;
    // The move is made in longitude and latitude, exact only straight below the camera: a few
    // rounds bring the point back within a twentieth of a pixel — left over, even half a pixel
    // grew with every further step of a long pinch (×70 closer: ~30 px off the fingers).
    for (let i = 0; i < 6; i++) {
      const shown = Cesium.SceneTransforms.worldToWindowCoordinates(scene, target);
      if (!shown || Math.hypot(shown.x - x, shown.y - y) < 0.05) break;
      this.dragBy(shown.x, shown.y, x, y);
    }
  }

  /**
   * Turns (heading) and tilts (pitch) the view about the ground in its middle, which stays put
   * (or about the ground at `about`, CSS px on the globe, where that is ground).
   * Positive: heading clockwise (the view turns right), pitch towards the horizon. The tilt stops
   * at straight down and short of the horizon, and with 3D terrain the camera stays above the
   * ground (keepAboveGround). Where the middle is sky, the camera turns and tilts where it is
   * (about the ground below it, it swung through the air).
   */
  orbit(dHeading: number, dPitch: number, about?: { x: number; y: number }): void {
    if (dHeading === 0 && dPitch === 0) return;
    const camera = this.viewer.camera;
    const c = this.viewer.scene.canvas;
    const target =
      (about && this.surfaceUnder(about.x, about.y)) ??
      this.surfaceUnder(c.clientWidth / 2, c.clientHeight / 2);
    if (!target) {
      camera.setView({
        orientation: {
          heading: camera.heading + dHeading,
          pitch: clampPitch(camera.pitch, dPitch),
          roll: 0,
        },
      });
      return;
    }
    camera.lookAtTransform(Cesium.Transforms.eastNorthUpToFixedFrame(target));
    // The tilt as seen from the ground in the middle (the camera's own pitch is measured from
    // its own horizon, which curves away from the target's at a distance).
    const p = camera.position;
    const pitch = -Math.asin(
      Math.min(1, Math.max(-1, p.z / Math.max(1e-9, Cesium.Cartesian3.magnitude(p)))),
    );
    const dp = clampPitch(pitch, dPitch) - pitch;
    if (dHeading !== 0) camera.rotateLeft(dHeading);
    if (Math.abs(dp) >= 1e-6) camera.rotateUp(dp);
    camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    this.keepAboveGround(target);
  }

  /**
   * After a turn or tilt about `target` (the ground it went about): with 3D terrain, a camera
   * that ended closer to the ground below it than the closest zoom is tilted back up about
   * `target` until it is not (a few rounds at most), as Cesium's own tilt does. Otherwise a
   * quick tilt or twist by a cliff drew the camera inside the rock until Cesium lifted it,
   * frames later — at once when the fingers had stopped there.
   */
  private keepAboveGround(target: Cesium.Cartesian3): void {
    const scene = this.viewer.scene;
    const limits = scene.screenSpaceCameraController;
    if (this.terrainKind === 'ellipsoid' || !limits.enableCollisionDetection) return;
    const camera = scene.camera;
    for (let round = 0; round < 3; round++) {
      const at = camera.positionCartographic;
      if (at.height >= limits.minimumCollisionTerrainHeight) return;
      const ground = scene.globe.getHeight(at);
      if (ground === undefined) return;
      const lowest = ground + limits.minimumZoomDistance;
      if (at.height >= lowest) return;
      // As far round as lifting the camera straight up to the lowest allowed would take it, seen
      // from `target`…
      const from = Cesium.Cartesian3.subtract(camera.position, target, new Cesium.Cartesian3());
      const lifted = Cesium.Cartesian3.subtract(
        Cesium.Cartesian3.fromRadians(at.longitude, at.latitude, lowest, scene.globe.ellipsoid),
        target,
        new Cesium.Cartesian3(),
      );
      const angle = Cesium.Cartesian3.angleBetween(from, lifted);
      // …about the line through `target` along the camera's own right: a tilt — the heading and
      // the level horizon as they were, `target` where it was in the view (about any other line
      // through it, the horizon leant over when `target` was off to a side).
      const axis = camera.right;
      const vertical = scene.globe.ellipsoid.geodeticSurfaceNormal(
        camera.position,
        new Cesium.Cartesian3(),
      );
      const rises = Cesium.Cartesian3.dot(
        vertical,
        Cesium.Cartesian3.cross(axis, from, new Cesium.Cartesian3()),
      );
      if (angle < 1e-9 || Math.abs(rises) < 1e-9) return;
      const turn = Cesium.Matrix3.fromQuaternion(
        Cesium.Quaternion.fromAxisAngle(axis, Math.sign(rises) * angle),
      );
      Cesium.Cartesian3.add(
        target,
        Cesium.Matrix3.multiplyByVector(turn, from, from),
        camera.position,
      );
      Cesium.Matrix3.multiplyByVector(turn, camera.direction, camera.direction);
      Cesium.Matrix3.multiplyByVector(turn, camera.up, camera.up);
    }
  }

  /** The user turns and tilts the view (the compass dragged, or its arrow keys): see orbit. */
  turnBy(dHeading: number, dPitch: number): void {
    if (this.destroyed) return;
    this.takeView();
    this.orbit(dHeading, dPitch);
    this.viewer.scene.requestRender();
  }

  /** North up, keeping the tilt and the ground in the middle of the view (the compass). */
  faceNorth(): void {
    this.turnAbout((o) => ({ heading: 0, pitch: o.pitch }), true);
  }

  /** North up and straight down, keeping the ground in the middle of the view (the R key). */
  resetView(): void {
    this.turnAbout(() => ({ heading: 0, pitch: PITCH_TOP_DOWN }), true);
  }

  /**
   * Straight down (2D) or tilted (3D), keeping the heading and the ground in the middle of the
   * view (the compass). 3D tilts by the camera's height: steeper from far away.
   */
  setPerspective(mode: '2d' | '3d'): void {
    const height = this.viewer.camera.positionCartographic.height;
    this.turnAbout(
      (o) => ({ heading: o.heading, pitch: mode === '2d' ? PITCH_TOP_DOWN : tiltFor(height) }),
      true,
    );
  }

  /**
   * The app's view change (the assistant's set_view, zoom and pan). Asked for while the app
   * flies somewhere (fly_to, then set_view), it is made where that flight arrives — not where
   * another one set off meanwhile does; once the user takes over (a press, a scroll, a pinch),
   * it is dropped. Several asked for during one flight are made as one.
   */
  requestView(view: ViewRequest): void {
    if (this.destroyed) return;
    if (this.flying) {
      const was = this.afterFlight?.flight === this.flying ? this.afterFlight.view : undefined;
      this.afterFlight = { flight: this.flying, view: mergeViews(was, view) };
    } else this.makeView(view);
  }

  /** The app's flight `flight` has arrived: the view asked for during it is made. */
  private arrived(flight: number): void {
    if (flight !== this.flying) return;
    this.flying = 0;
    const next = this.afterFlight;
    this.afterFlight = null;
    if (next?.flight === flight) this.makeView(next.view);
  }

  /** The pitch a view change asks for: straight down (2D), tilted for the distance (3D), or as it is. */
  private pitchAsked(view: ViewChange, pitch: number, distanceM: number): number {
    if (view.perspective === '2d') return PITCH_TOP_DOWN;
    if (view.perspective === '3d' && isTopDown(pitch)) return tiltFor(distanceM);
    return pitch;
  }

  /**
   * Makes a view change: a turn or tilt about the ground in the middle of the view (as the
   * compass does) or, with a zoom or a pan, a flight to the view that change makes of it —
   * closer, farther or moved along the ground, still turned and tilted as it was (or as asked).
   */
  private makeView(view: ViewChange): void {
    if (this.destroyed) return;
    const camera = this.viewer.camera;
    const turn = view.turnDeg ? Cesium.Math.toRadians(view.turnDeg) : 0;
    const headingFor = (o: ViewOrientation) => (view.north ? 0 : o.heading) + turn;
    const moves = (view.zoom !== undefined && view.zoom !== 1) || (view.pans?.length ?? 0) > 0;
    if (!moves) {
      const height = camera.positionCartographic.height;
      this.turnAbout(
        (o) => ({ heading: headingFor(o), pitch: this.pitchAsked(view, o.pitch, height) }),
        false,
      );
      return;
    }
    const v = this.viewAtMiddle(true);
    if (!v) return this.moveFromCamera(view);
    const limits = this.viewer.scene.screenSpaceCameraController;
    // No closer than the mouse may bring it — unless it already is (a slope across a valley:
    // see rangeFor), when a zoom in or a move keeps the distance it has.
    let range = Cesium.Math.clamp(
      v.range * (view.zoom ?? 1),
      Math.min(limits.minimumZoomDistance, v.range),
      limits.maximumZoomDistance,
    );
    const pitch = this.pitchAsked(view, v.pitch, range);
    range = this.rangeFor(range, pitch, v);
    let target = v.target;
    if (view.pans?.length) {
      // On the screen as the user sees it; without a distance, about half the width of the view
      // as it will be.
      const by = panKm(view.pans, v.heading, (0.6 * range) / 1000);
      const at = Cesium.Cartographic.fromCartesian(target);
      const to = movedBy(
        Cesium.Math.toDegrees(at.latitude),
        Cesium.Math.toDegrees(at.longitude),
        by.north,
        by.east,
      );
      target = Cesium.Cartesian3.fromDegrees(to.lon, to.lat, at.height);
    }
    // An app flight, as flyTo's: a view asked for meanwhile is made where it arrives.
    const flight = ++this.flights;
    this.flying = flight;
    this.afterFlight = null;
    this.stopSwing();
    camera.cancelFlight();
    camera.flyToBoundingSphere(new Cesium.BoundingSphere(target, 0), {
      offset: new Cesium.HeadingPitchRange(headingFor(v), pitch, range),
      duration: this.reducedMotion ? 0 : MOVE_S,
      easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
      complete: () => this.arrived(flight),
    });
    if (this.reducedMotion) this.reportCamera();
    this.viewer.scene.requestRender();
  }

  /**
   * A zoom or pan with sky in the middle of the view (tilted up to the horizon): from the place
   * below the camera, as before — a flight there, straight down and north up; the rest of the
   * change (2D or 3D, north, a turn) made where it arrives.
   */
  private moveFromCamera(view: ViewChange): void {
    const camera = this.viewer.camera;
    const c = camera.positionCartographic;
    const altitudeKm = Math.min(40_000, Math.max(1, (c.height / 1000) * (view.zoom ?? 1)));
    let at = { lat: Cesium.Math.toDegrees(c.latitude), lon: Cesium.Math.toDegrees(c.longitude) };
    if (view.pans?.length) {
      const by = panKm(view.pans, camera.heading, altitudeKm * 0.6);
      at = movedBy(at.lat, at.lon, by.north, by.east);
    }
    this.flyTo(at.lat, at.lon, altitudeKm);
    const rest: ViewChange = {};
    if (view.perspective) rest.perspective = view.perspective;
    if (view.north) rest.north = true;
    if (view.turnDeg) rest.turnDeg = view.turnDeg;
    // Made where that flight arrives — or at once, if it already has (reduced motion).
    if (Object.keys(rest).length > 0) this.requestView(rest);
  }

  /**
   * The camera's distance from the ground it looks at, kept far enough that, tilted this much,
   * it is no lower above that ground than the mouse may bring it — or than it is now (`now`, the
   * view as it is), where that is lower: Cesium keeps the camera above the ground below it, not
   * above the ground it looks at, which may be a slope across a valley, level with the camera.
   * Such a view is not pushed back to be brought closer, nor to be turned.
   */
  private rangeFor(range: number, pitch: number, now: { range: number; pitch: number }): number {
    const lowest = Math.min(
      this.viewer.scene.screenSpaceCameraController.minimumZoomDistance,
      now.range * Math.sin(-now.pitch),
    );
    const sin = Math.sin(-pitch);
    return sin > 0 && lowest > 0 ? Math.max(range, lowest / Math.max(0.05, sin)) : range;
  }

  /**
   * Swings the camera to a heading and pitch — `to` gives them from the view's own — about the
   * ground in the middle of the view, at its distance; or, where the middle is sky, turns it
   * where it is. By the user (the compass) or by the app (the assistant), which leaves the view
   * the app's own (see viewOwner).
   */
  private turnAbout(to: (o: ViewOrientation) => ViewOrientation, byUser: boolean): void {
    if (this.destroyed) return;
    const camera = this.viewer.camera;
    // About the ground as shown: a turn about the ellipsoid's point under a mountain swung it
    // off the middle of the view.
    const v = this.viewAtMiddle(true);
    if (byUser) this.takeView();
    else {
      this.flights++;
      this.stopSwing();
      camera.cancelFlight();
    }
    const { heading, pitch } = to(v ?? { heading: camera.heading, pitch: camera.pitch });
    if (!v) {
      const orientation = { heading, pitch, roll: 0 };
      if (this.reducedMotion) {
        camera.setView({ orientation });
        this.reportCamera();
      } else {
        camera.flyTo({
          destination: Cesium.Cartesian3.clone(camera.positionWC),
          orientation,
          duration: SWING_S,
          easingFunction: Cesium.EasingFunction.QUADRATIC_OUT,
        });
      }
    } else {
      const range = this.rangeFor(v.range, pitch, v);
      if (this.reducedMotion) {
        this.placeAbout(v.target, heading, pitch, range);
        this.reportCamera();
      } else this.swingAbout(v, heading, pitch, range);
    }
    this.viewer.scene.requestRender();
  }

  /**
   * The camera this far from `target`, looking at it with this heading and pitch — at once.
   * (Not lookAt, which loses the heading looking straight down: this is a setView, which keeps it.)
   */
  private placeAbout(
    target: Cesium.Cartesian3,
    heading: number,
    pitch: number,
    range: number,
  ): void {
    this.viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(target, 0), {
      offset: new Cesium.HeadingPitchRange(heading, pitch, range),
      duration: 0,
    });
  }

  /**
   * Swings the camera about the ground in the middle of the view, which stays in the middle all
   * the way — Cesium's flights go from place to place in a line, the ground sliding off and back
   * — the short way round, slowing to a stop. Frame by frame, with the scene's own updates.
   */
  private swingAbout(
    v: { target: Cesium.Cartesian3; heading: number; pitch: number; range: number },
    heading: number,
    pitch: number,
    range: number,
  ): void {
    const turn = Cesium.Math.negativePiToPi(heading - v.heading);
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / (SWING_S * 1000));
      const k = t * (2 - t);
      this.placeAbout(
        v.target,
        v.heading + turn * k,
        v.pitch + (pitch - v.pitch) * k,
        v.range + (range - v.range) * k,
      );
      if (t >= 1) this.stopSwing();
    };
    this.swing = this.viewer.scene.preUpdate.addEventListener(step);
    this.viewer.scene.requestRender();
  }

  private stopSwing(): void {
    const stop = this.swing;
    this.swing = null;
    stop?.();
  }

  /** The ground's height (m) at places asked about: marked cities, low flights' targets. */
  private grounds: Array<{ lat: number; lon: number; height: Promise<number> }> = [];

  /**
   * The ground's height at a place, asked of the terrain (0 without terrain, at sea, or when
   * the terrain does not answer). Kept: a place within a kilometre or so is not asked again.
   * The globe's own loaded tiles are no guide — far from the view they are coarse, and give
   * heights kilometres out.
   */
  private groundAt(lat: number, lon: number): Promise<number> {
    if (this.terrainKind === 'ellipsoid') return Promise.resolve(0);
    const known = this.grounds.find(
      (g) => Math.abs(g.lat - lat) < GROUND_SAME_DEG && Math.abs(g.lon - lon) < GROUND_SAME_DEG,
    );
    if (known) return known.height;
    const entry = {
      lat,
      lon,
      height: Cesium.sampleTerrain(this.viewer.terrainProvider, GROUND_LEVEL, [
        Cesium.Cartographic.fromDegrees(lon, lat),
      ]).then(
        ([p]) => Math.max(0, p?.height ?? 0),
        () => {
          // Asked again next time.
          this.grounds = this.grounds.filter((g) => g !== entry);
          return 0;
        },
      ),
    };
    this.grounds = [...this.grounds.slice(-(GROUND_KEPT - 1)), entry];
    return entry.height;
  }

  /**
   * Fly to `altitudeKm` above a place. A low view (a town's limits, a few km across) is
   * measured from the ground there when 3D terrain is on: from sea level, a town 3 km up would
   * be seen from barely above it, its limits running off the screen. The ground's height is
   * asked of the terrain — ahead of time for a marked city — waiting a moment at most.
   */
  flyTo(lat: number, lon: number, altitudeKm: number): void {
    const flight = ++this.flights;
    this.flying = flight;
    this.waiting = flight;
    // A view asked for during an earlier flight was for that one.
    this.afterFlight = null;
    this.stopSwing();
    const go = (groundM: number) => {
      if (flight !== this.flights || this.destroyed) return;
      this.waiting = 0;
      const destination = Cesium.Cartesian3.fromDegrees(
        lon,
        lat,
        Math.max(1, altitudeKm) * 1000 + groundM,
      );
      const camera = this.viewer.camera;
      camera.cancelFlight();
      if (this.reducedMotion) {
        camera.setView({ destination });
        this.reportCamera();
        this.arrived(flight);
      } else {
        camera.flyTo({
          destination,
          duration: 2.2,
          easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
          complete: () => this.arrived(flight),
        });
      }
    };
    if (this.terrainKind === 'ellipsoid' || altitudeKm >= GROUND_RELATIVE_BELOW_KM) return go(0);
    // A marked city asked about already, near the target (a city's view is centred on its
    // limits, not on its point), or the target itself.
    const near = this.grounds.find(
      (g) => Math.abs(g.lat - lat) < GROUND_NEAR_DEG && Math.abs(g.lon - lon) < GROUND_NEAR_DEG,
    );
    const ground = near ? near.height : this.groundAt(lat, lon);
    const late = new Promise<number>((resolve) => setTimeout(() => resolve(0), GROUND_WAIT_MS));
    void Promise.race([ground, late]).then(go);
  }

  intro(): void {
    this.flyTo(22, 60, 19_000);
  }

  private cameraBounds(): string | null {
    const rect = this.viewer.camera.computeViewRectangle(this.viewer.scene.globe.ellipsoid);
    if (!rect) return null;
    const d = Cesium.Math.toDegrees;
    return [d(rect.west), d(rect.south), d(rect.east), d(rect.north)]
      .map((v) => v.toFixed(2))
      .join(',');
  }

  private reportCamera(): void {
    const camera = this.viewer.camera;
    const carto = camera.positionCartographic;
    const altitudeKm = carto.height / 1000;
    const wasDraped = this.clampToGround;
    this.altitudeKm = altitudeKm;
    if (this.clampToGround !== wasDraped) {
      this.drawBorders();
      this.drawFrontlines();
      this.syncDraping();
    }
    const bbox = altitudeKm < 4000 ? this.cameraBounds() : null;
    this.cb.onCamera({
      lat: Cesium.Math.toDegrees(carto.latitude),
      lon: Cesium.Math.toDegrees(carto.longitude),
      altitudeKm,
      bbox,
    });
    this.events.relabel();
  }

  /**
   * Place names on screen and what they must leave free (event markers and titles — battles
   * are events too — country names, fronts' names, the marked place), with every overlap
   * between them: none expected, in a settled view or a moving one. And the country names
   * written, with any two of them that overlap; and how many fronts' names are written on
   * this side of the globe.
   */
  labelCheck(): {
    names: number;
    obstacles: number;
    overlaps: { name: string; with: 'name' | 'event' | 'country name' | 'front name' }[];
    countries: number;
    /** The country names written, by name. */
    countryNames: string[];
    countryOverlaps: { name: string; with: string }[];
    fronts: number;
  } {
    const names = this.places.boxes();
    const events = this.events.obstacles();
    const others = [...this.borders.labelRects(), ...this.placeMark.rects()];
    const fronts = this.frontlines.labelRects();
    const hit = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    const overlaps: { name: string; with: 'name' | 'event' | 'country name' | 'front name' }[] = [];
    names.forEach((n, i) => {
      if (events.some((o) => hit(n, o))) overlaps.push({ name: n.name, with: 'event' });
      if (others.some((o) => hit(n, o))) overlaps.push({ name: n.name, with: 'country name' });
      if (fronts.some((o) => hit(n, o))) overlaps.push({ name: n.name, with: 'front name' });
      if (names.some((m, j) => j > i && hit(n, m))) overlaps.push({ name: n.name, with: 'name' });
    });
    const countries = this.borders.drawnNames();
    const countryOverlaps: { name: string; with: string }[] = [];
    countries.forEach((a, i) => {
      for (const b of countries.slice(i + 1))
        if (hit(a, b)) countryOverlaps.push({ name: a.text, with: b.text });
    });
    return {
      names: names.length,
      obstacles: events.length + others.length + fronts.length,
      overlaps,
      countries: countries.length,
      countryNames: countries.map((c) => c.text),
      countryOverlaps,
      fronts: fronts.length,
    };
  }

  /** The event titles on screen and where they are (CSS px), for diagnostics and tests. */
  eventTitles(): ReturnType<EventLayer['titles']> {
    return this.events.titles();
  }

  diagnostics(): GlobeDiagnostics {
    const s = this.perf.stats();
    const q = this.perf.quality;
    const canvas = this.viewer.scene.canvas;
    return {
      ...s,
      tier: q.tier,
      preference: this.perf.mode,
      targetFps: q.targetFps,
      resolutionScale: q.resolutionScale,
      effectivePixelRatio: Math.round((canvas.width / Math.max(1, canvas.clientWidth)) * 100) / 100,
      cameraAltitudeKm: Math.round(this.viewer.camera.positionCartographic.height / 1000),
      visibleEvents: this.events.stats.visibleEvents,
      visibleLabels:
        this.events.stats.visibleLabels + this.borders.stats.labels + this.places.stats.labels,
      clusters: this.events.stats.clusters,
      visiblePolygons: this.borders.stats.polygons,
      frontlines: this.frontlines.stats.lines,
      territories: this.territory.stats.countries,
      warZones: this.territory.stats.zones,
      territoryTiles: territoryPainting.tiles,
      territoryTilesKept: territoryPainting.kept,
      territoryPaintMs: Math.round(territoryPainting.ms),
      networkRequests: this.networkRequests,
      imagery: this.imagery,
      terrain: this.terrainKind,
      lighting: this.lightingStatus(),
      canvas: `${canvas.width}×${canvas.height}`,
      gpu: this.gpu,
      decisions: this.perf.decisions.slice(-6).map((d) => ({
        reason: d.reason,
        tier: d.to.tier,
        scale: d.to.resolutionScale,
        targetFps: d.to.targetFps,
      })),
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.stopSwing();
    for (const r of this.removeListeners) r();
    this.perfObserver?.disconnect();
    this.events.destroy();
    this.borders.destroy();
    this.text.destroy();
    this.viewer.destroy();
  }
}
