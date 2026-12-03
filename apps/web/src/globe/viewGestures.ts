/**
 * What a laptop touchpad (or a mouse wheel) asks the globe to do, from the browser's wheel
 * events — pure, so it can be tested without a globe.
 *
 * Browsers report a touchpad's two-finger swipe and a mouse wheel's turn as the same 'wheel'
 * event. Cesium zooms on every one of them (as Google Maps and Google Earth on the web do) and
 * ignores a pinch. Here, as in Apple Maps on a Mac and in Figma:
 *  - two-finger swipe → move (the ground follows the fingers, like a drag);
 *  - pinch → zoom about the pointer (Chrome, Edge, Firefox and Safari send a pinch as a wheel
 *    with ctrlKey set; Safari also sends its own gesture events, handled by the controller);
 *  - Shift + two-finger swipe → tilt (up/down) and turn (left/right) about the middle;
 *  - a mouse wheel → zoom, as before (left to Cesium); Shift + wheel → tilt (as in Google
 *    Earth Pro).
 * No browser says which device a wheel event came from (w3c/pointerevents#596 is still open):
 * wheelDevice reads it from how each engine converts the device's input, and WheelSorter keeps
 * one answer for a whole gesture. Where an event cannot tell, a few quick, small steps make a
 * swipe; otherwise the last answer stands, at first a wheel (Cesium's zoom, as before). The
 * "Scrolling" setting overrides the guess: Move, or Zoom (as on Google Maps).
 */

export type WheelIntent = 'pinch' | 'pan' | 'orbit' | 'tilt' | 'wheel';
export type WheelDevice = 'touchpad' | 'mouse';
/** The user's choice of what scrolling does: guessed per device, always move, always zoom. */
export type ScrollMode = 'auto' | 'move' | 'zoom';

/** The fields of a WheelEvent this reads (wheelDelta* are non-standard: Chrome, Edge, Safari). */
export interface WheelLike {
  deltaMode: number;
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey?: boolean;
  wheelDeltaX?: number;
  wheelDeltaY?: number;
  /** Chrome and Edge 151+: inertia after the fingers lift — only a touchpad has it. */
  momentum?: boolean;
}

/** What the browser and system are, for reading their wheel events. */
export interface WheelPlatform {
  mac: boolean;
  firefox: boolean;
  /** Chrome on a Mac at a page zoom other than 100 %: its deltas are scaled, not whole. */
  zoomedPage: boolean;
}

/** deltaMode values (WheelEvent.DOM_DELTA_*). */
const PIXEL = 0;
/** A line's height in CSS px, for wheels that count in lines (Firefox's mouse wheel). */
const LINE_PX = 16;
/** A pause this long (ms) ends a gesture: the next event starts a new one (MapLibre: 400). */
export const STREAM_GAP_MS = 300;
/** An undecided gesture is decided this soon (ms): by its cadence, or as the last one was. */
export const DECIDE_MS = 40;
/** Steps this close together (ms) and this small (px) are a touchpad's: a wheel's are not. */
const FAST_GAP_MS = 25;
const SMALL_PX = 40;
/** Smaller steps than this (px) only a touchpad makes. */
const TINY_PX = 4;
/** The slowest notch of a mouse wheel on a Mac in Chrome and Safari: 0.1 line of 40 px. */
const MAC_NOTCH = 4.000244140625;

/**
 * Which device a lone wheel event came from, or null where the event cannot tell. The signs
 * (as each engine converts the device's input; see the research notes in the tests):
 *  - lines or pages (deltaMode ≠ 0): a wheel (Firefox; Chrome's "one screen at a time");
 *  - Chrome/Edge 151's momentum flag: a touchpad's glide;
 *  - wheelDelta in whole notches of 120: a wheel (Chrome, Edge on Windows and Mac; Firefox
 *    on Windows), except a Mac trackpad's, which is always 3 × the delta;
 *  - multiples of 4.000244140625 px: a Mac wheel's notches (Chrome, Safari);
 *  - on a Mac (Chrome, Safari), wheelDelta = 3 × delta: a trackpad (or a Magic Mouse), and
 *    fractions: a wheel's accelerated notches;
 *  - both axes at once, or steps under 4 px: two fingers.
 * Firefox shows a page a wheel's lines as lines if it reads deltaMode first, and as pixels if
 * it reads a delta first (as Cesium does) — for the whole event, so a deltaMode read here made
 * Cesium's zoom twice as far (it counts 40 px a line). There deltaMode is read only where
 * wheelDelta cannot tell: it is 120 a notch for a wheel (a fraction of that for a fine one:
 * Windows, Linux), and three times the pixels otherwise — a touchpad's, or on a Mac a wheel's
 * lines too (dom/events/WheelEvent.cpp).
 */
export function wheelDevice(e: WheelLike, p: WheelPlatform): WheelDevice | null {
  if (p.firefox) {
    const wx = e.wheelDeltaX ?? 0;
    const wy = e.wheelDeltaY ?? 0;
    if ((wx === 0) !== (wy === 0) && (!p.mac || (wx + wy) % 120 === 0)) {
      // A wheel's (whole or part) notches, or a touchpad's pixels (its wheelDelta is 3 × them).
      const d = Math.abs(wx !== 0 ? e.deltaX : e.deltaY);
      return Math.abs(wx + wy) === Math.round(3 * d) ? 'touchpad' : 'mouse';
    }
  }
  const mode = e.deltaMode;
  if (e.momentum === true) return 'touchpad';
  if (mode !== PIXEL) return 'mouse';
  const dx = e.deltaX;
  const dy = e.deltaY;
  if (dx === 0 && dy === 0) return null;
  const sideways = Math.abs(dx) > Math.abs(dy);
  const d = Math.abs(sideways ? dx : dy);
  const w = Math.abs((sideways ? e.wheelDeltaX : e.wheelDeltaY) ?? 0);
  const oneAxis = dx === 0 || dy === 0;
  const notches = oneAxis && w !== 0 && w % 120 === 0;
  if (p.firefox) return notches && w !== Math.round(3 * d) ? 'mouse' : 'touchpad';
  if (notches && w !== 3 * d) return 'mouse';
  if (oneAxis && d % MAC_NOTCH === 0) return 'mouse';
  if (p.mac && !p.zoomedPage && w === 3 * d) return 'touchpad';
  if (p.mac && !p.zoomedPage && !Number.isInteger(d)) return 'mouse';
  if (!oneAxis) return 'touchpad';
  if (d < TINY_PX) return 'touchpad';
  return null;
}

/** Sorts a stream of wheel events into intents, keeping one device for a whole gesture. */
export class WheelSorter {
  private stream: { t0: number; n: number; fast: number; device: WheelDevice | null } | null = null;
  private lastAt = -Infinity;
  /** The last gesture's device: an undecided one is taken to be the same. */
  private prior: WheelDevice | null = null;

  constructor(
    public mode: ScrollMode = 'auto',
    private platform: () => WheelPlatform = () => ({
      mac: false,
      firefox: false,
      zoomedPage: false,
    }),
  ) {}

  /** `ctrlHeld`: the Ctrl key is down (a touchpad's pinch sets ctrlKey without it). */
  sort(e: WheelLike, nowMs: number, ctrlHeld = false): WheelIntent {
    // A pinch (and Ctrl or ⌘ + wheel, which browsers also use for page zoom) zooms.
    if (e.ctrlKey || e.metaKey) {
      if (e.ctrlKey && !ctrlHeld) this.prior = 'touchpad';
      this.lastAt = nowMs;
      this.stream = null; // a swipe after the pinch is judged afresh
      return 'pinch';
    }
    const device = this.deviceOf(e, nowMs);
    // Shift + swipe tilts and turns; Shift + a mouse wheel tilts (Cesium ignores it).
    if (e.shiftKey) return device === 'touchpad' ? 'orbit' : 'tilt';
    if (this.mode === 'zoom') return 'wheel';
    if (this.mode === 'move') return 'pan';
    return device === 'touchpad' ? 'pan' : 'wheel';
  }

  private deviceOf(e: WheelLike, nowMs: number): WheelDevice {
    const gap = nowMs - this.lastAt;
    this.lastAt = nowMs;
    if (!this.stream || gap > STREAM_GAP_MS)
      this.stream = { t0: nowMs, n: 0, fast: 0, device: null };
    const s = this.stream;
    s.n++;
    if (s.device) return s.device;
    let device = wheelDevice(e, this.platform());
    if (!device) {
      const d = Math.max(Math.abs(e.deltaX), Math.abs(e.deltaY));
      if (s.n > 1 && gap <= FAST_GAP_MS && d <= SMALL_PX) s.fast++;
      if (s.fast >= 2) device = 'touchpad';
      else if (nowMs - s.t0 >= DECIDE_MS) device = this.prior ?? 'mouse';
      // Not yet known: this step goes as the last gesture went (at first, a wheel's zoom, of
      // a few pixels at most).
      else return this.prior ?? 'mouse';
    }
    s.device = device;
    this.prior = device;
    return device;
  }
}

/** The event's movement in CSS px. */
export function deltaPx(e: WheelLike): { dx: number; dy: number } {
  const k = e.deltaMode === PIXEL ? 1 : e.deltaMode === 1 ? LINE_PX : 800;
  let dx = e.deltaX * k;
  let dy = e.deltaY * k;
  // Shift turns a plain wheel sideways in some browsers (deltaX instead of deltaY).
  if (e.shiftKey && dy === 0 && dx !== 0 && e.deltaMode !== PIXEL) [dx, dy] = [0, dx];
  return { dx, dy };
}

/**
 * How much a pinch event changes the camera's distance: a factor (below 1 = closer). Chrome,
 * Edge and Safari send a pinch as deltaY = −100 · ln(the fingers' scale step) — small steps,
 * about ±1 to ±10 per event — so exp(deltaY / 100) keeps the ground under the fingers. Ctrl +
 * a mouse wheel's notch (and older Windows touchpad drivers' pinch) sends ±100 or more: kept
 * to a comfortable step (×1.28).
 */
export const PINCH_STEP_MAX = 25;
export function pinchFactor(deltaY: number): number {
  const step = Math.max(-PINCH_STEP_MAX, Math.min(PINCH_STEP_MAX, deltaY));
  return Math.exp(step * 0.01);
}

/** Radians of turn or tilt per CSS px of Shift + swipe. */
export const ORBIT_RAD_PER_PX = 0.005;

/**
 * The tilt (radians, positive towards the horizon) of one step of a mouse wheel held with
 * Shift. The system turns such a wheel sideways (macOS, Chrome on Windows), so either axis
 * counts; a notch is 4 to 100 px depending on the system, so a step tilts 1° to 4°.
 */
export function wheelTilt(dx: number, dy: number): number {
  const d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
  if (d === 0) return 0;
  return Math.sign(d) * Math.min(0.07, Math.max(0.0175, Math.abs(d) * 0.001));
}

/** The steepest and the most tilted the camera may look (pitch, radians: −π/2 is straight down). */
export const PITCH_TOP_DOWN = -Math.PI / 2;
export const PITCH_MOST_TILTED = -0.2;

/**
 * A pitch moved by `delta`, kept between straight down and the most tilted. A view already
 * past a limit (Cesium's own tilt goes nearer the horizon) is not snapped back: it may only
 * come back towards the range.
 */
export function clampPitch(pitch: number, delta: number): number {
  const lo = Math.min(PITCH_TOP_DOWN, pitch);
  const hi = Math.max(PITCH_MOST_TILTED, pitch);
  return Math.max(lo, Math.min(hi, pitch + delta));
}

/** The tilt of the 3D view: steeper from far away, where a low view would show only the sky. */
export function tiltFor(altitudeM: number): number {
  if (altitudeM > 8_000_000) return -1.25; // ~72°: the globe stays whole on screen
  if (altitudeM > 2_000_000) return -1.0; // ~57°
  return -0.75; // ~43°, as Google Earth's 3D
}

/** Whether a view counts as flat (2D) and north up: within a few degrees of each. */
export function isTopDown(pitch: number): boolean {
  return pitch < PITCH_TOP_DOWN + (3 * Math.PI) / 180;
}
export function isNorthUp(heading: number): boolean {
  const h = ((heading % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return h < (2 * Math.PI) / 180 || h > 2 * Math.PI - (2 * Math.PI) / 180;
}

/**
 * A move along the ground: a compass direction (its parts north and east; south and west are
 * negative) or one on the screen (up — the way the view faces — and right), and how far (km;
 * without it, about half the width of the view).
 */
export type PanMove = ({ north: number; east: number } | { up: number; right: number }) & {
  km?: number;
};

/**
 * A change of the view asked for by the app (the assistant's set_view, zoom and pan), made about
 * the ground in the middle of the view: 2D or 3D, north up, a turn (degrees, positive to the
 * right); closer or farther (`zoom`: the distance times this); moved along the ground (`pans`,
 * one after the other).
 */
export interface ViewChange {
  perspective?: '2d' | '3d';
  north?: boolean;
  turnDeg?: number;
  zoom?: number;
  pans?: PanMove[];
}

/** Two view changes asked for one after the other, made as one. */
export function mergeViews(a: ViewChange | undefined, b: ViewChange): ViewChange {
  const out: ViewChange = {};
  const perspective = b.perspective ?? a?.perspective;
  if (perspective) out.perspective = perspective;
  if (a?.north || b.north) out.north = true;
  // North up sets the heading: a turn asked for before it is gone.
  const turn = b.north ? (b.turnDeg ?? 0) : (a?.turnDeg ?? 0) + (b.turnDeg ?? 0);
  if (turn) out.turnDeg = turn;
  const zoom = (a?.zoom ?? 1) * (b.zoom ?? 1);
  if (zoom !== 1) out.zoom = zoom;
  // Moves, one after the other: each measured when made (the view's width, the way it faces).
  const pans = [...(a?.pans ?? []), ...(b.pans ?? [])];
  if (pans.length > 0) out.pans = pans;
  return out;
}

/**
 * Where moves along the ground take the view, in km north and east: the view facing `heading`
 * (radians, clockwise from north) for those on the screen, `stepKm` for those without a distance.
 */
export function panKm(
  pans: readonly PanMove[],
  heading: number,
  stepKm: number,
): { north: number; east: number } {
  let north = 0;
  let east = 0;
  for (const m of pans) {
    const km = m.km ?? stepKm;
    if ('up' in m) {
      // Up the screen is the way the view faces; right, a quarter turn clockwise from it.
      north += (m.up * Math.cos(heading) - m.right * Math.sin(heading)) * km;
      east += (m.up * Math.sin(heading) + m.right * Math.cos(heading)) * km;
    } else {
      north += m.north * km;
      east += m.east * km;
    }
  }
  return { north, east };
}

/** A place moved along the ground by km north and east (negative: south, west). */
export function movedBy(
  lat: number,
  lon: number,
  northKm: number,
  eastKm: number,
): { lat: number; lon: number } {
  const KM_PER_DEG = 111.2;
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  let to = lon + eastKm / (KM_PER_DEG * cos);
  // Across the date line (as many times round as it takes, near the poles).
  if (to >= 180 || to < -180) to = ((((to + 180) % 360) + 360) % 360) - 180;
  // Kept off the poles — but a place already nearer one (a view of the Arctic) is not snapped
  // back: it may only move away from the pole, or along it.
  const hi = Math.max(85, lat);
  const lo = Math.min(-85, lat);
  return { lat: Math.min(hi, Math.max(lo, lat + northKm / KM_PER_DEG)), lon: to };
}

/**
 * What a click on the compass does: faces north if the view is turned; facing north, switches
 * between looking straight down (2D) and a tilted view (3D) — so a turned, tilted view is two
 * clicks from a flat north-up map, as on Google Earth.
 */
export type CompassAction = 'north' | '2d' | '3d';
export function compassAction(o: { heading: number; pitch: number }): CompassAction {
  if (!isNorthUp(o.heading)) return 'north';
  return isTopDown(o.pitch) ? '3d' : '2d';
}

/**
 * How round the compass dial is drawn: a dial lying on the ground, seen at the view's tilt —
 * round looking straight down (1), flatter as the view tilts, to 0.65 at the most tilted (any
 * flatter and the N ran into the "3D" in the middle). Eased so that the first degrees count
 * most: a 3D view from orbit, tilted ~18°, still shows.
 */
export function dialRoundness(pitch: number): number {
  const tilt = (pitch - PITCH_TOP_DOWN) / (PITCH_MOST_TILTED - PITCH_TOP_DOWN);
  return 1 - 0.35 * Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, tilt)));
}

/** Where north is on the dial (radius 1, y down): turned against the heading, flattened by the tilt. */
export function northOnDial(heading: number, roundness: number): { x: number; y: number } {
  return { x: -Math.sin(heading), y: -Math.cos(heading) * roundness };
}

const POINTS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

/** The compass point a heading is nearest to ("north-east"). */
export function compassPoint(heading: number): (typeof POINTS)[number] {
  const turns = heading / (2 * Math.PI);
  const i = Math.round((turns - Math.floor(turns)) * 8) % 8;
  return POINTS[i]!;
}
