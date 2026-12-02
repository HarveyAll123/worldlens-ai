/**
 * Telling a tap from everything else a finger does on the globe.
 *
 * On a touch screen Cesium reports a "click" whenever the last finger lifts within 5 px of
 * where it came down — also after a press held for a second, after a drag that came back near
 * its start, and for the touch that stops a spinning globe — and each of those opened a
 * country's card when the user only meant to move, stop or zoom the globe. Here a touch counts
 * as a tap only when it is one: short, still, one finger, on a globe at rest. Two taps in quick
 * succession at one spot are a double tap, which zooms in (as on maps) rather than opening the
 * country twice. A mouse click is a click, as before.
 */

/** A tap is shorter than this (500 ms is a long press)… */
export const TAP_MAX_MS = 450;
/** …its finger never strays further than this from where it landed (CSS px)… */
export const TAP_MAX_MOVE_PX = 10;
/** …and the globe had not moved for this long when it landed (that touch stopped it). */
export const SETTLED_MS = 150;
/** A second touch this soon after a tap (from its lift), and this near it, makes a double tap. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 32;

/** What a click Cesium reports was. */
export type ClickKind = 'click' | 'tap' | 'double-tap' | 'none';

interface Gesture {
  kind: string;
  at: number;
  /** Furthest any finger strayed from where it came down, CSS px. */
  moved: number;
  /** Most fingers down at once. */
  fingers: number;
  /** The globe was moving when it began. */
  moving: boolean;
  /** It may be the second touch of a double tap. */
  second: boolean;
}

export class TouchGesture {
  private gesture: Gesture | null = null;
  private down = new Map<number, { x: number; y: number }>();
  private lastTap: { at: number; x: number; y: number } | null = null;

  /**
   * A finger, pen or mouse button came down at (x, y) — CSS px from the globe's corner, as
   * Cesium's clicks are. `moving`: the globe was moving just then. `primary`: the browser's
   * isPrimary, true when no other pointer of its kind is down. True when this touch may be the
   * second of a double tap: the first tap's action is to wait for it.
   */
  pointerDown(
    id: number,
    kind: string,
    x: number,
    y: number,
    now: number,
    moving: boolean,
    primary: boolean,
  ): boolean {
    // The only one of its kind down: a pointer still listed was lifted without this page
    // hearing of it, and would otherwise hold every later touch in its gesture (never a tap).
    if (primary) this.down.clear();
    if (this.down.size === 0) {
      const last = this.lastTap;
      const second =
        kind !== 'mouse' &&
        !!last &&
        now - last.at <= DOUBLE_TAP_MS &&
        Math.hypot(x - last.x, y - last.y) <= DOUBLE_TAP_PX;
      this.gesture = { kind, at: now, moved: 0, fingers: 0, moving, second };
    }
    this.down.set(id, { x, y });
    const g = this.gesture!;
    g.fingers = Math.max(g.fingers, this.down.size);
    return g.second && g.fingers === 1;
  }

  pointerMove(id: number, x: number, y: number): void {
    const start = this.down.get(id);
    const g = this.gesture;
    if (!start || !g) return;
    g.moved = Math.max(g.moved, Math.hypot(x - start.x, y - start.y));
  }

  pointerUp(id: number): void {
    this.down.delete(id);
  }

  /** Whether a finger (or a pen) is on the globe now. */
  touching(): boolean {
    return this.down.size > 0 && this.gesture?.kind !== 'mouse';
  }

  /**
   * What the click Cesium reports now, at (x, y), was: a mouse's click; a tap; the second tap
   * of a double tap; or none of these (a drag, a pinch, a press held, the touch that stopped
   * the globe), which opens nothing.
   */
  click(now: number, x: number, y: number): ClickKind {
    const g = this.gesture;
    if (!g || g.kind === 'mouse') return 'click';
    const tap =
      !g.moving && g.fingers === 1 && g.moved <= TAP_MAX_MOVE_PX && now - g.at <= TAP_MAX_MS;
    if (!tap) {
      this.lastTap = null;
      return 'none';
    }
    if (g.second) {
      this.lastTap = null;
      return 'double-tap';
    }
    this.lastTap = { at: now, x, y };
    return 'tap';
  }
}
