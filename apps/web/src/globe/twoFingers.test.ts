import { describe, expect, it } from 'vitest';
import {
  SET_OFF_WAIT_MS,
  TILT_RAD_PER_PX,
  TURN_EXTRA_ZOOMING,
  TURN_START_MIN,
  TURN_START_PX,
  TwoFingers,
} from './twoFingers';

type Pt = { x: number; y: number };
const DEG = Math.PI / 180;
/** The twist a turn starts at, for fingers `spread` px apart at their closest (radians). */
const threshold = (spread: number, zooming = false) =>
  Math.max(TURN_START_MIN, (2 * TURN_START_PX) / spread) + (zooming ? TURN_EXTRA_ZOOMING : 0);

/** Two fingers about a centre: `r` from it each, at angle `a` (deg, clockwise on the screen). */
function pair(cx: number, cy: number, r: number, a: number): [Pt, Pt] {
  const c = Math.cos(a * DEG);
  const s = Math.sin(a * DEG);
  return [
    { x: cx + r * c, y: cy + r * s },
    { x: cx - r * c, y: cy - r * s },
  ];
}

/**
 * Puts two fingers down at the first frame and moves them through the rest: each frame, one
 * finger's move and then the other's (as browsers report them; `secondFirst` swaps them), then
 * a step, `ms` apart — none for frames `held` (a busy page: their moves are read with the next
 * step). The turn and tilt it made in all.
 */
function run(
  frames: [Pt, Pt][],
  o: {
    f?: TwoFingers;
    ms?: number;
    down?: boolean;
    secondFirst?: boolean;
    held?: (frame: number) => boolean;
  } = {},
) {
  const f = o.f ?? new TwoFingers();
  const ms = o.ms ?? 16;
  const [p0, q0] = frames[0]!;
  if (o.down ?? true) {
    f.fingerDown(1, p0.x, p0.y, true);
    f.fingerDown(2, q0.x, q0.y, false);
  }
  let turn = 0;
  let tilt = 0;
  frames.slice(1).forEach(([p, q], i) => {
    if (o.secondFirst) f.fingerMove(2, q.x, q.y);
    f.fingerMove(1, p.x, p.y);
    if (!o.secondFirst) f.fingerMove(2, q.x, q.y);
    if (o.held?.(i + 1)) return;
    const m = f.step((i + 1) * ms);
    turn += m?.turn ?? 0;
    tilt += m?.tilt ?? 0;
  });
  return { f, turn, tilt };
}

/** `n` frames from one pair of fingers to another. */
function path(from: (t: number) => [Pt, Pt], n = 40): [Pt, Pt][] {
  return Array.from({ length: n + 1 }, (_, k) => from(k / n));
}

/** Two fingers side by side (150 px apart), both going up by `dy` (px) a frame. */
function sideBySideUp(steps: number[]): [Pt, Pt][] {
  let y = 500;
  const frames: [Pt, Pt][] = [
    [
      { x: 130, y },
      { x: 280, y },
    ],
  ];
  for (const dy of steps) {
    y -= dy;
    frames.push([
      { x: 130, y },
      { x: 280, y },
    ]);
  }
  return frames;
}

describe('two fingers on a touch screen', () => {
  it('a pinch that twists a little only zooms: no turn, no tilt', () => {
    // Fingers 100 → 300 px apart, twisting 25° and drifting up 25 px on the way.
    const pinch = run(path((t) => pair(200, 400 - 25 * t, 50 + 100 * t, 25 * t)));
    expect(pinch.turn).toBe(0);
    expect(pinch.tilt).toBe(0);
    // And pinching in, twisting the other way.
    const back = run(path((t) => pair(200, 400 + 20 * t, 150 - 90 * t, -20 * t)));
    expect(back.turn).toBe(0);
    expect(back.tilt).toBe(0);
  });

  it('a pinch in that twists 45° is still no turn (the threshold goes by the smallest spread)', () => {
    // 300 → 100 px apart: 25 px along a 100 px circle is ~29°, +25° while zooming.
    const r = run(path((t) => pair(200, 400, 150 - 100 * t, 45 * t), 45));
    expect(r.turn).toBe(0);
  });

  it('a thumb held still while a finger moves away is a pinch, not a tilt or a turn', () => {
    const r = run(
      path((t) => [
        { x: 160, y: 440 },
        { x: 220 + 110 * t, y: 380 - 90 * t },
      ]),
    );
    expect(r.turn).toBe(0);
    expect(r.tilt).toBe(0);
  });

  it('a clear twist turns the view with the fingers, from where the turn starts', () => {
    // 180 px apart: the threshold is about 16° (25 px along their circle); 1° a frame.
    const cw = run(path((t) => pair(200, 400, 90, 60 * t), 60));
    expect(cw.turn).toBeCloseTo(60 * DEG - threshold(180), 9);
    const ccw = run(path((t) => pair(200, 400, 90, -60 * t), 60));
    expect(ccw.turn).toBeCloseTo(-cw.turn, 9);
    expect(cw.tilt).toBe(0);
  });

  it('how far the view turns does not depend on how late the frames come', () => {
    // A twist, and a zoom with a bigger twist: read every frame, or with the frames that cross
    // the threshold held up (a busy phone) and their moves read together after.
    const twist = path((t) => pair(200, 400, 90, 60 * t), 60);
    const smooth = run(twist);
    const late = run(twist, { held: (k) => k >= 10 && k <= 25 });
    expect(late.turn).toBeCloseTo(smooth.turn, 9);
    expect(smooth.turn).toBeCloseTo(60 * DEG - threshold(180), 9);
    const zoomTwist = path((t) => pair(200, 400, 50 + 80 * t, 80 * t), 60);
    const zoomSmooth = run(zoomTwist);
    const zoomLate = run(zoomTwist, { held: (k) => k >= 30 && k <= 45 });
    expect(zoomLate.turn).toBeCloseTo(zoomSmooth.turn, 9);
    expect(zoomSmooth.turn).toBeCloseTo(80 * DEG - threshold(100, true), 9);
  });

  it('no turn below the threshold, however slowly the fingers twist', () => {
    const r = run(path((t) => pair(200, 400, 150, (TURN_START_MIN / DEG - 1) * t), 80));
    expect(r.turn).toBe(0);
  });

  it('fingers close together must twist further before the view turns', () => {
    // 60 px apart: 25 px along their circle is ~48°.
    expect(run(path((t) => pair(200, 400, 30, 40 * t), 40)).turn).toBe(0);
    expect(run(path((t) => pair(200, 400, 30, 60 * t), 60)).turn).toBeGreaterThan(0);
  });

  it('once zooming, a twist must go much further to turn the view', () => {
    // Spread first (100 → 200 px), then twist: 40° is no turn now (it would have been before)…
    const spread = path((t) => pair(200, 400, 50 + 50 * t, 0), 20);
    const twist40 = path((t) => pair(200, 400, 100, 40 * t), 40).slice(1);
    const zoomed = run([...spread, ...twist40]);
    expect(zoomed.turn).toBe(0);
    expect(run(path((t) => pair(200, 400, 100, 40 * t), 40)).turn).toBeGreaterThan(0);
    // …but past the raised threshold (28.6° for 100 px, + 25°) it turns, by what lies past it.
    const twist80 = path((t) => pair(200, 400, 100, 80 * t), 80).slice(1);
    const turned = run([...spread, ...twist80]);
    expect(turned.turn).toBeCloseTo(80 * DEG - threshold(100, true), 9);
  });

  it('once turning, the view keeps turning with the fingers even as they zoom', () => {
    const twist = path((t) => pair(200, 400, 90, 30 * t), 30);
    const pinchTwist = path((t) => pair(200, 400, 90 + 100 * t, 30 + 20 * t), 20).slice(1);
    const r = run([...twist, ...pinchTwist]);
    // The first twist past the threshold (about 14°), then all 20° of the second.
    expect(r.turn).toBeCloseTo(50 * DEG - threshold(180), 9);
  });

  it('a turn going through ±180° stays smooth', () => {
    // The line between the fingers goes from 140° to 200° (-160°): through 180° while turning.
    const r = run(path((t) => pair(200, 400, 90, -40 + 60 * t), 60));
    expect(r.turn).toBeCloseTo(60 * DEG - threshold(180), 9);
  });

  it('two fingers side by side going up together tilt towards the horizon; down, back', () => {
    const up = run(sideBySideUp(Array(30).fill(5)));
    expect(up.tilt).toBeCloseTo(150 * TILT_RAD_PER_PX, 6);
    expect(up.turn).toBe(0);
    const down = run(sideBySideUp(Array(20).fill(-5)));
    expect(down.tilt).toBeCloseTo(-100 * TILT_RAD_PER_PX, 6);
  });

  it('a tilt follows the fingers from when it is told, without a jump', () => {
    // 1 px a frame: the 3 px before both fingers have set off (4 px) are not made up.
    const r = run(sideBySideUp(Array(60).fill(1)));
    expect(r.tilt).toBeCloseTo(57 * TILT_RAD_PER_PX, 6);
  });

  it('a quick swipe up, or one whose first frame comes late, is a tilt and no turn', () => {
    // 60 px in the first frame (a flick, or a frame held up while tiles load), then 10 px a
    // frame. Each finger's move alone would make the pair look turned by atan(60/150) ≈ 22°.
    for (const secondFirst of [false, true]) {
      const r = run(sideBySideUp([60, ...Array(10).fill(10)]), { secondFirst });
      expect(r.turn).toBe(0);
      expect(r.tilt).toBeCloseTo(160 * TILT_RAD_PER_PX, 6);
    }
  });

  it('frames far apart: the fingers are read together, in whichever order they came', () => {
    // 110 ms frames: finger 1 sets off (6 px), finger 2 not yet (2 px); then both go on.
    const frames: [Pt, Pt][] = [
      [
        { x: 130, y: 500 },
        { x: 280, y: 500 },
      ],
      [
        { x: 130, y: 494 },
        { x: 280, y: 498 },
      ],
      [
        { x: 130, y: 474 },
        { x: 280, y: 478 },
      ],
      [
        { x: 130, y: 454 },
        { x: 280, y: 458 },
      ],
    ];
    const a = run(frames, { ms: 110 });
    const b = run(frames, { ms: 110, secondFirst: true });
    expect(a.tilt).toBeGreaterThan(0);
    expect(b.tilt).toBeCloseTo(a.tilt, 9);
    expect(a.turn).toBe(0);
  });

  it('a tilt never turns, however the fingers twist on the way', () => {
    // Both fingers set off upwards together (the twist is slow at first): a tilt, no turn.
    const r = run(path((t) => pair(200, 500 - 200 * t, 80, 40 * t), 40));
    expect(r.turn).toBe(0);
    expect(r.tilt).toBeGreaterThan(0);
  });

  it('a turn locks out the tilt: fingers going up together after a quick twist do not tilt', () => {
    const f = new TwoFingers();
    f.fingerDown(1, 130, 500, true);
    f.fingerDown(2, 280, 500, false);
    let turn = 0;
    let tilt = 0;
    const add = (m: ReturnType<TwoFingers['step']>) => {
      turn += m?.turn ?? 0;
      tilt += m?.tilt ?? 0;
    };
    // Finger 2 sweeps 30° round finger 1 in 5 frames: the turn starts before the tilt is told…
    const q = (k: number) => ({
      x: 130 + 150 * Math.cos(-6 * k * DEG),
      y: 500 + 150 * Math.sin(-6 * k * DEG),
    });
    for (let k = 1; k <= 5; k++) {
      f.fingerMove(2, q(k).x, q(k).y);
      add(f.step(k * 16));
    }
    // …then both go up together: no tilt.
    for (let k = 1; k <= 20; k++) {
      f.fingerMove(1, 130, 500 - 5 * k);
      f.fingerMove(2, q(5).x, q(5).y - 5 * k);
      add(f.step((5 + k) * 16));
    }
    expect(turn).toBeCloseTo(-(30 * DEG - threshold(150)), 9);
    expect(tilt).toBe(0);
  });

  it('fingers one above the other going up together: no tilt', () => {
    const r = run(
      path(
        (t) => [
          { x: 200, y: 300 - 150 * t },
          { x: 210, y: 450 - 150 * t },
        ],
        30,
      ),
    );
    expect(r.tilt).toBe(0);
    expect(r.turn).toBe(0);
  });

  it('one finger setting off alone and the other only later: no tilt', () => {
    const f = new TwoFingers();
    f.fingerDown(1, 130, 500, true);
    f.fingerDown(2, 280, 500, false);
    // Finger 1 goes up 1 px a frame (set off at 4 px); finger 2 stays put past the wait.
    let tilt = 0;
    const steps = Math.ceil(SET_OFF_WAIT_MS / 16) + 6;
    for (let k = 1; k <= steps; k++) {
      f.fingerMove(1, 130, 500 - k);
      tilt += f.step(k * 16)?.tilt ?? 0;
    }
    // Then both go up together: it was decided — no tilt.
    for (let k = 1; k <= 20; k++) {
      f.fingerMove(1, 130, 500 - steps - 5 * k);
      f.fingerMove(2, 280, 500 - 5 * k);
      tilt += f.step((steps + k) * 16)?.tilt ?? 0;
    }
    expect(tilt).toBe(0);
  });

  it('a third finger ends the gesture; back to two, a new one starts where they are', () => {
    const f = new TwoFingers();
    f.fingerDown(1, 110, 400, true);
    f.fingerDown(2, 290, 400, false);
    f.fingerDown(3, 200, 600, false);
    f.fingerMove(1, 100, 380);
    expect(f.step(16)).toBeNull();
    f.fingerUp(3);
    // From here (fingers at (100, 380) and (290, 400)), a 60° twist about their middle turns
    // the view (~45°).
    const a0 = Math.atan2(380 - 390, 100 - 195) / DEG;
    const frames = path((t) => pair(195, 390, Math.hypot(95, 10), a0 + 60 * t), 60);
    const r = run(frames, { f, down: false });
    expect(r.turn / DEG).toBeGreaterThan(40);
  });

  it('one finger is no gesture, nothing moved is no step, and a finger lost unheard is dropped', () => {
    const f = new TwoFingers();
    f.fingerDown(1, 100, 100, true);
    f.fingerMove(1, 120, 100);
    expect(f.step(16)).toBeNull();
    // Finger 1 was lifted unheard: the next first finger (primary) starts afresh.
    f.fingerDown(5, 100, 400, true);
    f.fingerDown(6, 300, 400, false);
    expect(f.step(32)).toBeNull();
    f.fingerMove(6, 300, 380);
    f.fingerMove(9, 0, 0);
    const m = f.step(48);
    expect(m).not.toBeNull();
    expect(m!.at).toEqual({ x: 200, y: 390 });
    expect(f.step(64)).toBeNull();
  });
});
