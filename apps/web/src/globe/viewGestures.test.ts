import { describe, expect, it } from 'vitest';
import {
  PINCH_STEP_MAX,
  PITCH_MOST_TILTED,
  PITCH_TOP_DOWN,
  DECIDE_MS,
  STREAM_GAP_MS,
  WheelSorter,
  clampPitch,
  compassAction,
  compassPoint,
  deltaPx,
  dialRoundness,
  isNorthUp,
  isTopDown,
  northOnDial,
  pinchFactor,
  tiltFor,
  wheelDevice,
  wheelTilt,
  type ScrollMode,
  type WheelLike,
} from './viewGestures';

const DEG = Math.PI / 180;

/** A wheel event's fields, pixel mode and no keys unless given. */
const wheel = (o: Partial<WheelLike>): WheelLike => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  shiftKey: false,
  ...o,
});

/*
 * Wheel events as each engine sends them (research, December 2026: Chromium, WebKit and Gecko
 * sources and field reports):
 *  - macOS Chrome/Edge: trackpad — whole deltas, wheelDelta = −3 × delta; mouse — 40 px per
 *    line, the slowest notch 4.000244140625, wheelDelta 120 per notch.
 *  - macOS Safari: trackpad — as Chrome; mouse — 4.000244140625…, wheelDelta 120 × lines cut
 *    to a whole number (12 for the slowest notch).
 *  - macOS Firefox: mouse — lines (deltaMode 1) when deltaMode is read first; trackpad —
 *    pixels.
 *  - Windows Chrome/Edge: mouse — 100 px a notch, wheelDelta ±120; Precision Touchpad — small
 *    steps, wheelDelta about equal to the delta, fractions under display scaling.
 *  - Windows Firefox: mouse — lines; Precision Touchpad — pixels, wheelDelta −3 × delta.
 */
const MAC = { mac: true, firefox: false, zoomedPage: false };
const WIN = { mac: false, firefox: false, zoomedPage: false };
const FIREFOX_WIN = { mac: false, firefox: true, zoomedPage: false };

describe('which device a wheel event came from', () => {
  it('a Mac trackpad (Chrome, Safari): wheelDelta is three times the delta', () => {
    expect(wheelDevice(wheel({ deltaY: 4, wheelDeltaY: -12 }), MAC)).toBe('touchpad');
    expect(wheelDevice(wheel({ deltaY: 40, wheelDeltaY: -120 }), MAC)).toBe('touchpad');
    expect(wheelDevice(wheel({ deltaX: 3, wheelDeltaX: -9 }), MAC)).toBe('touchpad');
  });

  it('a Mac mouse: notches of 4.000244140625 px, or accelerated fractions', () => {
    expect(wheelDevice(wheel({ deltaY: 4.000244140625, wheelDeltaY: -120 }), MAC)).toBe('mouse');
    // Safari: wheelDelta 12 — not three times the delta, by a hair.
    expect(wheelDevice(wheel({ deltaY: 4.000244140625, wheelDeltaY: -12 }), MAC)).toBe('mouse');
    expect(wheelDevice(wheel({ deltaY: 12.0001220703125, wheelDeltaY: -36 }), MAC)).toBe('mouse');
    // Shift turns a Mac wheel sideways.
    expect(wheelDevice(wheel({ deltaX: 4.000244140625, wheelDeltaX: -120 }), MAC)).toBe('mouse');
  });

  it('a Windows mouse: 100 px, or a line of 33 px, a notch — wheelDelta 120', () => {
    expect(wheelDevice(wheel({ deltaY: 100, wheelDeltaY: -120 }), WIN)).toBe('mouse');
    expect(wheelDevice(wheel({ deltaY: 33.333333, wheelDeltaY: -120 }), WIN)).toBe('mouse');
  });

  it('a Windows Precision Touchpad: both axes, or tiny steps; a lone mid-size step cannot tell', () => {
    expect(wheelDevice(wheel({ deltaX: 0.8, deltaY: 2.4, wheelDeltaY: -2 }), WIN)).toBe('touchpad');
    expect(wheelDevice(wheel({ deltaY: 2.4, wheelDeltaY: -2 }), WIN)).toBe('touchpad');
    expect(wheelDevice(wheel({ deltaY: 8, wheelDeltaY: -8 }), WIN)).toBeNull();
  });

  it('Firefox: lines are a wheel, notches of 120 too; other pixels are a touchpad', () => {
    expect(wheelDevice(wheel({ deltaMode: 1, deltaY: 3 }), FIREFOX_WIN)).toBe('mouse');
    expect(wheelDevice(wheel({ deltaY: 114, wheelDeltaY: -120 }), FIREFOX_WIN)).toBe('mouse');
    expect(wheelDevice(wheel({ deltaY: 2.4, wheelDeltaY: -7 }), FIREFOX_WIN)).toBe('touchpad');
  });

  it("Chrome's momentum flag is a touchpad's glide", () => {
    expect(wheelDevice(wheel({ deltaY: 100, wheelDeltaY: -120, momentum: true }), WIN)).toBe(
      'touchpad',
    );
  });

  it('reads deltaMode before the deltas (Firefox turns lines into pixels once deltaY is read)', () => {
    const read: string[] = [];
    const e = new Proxy(wheel({ deltaMode: 1, deltaY: 3 }), {
      get(t, k) {
        read.push(String(k));
        return t[k as keyof WheelLike];
      },
    });
    wheelDevice(e, FIREFOX_WIN);
    expect(read[0]).toBe('deltaMode');
  });
});

describe('what each wheel event asks of the globe', () => {
  const sorter = (p = MAC, mode: ScrollMode = 'auto') => new WheelSorter(mode, () => p);

  it('a pinch (a wheel with Ctrl, as browsers send it) zooms, whatever came before', () => {
    const s = sorter();
    expect(s.sort(wheel({ deltaY: 4, deltaX: 1 }), 0)).toBe('pan');
    expect(s.sort(wheel({ deltaY: -3, ctrlKey: true }), 10)).toBe('pinch');
    expect(s.sort(wheel({ deltaY: -100, metaKey: true }), 1000)).toBe('pinch');
  });

  it('a swipe moves the globe; with Shift it tilts and turns', () => {
    const s = sorter();
    expect(s.sort(wheel({ deltaX: 3, deltaY: 1 }), 0)).toBe('pan');
    expect(s.sort(wheel({ deltaY: 5, wheelDeltaY: -15, shiftKey: true }), 16)).toBe('orbit');
  });

  it('a mouse wheel is left to the globe, which zooms; with Shift it tilts', () => {
    expect(sorter(WIN).sort(wheel({ deltaY: 100, wheelDeltaY: -120 }), 0)).toBe('wheel');
    expect(sorter(WIN).sort(wheel({ deltaY: 100, wheelDeltaY: -120, shiftKey: true }), 0)).toBe(
      'tilt',
    );
  });

  it('a step of Shift + wheel tilts 1° to 4°, on whichever axis the system put it', () => {
    const deg = (r: number) => (r * 180) / Math.PI;
    expect(deg(wheelTilt(0, 100))).toBeCloseTo(4.01, 1); // Windows: 100 px a notch
    expect(deg(wheelTilt(0, 4.000244140625))).toBeCloseTo(1.0, 1); // a Mac's slowest notch
    expect(deg(wheelTilt(-40, 0))).toBeCloseTo(-2.29, 1); // turned sideways by the system
    expect(wheelTilt(0, 0)).toBe(0);
  });

  it('one gesture keeps its device to the end: a swipe gliding to a stop is still a swipe', () => {
    const s = sorter();
    expect(s.sort(wheel({ deltaY: 7, wheelDeltaY: -21 }), 0)).toBe('pan');
    // Its glide: steps that alone would read as a wheel's notches.
    expect(s.sort(wheel({ deltaY: 4.000244140625, wheelDeltaY: -120 }), 16)).toBe('pan');
    expect(s.sort(wheel({ deltaY: 100, wheelDeltaY: -120 }), 32)).toBe('pan');
  });

  it('and a wheel spin stays a wheel, though its last steps are small', () => {
    const s = sorter(WIN);
    expect(s.sort(wheel({ deltaY: 100, wheelDeltaY: -120 }), 0)).toBe('wheel');
    expect(s.sort(wheel({ deltaY: 2, wheelDeltaY: -2 }), 40)).toBe('wheel');
    // After a pause, a new gesture is judged afresh.
    expect(s.sort(wheel({ deltaY: 2, wheelDeltaY: -2 }), 40 + STREAM_GAP_MS + 1)).toBe('pan');
  });

  it('a gesture its events cannot tell: quick small steps make a swipe', () => {
    const s = sorter(WIN);
    // A Windows Precision Touchpad's swipe in whole steps of 8 px, 8 ms apart.
    expect(s.sort(wheel({ deltaY: 8, wheelDeltaY: -8 }), 0)).toBe('wheel'); // not yet known
    expect(s.sort(wheel({ deltaY: 9, wheelDeltaY: -9 }), 8)).toBe('wheel');
    expect(s.sort(wheel({ deltaY: 10, wheelDeltaY: -10 }), 16)).toBe('pan');
    expect(s.sort(wheel({ deltaY: 12, wheelDeltaY: -12 }), 24)).toBe('pan');
  });

  it('else it goes as the last gesture went: at first a wheel', () => {
    const s = sorter(WIN);
    expect(s.sort(wheel({ deltaY: 8, wheelDeltaY: -8 }), 0)).toBe('wheel');
    expect(s.sort(wheel({ deltaY: 8, wheelDeltaY: -8 }), DECIDE_MS + 10)).toBe('wheel');
    // A touchpad's pinch (ctrlKey without the key) shows a touchpad is in use.
    expect(s.sort(wheel({ deltaY: -2, ctrlKey: true }), 1000)).toBe('pinch');
    expect(s.sort(wheel({ deltaY: 8, wheelDeltaY: -8 }), 2000)).toBe('pan');
    // Ctrl + a mouse wheel zooms too, and says nothing of the device.
    const t = sorter(WIN);
    expect(t.sort(wheel({ deltaY: 100, wheelDeltaY: -120, ctrlKey: true }), 0, true)).toBe('pinch');
    expect(t.sort(wheel({ deltaY: 8, wheelDeltaY: -8 }), 1000)).toBe('wheel');
  });

  it("the user's choice overrides the guess; Shift + swipe still tilts", () => {
    expect(sorter(WIN, 'move').sort(wheel({ deltaY: 100, wheelDeltaY: -120 }), 0)).toBe('pan');
    expect(sorter(MAC, 'zoom').sort(wheel({ deltaX: 5, deltaY: 1 }), 0)).toBe('wheel');
    expect(sorter(MAC, 'zoom').sort(wheel({ deltaY: 1, ctrlKey: true }), 0)).toBe('pinch');
    expect(
      sorter(MAC, 'zoom').sort(wheel({ deltaY: 5, wheelDeltaY: -15, shiftKey: true }), 0),
    ).toBe('orbit');
  });
});

describe('movement and zoom steps', () => {
  it('lines and pages become pixels; Shift turns a wheel sideways', () => {
    expect(deltaPx(wheel({ deltaX: 2, deltaY: 3 }))).toEqual({ dx: 2, dy: 3 });
    expect(deltaPx(wheel({ deltaY: 3, deltaMode: 1 }))).toEqual({ dx: 0, dy: 48 });
    expect(deltaPx(wheel({ deltaY: 1, deltaMode: 2 }))).toEqual({ dx: 0, dy: 800 });
    expect(deltaPx(wheel({ deltaX: 3, deltaMode: 1, shiftKey: true }))).toEqual({
      dx: 0,
      dy: 48,
    });
  });

  it('fingers apart come closer, together go away, and a big step is kept comfortable', () => {
    expect(pinchFactor(-5)).toBeLessThan(1);
    expect(pinchFactor(5)).toBeGreaterThan(1);
    expect(pinchFactor(0)).toBe(1);
    // Chrome's own inverse: fingers twice as far apart send −100·ln 2 in all, and come twice as close.
    expect(pinchFactor(-23.1) * pinchFactor(-23.1) * pinchFactor(-23.1)).toBeCloseTo(0.5, 2);
    expect(pinchFactor(-600)).toBeCloseTo(pinchFactor(-PINCH_STEP_MAX));
    expect(1 / pinchFactor(-100)).toBeLessThan(1.3);
    // In and out by the same amount cancel out.
    expect(pinchFactor(-8) * pinchFactor(8)).toBeCloseTo(1);
  });
});

describe('tilt', () => {
  it('stops at straight down and short of the horizon', () => {
    expect(clampPitch(-80 * DEG, -30 * DEG)).toBe(PITCH_TOP_DOWN);
    expect(clampPitch(-30 * DEG, 40 * DEG)).toBe(PITCH_MOST_TILTED);
    expect(clampPitch(-60 * DEG, 10 * DEG)).toBeCloseTo(-50 * DEG);
  });

  it('3D is steeper from far away, where a low view would show only sky', () => {
    expect(tiltFor(19_000_000)).toBeLessThan(tiltFor(3_000_000));
    expect(tiltFor(3_000_000)).toBeLessThan(tiltFor(500_000));
    for (const h of [100, 500_000, 3_000_000, 40_000_000]) {
      expect(isTopDown(tiltFor(h))).toBe(false);
      expect(clampPitch(tiltFor(h), 0)).toBe(tiltFor(h));
    }
  });
});

describe('the compass', () => {
  it('north up within 2°, either side of north', () => {
    expect(isNorthUp(0)).toBe(true);
    expect(isNorthUp(359 * DEG)).toBe(true);
    expect(isNorthUp(-1 * DEG)).toBe(true);
    expect(isNorthUp(2 * Math.PI)).toBe(true);
    expect(isNorthUp(3 * DEG)).toBe(false);
    expect(isNorthUp(180 * DEG)).toBe(false);
  });

  it('2D within 3° of straight down', () => {
    expect(isTopDown(-90 * DEG)).toBe(true);
    expect(isTopDown(-88 * DEG)).toBe(true);
    expect(isTopDown(-85 * DEG)).toBe(false);
  });

  it('a click faces north first; facing north, it switches 2D and 3D', () => {
    expect(compassAction({ heading: 40 * DEG, pitch: -45 * DEG })).toBe('north');
    expect(compassAction({ heading: 40 * DEG, pitch: -90 * DEG })).toBe('north');
    expect(compassAction({ heading: 0, pitch: -90 * DEG })).toBe('3d');
    expect(compassAction({ heading: 0.5 * DEG, pitch: -45 * DEG })).toBe('2d');
  });

  it('its dial is round looking straight down and flatter as the view tilts', () => {
    expect(dialRoundness(PITCH_TOP_DOWN)).toBe(1);
    expect(dialRoundness(PITCH_MOST_TILTED)).toBeCloseTo(0.45);
    expect(dialRoundness(0)).toBeCloseTo(0.45);
    expect(dialRoundness(-60 * DEG)).toBeLessThan(dialRoundness(-80 * DEG));
    // A 3D view from orbit still shows as tilted.
    expect(dialRoundness(tiltFor(19_000_000))).toBeLessThan(0.9);
  });

  it('its N is where north is: turned against the heading, flattened by the tilt', () => {
    const up = northOnDial(0, 0.6);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(-0.6);
    // Looking east, north is on the left.
    const east = northOnDial(90 * DEG, 1);
    expect(east.x).toBeCloseTo(-1);
    expect(east.y).toBeCloseTo(0);
    expect(northOnDial(180 * DEG, 1).y).toBeCloseTo(1);
  });

  it('names the way the view faces', () => {
    expect(compassPoint(0)).toBe('north');
    expect(compassPoint(350 * DEG)).toBe('north');
    expect(compassPoint(44 * DEG)).toBe('north-east');
    expect(compassPoint(180 * DEG)).toBe('south');
    expect(compassPoint(-90 * DEG)).toBe('west');
    expect(compassPoint(2 * Math.PI + 90 * DEG)).toBe('east');
  });
});
