import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { utcMs } from '@worldlens/shared';
import type { AccountUser } from '../lib/account';
import { useAccount } from '../state/account';
import { useAppStore } from '../state/store';
import { actionLabel } from './actionLabels';
import type { QueryClient } from '@tanstack/react-query';
import { cityLimitsQuery, placeNamesQuery, placeShapesQuery } from '../hooks/useData';
import { identifyCountry } from '../lib/countries';
import { noteGlobeInput } from '../lib/viewOwner';
import { queryClient } from '../lib/queryClient';
import {
  applyAction,
  goToTourStep,
  markPlace,
  resolutionForIso,
  runActions,
  toSteps,
  validateActions,
  viewChangeOf,
} from './actionExecutor';

describe('AI action executor', () => {
  beforeEach(() => {
    useAppStore.getState().returnToLive();
    useAppStore.getState().setTour(null);
    useAppStore.setState({ chatDocked: false, assistantOpen: false });
  });

  it('rejects malformed or unknown actions (no arbitrary execution)', () => {
    const { actions, rejected } = validateActions([
      { tool: 'fly_to', args: { lat: 23.6, lon: 120.9, altitude_km: 900 } },
      { tool: 'eval', args: { code: 'alert(1)' } },
      { tool: 'set_time', args: { date: 'tomorrow' } },
      { tool: 'fly_to', args: { lat: 999, lon: 0 } },
      'garbage',
    ]);
    expect(actions).toHaveLength(1);
    expect(rejected).toHaveLength(4);
  });

  it('enters historical mode and clamps to the navigable range', () => {
    runActions([{ tool: 'set_time', args: { date: '1815-06-18' } }]);
    const s = useAppStore.getState();
    expect(s.mode).toBe('historical');
    expect(s.timeMs).toBe(utcMs(1815, 6, 18));
    expect(s.resolution).toBe('day');
    runActions([{ tool: 'return_to_live', args: {} }]);
    expect(useAppStore.getState().mode).toBe('live');
  });

  it('a past date it sets shows that day’s borders; borders it switches off stay off', () => {
    runActions([{ tool: 'set_time', args: { date: '1815-06-18' } }]);
    expect(useAppStore.getState().layers.borders).toBe(true);
    runActions([{ tool: 'return_to_live', args: {} }]);
    expect(useAppStore.getState().layers.borders).toBe(false);
    runActions([
      { tool: 'toggle_layer', args: { layer: 'borders', enabled: false } },
      { tool: 'set_time', args: { date: '1945-05-08' } },
    ]);
    expect(useAppStore.getState().mode).toBe('historical');
    expect(useAppStore.getState().layers.borders).toBe(false);
    // The tests after this one start with borders nobody has set.
    useAppStore.setState({ bordersChosen: false });
  });

  it('turns multi-date answers into a tour', () => {
    const r = runActions([
      { tool: 'set_time', args: { date: '1935-01-13' } },
      { tool: 'open_event', args: { event_id: 'hist-saar-referendum-1935' } },
      { tool: 'set_time', args: { date: '1938-03-12' } },
      { tool: 'open_event', args: { event_id: 'hist-anschluss' } },
    ]);
    expect(r.tour).toBe(true);
    const tour = useAppStore.getState().tour!;
    expect(tour.steps).toHaveLength(2);
    expect(useAppStore.getState().selectedEventId).toBe('hist-saar-referendum-1935');
  });

  it('hands the context card to an event the answer opens, not to later tour steps', () => {
    const s = useAppStore.getState();
    s.setAssistantOpen(true);
    runActions([{ tool: 'return_to_live', args: {} }]);
    expect(useAppStore.getState().assistantOpen).toBe(true);
    runActions([{ tool: 'open_event', args: { event_id: 'hist-anschluss' } }]);
    expect(useAppStore.getState().assistantOpen).toBe(false);

    s.setAssistantOpen(true);
    runActions([
      { tool: 'set_time', args: { date: '1933' } },
      { tool: 'set_time', args: { date: '1938-03-12' } },
      { tool: 'open_event', args: { event_id: 'hist-saar-referendum-1935' } },
    ]);
    goToTourStep(1);
    expect(useAppStore.getState().selectedEventId).toBe('hist-saar-referendum-1935');
    expect(useAppStore.getState().assistantOpen).toBe(true);
  });

  it('keeps the docked chat open beside an event the answer opens (wide screens)', () => {
    useAppStore.setState({ chatDocked: true, assistantOpen: true });
    runActions([{ tool: 'open_event', args: { event_id: 'hist-anschluss' } }]);
    expect(useAppStore.getState().selectedEventId).toBe('hist-anschluss');
    expect(useAppStore.getState().assistantOpen).toBe(true);
  });

  it('opens Take Action review only (never pays)', () => {
    runActions([
      {
        tool: 'open_take_action',
        args: {
          event_id: 'demo-news-sulawesi-quake-relief',
          action_option_id: 'act-quake-relief-sandbox',
          amount_usd: 20,
        },
      },
    ]);
    expect(useAppStore.getState().takeAction).toEqual({
      eventId: 'demo-news-sulawesi-quake-relief',
      optionId: 'act-quake-relief-sandbox',
      amount: 20,
    });
  });

  it('infers resolution from ISO precision', () => {
    expect(resolutionForIso('1945')).toBe('year');
    expect(resolutionForIso('1945-05')).toBe('month');
    expect(resolutionForIso('1945-05-08')).toBe('day');
    expect(resolutionForIso('2026-10-14T09:00:00Z')).toBe('hour');
    expect(toSteps([])).toEqual([]);
  });
});

describe('opening a country (open_country)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stands down, saying nothing, for a country clicked while the index loads', async () => {
    const empty = { retrieved: '', tileDeg: 30, tiles: new Set(), polities: [] };
    let arrive!: () => void;
    const loaded = new Promise<void>((r) => (arrive = r));
    vi.spyOn(queryClient, 'ensureQueryData').mockImplementation(
      () => loaded.then(() => empty) as never,
    );
    useAppStore.getState().announce('');
    const asked = applyAction({ tool: 'open_country', args: { name: 'Atlantis' } });
    // The user clicks the globe meanwhile (open sea here).
    const sea = { ensureQueryData: () => loaded.then(() => empty) } as unknown as QueryClient;
    const clicked = identifyCountry(sea, -30, 40);
    arrive();
    await clicked;
    expect(await asked).toBe(null);
    expect(useAppStore.getState().announcement).toBe('');
    // Left alone, it says the name is not on the map.
    const alone = applyAction({ tool: 'open_country', args: { name: 'Atlantis' } });
    expect(await alone).toBe(undefined);
    expect(useAppStore.getState().announcement).toBe('No country named Atlantis on the map');
  });
});

describe('relative camera moves (zoom, pan)', () => {
  const here = { lat: 52.5, lon: 13.4, altitudeKm: 900 };

  it('a zoom or a pan changes the view about its middle (the globe keeps its tilt and heading)', () => {
    expect(viewChangeOf({ tool: 'zoom', args: { direction: 'in' } })).toEqual({ zoom: 0.4 });
    expect(viewChangeOf({ tool: 'zoom', args: { direction: 'out', factor: 4 } })).toEqual({
      zoom: 4,
    });
    // Without a distance, about half the width of the view (the globe knows it).
    expect(viewChangeOf({ tool: 'pan', args: { direction: 'north' } })).toEqual({
      pans: [{ north: 1, east: 0 }],
    });
    expect(viewChangeOf({ tool: 'pan', args: { direction: 'east', distance_km: 100 } })).toEqual({
      pans: [{ north: 0, east: 1, km: 100 }],
    });
    // Left on the screen: the globe knows which way the view faces.
    expect(viewChangeOf({ tool: 'pan', args: { direction: 'left' } })).toEqual({
      pans: [{ up: 0, right: -1 }],
    });
    expect(viewChangeOf({ tool: 'return_to_live', args: {} })).toBeNull();
  });

  it('applies to the view as it is — not a flight from the place below the camera', () => {
    useAppStore.setState({ camera: { ...here, bbox: null }, viewRequest: null });
    const fly = useAppStore.getState().flyRequest;
    runActions([{ tool: 'zoom', args: { direction: 'in', factor: 3 } }]);
    expect(useAppStore.getState().viewRequest).toMatchObject({ zoom: 1 / 3 });
    expect(useAppStore.getState().flyRequest).toBe(fly);
  });

  it('several view changes in one answer are made as one', () => {
    useAppStore.setState({ viewRequest: null });
    runActions([
      { tool: 'zoom', args: { direction: 'in', factor: 2 } },
      { tool: 'set_view', args: { perspective: '3d' } },
      { tool: 'set_view', args: { turn_degrees: 30 } },
    ]);
    expect(useAppStore.getState().viewRequest).toEqual({
      zoom: 0.5,
      perspective: '3d',
      turnDeg: 30,
      seq: expect.any(Number),
    });
    // Moves: every one kept, with a distance or without.
    runActions([
      { tool: 'pan', args: { direction: 'east' } },
      { tool: 'pan', args: { direction: 'north', distance_km: 300 } },
    ]);
    expect(useAppStore.getState().viewRequest).toEqual({
      pans: [
        { north: 0, east: 1 },
        { north: 1, east: 0, km: 300 },
      ],
      seq: expect.any(Number),
    });
  });

  it('turns and tilts the view as the compass does, after a flight asked for with it', () => {
    useAppStore.setState({ camera: { ...here, bbox: null }, viewRequest: null });
    runActions([
      { tool: 'fly_to', args: { lat: 46.5, lon: 10, altitude_km: 400 } },
      { tool: 'set_view', args: { perspective: '3d', face_north: true } },
    ]);
    const s = useAppStore.getState();
    expect(s.flyRequest).toMatchObject({ lat: 46.5, lon: 10, altitudeKm: 400 });
    // Asked for after the flight: the globe makes it where the flight arrives.
    expect(s.viewRequest).toMatchObject({ perspective: '3d', north: true });
    expect(s.viewRequest!.seq).toBeGreaterThan(s.flyRequest!.seq);
    runActions([{ tool: 'set_view', args: { turn_degrees: -45 } }]);
    expect(useAppStore.getState().viewRequest).toEqual({
      turnDeg: -45,
      seq: expect.any(Number),
    });
  });

  it('says what it did to the view', () => {
    expect(actionLabel({ tool: 'set_view', args: { perspective: '3d' } })).toBe('3D view');
    expect(actionLabel({ tool: 'set_view', args: { perspective: '2d', face_north: true } })).toBe(
      '2D view, north up',
    );
    expect(actionLabel({ tool: 'set_view', args: { turn_degrees: -90 } })).toBe('Turned 90° left');
  });
});

describe('the assistant changes settings and opens panels — the account only to point', () => {
  const user = {
    id: 'u1',
    email: 'ada@example.com',
    emailVerified: true,
    name: 'Ada',
    image: null,
    firstName: 'Ada',
    lastName: null,
    username: 'ada',
    displayUsername: 'ada',
    providers: ['credential'],
    hasPassword: true,
    usernameChangeAvailableAt: null,
    needsProfile: false,
    aiMemory: true,
    aiReadsHistory: true,
    pendingEmail: null,
  } as unknown as AccountUser;

  beforeEach(() => {
    useAccount.setState({ user: null, status: 'guest', dialog: null, panel: null, section: null });
    useAppStore.setState({
      quality: 'AUTO',
      dayNight: false,
      nightLights: false,
      diagnosticsOpen: false,
      scrolling: 'auto',
      aiAgent: true,
      timelinePlaying: false,
      timelineSpeed: 1,
    });
  });

  it('display settings: quality, night, city lights (which need night), diagnostics', () => {
    runActions([{ tool: 'set_display', args: { quality: 'high', city_lights: true } }]);
    let s = useAppStore.getState();
    expect(s.quality).toBe('HIGH');
    expect(s.dayNight).toBe(true);
    expect(s.nightLights).toBe(true);
    runActions([{ tool: 'set_display', args: { night: false, diagnostics: true } }]);
    s = useAppStore.getState();
    expect(s.dayNight).toBe(false);
    expect(s.diagnosticsOpen).toBe(true);
    runActions([{ tool: 'set_display', args: { scrolling: 'zoom' } }]);
    expect(useAppStore.getState().scrolling).toBe('zoom');
  });

  it('account panels: a guest gets sign-in; an account opens at the section, marked', () => {
    runActions([{ tool: 'open_panel', args: { panel: 'account', section: 'password' } }]);
    expect(useAccount.getState().dialog).toBe('sign-in');
    expect(useAccount.getState().panel).toBeNull();
    useAccount.setState({ user, status: 'signed-in', dialog: null });
    runActions([{ tool: 'open_panel', args: { panel: 'account', section: 'delete_account' } }]);
    expect(useAccount.getState()).toMatchObject({ panel: 'settings', section: 'delete' });
    runActions([{ tool: 'open_panel', args: { panel: 'history' } }]);
    expect(useAccount.getState()).toMatchObject({ panel: 'history', section: null });
    runActions([{ tool: 'open_panel', args: { panel: 'close' } }]);
    expect(useAccount.getState().panel).toBeNull();
  });

  it('Chat mode on request; account AI settings need an account', () => {
    runActions([{ tool: 'set_ai_settings', args: { agent_mode: false } }]);
    expect(useAppStore.getState().aiAgent).toBe(false);
    expect(useAccount.getState().dialog).toBeNull();
    runActions([{ tool: 'set_ai_settings', args: { remember_chats: false } }]);
    expect(useAccount.getState().dialog).toBe('sign-in');
  });

  it('plays the timeline from a date, at a speed, and pauses it', () => {
    runActions([
      {
        tool: 'play_timeline',
        args: { playing: true, from: '1939-09', resolution: 'month', speed: 3 },
      },
    ]);
    let s = useAppStore.getState();
    expect(s.mode).toBe('historical');
    expect(s.timeMs).toBe(utcMs(1939, 9, 1));
    expect(s.resolution).toBe('month');
    expect(s.timelinePlaying).toBe(true);
    expect(s.timelineSpeed).toBe(4);
    runActions([{ tool: 'play_timeline', args: { playing: false } }]);
    expect(useAppStore.getState().timelinePlaying).toBe(false);
    // From LIVE it starts at 1800, like the Play button.
    useAppStore.getState().returnToLive();
    runActions([{ tool: 'play_timeline', args: { playing: true } }]);
    s = useAppStore.getState();
    expect(s.timeMs).toBe(utcMs(1800));
    expect(s.timelinePlaying).toBe(true);
  });

  it('says what it did, in a few words', () => {
    const label = (raw: unknown, lookup = {}) =>
      actionLabel(validateActions([raw]).actions[0]!, lookup);
    expect(label({ tool: 'fly_to', args: { lat: 50.45, lon: 30.52, label: 'Kyiv' } })).toBe(
      'Flew to Kyiv',
    );
    expect(label({ tool: 'set_time', args: { date: '2022-02-24' } })).toBe('Went to 24 Feb 2022');
    expect(label({ tool: 'toggle_layer', args: { layer: 'frontlines', enabled: true } })).toBe(
      'Frontlines on',
    );
    expect(label({ tool: 'set_display', args: { quality: 'high', night: false } })).toBe(
      'Graphics HIGH · Night time off',
    );
    expect(label({ tool: 'set_display', args: { scrolling: 'move' } })).toBe('Scrolling Move');
    expect(
      label({ tool: 'open_panel', args: { panel: 'account', section: 'delete_account' } }),
    ).toBe('Opened Account settings · Delete account');
    expect(label({ tool: 'open_event', args: { event_id: 'x' } }, { eventTitle: 'Waterloo' })).toBe(
      'Opened “Waterloo”',
    );
    expect(
      label({ tool: 'highlight_region', args: { country: 'UKR' } }, { countryName: 'Ukraine' }),
    ).toBe('Highlighted Ukraine');
    expect(label({ tool: 'set_ai_settings', args: { agent_mode: false } })).toBe('Chat mode');
  });
});

describe('marking a place (highlight_place)', () => {
  it('marks the place the server found and flies to show all of it; "none" clears', async () => {
    queryClient.setQueryData(placeNamesQuery.queryKey, [
      { id: 'r1', name: 'Nile', lat: 18.1, lon: 30.8, minZoom: 3, kind: 'r' as const },
      { id: 'C1', name: 'Paris', lat: 48.87, lon: 2.33, minZoom: 1.7, kind: 'C' as const },
    ]);
    queryClient.setQueryData(placeShapesQuery.queryKey, {
      r1: [
        [
          [31, 30],
          [32, 15],
          [33, 0],
        ],
      ],
    });
    await markPlace({ name: 'Nile', kind: 'river', id: 'r1' });
    expect(useAppStore.getState().placeMarks).toMatchObject([
      { id: 'r1', name: 'Nile', kind: 'r' },
    ]);
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 15, lon: 32 });
    // By name when no id came (the browser finds it the same way).
    queryClient.setQueryData(PARIS.queryKey, null);
    await markPlace({ name: 'Paris' });
    // Several stay marked, each with its own × (the newest last).
    expect(useAppStore.getState().placeMarks.map((m) => m.id)).toEqual(['r1', 'C1']);
    runActions([{ tool: 'highlight_place', args: { name: 'none', kind: 'any' } }]);
    expect(useAppStore.getState().placeMarks).toEqual([]);
  });
});

const PARIS = cityLimitsQuery({ name: 'Paris', lat: 48.87, lon: 2.33 });
/** Paris proper, roughly: 18 km by 9 km. */
const PARIS_LIMITS = [
  [
    [2.22, 48.82],
    [2.47, 48.82],
    [2.47, 48.9],
    [2.22, 48.9],
    [2.22, 48.82],
  ],
];

describe('marking a city (highlight_place)', () => {
  beforeEach(() => {
    queryClient.clear();
    queryClient.setQueryData(placeNamesQuery.queryKey, [
      { id: 'C1', name: 'Paris', lat: 48.87, lon: 2.33, minZoom: 1.7, kind: 'C' as const },
    ]);
    useAppStore.getState().clearPlaceMarks(null);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  /** The API's answer for a city's limits, given once "release" is called. */
  const answerLater = (rings: number[][][] | null) => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetchMock = vi.fn(async (_url: string) => {
      await gate;
      const body = rings
        ? {
            status: 'found',
            city: {
              name: 'Paris',
              kind: 'city',
              lat: 48.85,
              lon: 2.35,
              region: 'Ile-de-France',
              country: 'France',
              countryCode: 'fr',
              osm: 'relation/71525',
              wikidata: 'Q90',
              boundary: { osm: 'relation/71525', lines: rings },
            },
          }
        : { status: 'none' };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    return { release: () => release(), fetchMock };
  };

  it('with its limits known, the camera flies once, to the view that frames them', async () => {
    queryClient.setQueryData(PARIS.queryKey, PARIS_LIMITS);
    await markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    expect(useAppStore.getState().placeMarks).toMatchObject([{ id: 'C1', kind: 'C' }]);
    const fly = useAppStore.getState().flyRequest!;
    expect(fly.lat).toBeCloseTo(48.86, 2);
    expect(fly.lon).toBeCloseTo(2.345, 3);
    expect(fly.altitudeKm).toBeLessThan(45);
  });

  it('without limits it is a pin, seen from the height a city is seen from', async () => {
    queryClient.setQueryData(PARIS.queryKey, null);
    await markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    expect(useAppStore.getState().flyRequest).toMatchObject({
      lat: 48.87,
      lon: 2.33,
      altitudeKm: 350,
    });
  });

  it('a city that is not among the globe’s own names is marked where the server found it', async () => {
    const bogor = { name: 'Bogor', kind: 'city', id: 'osm-r14745927', lat: -6.59, lon: 106.79 };
    queryClient.setQueryData(cityLimitsQuery(bogor).queryKey, null);
    const { applied, rejected } = runActions([{ tool: 'highlight_place', args: bogor }]);
    expect({ applied, rejected }).toEqual({ applied: 1, rejected: [] });
    await vi.waitFor(() => expect(useAppStore.getState().flyRequest?.lat).toBe(-6.59));
    expect(useAppStore.getState().placeMarks).toEqual([
      { id: 'osm-r14745927', name: 'Bogor', kind: 'c', lat: -6.59, lon: 106.79 },
    ]);
    // Without coordinates a name the globe does not have marks nothing.
    await markPlace({ name: 'Depok', kind: 'city' });
    expect(useAppStore.getState().placeMarks).toHaveLength(1);
    expect(useAppStore.getState().announcement).toBe('No place named Depok on the map');
    // Nor is a city of OpenStreetMap that came without its place looked up by its name among
    // the globe's own: "Paris" there is another city.
    await markPlace({ name: 'Paris', kind: 'city', id: 'osm-r115357' });
    expect(useAppStore.getState().placeMarks).toHaveLength(1);
    expect(useAppStore.getState().announcement).toBe('No place named Paris on the map');
    // Coordinates outside the globe are refused before anything is marked.
    expect(
      runActions([{ tool: 'highlight_place', args: { name: 'X', lat: 123, lon: 0 } }]).rejected,
    ).toHaveLength(1);
  });

  it('limits that come after the camera set off are framed then — if the view was left alone', async () => {
    vi.useFakeTimers();
    const api = answerLater(PARIS_LIMITS);
    const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    // The camera waits a moment for them, then goes to the city as a pin.
    await vi.advanceTimersByTimeAsync(1300);
    await marking;
    expect(api.fetchMock).toHaveBeenCalledTimes(1);
    expect(String(api.fetchMock.mock.calls[0]![0])).toContain(
      '/api/geo/city?name=Paris&lat=48.8700',
    );
    const first = useAppStore.getState().flyRequest!;
    expect(first.altitudeKm).toBe(350);
    api.release();
    await vi.advanceTimersByTimeAsync(50);
    const second = useAppStore.getState().flyRequest!;
    expect(second.seq).toBeGreaterThan(first.seq);
    expect(second.altitudeKm).toBeLessThan(45);
  });

  it('…and never behind the user’s back: not once they touched the globe, flew elsewhere or cleared the mark', async () => {
    for (const takeOver of [
      () => noteGlobeInput(),
      () => useAppStore.getState().flyTo({ lat: 0, lon: 0, altitudeKm: 5000 }),
      () => useAppStore.getState().clearPlaceMarks('C1'),
    ]) {
      vi.useFakeTimers();
      queryClient.removeQueries({ queryKey: PARIS.queryKey });
      useAppStore.getState().clearPlaceMarks(null);
      const api = answerLater(PARIS_LIMITS);
      const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
      await vi.advanceTimersByTimeAsync(1300);
      await marking;
      takeOver();
      const before = useAppStore.getState().flyRequest;
      api.release();
      await vi.advanceTimersByTimeAsync(50);
      expect(useAppStore.getState().flyRequest).toBe(before);
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('with the lookup switched off on the server, a city is a pin at once: no wait, no second try', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      async () => new Response('{"status":"unavailable","off":true}', { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    // No timer has to run out: the answer is "no limits", straight away.
    await vi.advanceTimersByTimeAsync(20);
    await marking;
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 48.87, altitudeKm: 350 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(PARIS.queryKey)).toMatchObject({
      status: 'success',
      data: null,
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a lookup that could not be made leaves the pin, and is not remembered as "no limits"', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response('{"status":"unavailable"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    // The answer is an answer: the camera sets off at once, and it is not asked again now…
    await vi.advanceTimersByTimeAsync(20);
    await marking;
    expect(useAppStore.getState().flyRequest!.altitudeKm).toBe(350);
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // …but it is not "no limits" either: the next mark of the city asks again.
    expect(queryClient.getQueryData(PARIS.queryKey)).toBeUndefined();
    expect(queryClient.getQueryState(PARIS.queryKey)?.status).toBe('error');
    // A request that failed on the way is tried once more.
    queryClient.removeQueries({ queryKey: PARIS.queryKey });
    const broken = vi.fn(async () => {
      throw new TypeError('network');
    });
    vi.stubGlobal('fetch', broken);
    const again = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    await vi.advanceTimersByTimeAsync(3000);
    await again;
    expect(broken).toHaveBeenCalledTimes(2);
  });

  it('the same place twice in one answer is one mark, seen as one', async () => {
    queryClient.setQueryData(PARIS.queryKey, null);
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
    ]);
    await vi.waitFor(() => expect(useAppStore.getState().flyRequest?.lat).toBe(48.87));
    expect(useAppStore.getState().placeMarks).toHaveLength(1);
    // From the height a city is seen from — not "several cities", framed from 30 km.
    expect(useAppStore.getState().flyRequest!.altitudeKm).toBe(350);
    expect(useAppStore.getState().announcement).toBe('Marked Paris');
  });

  it('a flight asked for while the camera waits for the limits is the later word', async () => {
    vi.useFakeTimers();
    const api = answerLater(PARIS_LIMITS);
    const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    await vi.advanceTimersByTimeAsync(300);
    // Meanwhile the user opens an event elsewhere (or a later mark flies).
    useAppStore.getState().flyTo({ lat: 10, lon: 20, altitudeKm: 800 });
    const theirs = useAppStore.getState().flyRequest;
    await vi.advanceTimersByTimeAsync(1000);
    await marking;
    api.release();
    await vi.advanceTimersByTimeAsync(50);
    // Paris is marked; the camera stays where the user sent it, now and when the limits come.
    expect(useAppStore.getState().placeMarks.map((m) => m.id)).toEqual(['C1']);
    expect(useAppStore.getState().flyRequest).toBe(theirs);
    expect(useAppStore.getState().announcement).toBe('Marked Paris');
  });

  it('…and so is a view change asked for meanwhile (a later answer’s set_view)', async () => {
    vi.useFakeTimers();
    const api = answerLater(PARIS_LIMITS);
    const fly = useAppStore.getState().flyRequest;
    const marking = markPlace({ name: 'Paris', kind: 'city', id: 'C1' });
    await vi.advanceTimersByTimeAsync(300);
    useAppStore.getState().requestView({ perspective: '3d' });
    await vi.advanceTimersByTimeAsync(1000);
    await marking;
    api.release();
    await vi.advanceTimersByTimeAsync(50);
    expect(useAppStore.getState().flyRequest).toBe(fly);
  });

  it('a set_view of the same answer is made where the mark’s flight arrives, not before it', async () => {
    queryClient.setQueryData(PARIS.queryKey, PARIS_LIMITS);
    useAppStore.setState({ viewRequest: null });
    const before = useAppStore.getState().flyRequest?.seq ?? 0;
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'set_view', args: { perspective: '3d' } },
    ]);
    // Not yet: the mark is still finding its place.
    expect(useAppStore.getState().viewRequest).toBeNull();
    await vi.waitFor(() => expect(useAppStore.getState().viewRequest).not.toBeNull());
    const s = useAppStore.getState();
    expect(s.flyRequest!.seq).toBeGreaterThan(before);
    expect(s.flyRequest!.lat).toBeCloseTo(48.86, 2);
    // Asked for after the flight: the globe makes it where the flight arrives.
    expect(s.viewRequest!.seq).toBeGreaterThan(s.flyRequest!.seq);
    expect(s.viewRequest).toMatchObject({ perspective: '3d' });
  });

  it('…and dropped if the user takes the view meanwhile', async () => {
    queryClient.setQueryData(PARIS.queryKey, PARIS_LIMITS);
    useAppStore.setState({ viewRequest: null });
    const before = useAppStore.getState().flyRequest?.seq ?? 0;
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'set_view', args: { perspective: '3d' } },
    ]);
    noteGlobeInput();
    await vi.waitFor(() => expect(useAppStore.getState().flyRequest!.seq).toBeGreaterThan(before));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(useAppStore.getState().viewRequest).toBeNull();
  });

  it('…or flies elsewhere meanwhile (an event picked from the list): not made where that lands', async () => {
    vi.useFakeTimers();
    const api = answerLater(PARIS_LIMITS);
    useAppStore.setState({ viewRequest: null });
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'zoom', args: { direction: 'in', factor: 6 } },
    ]);
    await vi.advanceTimersByTimeAsync(300);
    useAppStore.getState().flyTo({ lat: 35.7, lon: 139.7, altitudeKm: 800 });
    const theirs = useAppStore.getState().flyRequest;
    await vi.advanceTimersByTimeAsync(1500);
    api.release();
    await vi.advanceTimersByTimeAsync(50);
    expect(useAppStore.getState().flyRequest).toBe(theirs);
    expect(useAppStore.getState().viewRequest).toBeNull();
  });

  it('…or clears the mark meanwhile', async () => {
    vi.useFakeTimers();
    const api = answerLater(PARIS_LIMITS);
    useAppStore.setState({ viewRequest: null });
    const fly = useAppStore.getState().flyRequest;
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'set_view', args: { perspective: '3d' } },
    ]);
    await vi.advanceTimersByTimeAsync(300);
    useAppStore.getState().clearPlaceMarks(null);
    await vi.advanceTimersByTimeAsync(1500);
    api.release();
    await vi.advanceTimersByTimeAsync(50);
    expect(useAppStore.getState().flyRequest).toBe(fly);
    expect(useAppStore.getState().viewRequest).toBeNull();
  });

  /** The API answering by address: each city's limits once released, an event at once. */
  const routes = () => {
    const gates = new Map<string, () => void>();
    const held = new Map<string, Promise<void>>();
    const gate = (key: string) => {
      if (!held.has(key)) held.set(key, new Promise<void>((r) => gates.set(key, r)));
      return held.get(key)!;
    };
    const city = (name: string, lat: number, lon: number) => ({
      status: 'found',
      city: {
        name,
        kind: 'city',
        lat,
        lon,
        region: 'France',
        country: 'France',
        countryCode: 'fr',
        osm: 'relation/71525',
        wikidata: 'Q90',
        boundary: {
          osm: 'relation/71525',
          lines: [
            [
              [lon - 0.1, lat - 0.05],
              [lon + 0.1, lat - 0.05],
              [lon + 0.1, lat + 0.05],
              [lon - 0.1, lat + 0.05],
              [lon - 0.1, lat - 0.05],
            ],
          ],
        },
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/api/events/')) {
          await gate('event');
          return new Response(
            JSON.stringify({
              event: { id: 'e1', location: { lat: 50.68, lon: 4.41, precision: 'city' } },
              actions: [],
            }),
            { status: 200 },
          );
        }
        const name = url.includes('Lyon') ? 'Lyon' : 'Paris';
        await gate(name);
        const body = name === 'Lyon' ? city('Lyon', 45.76, 4.84) : city('Paris', 48.86, 2.35);
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );
    return { release: (key: string) => (void gate(key), gates.get(key)!()) };
  };

  it('a view change is made where the step’s own flight lands, though one of its own overtook its mark', async () => {
    vi.useFakeTimers();
    const api = routes();
    api.release('event');
    useAppStore.setState({ viewRequest: null });
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'open_event', args: { event_id: 'e1' } },
      { tool: 'zoom', args: { direction: 'in' } },
    ]);
    await vi.advanceTimersByTimeAsync(1500);
    // The event flew first; the mark, overtaken by it, stood down — the zoom is made there.
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 50.68, lon: 4.41 });
    expect(useAppStore.getState().viewRequest).toMatchObject({ zoom: 0.4 });
    expect(useAppStore.getState().viewRequest!.seq).toBeGreaterThan(
      useAppStore.getState().flyRequest!.seq,
    );
  });

  it('…and where the mark’s late framing lands, if that came last', async () => {
    vi.useFakeTimers();
    const api = routes();
    useAppStore.setState({ viewRequest: null });
    runActions([
      { tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } },
      { tool: 'open_event', args: { event_id: 'e1' } },
      { tool: 'set_view', args: { perspective: '3d' } },
    ]);
    // The pin's flight (no limits yet), then the limits and the framing; the event is closed
    // before it loads.
    await vi.advanceTimersByTimeAsync(1300);
    api.release('Paris');
    await vi.advanceTimersByTimeAsync(50);
    const framed = useAppStore.getState().flyRequest!;
    expect(framed.altitudeKm).toBeLessThan(45);
    useAppStore.getState().selectEvent(null);
    api.release('event');
    await vi.advanceTimersByTimeAsync(50);
    expect(useAppStore.getState().flyRequest).toBe(framed);
    expect(useAppStore.getState().viewRequest).toMatchObject({ perspective: '3d' });
  });

  it('a later answer’s mark is not taken away by an earlier mark framed late', async () => {
    vi.useFakeTimers();
    queryClient.setQueryData(placeNamesQuery.queryKey, [
      { id: 'C1', name: 'Paris', lat: 48.87, lon: 2.33, minZoom: 1.7, kind: 'C' as const },
      { id: 'C2', name: 'Lyon', lat: 45.76, lon: 4.84, minZoom: 2, kind: 'C' as const },
    ]);
    const api = routes();
    useAppStore.setState({ viewRequest: null });
    runActions([{ tool: 'highlight_place', args: { name: 'Paris', kind: 'city', id: 'C1' } }]);
    await vi.advanceTimersByTimeAsync(1300);
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 48.87, lon: 2.33 });
    runActions([
      { tool: 'highlight_place', args: { name: 'Lyon', kind: 'city', id: 'C2' } },
      { tool: 'set_view', args: { perspective: '3d' } },
    ]);
    await vi.advanceTimersByTimeAsync(300);
    // Paris's limits come while Lyon waits for its own: Paris is not framed now.
    api.release('Paris');
    await vi.advanceTimersByTimeAsync(1000);
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 45.76, lon: 4.84 });
    expect(useAppStore.getState().viewRequest).toMatchObject({ perspective: '3d' });
  });

  it('a mark with nothing to fly to leaves the view change to the view as it is', async () => {
    useAppStore.setState({ viewRequest: null });
    const fly = useAppStore.getState().flyRequest;
    runActions([
      { tool: 'highlight_place', args: { name: 'Nowhere at all', kind: 'any' } },
      { tool: 'zoom', args: { direction: 'out' } },
    ]);
    await vi.waitFor(() => expect(useAppStore.getState().viewRequest).toMatchObject({ zoom: 2.5 }));
    expect(useAppStore.getState().flyRequest).toBe(fly);
  });
});
