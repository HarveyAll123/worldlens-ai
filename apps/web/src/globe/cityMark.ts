/**
 * A marked city on the globe: its limits (boundary) when the view is close enough to see them,
 * a pin when it is not — and how much of each in between, so that zooming out turns the
 * limits into the pin and zooming in turns the pin back into the limits, without a jump.
 * A city without verified limits is the pin at any zoom. (GeometryLayers.ts draws both.)
 */

/** A city whose limits are no wider than this on screen (CSS px) is the pin alone… */
export const PIN_BELOW_PX = 28;
/** …and from this width, its limits alone. Between the two, one fades into the other. */
export const LIMITS_ABOVE_PX = 68;
/**
 * The name stands above the mark until the limits are wide enough to hold it: from this width
 * it sits on the city itself, having slid down as the limits grew from LIMITS_ABOVE_PX.
 */
export const NAME_INSIDE_PX = 150;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * How much of a city's mark is its limits — the rest is the pin: 0 (pin) to 1 (limits), by
 * the width of the limits on screen. Smooth at both ends: nothing starts or stops abruptly.
 */
export function limitsShare(widthPx: number): number {
  if (!(widthPx > PIN_BELOW_PX)) return 0;
  return smooth((widthPx - PIN_BELOW_PX) / (LIMITS_ABOVE_PX - PIN_BELOW_PX));
}

/**
 * How far above the city its name is centred, as a share of PIN_NAME_RISE: 1 above the pin
 * (and above limits still too small to hold a name), 0 on the city itself, inside its limits.
 * `pin`: how much of the mark is the pin now — while one is still to be seen (limits that have
 * just arrived are fading in over it), the name keeps clear of it.
 */
export function nameRise(widthPx: number | null, pin: number): number {
  if (widthPx === null || !(widthPx > LIMITS_ABOVE_PX)) return 1;
  const inside = smooth((widthPx - LIMITS_ABOVE_PX) / (NAME_INSIDE_PX - LIMITS_ABOVE_PX));
  return Math.max(1 - inside, Math.min(1, pin * 3));
}

/**
 * Width on screen (CSS px) of a sphere `radiusM` metres in radius whose centre is `distanceM`
 * from the camera, in a view `viewHeightPx` tall with a vertical field of view of `fovyRad`.
 */
export function widthOnScreen(
  radiusM: number,
  distanceM: number,
  fovyRad: number,
  viewHeightPx: number,
): number {
  if (!(radiusM > 0) || !(viewHeightPx > 0)) return 0;
  // In it, or all but: it fills the view.
  if (distanceM <= radiusM) return Number.POSITIVE_INFINITY;
  return (radiusM * viewHeightPx) / (distanceM * Math.tan(fovyRad / 2));
}

/** Limits that have just arrived fade in over this long (not at all with reduced motion). */
export const APPEAR_MS = 450;

/** 0 → 1 over APPEAR_MS from `since`, eased; 1 when there is nothing to wait for. */
export function appeared(since: number | null, now: number): number {
  if (since === null) return 1;
  const t = Math.min(1, Math.max(0, (now - since) / APPEAR_MS));
  return 1 - (1 - t) * (1 - t);
}

/** The pin, CSS px: a round head of this radius, its centre this far above the tip. */
export const PIN = { head: 8, rise: 17, dot: 3 } as const;
/** From the tip to the top of the head. */
export const PIN_HEIGHT = PIN.rise + PIN.head;
/** The middle of a pinned city's name, above the tip (clear of the head). */
export const PIN_NAME_RISE = PIN_HEIGHT + 12;

type PinContext = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'arc' | 'lineTo' | 'closePath' | 'moveTo'
>;

/**
 * Traces the pin's outline — a round head tapering straight to a tip — with the tip at (x, y).
 * `unit`: canvas pixels per CSS pixel times the pin's scale.
 */
export function tracePin(ctx: PinContext, x: number, y: number, unit: number): void {
  const r = PIN.head * unit;
  const rise = PIN.rise * unit;
  // Where the straight sides leave the head: the tangents from the tip.
  const spread = Math.asin(Math.min(1, r / rise));
  ctx.beginPath();
  ctx.arc(x, y - rise, r, Math.PI - spread, spread, false);
  ctx.lineTo(x, y);
  ctx.closePath();
}

/** The dot in the pin's head. */
export function tracePinDot(ctx: PinContext, x: number, y: number, unit: number): void {
  ctx.beginPath();
  ctx.arc(x, y - PIN.rise * unit, PIN.dot * unit, 0, Math.PI * 2, false);
  ctx.closePath();
}
