/**
 * The compass: which way north is, and whether the view looks straight down (2D) or is tilted
 * (3D) — one round control under the top bar on the right (left of the context card while it
 * is open), as Google Earth and Google Maps have them. Its dial lies on the ground: round seen
 * from above, flatter as the view tilts, its N where north is; the middle says 2D or 3D.
 *  - Click, tap, Enter or Space: faces north if the view is turned; facing north, 2D ⇄ 3D.
 *  - Drag it (one finger on a phone): sideways turns the view, down tilts it towards the
 *    horizon and up back towards straight down.
 *  - Let go of a drag within 7° of north and it turns the last bit (as MapLibre's compass).
 *  - While it has focus: ← → turn, ↑ ↓ tilt.
 *  - Anywhere but in a text field, Google Earth's keys: N faces north, U looks straight down
 *    (2D), O switches 2D ⇄ 3D, R does both (north up, straight down).
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { GlobeController, ViewOrientation } from '../globe/GlobeController';
import {
  compassAction,
  compassPoint,
  dialRoundness,
  isTopDown,
  northOnDial,
} from '../globe/viewGestures';
import { useAppStore } from '../state/store';

/** The dial's radius in the 40 px drawing. */
const R = 14;
/** A press that moves this far (px) is a drag, not a click — a finger's tap wobbles more. */
const DRAG_PX = 4;
const TOUCH_DRAG_PX = 10;
/** Radians of turn, and of tilt, per px dragged. */
const TURN_PER_PX = 0.012;
const TILT_PER_PX = 0.01;
/** A drag let go this close to north (radians) ends facing north. */
const SNAP_NORTH = (7 * Math.PI) / 180;
/** Arrow keys on the compass: a turn of 15°, a tilt of 10°. */
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [(-15 * Math.PI) / 180, 0],
  ArrowRight: [(15 * Math.PI) / 180, 0],
  ArrowUp: [0, (10 * Math.PI) / 180],
  ArrowDown: [0, (-10 * Math.PI) / 180],
};

const DOES = {
  north: 'Face north',
  '3d': 'Tilt to 3D',
  '2d': 'Look straight down (2D)',
} as const;

function typingIn(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  return (
    t?.tagName === 'INPUT' ||
    t?.tagName === 'TEXTAREA' ||
    t?.tagName === 'SELECT' ||
    t?.isContentEditable === true
  );
}

/**
 * A window that holds the page is showing (sign-in, the account, Take Action): the globe is
 * behind it. Shown only: Cesium keeps its credits' window on the page, hidden, all the time.
 */
const modalOpen = () =>
  [...document.querySelectorAll('[aria-modal="true"]')].some((m) => m.getClientRects().length > 0);

export function Compass({ globe }: { globe: GlobeController }) {
  const [view, setView] = useState<ViewOrientation>(() => globe.orientation());
  useEffect(() => globe.onOrientation(setView), [globe]);
  const cardOpen = useAppStore((s) => s.cardOpen);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    x0: number;
    y0: number;
    slop: number;
    moved: boolean;
  } | null>(null);
  // A drag, or a finger's tap already made, ends with a click on the button too: not one more.
  const handled = useRef(false);
  const gap = `compass-gap-${useId().replace(/[^\w-]/g, '')}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typingIn(e.target) || modalOpen())
        return;
      const key = e.key.toLowerCase();
      if (key === 'n') globe.faceNorth();
      else if (key === 'u') globe.setPerspective('2d');
      else if (key === 'o')
        globe.setPerspective(isTopDown(globe.orientation().pitch) ? '3d' : '2d');
      else if (key === 'r') globe.resetView();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [globe]);

  const action = compassAction(view);
  const label = isTopDown(view.pitch) ? '2D' : '3D';
  const roundness = dialRoundness(view.pitch);
  const n = northOnDial(view.heading, roundness);

  const act = () => (action === 'north' ? globe.faceNorth() : globe.setPerspective(action));

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    handled.current = false;
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      slop: e.pointerType === 'mouse' ? DRAG_PX : TOUCH_DRAG_PX,
      moved: false,
    };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < d.slop) return;
    d.moved = true;
    // As if holding the N at the top of the dial: right turns it clockwise (the view turns
    // left), down lays the dial down (the view tilts towards the horizon).
    globe.turnBy(-(e.clientX - d.x) * TURN_PER_PX, (e.clientY - d.y) * TILT_PER_PX);
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    handled.current = d.moved;
    if (e.type !== 'pointerup') return;
    if (d.moved) {
      const h = globe.orientation().heading;
      const off = Math.min(h, 2 * Math.PI - h);
      if (off > 1e-3 && off < SNAP_NORTH) globe.faceNorth();
    } else if (e.pointerType !== 'mouse') {
      // A finger's or a pen's tap is made here, as this measures it: the browser measures its
      // own in screen px — less under page or pinch zoom — and past it sends no click at all.
      act();
      handled.current = true;
    }
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    globe.turnBy(step[0], step[1]);
  };

  return (
    <div
      className={`pointer-events-none absolute right-3 top-[68px] z-20 transition-[right] duration-200 ease-out ${
        cardOpen ? 'md:right-[404px]' : ''
      }`}
      // Where it has come to rest beside the card: the globe's labels make room for it there
      // (told as the card opened, they measured it on its way).
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === 'right')
          window.dispatchEvent(new Event('worldlens:chrome'));
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          // The click that ends a drag or a tap already made is not one; Enter or Space (no
          // pointer: detail 0) always is.
          const was = handled.current;
          handled.current = false;
          if (was && e.detail !== 0) return;
          act();
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        aria-label={`Compass: ${label} view, facing ${compassPoint(view.heading)}. ${DOES[action]}.`}
        title={`${DOES[action]} · drag to turn and tilt`}
        className="glass-chrome group pointer-events-auto grid h-12 w-12 touch-none select-none place-items-center rounded-full text-white/90"
        data-label-occluder
        data-testid="compass"
        data-view={label}
        data-action={action}
      >
        <span className="grid h-10 w-10 place-items-center rounded-full transition-colors duration-150 ease-out group-hover:bg-white/[0.08] group-active:bg-white/[0.12]">
          <svg viewBox="-20 -20 40 40" className="h-10 w-10" aria-hidden>
            <defs>
              {/* The dial is open where its N sits. */}
              <mask id={gap} maskUnits="userSpaceOnUse" x="-20" y="-20" width="40" height="40">
                <rect x="-20" y="-20" width="40" height="40" fill="white" />
                <circle cx={n.x * R} cy={n.y * R} r="5.5" fill="black" />
              </mask>
            </defs>
            <ellipse
              rx={R}
              ry={R * roundness}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.4}
              strokeWidth={1.5}
              mask={`url(#${gap})`}
            />
            <text
              x={n.x * R}
              y={n.y * R}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={9.5}
              fill="currentColor"
            >
              N
            </text>
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={11}
              fill="currentColor"
              fillOpacity={0.85}
            >
              {label}
            </text>
          </svg>
        </span>
      </button>
    </div>
  );
}
