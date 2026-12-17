/**
 * Applies AI-proposed globe actions. Every action is re-validated in the browser with the
 * shared Zod schemas (defence in depth) — nothing from the network is executed as code.
 * Sequences containing several set_time steps become a "tour" the user can pause or stop.
 */
import {
  TEMPORAL_CONFIG,
  findPlaceNames,
  normalizePlaceName,
  parseClientAction,
  parseIso,
  utcMs,
  type ClientAction,
  type PlaceName,
  type Resolution,
} from '@worldlens/shared';
import { mergeViews, type PanMove, type ViewChange } from '../globe/viewGestures';
import { account } from '../lib/account';
import { api } from '../lib/api';
import { showCountryNamed } from '../lib/countries';
import { isCityMark, marksView, type CityLimits } from '../lib/placeMarks';
import { cityLimitsQuery, placeNamesQuery, placeShapesQuery } from '../hooks/useData';
import { queryClient } from '../lib/queryClient';
import { globeInputs, ownView } from '../lib/viewOwner';
import type { QualityPreference } from '../perf/tiers';
import { useAccount, type AccountSection } from '../state/account';
import { useAppStore, type PlaceMark } from '../state/store';

export function resolutionForIso(date: string): Resolution {
  if (/T\d{2}/.test(date)) return 'hour';
  if (/^[+-]?\d{4,6}-\d{2}-\d{2}$/.test(date)) return 'day';
  if (/^[+-]?\d{4,6}-\d{2}$/.test(date)) return 'month';
  return 'year';
}

export function validateActions(raw: unknown[]): { actions: ClientAction[]; rejected: string[] } {
  const actions: ClientAction[] = [];
  const rejected: string[] = [];
  for (const r of raw) {
    const p = parseClientAction(r);
    if (p.ok) actions.push(p.action);
    else rejected.push(p.error);
  }
  return { actions, rejected };
}

/** Split into steps: a new step starts at each set_time after the first one. */
export function toSteps(actions: ClientAction[]): ClientAction[][] {
  const steps: ClientAction[][] = [];
  let current: ClientAction[] = [];
  let hasTime = false;
  for (const a of actions) {
    if (a.tool === 'set_time' && hasTime) {
      steps.push(current);
      current = [];
      hasTime = false;
    }
    if (a.tool === 'set_time') hasTime = true;
    current.push(a);
  }
  if (current.length) steps.push(current);
  return steps;
}

type PanDirection = Extract<ClientAction, { tool: 'pan' }>['args']['direction'];

/** A pan's direction: on the compass, or on the screen (up is the way the view faces). */
const WAYS = {
  north: { north: 1, east: 0 },
  south: { north: -1, east: 0 },
  east: { north: 0, east: 1 },
  west: { north: 0, east: -1 },
  northeast: { north: Math.SQRT1_2, east: Math.SQRT1_2 },
  northwest: { north: Math.SQRT1_2, east: -Math.SQRT1_2 },
  southeast: { north: -Math.SQRT1_2, east: Math.SQRT1_2 },
  southwest: { north: -Math.SQRT1_2, east: -Math.SQRT1_2 },
  up: { up: 1, right: 0 },
  down: { up: -1, right: 0 },
  right: { up: 0, right: 1 },
  left: { up: 0, right: -1 },
} as const satisfies Record<PanDirection, PanMove>;

/**
 * The view change a set_view, zoom or pan asks for, or null for another tool. The globe makes
 * it about the ground in the middle of the view — what the user is looking at, not the place
 * below the camera, which a tilted view looks away from — keeping its tilt and heading unless
 * asked to change them (GlobeController.requestView). A zoom is 2.5 times closer or farther
 * unless said; a pan goes about half the width of the view unless a distance is said, towards a
 * compass direction or one on the screen.
 */
export function viewChangeOf(a: ClientAction): ViewChange | null {
  switch (a.tool) {
    case 'set_view':
      return {
        ...(a.args.perspective ? { perspective: a.args.perspective } : {}),
        ...(a.args.face_north ? { north: true } : {}),
        ...(a.args.turn_degrees ? { turnDeg: a.args.turn_degrees } : {}),
      };
    case 'zoom': {
      const factor = a.args.factor ?? 2.5;
      return { zoom: a.args.direction === 'in' ? 1 / factor : factor };
    }
    case 'pan':
      return {
        pans: [
          {
            ...WAYS[a.args.direction],
            ...(a.args.distance_km ? { km: a.args.distance_km } : {}),
          },
        ],
      };
    default:
      return null;
  }
}

const SECTION: Record<string, AccountSection> = {
  username: 'username',
  email: 'email',
  password: 'password',
  delete_account: 'delete',
};

/**
 * Opens a part of the app for the user. Account settings only open and scroll to a section: the
 * assistant has no tool that types into them, submits them or deletes anything. A guest asked
 * about account, AI settings or history gets the sign-in window.
 */
export function openPanel(panel: string, section?: string): void {
  const s = useAppStore.getState();
  const acc = useAccount.getState();
  const mobile = window.matchMedia?.('(max-width: 767px)').matches ?? false;
  if ((panel === 'account' || panel === 'ai_settings' || panel === 'history') && !acc.user)
    return acc.openDialog('sign-in');
  const click = (testId: string) => {
    const b = document.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    if (b && b.getAttribute('aria-expanded') !== 'true') b.click();
  };
  switch (panel) {
    case 'close':
      // Windows and menus only: sign-up steps (code, profile) stay for the user to finish.
      acc.setPanel(null);
      if (acc.dialog === 'sign-in') acc.openDialog(null);
      for (const id of ['help-button', 'layers-button']) {
        const b = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
        if (b?.getAttribute('aria-expanded') === 'true') b.click();
      }
      return;
    case 'account':
      return acc.showSection('settings', section ? (SECTION[section] ?? null) : null);
    case 'ai_settings':
      return acc.showSection('ai', null);
    case 'history':
      return acc.showSection('history', null);
    case 'sign_in':
      return acc.user ? acc.showSection('settings', null) : acc.openDialog('sign-in');
    case 'events':
      if (mobile)
        return s.setSheet(s.selectedEventId || s.selectedCountry ? 'detail' : 'events', true);
      return s.setCardOpen(true);
    case 'search':
      if (mobile) return s.setSheet('search', true);
      return document.querySelector<HTMLInputElement>('[data-testid="search-input"]')?.focus();
    case 'layers':
      if (mobile) return s.setSheet('layers', true);
      return click('layers-button');
    case 'help':
      return click('help-button');
  }
}

type MarkArgs = { name: string; kind?: string; id?: string; lat?: number; lon?: number };

/**
 * How long a mark waits for its city's limits before the camera sets off — with them it flies
 * once, to the view that frames them — and how long after that limits that arrive still move
 * the camera (if nobody has touched the view; later, the user has settled into it).
 */
const LIMITS_WAIT_MS = 1200;
const LATE_FIT_MS = 15_000;

/**
 * The place to mark: the one of the globe's own names the server found (its id), a city the
 * server found in OpenStreetMap (it says where it is), or — without either — the best match of
 * the name among the globe's own.
 */
function placeToMark(args: MarkArgs, names: PlaceName[]): PlaceMark | null {
  const listed = args.id ? names.find((n) => n.id === args.id) : undefined;
  // A city of OpenStreetMap is marked where the server found it — never by looking its name
  // up among the globe's own (a namesake there is another place).
  if (!listed && args.id?.startsWith('osm-') && (args.lat === undefined || args.lon === undefined))
    return null;
  if (!listed && args.lat !== undefined && args.lon !== undefined)
    return {
      id: args.id ?? `osm-${normalizePlaceName(args.name).replace(/ /g, '-')}`.slice(0, 24),
      name: args.name,
      kind: 'c',
      lat: args.lat,
      lon: args.lon,
    };
  const found =
    listed ??
    findPlaceNames(
      names,
      args.name,
      (args.kind ?? 'any') as Parameters<typeof findPlaceNames>[2],
    )[0];
  return found
    ? { id: found.id, name: found.name, kind: found.kind, lat: found.lat, lon: found.lon }
    : null;
}

/** Marks asked for so far (markPlaces): an earlier one's late framing gives way to a later one. */
let marksBegun = 0;

/**
 * What a flight that sets off only once something has loaded came to (see applyStep): the
 * flight request it made (its seq); null — it was to fly but stood down, the user or a later
 * request having moved on; or undefined — there was nothing to fly to.
 */
type LateFlight = number | null | undefined;

/**
 * Mark places (highlight_place): each city, river, lake, sea, mountain or desert drawn on the
 * globe, then the camera brought to show them all (several marked in one answer are framed
 * together). A city is framed by its limits (its boundary, fetched here and by the globe
 * alike): the camera waits a moment for them, and if they come later it frames them then —
 * unless the view has been moved meanwhile. "none" clears every mark. `flew` hears of each
 * flight it asks for (that later one too).
 */
export async function markPlaces(
  list: MarkArgs[],
  flew?: (seq: number) => void,
): Promise<LateFlight> {
  const mine = ++marksBegun;
  const s = useAppStore.getState();
  if (list.some((a) => a.name === 'none')) s.clearPlaceMarks(null);
  const wanted = list.filter((a) => a.name !== 'none');
  if (wanted.length === 0) return undefined;
  const names = await queryClient.ensureQueryData(placeNamesQuery);
  // The flight and view change asked for last, as this begins (a fly_to of the same answer
  // included). One asked for while this waits for a city's limits — a later mark, an event
  // opened, a tour step, a later answer's set_view — is the later word, and the camera stays
  // with it.
  const before = useAppStore.getState().flyRequest?.seq;
  const viewBefore = useAppStore.getState().viewRequest?.seq;
  const marks: PlaceMark[] = [];
  for (const args of wanted) {
    const mark = placeToMark(args, names);
    if (!mark) {
      useAppStore.getState().announce(`No place named ${args.name} on the map`);
      continue;
    }
    useAppStore.getState().addPlaceMark(mark);
    // The same place twice in one answer is one mark, framed as one.
    if (!marks.some((m) => m.id === mark.id)) marks.push(mark);
  }
  if (marks.length === 0) return undefined;
  const limits: CityLimits = {};
  const asked = Promise.all(
    marks.filter(isCityMark).map((m) =>
      queryClient.fetchQuery(cityLimitsQuery(m)).then(
        (rings) => {
          limits[m.id] = rings;
        },
        // No answer: the city stays a pin.
        () => undefined,
      ),
    ),
  );
  // Shapes (river courses, coasts) are one large file: only when a mark has a shape.
  const shaped = marks.some((m) => !isCityMark(m) && m.kind !== 'p');
  const [shapes] = await Promise.all([
    shaped ? queryClient.ensureQueryData(placeShapesQuery).catch(() => ({})) : {},
    Promise.race([asked, new Promise((resolve) => setTimeout(resolve, LIMITS_WAIT_MS))]),
  ]);
  // Still marked (a clear may have come meanwhile).
  const still = () => {
    const now = new Set(useAppStore.getState().placeMarks.map((m) => m.id));
    return marks.filter((m) => now.has(m.id));
  };
  const marked = still();
  if (marked.length > 0)
    useAppStore.getState().announce(`Marked ${marked.map((m) => m.name).join(', ')}`);
  const now = useAppStore.getState();
  const overtaken = now.flyRequest?.seq !== before || now.viewRequest?.seq !== viewBefore;
  // Overtaken, or every mark cleared meanwhile.
  const view = overtaken ? null : marksView(marked, names, shapes, limits);
  if (!view) return null;
  useAppStore.getState().flyTo(view);
  const flight = useAppStore.getState().flyRequest?.seq;
  if (flight !== undefined) flew?.(flight);
  const ours = ownView();
  const flown = Date.now();
  void asked.then(() => {
    // Not once a later mark is asked for: it is the later word, though it has not flown yet.
    if (Date.now() - flown > LATE_FIT_MS || !ours.stillOurs() || marksBegun !== mine) return;
    const framed = marksView(still(), names, shapes, limits);
    const same =
      framed &&
      view &&
      framed.lat === view.lat &&
      framed.lon === view.lon &&
      framed.altitudeKm === view.altitudeKm;
    if (!framed || same) return;
    useAppStore.getState().flyTo(framed);
    const again = useAppStore.getState().flyRequest?.seq;
    if (again !== undefined) flew?.(again);
  });
  return flight;
}

/** One place (a chip done again, or a single highlight_place). */
export const markPlace = (args: MarkArgs) => markPlaces([args]);

/**
 * Applies one action. For one whose flight sets off only once something has loaded (a place to
 * mark, a country to find), returns that wait: a view change of the same answer comes after it
 * (applyStep).
 */
export function applyAction(a: ClientAction): Promise<LateFlight> | void {
  const s = useAppStore.getState();
  // set_view, zoom, pan: made where a flight asked for just before arrives.
  const change = viewChangeOf(a);
  if (change) {
    s.requestView(change);
    return;
  }
  switch (a.tool) {
    case 'fly_to':
      if (a.args.lat !== undefined && a.args.lon !== undefined) {
        s.flyTo({
          lat: a.args.lat,
          lon: a.args.lon,
          altitudeKm: a.args.altitude_km ?? 1500,
          ...(a.args.label ? { label: a.args.label } : {}),
        });
      }
      break;
    case 'set_time':
      s.setTime(parseIso(a.args.date), a.args.resolution ?? resolutionForIso(a.args.date));
      break;
    case 'return_to_live':
      s.returnToLive();
      break;
    case 'highlight_region':
      s.setHighlight(a.args.country === 'none' ? null : a.args.country);
      break;
    case 'show_events':
      s.setKindFilter(a.args.kind, a.args.categories ?? null);
      if (a.args.kind !== 'historical') s.setLayer('news', true);
      if (a.args.kind !== 'news') s.setLayer('history', true);
      break;
    case 'open_event':
      s.selectEvent(a.args.event_id);
      break;
    case 'toggle_layer':
      s.setLayer(a.args.layer, a.args.enabled);
      break;
    case 'set_display': {
      const { quality, night, city_lights: lights, diagnostics } = a.args;
      if (quality) s.setQuality(quality.toUpperCase() as QualityPreference);
      if (night !== undefined) s.setDayNight(night);
      if (lights !== undefined) {
        // City lights show on the night side only.
        if (lights) s.setDayNight(true);
        s.setNightLights(lights);
      }
      if (diagnostics !== undefined) s.setDiagnostics(diagnostics);
      if (a.args.scrolling) s.setScrolling(a.args.scrolling);
      break;
    }
    case 'set_ai_settings': {
      if (a.args.agent_mode !== undefined) s.setAiAgent(a.args.agent_mode);
      if (a.args.remember_chats === undefined && a.args.read_history === undefined) break;
      const acc = useAccount.getState();
      if (!acc.user) {
        acc.openDialog('sign-in');
        break;
      }
      // The user sees the switches change (AI tab of the account window).
      acc.showSection('ai', null);
      void account
        .saveAiSettings({
          ...(a.args.remember_chats !== undefined ? { aiMemory: a.args.remember_chats } : {}),
          ...(a.args.read_history !== undefined ? { aiReadsHistory: a.args.read_history } : {}),
        })
        .then(({ user }) => useAccount.getState().setUser(user))
        .catch(() => undefined);
      break;
    }
    case 'open_panel':
      openPanel(a.args.panel, a.args.section);
      break;
    case 'highlight_place':
      // Several in one step are marked together (applyStep).
      return markPlace(a.args).catch(() => undefined);
    case 'open_country': {
      const name = a.args.name;
      return showCountryNamed(queryClient, name)
        .then((found): LateFlight => {
          // Stood down: another country was asked for (a click on the globe, say) while the
          // borders index loaded.
          if (found === null) return null;
          if (found) return useAppStore.getState().flyRequest?.seq;
          useAppStore.getState().announce(`No country named ${name} on the map`);
          return undefined;
        })
        .catch(() => undefined);
    }
    case 'play_timeline': {
      const { playing, from, resolution, speed } = a.args;
      if (!playing) {
        s.setTimelinePlaying(false);
        break;
      }
      if (from) s.setTime(parseIso(from), resolution ?? resolutionForIso(from));
      // From LIVE it starts at the beginning, as the Play button does.
      else if (s.mode === 'live')
        s.setTime(utcMs(TEMPORAL_CONFIG.minNavigableYear), resolution ?? 'year');
      else if (resolution) s.setResolution(resolution);
      if (speed) s.setTimelineSpeed(speed);
      s.setTimelinePlaying(true);
      break;
    }
    case 'open_take_action':
      s.openTakeAction({
        eventId: a.args.event_id,
        optionId: a.args.action_option_id,
        ...(a.args.amount_usd ? { amount: a.args.amount_usd } : {}),
      });
      break;
  }
}

/** Steps applied so far: a step's view change still waiting is dropped once another begins. */
let stepsBegun = 0;

/**
 * Apply one step. Its flights set off first — some only once something has loaded: a place to
 * mark, a country or an event to open (an event opened without a fly_to is flown to) — and its
 * view changes (set_view, zoom, pan) after them, made as one: so they are made where those
 * flights arrive (GlobeController.requestView), not before them, on the view being left. One
 * still waiting when the user takes the view, or when the next answer or tour step begins, is
 * dropped.
 */
function applyStep(step: ClientAction[]): void {
  const step0 = ++stepsBegun;
  const inputs0 = globeInputs();
  const flights: Promise<LateFlight>[] = [];
  // Every flight the step's marks ask for — a city framed late by its limits too.
  const markFlights = new Set<number>();
  let view: ViewChange | undefined;
  // Places marked in one answer are framed together, not each in turn.
  const marks = step.filter((a) => a.tool === 'highlight_place');
  if (marks.length > 0)
    flights.push(
      markPlaces(
        marks.map((a) => a.args as MarkArgs),
        (seq) => markFlights.add(seq),
      ).catch(() => undefined),
    );
  for (const a of step) {
    if (a.tool === 'highlight_place') continue;
    const change = viewChangeOf(a);
    if (change) view = mergeViews(view, change);
    else {
      const flight = applyAction(a);
      if (flight) flights.push(flight);
    }
  }
  // The event left open, if the step opens several.
  const open = step.filter((a) => a.tool === 'open_event').pop();
  if (open && !step.some((a) => a.tool === 'fly_to')) {
    const id = (open.args as { event_id: string }).event_id;
    flights.push(
      api
        .event(id)
        .then(({ event }): LateFlight => {
          // Another event opened, or this one closed, meanwhile.
          if (useAppStore.getState().selectedEventId !== id) return null;
          useAppStore.getState().flyTo({
            lat: event.location.lat,
            lon: event.location.lon,
            altitudeKm: event.location.precision === 'city' ? 800 : 2200,
          });
          return useAppStore.getState().flyRequest?.seq;
        })
        .catch(() => undefined),
    );
  }
  if (!view) return;
  const change = view;
  if (flights.length === 0) {
    useAppStore.getState().requestView(change);
    return;
  }
  // The flight asked for last as the step's waits begin (its fly_to, if it has one).
  const flownBefore = useAppStore.getState().flyRequest?.seq;
  void Promise.allSettled(flights).then((done) => {
    if (stepsBegun !== step0 || globeInputs() !== inputs0) return;
    const came = done.map((r) => (r.status === 'fulfilled' ? r.value : undefined));
    const own = new Set([
      ...came.filter((seq): seq is number => typeof seq === 'number'),
      ...markFlights,
    ]);
    // The step's flights all stood down (the user moved on: cleared the mark, closed the
    // event): so does the view change. One that stood down for another of the step's own (a
    // country flown to while a mark waited) is not that.
    if (own.size === 0 && came.includes(null)) return;
    // Made where the step's last flight arrives — not where one asked for meanwhile does (an
    // event picked from the list, a search result, a later mark): then it is dropped, as the
    // step's own flight would have been.
    const latest = useAppStore.getState().flyRequest?.seq;
    if (own.size > 0 ? latest === undefined || !own.has(latest) : latest !== flownBefore) return;
    useAppStore.getState().requestView(change);
  });
}

/**
 * Narrower desktops share one card between the chat and the selected event: an answer that
 * opens an event hands the card to that event (as the mobile sheet does); Ask AI brings the
 * chat back. Later tour steps leave the card where the user put it. On wide screens the chat
 * has its own panel, so the event simply opens in the card beside it.
 */
function showOpenedEvent(step: ClientAction[]): void {
  const s = useAppStore.getState();
  if (!s.chatDocked && step.some((a) => a.tool === 'open_event')) s.setAssistantOpen(false);
}

export function runActions(raw: unknown[]): { applied: number; rejected: string[]; tour: boolean } {
  const { actions, rejected } = validateActions(raw);
  const steps = toSteps(actions);
  if (steps.length > 1) {
    useAppStore.getState().setTour({ steps, index: 0, playing: true });
    applyStep(steps[0]!);
    showOpenedEvent(steps[0]!);
    return { applied: actions.length, rejected, tour: true };
  }
  applyStep(actions);
  showOpenedEvent(actions);
  return { applied: actions.length, rejected, tour: false };
}

export function goToTourStep(index: number): void {
  const s = useAppStore.getState();
  const tour = s.tour;
  if (!tour || index < 0 || index >= tour.steps.length) return;
  s.setTour({ ...tour, index });
  applyStep(tour.steps[index]!);
}
