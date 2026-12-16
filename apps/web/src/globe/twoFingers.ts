/**
 * What two fingers on a touch screen mean, besides a zoom.
 *
 * Cesium zooms on a pinch, and that is kept. But its pinch also turned the view with every twist
 * of the fingers and tilted it with every drift of their middle — and a pinch always twists a
 * little (a thumb and a finger opening turn about each other) — so every zoom swung the map
 * round. Here, as in map apps:
 * - a twist turns the view only once the fingers have clearly turned, by far more once they are
 *   zooming (a pinch's own twist is no turn); from then on the view turns with them;
 * - both fingers setting off up or down together, side by side, tilt the view; only that does,
 *   and a tilt never turns.
 * Browsers report each finger's move on its own, one after the other, so between the two a pair
 * looks twisted (by atan(55/200) ≈ 15° for a quick swipe up): the fingers' moves are noted as
 * they come, and read together once a frame (`step`).
 * Positions are CSS px on the globe; turns are radians, clockwise on the screen.
 */

type Point = { x: number; y: number };

/** A turn starts once the fingers have moved this far along the circle they make (MapLibre's rule)… */
export const TURN_START_PX = 25;
/** …and turned at least this much (15°, as Mapbox)… */
export const TURN_START_MIN = (15 * Math.PI) / 180;
/** …and this much more once they are zooming (25°, as Mapbox while scaling). */
export const TURN_EXTRA_ZOOMING = (25 * Math.PI) / 180;
/** The fingers' spread grew or shrank by this factor: a zoom is under way. */
export const ZOOMING_SPREAD = 1.1;
/** How far each finger moves before the gesture's direction is read (CSS px). */
export const SET_OFF_PX = 4;
/** One finger moved and the other not: after this long it is no tilt (ms). */
export const SET_OFF_WAIT_MS = 100;
/** The tilt per px the fingers move up or down (radians; up tilts towards the horizon). */
export const TILT_RAD_PER_PX = 0.005;

/** What a move of two fingers does to the view. */
export interface FingersMove {
  /** The fingers' turn since the last step (radians, clockwise on the screen); 0 unless turning. */
  turn: number;
  /** The tilt since the last step (radians, towards the horizon); 0 unless tilting. */
  tilt: number;
  /** Midway between the fingers (CSS px). */
  at: Point;
}

interface Gesture {
  /** The two fingers, in the order they came down. */
  ids: [number, number];
  start: [Point, Point];
  last: [Point, Point];
  startAngle: number;
  lastAngle: number;
  startSpread: number;
  /** The fingers' smallest spread so far: the turn's threshold is measured on it. */
  minSpread: number;
  zooming: boolean;
  turning: boolean;
  /** Whether this is a tilt: unknown until the fingers set off. */
  tilt: boolean | undefined;
  /** When one finger had set off and the other not yet. */
  oneSetOffAt: number | undefined;
}

/** The angle of the line from p to q (radians, clockwise on the screen). */
function angleOf(p: Point, q: Point): number {
  return Math.atan2(q.y - p.y, q.x - p.x);
}

/** An angle brought within ±π. */
function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

/** Mostly up or down. */
function vertical(x: number, y: number): boolean {
  return Math.abs(y) > Math.abs(x);
}

export class TwoFingers {
  private fingers = new Map<number, Point>();
  private g: Gesture | null = null;
  /** A finger moved since the last step. */
  private moved = false;

  /**
   * A finger came down at (x, y). `primary`: the browser's isPrimary, true when no other finger
   * was down — any still listed was lifted without this page hearing of it.
   */
  fingerDown(id: number, x: number, y: number, primary: boolean): void {
    if (primary) this.fingers.clear();
    this.fingers.set(id, { x, y });
    this.begin();
  }

  fingerUp(id: number): void {
    if (this.fingers.delete(id)) this.begin();
  }

  /** A finger moved to (x, y): noted, for the next step. */
  fingerMove(id: number, x: number, y: number): void {
    if (!this.fingers.has(id)) return;
    this.fingers.set(id, { x, y });
    this.moved = true;
  }

  /**
   * Once a frame, at `now` (ms): what the two fingers did to the view since the last step — or
   * null when there are not exactly two, or they did not move.
   */
  step(now: number): FingersMove | null {
    const g = this.g;
    if (!g || !this.moved) return null;
    this.moved = false;
    const p = this.fingers.get(g.ids[0])!;
    const q = this.fingers.get(g.ids[1])!;
    const angle = angleOf(p, q);
    const spread = Math.hypot(q.x - p.x, q.y - p.y);
    g.minSpread = Math.min(g.minSpread, spread);
    if (
      !g.turning &&
      Math.abs(Math.log(Math.max(1, spread) / g.startSpread)) >= Math.log(ZOOMING_SPREAD)
    )
      g.zooming = true;

    if (g.tilt === undefined && !g.turning) g.tilt = this.setsOffVertically(g, p, q, now);
    // Up or down together: the tilt follows the fingers' middle (from the last step, so the few
    // px it took to tell are not made up in one jump).
    const tilt = g.tilt ? (-(p.y - g.last[0].y + (q.y - g.last[1].y)) / 2) * TILT_RAD_PER_PX : 0;

    if (!g.turning && g.tilt !== true) {
      const threshold =
        Math.max(TURN_START_MIN, (2 * TURN_START_PX) / Math.max(1, g.minSpread)) +
        (g.zooming ? TURN_EXTRA_ZOOMING : 0);
      const twist = wrap(angle - g.startAngle);
      if (Math.abs(twist) >= threshold) {
        g.turning = true;
        g.tilt = false;
        // From the threshold on: what the fingers turned up to it is not made up in one jump —
        // however late this frame came, however far they turned since the last one.
        g.lastAngle = g.startAngle + Math.sign(twist) * threshold;
      }
    }
    // Turning: the view turns with the fingers from here on.
    const turn = g.turning ? wrap(angle - g.lastAngle) : 0;

    g.last = [{ ...p }, { ...q }];
    g.lastAngle = angle;
    return { turn, tilt, at: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
  }

  /** Exactly two fingers down: a gesture from where they are now; otherwise none. */
  private begin(): void {
    this.moved = false;
    const [first, second, third] = [...this.fingers];
    if (!first || !second || third) {
      this.g = null;
      return;
    }
    const [a, p] = first;
    const [b, q] = second;
    const angle = angleOf(p, q);
    const spread = Math.max(1, Math.hypot(q.x - p.x, q.y - p.y));
    this.g = {
      ids: [a, b],
      start: [{ ...p }, { ...q }],
      last: [{ ...p }, { ...q }],
      startAngle: angle,
      lastAngle: angle,
      startSpread: spread,
      minSpread: spread,
      zooming: false,
      turning: false,
      // One finger above the other: their going up together is no tilt.
      tilt: vertical(q.x - p.x, q.y - p.y) ? false : undefined,
      oneSetOffAt: undefined,
    };
  }

  /**
   * Whether the fingers set off up or down together (a tilt): undefined while they have not
   * set off yet, or only one has (the other may follow at once).
   */
  private setsOffVertically(g: Gesture, p: Point, q: Point, now: number): boolean | undefined {
    const ax = p.x - g.start[0].x;
    const ay = p.y - g.start[0].y;
    const bx = q.x - g.start[1].x;
    const by = q.y - g.start[1].y;
    const movedA = Math.hypot(ax, ay) >= SET_OFF_PX;
    const movedB = Math.hypot(bx, by) >= SET_OFF_PX;
    if (!movedA && !movedB) return undefined;
    if (!movedA || !movedB) {
      g.oneSetOffAt ??= now;
      return now - g.oneSetOffAt < SET_OFF_WAIT_MS ? undefined : false;
    }
    return vertical(ax, ay) && vertical(bx, by) && ay > 0 === by > 0;
  }
}
