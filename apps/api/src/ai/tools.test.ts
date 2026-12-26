import { describe, expect, it, vi } from 'vitest';
import {
  parseClientAction,
  toolInputJsonSchema,
  type City,
  type CityLookup,
} from '@worldlens/shared';
import { MemoryRepository } from '../data/memory-repository';
import { AGENT_SYSTEM_PROMPT, CHAT_SYSTEM_PROMPT } from './prompts';
import type { CityQuery } from '../providers/city-boundaries';
import { PlaceNameIndex } from '../providers/place-names';
import { prepareClientAction, runServerTool, type ToolContext } from './tools-impl';

const NOW = Date.parse('2026-11-10T00:00:00Z');
const ctx = (o: Partial<ToolContext> = {}): ToolContext =>
  ({ repo: new MemoryRepository(), nowMs: NOW, ...o }) as unknown as ToolContext;

describe('the assistant operates the app — never the account', () => {
  it('account settings open and point to a section; the user makes the change', async () => {
    const r = await prepareClientAction(
      'open_panel',
      { panel: 'account', section: 'password' },
      ctx({ signedIn: true }),
    );
    expect(r.action).toEqual({
      tool: 'open_panel',
      args: { panel: 'account', section: 'password' },
    });
    expect(JSON.stringify(r.result)).toMatch(/themselves/);
    // Sections belong to account settings only.
    const bad = await prepareClientAction(
      'open_panel',
      { panel: 'layers', section: 'email' },
      ctx({ signedIn: true }),
    );
    expect(bad.ok).toBe(false);
  });

  it('a guest gets the sign-in window instead of account panels or account AI settings', async () => {
    for (const panel of ['account', 'ai_settings', 'history']) {
      const r = await prepareClientAction('open_panel', { panel }, ctx());
      expect(r.action).toEqual({ tool: 'open_panel', args: { panel: 'sign_in' } });
    }
    const memory = await prepareClientAction('set_ai_settings', { remember_chats: false }, ctx());
    expect(memory.ok).toBe(false);
    expect(memory.action).toBeUndefined();
    // Chat or Agent is not an account setting.
    const chat = await prepareClientAction('set_ai_settings', { agent_mode: false }, ctx());
    expect(chat.action).toEqual({ tool: 'set_ai_settings', args: { agent_mode: false } });
    const signedIn = await prepareClientAction(
      'set_ai_settings',
      { read_history: false },
      ctx({ signedIn: true }),
    );
    expect(signedIn.action?.tool).toBe('set_ai_settings');
  });

  it('display settings, countries and the timeline are the assistant’s to change', async () => {
    const display = await prepareClientAction(
      'set_display',
      { quality: 'high', city_lights: true },
      ctx(),
    );
    expect(display.action).toEqual({
      tool: 'set_display',
      args: { quality: 'high', city_lights: true },
    });
    expect((await prepareClientAction('set_display', {}, ctx())).ok).toBe(false);
    const country = await prepareClientAction('open_country', { name: 'Ottoman Empire' }, ctx());
    expect(country.action).toEqual({ tool: 'open_country', args: { name: 'Ottoman Empire' } });
    const play = await prepareClientAction(
      'play_timeline',
      { playing: true, from: '1939-09', resolution: 'month', speed: 2 },
      ctx(),
    );
    expect(play.action?.tool).toBe('play_timeline');
    for (const from of ['1700', '2030-01-01'])
      expect((await prepareClientAction('play_timeline', { playing: true, from }, ctx())).ok).toBe(
        false,
      );
  });

  it('no tool types into, submits or deletes anything in an account', async () => {
    for (const name of [
      'change_password',
      'change_email',
      'change_username',
      'delete_account',
      'delete_history',
      'sign_out',
    ]) {
      const r = await prepareClientAction(name, {}, ctx({ signedIn: true }));
      expect(r.ok).toBe(false);
    }
  });
});

describe('marking places', () => {
  const names = {
    v: 1,
    places: [
      ['r1', 'Nile', 18.1, 30.8, 3, 'r'],
      ['l1', 'Lake Victoria', -1.2, 33, 3, 'l', 'Nyanza'],
      ['C1', 'Paris', 48.87, 2.33, 1.7, 'C'],
      ['d1', 'Sahara', 20.2, 25.2, 3, 'd'],
    ],
  };
  const index = (ok = true) =>
    new PlaceNameIndex('https://app.test/data/places/names.json', (async () =>
      ok ? Response.json(names) : new Response('', { status: 503 })) as typeof fetch);

  it('a place on the map is marked by its id and exact name; the reply says what was found', async () => {
    const r = await prepareClientAction(
      'highlight_place',
      { name: 'the Nile River', kind: 'river' },
      ctx({ places: index() }),
    );
    expect(r.action).toEqual({
      tool: 'highlight_place',
      args: { name: 'Nile', kind: 'river', id: 'r1' },
    });
    expect(JSON.stringify(r.result)).toMatch(/Nile \(river\)/);
    const lake = await prepareClientAction(
      'highlight_place',
      { name: 'Nyanza' },
      ctx({ places: index() }),
    );
    expect(lake.action?.args).toMatchObject({ name: 'Lake Victoria', id: 'l1' });
  });

  it('nothing is marked that is not on the map; "none" clears', async () => {
    const r = await prepareClientAction(
      'highlight_place',
      { name: 'Atlantis' },
      ctx({ places: index() }),
    );
    expect(r.ok).toBe(false);
    expect(r.action).toBeUndefined();
    const wrongKind = await prepareClientAction(
      'highlight_place',
      { name: 'Paris', kind: 'river' },
      ctx({ places: index() }),
    );
    expect(wrongKind.ok).toBe(false);
    const clear = await prepareClientAction('highlight_place', { name: 'none' }, ctx());
    expect(clear.action).toEqual({ tool: 'highlight_place', args: { name: 'none', kind: 'any' } });
    const down = await prepareClientAction(
      'highlight_place',
      { name: 'Paris' },
      ctx({ places: index(false) }),
    );
    expect(JSON.stringify(down.result)).toMatch(/unavailable/);
  });
});

describe('marking any city of the world', () => {
  const names = {
    v: 1,
    places: [
      ['C1', 'Paris', 48.87, 2.33, 1.7, 'C'],
      ['C2', 'Washington, D.C.', 38.9, -77.01, 1.7, 'C'],
      ['c2', 'Lensk', 60.73, 114.93, 6, 'c'],
      ['c3', 'St.  Petersburg', 59.94, 30.31, 2, 'c', 'Sankt Peterburg|Saint Petersburg'],
      ['c4', 'Vernon', 34.15, -99.27, 7, 'c'],
      ['r1', 'Amazonas', -3.1, -60, 2, 'r'],
      ['r2', 'Nile', 18.1, 30.8, 3, 'r'],
      ['p1', 'Mount Washington', 44.27, -71.3, 5, 'p'],
    ],
  };
  const places = () =>
    new PlaceNameIndex('https://app.test/data/places/names.json', (async () =>
      Response.json(names)) as typeof fetch);
  const city = (o: Partial<City> = {}): City => ({
    name: 'Bogor',
    kind: 'city',
    lat: -6.59,
    lon: 106.79,
    region: 'West Java',
    country: 'Indonesia',
    countryCode: 'id',
    osm: 'relation/14745927',
    wikidata: 'Q10409',
    boundary: {
      osm: 'relation/14745927',
      lines: [
        [
          [106.7, -6.5],
          [106.9, -6.5],
          [106.9, -6.7],
          [106.7, -6.5],
        ],
      ],
    },
    ...o,
  });
  const found = (o: Partial<City> = {}): CityLookup => ({ status: 'found', city: city(o) });
  /** The world's cities: those given, by the name asked for (as written). */
  const cities = (known: Record<string, CityLookup>) => {
    const asked: CityQuery[] = [];
    return {
      asked,
      find: async (q: CityQuery): Promise<CityLookup> => {
        asked.push(q);
        return known[q.name] ?? { status: 'none' };
      },
    };
  };
  const mark = (args: Record<string, unknown>, o: Partial<ToolContext>) =>
    prepareClientAction('highlight_place', args, ctx({ places: places(), ...o }));
  const text = (r: { result: unknown }) => JSON.stringify(r.result);

  it('a city the globe’s own names do not have is found in OpenStreetMap and marked where it is', async () => {
    const world = cities({ Bogor: found() });
    const r = await mark({ name: 'Bogor' }, { cities: world });
    expect(r.action).toEqual({
      tool: 'highlight_place',
      args: { name: 'Bogor', kind: 'city', id: 'osm-r14745927', lat: -6.59, lon: 106.79 },
    });
    expect(r.result).toMatchObject({
      resolved: 'Bogor (city, West Java, Indonesia)',
      source: 'OpenStreetMap',
    });
    expect(text(r)).toMatch(/boundary is outlined/);
    expect(world.asked).toEqual([{ name: 'Bogor' }]);
    // A city mapped as a point only: the assistant is told it is a pin, not an outline.
    const point = cities({
      Nuuk: found({
        name: 'Nuuk',
        kind: 'town',
        region: null,
        country: 'Greenland',
        osm: 'node/992046822',
        boundary: null,
      }),
    });
    const pin = await mark({ name: 'Nuuk', kind: 'city' }, { cities: point });
    expect(pin.action?.args).toMatchObject({ name: 'Nuuk', id: 'osm-n992046822' });
    expect(pin.result).toMatchObject({ resolved: 'Nuuk (town, Greenland)' });
    expect(text(pin)).toMatch(/with a pin/);
    expect(text(pin)).toMatch(/not \\"outlined\\"/);
    // Whatever the model passes as id or coordinates is not what is marked.
    const forged = await mark(
      { name: 'Bogor', id: 'C1', lat: 0, lon: 0 },
      { cities: cities({ Bogor: found() }) },
    );
    expect(forged.action?.args).toMatchObject({ id: 'osm-r14745927', lat: -6.59, lon: 106.79 });
  });

  it('a place of the globe’s own names needs no search — and its boundary is looked up for the browser', async () => {
    const paris = found({ name: 'Paris', lat: 48.85, lon: 2.35, osm: 'relation/71525' });
    const world = cities({ Paris: paris });
    const r = await mark({ name: 'Paris' }, { cities: world });
    expect(r.action?.args).toEqual({ name: 'Paris', kind: 'any', id: 'C1' });
    // Asked for by name and place: what the browser will ask for, a moment later.
    expect(world.asked).toEqual([{ name: 'Paris', at: { lat: 48.87, lon: 2.33 } }]);
    expect(text(r)).toMatch(/boundary is outlined/);
    // No boundary there: a pin, and the assistant is told so.
    const none = await mark({ name: 'Paris' }, { cities: cities({}) });
    expect(text(none)).toMatch(/with a pin/);
    // Not known in time, or not at all: "marked" is all it may say.
    for (const unknown of [
      { find: () => new Promise<CityLookup>(() => undefined) },
      { find: async (): Promise<CityLookup> => ({ status: 'unavailable' }) },
      { find: () => Promise.reject(new Error('boom')) },
    ]) {
      vi.useFakeTimers();
      const pending = mark({ name: 'Paris' }, { cities: unknown });
      await vi.advanceTimersByTimeAsync(3_000);
      const late = await pending;
      vi.useRealTimers();
      expect(late.action?.args).toMatchObject({ id: 'C1' });
      expect(text(late)).toMatch(/not known yet/);
    }
    // A river is not a city: nothing is asked of the cities, found or not.
    const rivers = cities({ Nile: found({ name: 'Nile' }) });
    const nile = await mark({ name: 'Nile' }, { cities: rivers });
    expect(nile.action?.args).toMatchObject({ id: 'r2' });
    const congo = await mark({ name: 'Congo', kind: 'river' }, { cities: rivers });
    expect(congo.ok).toBe(false);
    expect(rivers.asked).toEqual([]);
  });

  it('a name the globe matches only loosely is first looked up as the city it says', async () => {
    // "Lens" begins "Lensk" — and is a city of its own, in France.
    const lens = found({
      name: 'Lens',
      region: 'Hauts-de-France',
      country: 'France',
      osm: 'relation/117879',
    });
    const r = await mark({ name: 'Lens' }, { cities: cities({ Lens: lens }) });
    expect(r.action?.args).toMatchObject({ name: 'Lens', id: 'osm-r117879' });
    // "Mount Vernon" asked as a city is not the town of Vernon; "Washington" not the mountain.
    const vernon = found({ name: 'Mount Vernon', osm: 'relation/1' });
    const mv = await mark(
      { name: 'Mount Vernon', kind: 'city' },
      { cities: cities({ 'Mount Vernon': vernon }) },
    );
    expect(mv.action?.args).toMatchObject({ name: 'Mount Vernon', id: 'osm-r1' });
    // No such city: the closest name on the globe, as before — and said to be only that.
    for (const answer of [{ status: 'none' }, { status: 'unavailable' }] as CityLookup[]) {
      const fallback = await mark({ name: 'Lens' }, { cities: cities({ Lens: answer }) });
      expect(fallback.action?.args).toMatchObject({ name: 'Lensk', id: 'c2' });
      expect(fallback.result).toMatchObject({ exact: false, asked: 'Lens' });
      expect(text(fallback)).toMatch(/closest name/);
    }
    // A name that says it is a river, a mountain… is not looked up as a city.
    const rivers = cities({ 'Amazon River': found({ name: 'Amazon River' }) });
    const amazon = await mark({ name: 'Amazon River' }, { cities: rivers });
    expect(amazon.action?.args).toMatchObject({ name: 'Amazonas', id: 'r1' });
    expect(rivers.asked).toEqual([]);
  });

  it('a city has one mark: found in OpenStreetMap, it is still the globe’s own city if it is one', async () => {
    // "Washington" asked for as a city is not the mountain: OpenStreetMap's city of that name
    // is where the globe's own "Washington, D.C." is, so that is what is marked — by its own
    // id, and without waiting again to learn what OpenStreetMap has of it.
    const dc = found({
      name: 'Washington',
      lat: 38.895,
      lon: -77.036,
      osm: 'relation/5396194',
      boundary: {
        osm: 'relation/5396194',
        lines: [
          [
            [-77.12, 38.79],
            [-76.91, 38.79],
            [-76.91, 38.995],
            [-77.12, 38.995],
            [-77.12, 38.79],
          ],
        ],
      },
    });
    const world = cities({ Washington: dc });
    const r = await mark({ name: 'Washington', kind: 'city' }, { cities: world });
    expect(r.action?.args).toEqual({ name: 'Washington, D.C.', kind: 'city', id: 'C2' });
    expect(world.asked[0]).toEqual({ name: 'Washington' });
    expect(text(r)).toMatch(/boundary is outlined/);
    // Asked for as any place, a name the globe has for a mountain stays the mountain: towns
    // named after it are not what "Washington" or "Everest" first of all means.
    const any = cities({ Washington: dc });
    const peak = await mark({ name: 'Washington' }, { cities: any });
    expect(peak.action?.args).toMatchObject({ name: 'Mount Washington', id: 'p1' });
    expect(peak.result).not.toHaveProperty('warning');
    expect(any.asked).toEqual([]);
    // Another spelling of a city the globe has: "Saint Petersburg" is its "St.  Petersburg".
    const direct = await mark({ name: 'Saint Petersburg' }, { cities: cities({}) });
    expect(direct.action?.args).toMatchObject({ id: 'c3' });
    // "Paris, France" is Paris; a Paris elsewhere is its own city.
    const paris = found({
      name: 'Paris',
      lat: 48.85,
      lon: 2.35,
      osm: 'relation/71525',
      boundary: {
        osm: 'relation/71525',
        lines: [
          [
            [2.22, 48.81],
            [2.47, 48.81],
            [2.47, 48.91],
            [2.22, 48.91],
            [2.22, 48.81],
          ],
        ],
      },
    });
    const france = await mark(
      { name: 'Paris, France' },
      { cities: cities({ 'Paris, France': paris }) },
    );
    expect(france.action?.args).toMatchObject({ id: 'C1' });
    const texas = found({
      name: 'Paris',
      lat: 33.66,
      lon: -95.56,
      region: 'Texas',
      country: 'United States',
      osm: 'relation/115357',
    });
    const tx = await mark({ name: 'Paris, Texas' }, { cities: cities({ 'Paris, Texas': texas }) });
    expect(tx.action?.args).toMatchObject({ id: 'osm-r115357', lat: 33.66 });
    expect(tx.result).toMatchObject({ resolved: 'Paris (city, Texas, United States)' });
  });

  it('says plainly when there is no such city, and when it could not look', async () => {
    const none = await mark({ name: 'Atlantis' }, { cities: cities({}) });
    expect(none.ok).toBe(false);
    expect(none.action).toBeUndefined();
    expect(text(none)).toMatch(/No place named \\"Atlantis\\".*OpenStreetMap/);
    const down = await mark(
      { name: 'Bogor' },
      { cities: cities({ Bogor: { status: 'unavailable' } }) },
    );
    expect(down.ok).toBe(false);
    expect(text(down)).toMatch(/cannot be looked up right now/);
    const broken = await mark(
      { name: 'Bogor' },
      { cities: { find: () => Promise.reject(new Error('boom')) } },
    );
    expect(text(broken)).toMatch(/cannot be looked up right now/);
    // Without the lookup at all (it is off unless switched on): as it always was — and a
    // city of the globe's own is said to be a pin, which it then is.
    const off = await mark({ name: 'Bogor' }, {});
    expect(text(off)).toMatch(/No place named \\"Bogor\\" on WorldLens's map\./);
    const pinned = await mark({ name: 'Paris' }, {});
    expect(pinned.action?.args).toMatchObject({ id: 'C1' });
    expect(text(pinned)).toMatch(/with a pin/);
    expect(text(pinned)).not.toMatch(/OpenStreetMap|not known yet/);
  });

  it('does not keep the user waiting for a slow lookup, and looks up only so many cities an answer', async () => {
    vi.useFakeTimers();
    try {
      const slow = { find: () => new Promise<CityLookup>(() => undefined) };
      const deferred: Promise<unknown>[] = [];
      const pending = mark({ name: 'Bogor' }, { cities: slow, defer: (w) => deferred.push(w) });
      await vi.advanceTimersByTimeAsync(7_000);
      const r = await pending;
      expect(r.ok).toBe(false);
      expect(text(r)).toMatch(/cannot be looked up right now/);
      // The lookup itself was handed on, to be finished (and kept) after the answer.
      expect(deferred).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
    const world = cities({ Bogor: found(), Depok: found({ name: 'Depok', osm: 'relation/2' }) });
    const budget = { left: 1 };
    const first = await mark({ name: 'Bogor' }, { cities: world, cityLookups: budget });
    expect(first.ok).toBe(true);
    const second = await mark({ name: 'Depok' }, { cities: world, cityLookups: budget });
    expect(second.ok).toBe(false);
    expect(text(second)).toMatch(/in one answer/);
    expect(world.asked).toEqual([{ name: 'Bogor' }]);
    // The globe's own places are not counted: they need no search.
    const paris = await mark({ name: 'Paris' }, { cities: cities({}), cityLookups: budget });
    expect(paris.action?.args).toMatchObject({ id: 'C1' });
  });

  it('the model is shown what to ask for — not the fields the server fills in', () => {
    const schema = toolInputJsonSchema('highlight_place') as {
      properties: Record<string, unknown>;
    };
    expect(Object.keys(schema.properties).sort()).toEqual(['kind', 'name']);
    // The browser still gets them, checked: an action with a place's id and where it is.
    const action = parseClientAction({
      tool: 'highlight_place',
      args: { name: 'Bogor', kind: 'city', id: 'osm-r14745927', lat: -6.59, lon: 106.79 },
    });
    expect(action).toMatchObject({ ok: true, action: { args: { lat: -6.59, lon: 106.79 } } });
    expect(
      parseClientAction({ tool: 'highlight_place', args: { name: 'X', lat: 91, lon: 0 } }).ok,
    ).toBe(false);
  });
});

describe('marking a city: twins, namesakes and "Name, Where"', () => {
  const names = {
    v: 1,
    places: [
      ['C1', 'Paris', 48.87, 2.33, 1.7, 'C'],
      // Nogales, Sonora (Mexico): the globe has only this one of the twin cities.
      ['c5', 'Nogales', 31.305, -110.945, 6, 'c'],
      // Two Springfields: Massachusetts the more prominent here, then Illinois.
      ['c6', 'Springfield', 42.1, -72.59, 5, 'c'],
      ['c7', 'Springfield', 39.82, -89.65, 6, 'c'],
      // Natural Earth gives both Novgorods the other name "Novgorod".
      ['c8', 'Nizhny Novgorod', 56.335, 43.998, 5, 'c', "Gor'kiy|Nizhniy Novgorod|Novgorod"],
      ['c9', 'Velikiy Novgorod', 58.5, 31.33, 6, 'c', 'Novgorod|Nizhniy Novgorod'],
    ],
  };
  const places = () =>
    new PlaceNameIndex('https://app.test/data/places/names.json', (async () =>
      Response.json(names)) as typeof fetch);
  const square = (lon: number, lat: number, half: number): [number, number][][] => [
    [
      [lon - half, lat - half],
      [lon + half, lat - half],
      [lon + half, lat + half],
      [lon - half, lat + half],
      [lon - half, lat - half],
    ],
  ];
  const city = (
    o: Partial<City> & { name: string; lat: number; lon: number; osm: string },
  ): City => ({
    kind: 'city',
    region: null,
    country: null,
    countryCode: null,
    wikidata: null,
    boundary: null,
    ...o,
  });
  const cities = (known: Record<string, City>) => {
    const asked: CityQuery[] = [];
    return {
      asked,
      find: async (q: CityQuery): Promise<CityLookup> => {
        asked.push(q);
        const c = known[q.name];
        return c ? { status: 'found', city: c } : { status: 'none' };
      },
    };
  };
  const mark = (args: Record<string, unknown>, o: Partial<ToolContext> = {}) =>
    prepareClientAction('highlight_place', args, ctx({ places: places(), ...o }));
  const text = (r: { result: unknown }) => JSON.stringify(r.result);

  it('a twin city across a border is not taken for the one asked', async () => {
    // OpenStreetMap's Nogales, Arizona: its limits do not hold the globe's Nogales (Sonora),
    // 4 km away across the border.
    const arizona = city({
      name: 'Nogales',
      lat: 31.34,
      lon: -110.93,
      region: 'Arizona',
      osm: 'relation/111',
      boundary: { osm: 'relation/111', lines: square(-110.94, 31.365, 0.035) },
    });
    const r = await mark(
      { name: 'Nogales, Arizona', kind: 'city' },
      { cities: cities({ 'Nogales, Arizona': arizona }) },
    );
    expect(r.action?.args).toMatchObject({ name: 'Nogales', id: 'osm-r111', lat: 31.34 });
    // Sonora's own, asked by its own name and found where the globe has it: the globe's mark.
    const sonora = city({
      name: 'Nogales',
      lat: 31.31,
      lon: -110.94,
      osm: 'relation/222',
      boundary: { osm: 'relation/222', lines: square(-110.94, 31.29, 0.04) },
    });
    const own = await mark(
      { name: 'Nogales, Sonora', kind: 'city' },
      { cities: cities({ 'Nogales, Sonora': sonora }) },
    );
    expect(own.action?.args).toMatchObject({ id: 'c5' });
  });

  it('"Name, Where" without OpenStreetMap: the globe’s own city, when WorldLens can tell', async () => {
    // France's extent holds the globe's Paris: that one, no doubt about it.
    const france = await mark({ name: 'Paris, France' });
    expect(france.action?.args).toMatchObject({ id: 'C1' });
    expect(france.result).not.toHaveProperty('warning');
    // The gazetteer puts the globe's Paris in Île-de-France: there is no Paris in Texas here.
    const texas = await mark({ name: 'Paris, Texas' });
    expect(texas.ok).toBe(false);
    expect(texas.action).toBeUndefined();
    expect(text(texas)).toMatch(/no Paris in Texas/);
    // Nothing says which state either Springfield is in: the more prominent, said to be unchecked.
    const springfield = await mark({ name: 'Springfield, Illinois', kind: 'city' });
    expect(springfield.action?.args).toMatchObject({ id: 'c6' });
    expect(springfield.result).toMatchObject({ exact: false, asked: 'Springfield, Illinois' });
    expect(text(springfield)).toMatch(/does not say whether/);
  });

  it('a name two places go by settles nothing: looked up, or said to be the most prominent', async () => {
    const off = await mark({ name: 'Novgorod', kind: 'city' });
    expect(off.action?.args).toMatchObject({ id: 'c8' });
    expect(off.result).toMatchObject({ exact: false });
    expect(text(off)).toMatch(/Several places on the map go by/);
    // OpenStreetMap's Novgorod is Veliky Novgorod, whose limits hold the globe's Velikiy Novgorod.
    const veliky = city({
      name: 'Veliky Novgorod',
      lat: 58.52,
      lon: 31.27,
      osm: 'relation/333',
      boundary: { osm: 'relation/333', lines: square(31.3, 58.52, 0.1) },
    });
    const world = cities({ Novgorod: veliky });
    const on = await mark({ name: 'Novgorod', kind: 'city' }, { cities: world });
    expect(on.action?.args).toMatchObject({ id: 'c9' });
    expect(world.asked[0]).toEqual({ name: 'Novgorod' });
  });

  it('a name that says it is a valley or a river is looked up as a city only when a city is asked', async () => {
    const world = cities({
      'Moreno Valley': city({
        name: 'Moreno Valley',
        lat: 33.94,
        lon: -117.23,
        osm: 'relation/444',
      }),
    });
    const any = await mark({ name: 'Moreno Valley' }, { cities: world });
    expect(any.ok).toBe(false);
    expect(text(any)).toMatch(/kind \\"city\\"/);
    expect(world.asked).toEqual([]);
    const asCity = await mark({ name: 'Moreno Valley', kind: 'city' }, { cities: world });
    expect(asCity.action?.args).toMatchObject({ id: 'osm-r444' });
  });
});

describe('what happened in a period', () => {
  it('describes the reconstructed fronts of a date by places, as approximate', async () => {
    const r = await runServerTool('get_frontline_at_date', { date: '1942-11-18' }, ctx());
    expect(r.ok).toBe(true);
    const result = r.result as {
      available: boolean;
      fronts: Array<{
        name: string;
        certainty: string;
        side_a: string;
        held_by_side_a_near_the_line: string[];
        held_by_side_b_near_the_line: string[];
        sources: string[];
      }>;
      fronts_note: string;
    };
    expect(result.available).toBe(true);
    const east = result.fronts.find((f) => f.name === 'Eastern Front')!;
    expect(east.certainty).toBe('RECONSTRUCTED');
    expect(east.side_a).toMatch(/Axis/);
    expect(east.held_by_side_a_near_the_line.length).toBeGreaterThan(5);
    expect(east.held_by_side_b_near_the_line.length).toBeGreaterThan(5);
    expect(east.sources.length).toBeLessThanOrEqual(3);
    expect(result.fronts_note).toMatch(/approximately/);
    // No war with a front: says so, and what exists.
    const none = await runServerTool('get_frontline_at_date', { date: '1930-01-01' }, ctx());
    const empty = none.result as {
      available: boolean;
      reconstructed_fronts_exist_for: Array<{ name: string; from: string; to: string }>;
    };
    expect(empty.available).toBe(false);
    expect(empty.reconstructed_fronts_exist_for.map((f) => f.name)).toContain('Eastern Front');
    // A country held whole by another, with no front to draw, is still reported.
    const kuwait = await runServerTool('get_frontline_at_date', { date: '1990-10-01' }, ctx());
    const held = kuwait.result as {
      available: boolean;
      occupations_in_force: Array<{ occupier: string; occupied: string; from: string }>;
    };
    expect(held.available).toBe(true);
    expect(held.occupations_in_force).toEqual([
      expect.objectContaining({ occupier: 'Iraq', occupied: 'Kuwait', from: '1990-08-02' }),
    ]);
  });

  it('compares a front at two dates by the places that changed hands', async () => {
    const r = await runServerTool(
      'compare_frontlines',
      { conflict_id: 'conflict-world-war-ii', date_a: '1943-07-04', date_b: '1943-12-31' },
      ctx(),
    );
    const result = r.result as {
      a: string[];
      fronts_between_the_dates: Array<Record<string, unknown> & { name: string }>;
    };
    expect(result.a).toContain('Eastern Front (reconstructed)');
    const east = result.fronts_between_the_dates.find((f) => f.name === 'Eastern Front')!;
    const retaken = east['taken_by_Soviet Union'] as string[];
    expect(retaken).toEqual(expect.arrayContaining(['Kharkov', 'Smolensk', 'Kiev']));
  });

  it('lists a year of history, most important first; refuses before 1800 and the future', async () => {
    const r = await runServerTool('list_events', { date: '1815', kind: 'historical' }, ctx());
    const events = (r.result as { events: { title: string }[] }).events;
    expect(events.some((e) => /Waterloo/.test(e.title))).toBe(true);
    expect((r.result as { period: { span: string } }).period.span).toBe('year');
    expect((await runServerTool('list_events', { date: '1750' }, ctx())).ok).toBe(false);
    expect((await runServerTool('list_events', { date: '2027-01-01' }, ctx())).ok).toBe(false);
    const before = await runServerTool('list_events', { date: '1850', kind: 'news' }, ctx());
    expect((before.result as { note: string }).note).toMatch(/News starts in 2000/);
  });
});

describe('linked events (THEN ↔ NOW)', () => {
  it('says what each linked event is to this one, later events included', async () => {
    const r = await runServerTool(
      'get_historical_context',
      { event_id: 'hist-fall-of-berlin-wall' },
      ctx(),
    );
    const related = (
      r.result as { related: Array<{ title: string; relation: string; link: string }> }
    ).related;
    // German reunification PRECEDED_BY the Fall of the Wall: from the Wall's side it came later.
    expect(related.find((x) => x.title === 'German reunification')).toMatchObject({
      relation: 'Later development',
      link: 'it PRECEDED_BY this event',
    });
    expect(related.find((x) => x.title === 'Construction of the Berlin Wall begins')).toMatchObject(
      { relation: 'Earlier context', link: 'this event PRECEDED_BY it' },
    );
  });
});

describe('the assistant knows the app and its limits', () => {
  it('both modes: the app guide, news since 2000, and account settings it only points to', () => {
    for (const p of [AGENT_SYSTEM_PROMPT, CHAT_SYSTEM_PROMPT]) {
      expect(p).toContain("Wikipedia's Current events portal");
      expect(p).toContain('Graphics quality Auto, Low, Med or High');
      expect(p).toContain('you point and guide, you never act');
      expect(p).toMatch(/Never ask for, accept, repeat or keep a password/);
      expect(p).toMatch(/decline in one friendly sentence/);
      expect(p).toMatch(/tutor them one step at a time/);
      // Name the outlet and the actual source of its rating.
      expect(p).toMatch(/Name outlets exactly as get_event_sources gives them/);
      expect(p).toContain('actual rating_source, confidence and check date');
      expect(p).toContain('Wikidata and Wikipedia are community-edited');
      expect(p).toContain('Crosswire comparisons are approximate');
    }
    expect(AGENT_SYSTEM_PROMPT).toContain('Taking control');
    // A question about a city marks it; what shows (its boundary or a pin) is what the tool says.
    expect(AGENT_SYSTEM_PROMPT).toMatch(
      /question about a city or town .* marks it: highlight_place/,
    );
    expect(AGENT_SYSTEM_PROMPT).toMatch(
      /outlined along its boundary where city boundaries are switched on and OpenStreetMap has a verified one, otherwise pinned/,
    );
    expect(AGENT_SYSTEM_PROMPT).not.toContain('a city ringed');
    expect(AGENT_SYSTEM_PROMPT).not.toContain('switched the assistant to Chat');
    expect(CHAT_SYSTEM_PROMPT).toContain('switched the assistant to Chat');
    expect(CHAT_SYSTEM_PROMPT).not.toContain('Taking control');
  });
});
