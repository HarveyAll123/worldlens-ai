import { describe, expect, it } from 'vitest';
import {
  APPEAR_MS,
  LIMITS_ABOVE_PX,
  NAME_INSIDE_PX,
  PIN,
  PIN_BELOW_PX,
  appeared,
  limitsShare,
  nameRise,
  tracePin,
  widthOnScreen,
} from './cityMark';

describe('a marked city: its limits or a pin', () => {
  it('a pin while the limits are too small to see, the limits once they are wide enough', () => {
    expect(limitsShare(0)).toBe(0);
    expect(limitsShare(PIN_BELOW_PX)).toBe(0);
    expect(limitsShare(LIMITS_ABOVE_PX)).toBe(1);
    expect(limitsShare(5000)).toBe(1);
    expect(limitsShare(Number.POSITIVE_INFINITY)).toBe(1);
    expect(limitsShare(Number.NaN)).toBe(0);
  });

  it('in between, one turns into the other steadily — no jump while zooming', () => {
    const mid = (PIN_BELOW_PX + LIMITS_ABOVE_PX) / 2;
    expect(limitsShare(mid)).toBeCloseTo(0.5, 5);
    let last = 0;
    for (let w = PIN_BELOW_PX; w <= LIMITS_ABOVE_PX; w += 0.5) {
      const share = limitsShare(w);
      expect(share).toBeGreaterThanOrEqual(last);
      // Half a pixel of zoom never changes the mix by more than a few percent.
      expect(share - last).toBeLessThan(0.03);
      last = share;
    }
    // It eases in and out: hardly any change right at either end.
    expect(limitsShare(PIN_BELOW_PX + 1)).toBeLessThan(0.01);
    expect(limitsShare(LIMITS_ABOVE_PX - 1)).toBeGreaterThan(0.99);
  });

  it('the name stands above the pin, and comes down onto the city once its limits can hold it', () => {
    // A pin (no limits, or limits too small to see): above it.
    expect(nameRise(null, 1)).toBe(1);
    expect(nameRise(10, 1)).toBe(1);
    // While pin and limits mix, still above: a name sliding through the pin is a smudge.
    for (let w = PIN_BELOW_PX; w <= LIMITS_ABOVE_PX; w += 2)
      expect(nameRise(w, 1 - limitsShare(w))).toBe(1);
    // Then down, steadily, as the limits grow — and on the city from where they hold it.
    let last = 1;
    for (let w = LIMITS_ABOVE_PX; w <= NAME_INSIDE_PX; w += 1) {
      const rise = nameRise(w, 0);
      expect(rise).toBeLessThanOrEqual(last);
      expect(last - rise).toBeLessThan(0.03);
      last = rise;
    }
    expect(nameRise(NAME_INSIDE_PX, 0)).toBe(0);
    expect(nameRise(4000, 0)).toBe(0);
    // Limits that have just arrived fade in over the pin: the name waits above until it is gone.
    expect(nameRise(4000, 1)).toBe(1);
    expect(nameRise(4000, 0.5)).toBe(1);
    expect(nameRise(4000, 0.1)).toBeCloseTo(0.3, 5);
  });

  it('measures how wide the limits are on screen', () => {
    const fovy = Math.PI / 3;
    // A city 10 km across seen from 20 km, in a view 900 px tall.
    const width = widthOnScreen(5_000, 20_000, fovy, 900);
    expect(width).toBeCloseTo((10_000 / (2 * 20_000 * Math.tan(fovy / 2))) * 900, 6);
    // Twice as far: half as wide. From orbit: a few pixels, so a pin.
    expect(widthOnScreen(5_000, 40_000, fovy, 900)).toBeCloseTo(width / 2, 6);
    expect(limitsShare(widthOnScreen(5_000, 3_000_000, fovy, 900))).toBe(0);
    expect(limitsShare(width)).toBe(1);
    // Inside it: it fills the view. Nothing to measure: nothing.
    expect(widthOnScreen(5_000, 4_000, fovy, 900)).toBe(Number.POSITIVE_INFINITY);
    expect(widthOnScreen(0, 4_000, fovy, 900)).toBe(0);
    expect(widthOnScreen(5_000, 20_000, fovy, 0)).toBe(0);
  });

  it('limits that have just arrived fade in; without a start they are simply there', () => {
    expect(appeared(null, 1000)).toBe(1);
    expect(appeared(1000, 1000)).toBe(0);
    expect(appeared(1000, 1000 + APPEAR_MS)).toBe(1);
    expect(appeared(1000, 1000 + APPEAR_MS * 10)).toBe(1);
    const half = appeared(1000, 1000 + APPEAR_MS / 2);
    expect(half).toBeGreaterThan(0.5);
    expect(half).toBeLessThan(1);
    // A clock that went backwards does not make them more than gone.
    expect(appeared(1000, 500)).toBe(0);
  });

  it('the pin is a round head on a tip, the tip on the city', () => {
    const calls: unknown[][] = [];
    const ctx = {
      beginPath: () => calls.push(['beginPath']),
      moveTo: (...a: number[]) => calls.push(['moveTo', ...a]),
      arc: (...a: unknown[]) => calls.push(['arc', ...a]),
      lineTo: (...a: number[]) => calls.push(['lineTo', ...a]),
      closePath: () => calls.push(['closePath']),
    };
    tracePin(ctx, 100, 200, 2);
    const arc = calls.find((c) => c[0] === 'arc')!;
    // The head: centred above the tip, its sides leaving it symmetrically.
    expect(arc[1]).toBe(100);
    expect(arc[2]).toBe(200 - PIN.rise * 2);
    expect(arc[3]).toBe(PIN.head * 2);
    expect((arc[4] as number) + (arc[5] as number)).toBeCloseTo(Math.PI, 9);
    expect(calls.find((c) => c[0] === 'lineTo')).toEqual(['lineTo', 100, 200]);
    expect(calls[calls.length - 1]).toEqual(['closePath']);
  });
});
