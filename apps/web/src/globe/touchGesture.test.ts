import { describe, expect, it } from 'vitest';
import {
  DOUBLE_TAP_MS,
  SETTLED_MS,
  TAP_MAX_MOVE_PX,
  TAP_MAX_MS,
  TouchGesture,
} from './touchGesture';

/** One finger: down at `at`, moved through `path`, up after `ms`; what its click was. */
function touch(
  g: TouchGesture,
  at: number,
  o: { x?: number; y?: number; ms?: number; path?: [number, number][]; moving?: boolean } = {},
) {
  const x = o.x ?? 100;
  const y = o.y ?? 100;
  const second = g.pointerDown(1, 'touch', x, y, at, o.moving ?? false, true);
  let end: [number, number] = [x, y];
  for (const p of o.path ?? []) {
    g.pointerMove(1, p[0], p[1]);
    end = p;
  }
  const kind = g.click(at + (o.ms ?? 80), end[0], end[1]);
  g.pointerUp(1);
  return { second, kind };
}

describe('a tap on the globe, and everything else a finger does', () => {
  it('a short, still touch is a tap', () => {
    expect(touch(new TouchGesture(), 0).kind).toBe('tap');
    // A finger is not a cursor: a few pixels of wobble is still a tap.
    expect(touch(new TouchGesture(), 0, { path: [[104, 103]] }).kind).toBe('tap');
  });

  it('a drag is not — also one that came back to where it began', () => {
    expect(touch(new TouchGesture(), 0, { path: [[140, 100]] }).kind).toBe('none');
    const back = touch(new TouchGesture(), 0, {
      path: [
        [100 + TAP_MAX_MOVE_PX + 5, 100],
        [101, 100],
      ],
    });
    expect(back.kind).toBe('none');
  });

  it('a press held is not', () => {
    expect(touch(new TouchGesture(), 0, { ms: TAP_MAX_MS + 50 }).kind).toBe('none');
    expect(touch(new TouchGesture(), 0, { ms: TAP_MAX_MS }).kind).toBe('tap');
  });

  it('the touch that stops a spinning globe is not', () => {
    expect(touch(new TouchGesture(), 0, { moving: true }).kind).toBe('none');
    expect(SETTLED_MS).toBeGreaterThan(0);
  });

  it('a pinch is not, whichever finger lifts last', () => {
    const g = new TouchGesture();
    g.pointerDown(1, 'touch', 100, 100, 0, false, true);
    // The second finger is not the primary one: the first is still down.
    g.pointerDown(2, 'touch', 200, 200, 20, false, false);
    g.pointerUp(2);
    expect(g.click(100, 100, 100)).toBe('none');
    g.pointerUp(1);
  });

  it('two taps at one spot are a double tap; far apart or slow, two taps', () => {
    const g = new TouchGesture();
    expect(touch(g, 0)).toEqual({ second: false, kind: 'tap' });
    // The second comes down 150 ms after the first lifted (at 80 ms), 10 px away.
    expect(touch(g, 230, { x: 106, y: 108 })).toEqual({ second: true, kind: 'double-tap' });
    // A third is a tap of its own again.
    expect(touch(g, 400).kind).toBe('tap');
    const far = new TouchGesture();
    touch(far, 0);
    expect(touch(far, 200, { x: 300 })).toEqual({ second: false, kind: 'tap' });
    const slow = new TouchGesture();
    touch(slow, 0);
    expect(touch(slow, 80 + DOUBLE_TAP_MS + 20)).toEqual({ second: false, kind: 'tap' });
    // A tap, then a drag from the same spot: neither a double tap nor a second tap.
    const dragged = new TouchGesture();
    touch(dragged, 0);
    expect(touch(dragged, 200, { path: [[160, 100]] })).toEqual({ second: true, kind: 'none' });
  });

  it('a finger whose lift the page never heard does not stop later taps from counting', () => {
    const g = new TouchGesture();
    g.pointerDown(7, 'touch', 100, 100, 0, false, true);
    // Its pointerup was lost. The next finger down is the only one down (the browser's primary).
    g.pointerDown(8, 'touch', 300, 300, 1000, false, true);
    expect(g.click(1080, 300, 300)).toBe('tap');
    g.pointerUp(8);
  });

  it('a mouse click is a click, whatever came before', () => {
    const g = new TouchGesture();
    g.pointerDown(1, 'mouse', 100, 100, 0, true, true);
    g.pointerMove(1, 103, 100);
    expect(g.click(2000, 103, 100)).toBe('click');
    // Nothing known of it at all (a click made by the keyboard): a click.
    expect(new TouchGesture().click(0, 0, 0)).toBe('click');
  });
});

describe('fingers on the globe (Safari reports their pinch as gesture events too)', () => {
  it('fingers down are touching; a mouse button is not; lifted, nothing is', () => {
    const g = new TouchGesture();
    expect(g.touching()).toBe(false);
    g.pointerDown(1, 'touch', 0, 0, 0, false, true);
    g.pointerDown(2, 'touch', 50, 0, 5, false, false);
    expect(g.touching()).toBe(true);
    g.pointerUp(1);
    g.pointerUp(2);
    expect(g.touching()).toBe(false);
    g.pointerDown(3, 'mouse', 0, 0, 100, false, true);
    expect(g.touching()).toBe(false);
  });
});
