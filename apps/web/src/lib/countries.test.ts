import { readFileSync } from 'node:fs';
import path from 'node:path';
import { QueryClient } from '@tanstack/react-query';
import { toIso } from '@worldlens/shared';
import { describe, expect, it } from 'vitest';
import { parseOhmIndex, type OhmIndex, type OhmPolity } from '../globe/ohm';
import { ohmIndexQuery } from '../hooks/useData';
import { useAppStore, type CountrySelection } from '../state/store';
import {
  currentPolity,
  identifyCountry,
  reopenCountry,
  savedCountry,
  showCountryNamed,
  toSelection,
} from './countries';

const polity = (
  name: string,
  start: string,
  end: string | null,
  wikidata: string | null,
  label: [number, number],
  ways: number[] = [1, 2, 3],
): OhmPolity => ({
  name,
  start,
  end,
  wikidata,
  label,
  bbox: [-70.3, 11.8, 7.2, 53.7],
  ways,
  tier: 2,
});

const index = (polities: OhmPolity[]): OhmIndex => ({
  retrieved: '2026-10-15',
  tileDeg: 30,
  tiles: new Set(),
  polities,
  carried: [],
});

// The Kingdom of the Netherlands, 1985–1996, as the index has it now, and as a signed-in user
// saved it before names moved into each country's own land: over the Bay of Biscay, with the
// way indices of that build.
const now = polity(
  'Kingdom of the Netherlands',
  '1985-12-01',
  '1996-11-01',
  'Q29999',
  [5.54, 52.55],
  [4, 5, 6],
);
const saved: CountrySelection = { ...toSelection(now), label: [-5.1, 46.2], ways: [1, 2, 3] };

describe('a country reopened from the viewing history', () => {
  it('is the same polity as the borders index has it now', () => {
    const before = polity(
      'Kingdom of the Netherlands',
      '1985-06-01',
      '1985-12-01',
      'Q29999',
      [5.54, 52.55],
    );
    expect(currentPolity(saved, [before, now])).toBe(now);
    // Renamed since: the same Wikidata id and start…
    const renamed = { ...now, name: 'Netherlands' };
    expect(currentPolity(saved, [before, renamed])).toBe(renamed);
    // …or its start moved: the same country's version in force on the saved start.
    const moved = { ...now, start: '1985-11-01' };
    expect(currentPolity(saved, [before, moved])).toBe(moved);
    expect(currentPolity(saved, [polity('Belgium', '1985-12-01', null, 'Q31', [4.6, 50.6])])).toBe(
      null,
    );
  });

  it('tells apart two versions with one name, id and start by when they end', async () => {
    // OpenHistoricalMap has the State of Burma from 1 August 1943 twice, one version ending on
    // 18 August 1943 and one on 19 August 1945. Each reopens as itself: the longer one, saved
    // in 1944, keeps the timeline where it is.
    const short = polity(
      'State of Burma',
      '1943-08-01',
      '1943-08-18',
      'Q704358',
      [96, 21.65],
      [7, 8, 9],
    );
    const long = polity(
      'State of Burma',
      '1943-08-01',
      '1945-08-19',
      'Q704358',
      [95.84, 21.63],
      [7, 8],
    );
    expect(currentPolity(toSelection(long), [short, long])).toBe(long);
    expect(currentPolity(toSelection(short), [short, long])).toBe(short);
    // An end a rebuild has moved: the version ending nearest the saved end.
    expect(currentPolity({ ...toSelection(long), end: '1945-09-02' }, [short, long])).toBe(long);
    const qc = new QueryClient();
    qc.setQueryData(ohmIndexQuery.queryKey, index([short, long]));
    useAppStore.getState().setTime(Date.UTC(1944, 2, 1), 'day');
    await reopenCountry(qc, toSelection(long));
    const s = useAppStore.getState();
    expect(s.selectedCountry).toMatchObject({ end: '1945-08-19', ways: [7, 8] });
    expect(toIso(s.timeMs).slice(0, 10)).toBe('1944-03-01');
  });

  it('flies to the label point and opens the borders the index has now', async () => {
    const qc = new QueryClient();
    qc.setQueryData(ohmIndexQuery.queryKey, index([now]));
    await reopenCountry(qc, saved);
    const s = useAppStore.getState();
    expect(s.selectedCountry).toMatchObject({ label: [5.54, 52.55], ways: [4, 5, 6] });
    expect(s.flyRequest).toMatchObject({ lon: 5.54, lat: 52.55 });
    expect(s.mode).toBe('historical');
  });

  it('opens the saved selection when the index cannot load', async () => {
    const offline = {
      ensureQueryData: () => Promise.reject(new Error('offline')),
    } as unknown as QueryClient;
    await reopenCountry(offline, saved);
    expect(useAppStore.getState().flyRequest).toMatchObject({ lon: -5.1, lat: 46.2 });
  });

  it('comes from a country opened or picked in a search, not from other entries', () => {
    const country = { kind: 'country', detail: { ...saved } };
    expect(savedCountry(country)).toEqual(saved);
    const picked = {
      kind: 'search',
      detail: { result: { type: 'COUNTRY', title: 'x', country: saved } },
    };
    expect(savedCountry(picked)).toEqual(saved);
    const battle = {
      kind: 'search',
      detail: { result: { type: 'EVENT', title: 'Battle of Waterloo' } },
    };
    expect(savedCountry(battle)).toBe(null);
    expect(savedCountry({ kind: 'search', detail: {} })).toBe(null);
    expect(savedCountry({ kind: 'event', detail: { title: 'Taiwan Strait' } })).toBe(null);
  });

  it('reopens an entry saved without an end, and passes over one it cannot show', async () => {
    // The app saves every field of a selection, but an entry from an older or another client
    // may lack its end or Wikidata id. The State of Burma saved without its end, or while it
    // was in force, comes back as the version that lasted, not the one the index lists first.
    const short = polity('State of Burma', '1943-08-01', '1943-08-18', 'Q704358', [96, 21.65]);
    const long = polity('State of Burma', '1943-08-01', '1945-08-19', 'Q704358', [95.84, 21.63]);
    const { end: _end, ...noEnd } = toSelection(long);
    const read = savedCountry({ kind: 'country', detail: noEnd });
    expect(read).toEqual({ ...toSelection(long), end: null });
    expect(currentPolity(read!, [short, long])).toBe(long);
    expect(currentPolity({ ...toSelection(long), end: null }, [short, long])).toBe(long);
    const { wikidata: _id, ...noId } = noEnd;
    expect(savedCountry({ kind: 'country', detail: noId })).toMatchObject({ wikidata: null });
    const qc = new QueryClient();
    qc.setQueryData(ohmIndexQuery.queryKey, index([short, long]));
    useAppStore.getState().setTime(Date.UTC(1944, 2, 1), 'day');
    await reopenCountry(qc, read!);
    expect(useAppStore.getState().selectedCountry).toMatchObject({ end: '1945-08-19' });
    // Nothing to find it by, or to show it with: not a country to reopen.
    for (const detail of [
      {},
      { name: 'State of Burma' },
      { ...noEnd, start: 1943 },
      { ...noEnd, label: null },
      { ...noEnd, label: [95.84] },
      { ...noEnd, ways: ['7'] },
    ])
      expect(savedCountry({ kind: 'country', detail })).toBe(null);
    const pick = { type: 'COUNTRY', title: 'State of Burma', country: { name: 'State of Burma' } };
    expect(savedCountry({ kind: 'search', detail: { result: pick } })).toBe(null);
  });

  it('reopens every country of the bundled borders index as the history stores it', () => {
    // The history keeps a country opened, or picked in a search, as JSON. Each must read back
    // as that country: the index's label points carry a third number, the land the name is
    // written on, and History once passed over every entry saved with one.
    const file = path.resolve(__dirname, '../../public/data/ohm/polities.json');
    const { polities } = parseOhmIndex(JSON.parse(readFileSync(file, 'utf8')));
    const stored = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>;
    const lost = polities.filter((p) => {
      const c = toSelection(p);
      const opened = savedCountry({ kind: 'country', detail: stored(c) });
      const result = { type: 'COUNTRY', title: p.name, country: c };
      const picked = savedCountry({ kind: 'search', detail: stored({ result }) });
      return !opened || !picked || opened.name !== p.name || picked.start !== p.start;
    });
    expect(lost.map((p) => `${p.name} ${p.start}`)).toEqual([]);
    const france = polities.find((p) => p.name === 'France' && p.end === null)!;
    expect(france.label).toHaveLength(3);
    expect(toSelection(france).label).toEqual(france.label.slice(0, 2));
    // An entry already saved with the third number reopens at its label point.
    const withLand = { ...toSelection(france), label: [2.07, 47.14, 510000] };
    expect(savedCountry({ kind: 'country', detail: stored(withLand) })).toMatchObject({
      label: [2.07, 47.14],
    });
  });

  it('gives way to what the user did while the index was loading', async () => {
    // The index loads on first use: in LIVE mode a reopen waits for it. What the user picks
    // meanwhile stays, and of two reopens only the later one acts.
    const later = () => {
      let arrive!: () => void;
      const loaded = new Promise<void>((r) => (arrive = r));
      const qc = {
        ensureQueryData: () => loaded.then(() => index([now])),
      } as unknown as QueryClient;
      return { qc, arrive };
    };
    const s = useAppStore.getState();
    s.returnToLive();
    s.selectCountry(null);
    const slow = later();
    const reopened = reopenCountry(slow.qc, saved);
    s.flyTo({ lat: 48.86, lon: 2.35, altitudeKm: 700 }); // a search pick, say
    slow.arrive();
    await reopened;
    expect(useAppStore.getState().flyRequest).toMatchObject({ lat: 48.86, lon: 2.35 });
    expect(useAppStore.getState().selectedCountry).toBe(null);
    expect(useAppStore.getState().mode).toBe('live');

    const first = later();
    const second = later();
    const belgium = polity('Belgium', '1985-12-01', null, 'Q31', [4.6, 50.6]);
    const reopens = [
      reopenCountry(first.qc, saved),
      reopenCountry(second.qc, toSelection(belgium)),
    ];
    // One load for both, so they resume in the order they were asked for.
    first.arrive();
    second.arrive();
    await Promise.all(reopens);
    expect(useAppStore.getState().selectedCountry?.name).toBe('Belgium');
  });
});

describe('country opens that wait for the borders data', () => {
  // The land around Ljubljana: Slovenia's since 25 June 1991, Yugoslavia's before. One square
  // way (index 0) of the simplified borders serves both.
  const square = [13, 45, 17, 45, 17, 47, 13, 47, 13, 45];
  const land = (name: string, start: string, end: string | null, wikidata: string) => ({
    ...polity(name, start, end, wikidata, [14.8, 46.1], [0]),
    bbox: [13, 45, 17, 47] as [number, number, number, number],
  });
  const slovenia = land('Slovenia', '1991-06-25', null, 'Q215');
  const yugoslavia = land('SFR of Yugoslavia', '1963-04-07', '1991-06-25', 'Q83286');
  const ljubljana = [14.5, 46.05] as const;

  /** The index and the simplified borders, each held back until let through. */
  const slowData = () => {
    let indexArrives!: () => void;
    let waysArrive!: () => void;
    const indexLoaded = new Promise<void>((r) => (indexArrives = r));
    const waysLoaded = new Promise<void>((r) => (waysArrive = r));
    const qc = {
      ensureQueryData: (q: { queryKey: readonly unknown[] }) =>
        q.queryKey[0] === ohmIndexQuery.queryKey[0]
          ? indexLoaded.then(() => index([now, yugoslavia, slovenia]))
          : waysLoaded.then(() => ({ ways: [square], classes: '' })),
    } as unknown as QueryClient;
    return { qc, indexArrives, waysArrive };
  };

  const live = () => {
    const s = useAppStore.getState();
    s.returnToLive();
    s.selectCountry(null);
    s.selectEvent(null);
    return useAppStore.getState().flyRequest;
  };

  it('lets a click on the globe made while a reopen waits win over it', async () => {
    // The user reopens the Netherlands (1985–1996) from the history in LIVE mode, sees nothing
    // happen while the index loads, and clicks Slovenia: Slovenia opens, as of today, and the
    // timeline and the camera stay where they were.
    const flown = live();
    const data = slowData();
    const reopened = reopenCountry(data.qc, saved);
    const clicked = identifyCountry(data.qc, ...ljubljana);
    data.waysArrive();
    data.indexArrives();
    await Promise.all([reopened, clicked]);
    const s = useAppStore.getState();
    expect(s.selectedCountry?.name).toBe('Slovenia');
    expect(s.mode).toBe('live');
    expect(s.flyRequest).toBe(flown);
  });

  it('lets a reopen asked for after a click win over the click', async () => {
    live();
    const data = slowData();
    const clicked = identifyCountry(data.qc, ...ljubljana);
    const reopened = reopenCountry(data.qc, saved);
    // The index first: the reopen could act at once, the click only once the borders come.
    data.indexArrives();
    await reopened;
    data.waysArrive();
    await clicked;
    const s = useAppStore.getState();
    expect(s.selectedCountry?.name).toBe('Kingdom of the Netherlands');
    expect(toIso(s.timeMs).slice(0, 10)).toBe('1985-12-01');
    expect(s.flyRequest).toMatchObject({ label: 'Kingdom of the Netherlands' });
  });

  it('finds the country of the date shown when the globe was clicked', async () => {
    live();
    useAppStore.getState().setTime(Date.UTC(1985, 0, 1), 'day');
    const data = slowData();
    const clicked = identifyCountry(data.qc, ...ljubljana);
    // The timeline plays on while the borders load.
    useAppStore.getState().setTime(Date.UTC(2000, 0, 1), 'day');
    data.indexArrives();
    data.waysArrive();
    await clicked;
    expect(useAppStore.getState().selectedCountry?.name).toBe('SFR of Yugoslavia');
  });

  it("drops the assistant's open_country for a country the user clicks meanwhile", async () => {
    live();
    const data = slowData();
    const asked = showCountryNamed(data.qc, 'Kingdom of the Netherlands');
    const clicked = identifyCountry(data.qc, ...ljubljana);
    data.indexArrives();
    data.waysArrive();
    expect(await asked).toBe(null);
    await clicked;
    expect(useAppStore.getState().selectedCountry?.name).toBe('Slovenia');
    expect(useAppStore.getState().mode).toBe('live');
  });
});
