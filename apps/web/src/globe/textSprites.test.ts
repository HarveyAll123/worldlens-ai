import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLACE_STYLE, placeTextStyle } from './placeNames';
import { FONT_HEIGHTS, TextSprites, screenText, textStyle } from './textSprites';

const whole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;

describe('text on the globe, by the screen’s pixel density', () => {
  const city = placeTextStyle('c');
  const capital = placeTextStyle('C');
  const range = placeTextStyle('m');

  it('a 2× screen (a Mac) draws the nominal style: regular weight, soft shadow', () => {
    const s = screenText(city, 2);
    expect(s.weight).toBe(400);
    expect(s.px).toBe(PLACE_STYLE.c.size * 2);
    expect(s.halo).toBe(6);
    expect(s.glow).toBeGreaterThan(0);
    expect(s.font).toContain('400 25.000px "Inter Variable"');
    // The same from there up.
    expect(screenText(city, 3).weight).toBe(400);
    expect(screenText(city, 3).px).toBe(PLACE_STYLE.c.size * 3);
  });

  it('a 1× screen (Windows at 100 %) gets heavier letters and no soft shadow', () => {
    // Regular strokes are about 1.2 px wide there: no pixel was fully white, and the names
    // looked blurred beside the same page on a Mac.
    const s = screenText(city, 1);
    expect(s.weight).toBe(600);
    expect(s.glow).toBe(0);
    expect(s.glowAlpha).toBe(0);
    // The dark edge stays, a pixel and a half outside the letters.
    expect(s.halo).toBe(3);
    // Waters and landforms are quieter than cities there too.
    expect(screenText(range, 1).weight).toBeLessThan(s.weight);
    expect(screenText(range, 1).weight).toBeGreaterThan(400);
  });

  it('puts the letters’ tops on a pixel row below 2×', () => {
    for (const dpr of [1, 1.25, 1.5, 1.75]) {
      // Lowercase letters of a city, capitals of a range in capitals and of a capital city.
      expect(whole(screenText(city, dpr).px * FONT_HEIGHTS.x), `city at ${dpr}`).toBe(true);
      expect(whole(screenText(range, dpr).px * FONT_HEIGHTS.cap), `range at ${dpr}`).toBe(true);
      expect(whole(screenText(capital, dpr).px * FONT_HEIGHTS.cap), `capital at ${dpr}`).toBe(true);
      // A nudge, not another size.
      for (const style of [city, capital, range]) {
        const nominal = style.size * dpr;
        expect(Math.abs(screenText(style, dpr).px - nominal) / nominal).toBeLessThan(0.08);
      }
    }
    // Capitals stay a size above the other cities on a 1× screen.
    expect(screenText(capital, 1).px).toBeGreaterThan(screenText(city, 1).px);
  });

  it('eases from the 1× look to the 2× look in between (125 %, 150 % scaling)', () => {
    const weights = [1, 1.25, 1.5, 1.75, 2].map((dpr) => screenText(city, dpr).weight);
    expect(weights).toEqual([600, 550, 500, 450, 400]);
    expect(screenText(city, 1.5).glow).toBeGreaterThan(0);
    expect(screenText(city, 1.5).glow).toBeLessThan(screenText(city, 2).glow * 0.75);
  });

  it('spaces letters in step with the size, and gives plate text no edge', () => {
    const s = screenText(range, 1);
    expect(s.tracking).toBeCloseTo((range.tracking * s.px) / range.size);
    const title = textStyle({ size: 12, fill: '#f5f5f5' });
    expect(title.font).toBe('400 12px "Inter Variable", "Inter", system-ui, sans-serif');
    expect(screenText(title, 1).halo).toBe(0);
    expect(screenText(title, 1).glow).toBe(0);
    // Without a dark edge to hold against, a little weight is enough.
    expect(screenText(title, 1).weight).toBe(500);
  });
});

describe('text bitmaps', () => {
  afterEach(() => vi.restoreAllMocks());

  it('measure in CSS pixels for the screen’s own style, and start over when it changes', () => {
    // No canvas here (as in a browser without one): widths fall back to an estimate.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const style = placeTextStyle('c');
    const sprites = new TextSprites(1);
    const at1 = sprites.measure('Tamanrasset', style);
    expect(at1).toBeGreaterThan(40);
    expect(sprites.measure('Tamanrasset', style)).toBe(at1);
    expect(sprites.get('Tamanrasset', style)).toBeNull();
    // Another screen: heavier or lighter letters of another size — other widths.
    expect(sprites.setDensity(1)).toBe(false);
    expect(sprites.setDensity(2)).toBe(true);
    expect(sprites.density).toBe(2);
    expect(sprites.measure('Tamanrasset', style)).not.toBe(at1);
  });
});
