/**
 * Selecting dated countries (OpenHistoricalMap polities): from a click on the globe, or from
 * search. The OHM files load on first use.
 */
import { countryNearBorder, type LiveDetail } from '../globe/liveBorders';
import type { QueryClient } from '@tanstack/react-query';
import { floorTo, parseIso, toIso, type Resolution } from '@worldlens/shared';
import {
  activeOn,
  followCountry,
  polityAt,
  searchPolities,
  type OhmPolity,
  type PolityMatch,
} from '../globe/ohm';
import { ohmCoarseQuery, ohmIndexQuery, ohmSuccessionQuery } from '../hooks/useData';
import { useAppStore, type CountrySelection, type SearchPick } from '../state/store';

function dayOf(s: { mode: string; timeMs: number }): string {
  return toIso(floorTo(s.mode === 'live' ? Date.now() : s.timeMs, 'day')).slice(0, 10);
}

function currentDay(): string {
  return dayOf(useAppStore.getState());
}

/**
 * A polity as the app selects it, and as the viewing history saves it. Only the label point:
 * the index's label also holds the land the name is written on (labelLand), which a selection
 * does not use.
 */
export function toSelection(p: OhmPolity): CountrySelection {
  return {
    name: p.name,
    start: p.start,
    end: p.end,
    wikidata: p.wikidata,
    label: [p.label[0], p.label[1]],
    bbox: p.bbox,
    ways: p.ways,
  };
}

/** Camera altitude that frames a country's extent. */
function altitudeFor(c: Pick<CountrySelection, 'bbox'>): number {
  const [w, s, e, n] = c.bbox;
  const latSpan = n - s;
  const lonSpan = Math.min(e - w, 120) * Math.cos(((s + n) / 2) * (Math.PI / 180));
  return Math.min(9_000, Math.max(350, Math.max(latSpan, lonSpan) * 111 * 1.9));
}

export function flyToCountry(c: Pick<CountrySelection, 'bbox' | 'label' | 'name'>): void {
  useAppStore.getState().flyTo({
    lat: c.label[1],
    lon: c.label[0],
    altitudeKm: altitudeFor(c),
    label: c.name,
  });
}

/**
 * Country opens asked for so far: a click on the globe, a reopen from the viewing history, the
 * assistant's open_country, a search pick. All but the last may wait for the borders data (it
 * loads on first use), and only the latest may still act when it comes, whatever order its
 * files arrive in.
 */
let opens = 0;

/**
 * Begins a user's open that may wait for the borders data. The check it returns says, once the
 * data is there, whether the open may still act: no later one was asked for, and the user has
 * not opened or flown to anything else meanwhile (a search result, an event).
 */
function beginOpen(): () => boolean {
  const run = ++opens;
  const { selectedCountry, selectedEventId, flyRequest } = useAppStore.getState();
  return () => {
    const s = useAppStore.getState();
    return (
      run === opens &&
      s.selectedCountry === selectedCountry &&
      s.selectedEventId === selectedEventId &&
      s.flyRequest === flyRequest
    );
  };
}

/**
 * Clicked point → the country covering it on the date shown when it was clicked (null on open
 * sea). A click that waits for the borders data gives way to a later open, or to whatever the
 * user opened meanwhile.
 */
export async function identifyCountry(
  qc: QueryClient,
  lon: number,
  lat: number,
  fine?: Map<number, number[]>,
  live?: LiveDetail,
): Promise<void> {
  const mayAct = beginOpen();
  const day = currentDay();
  const [index, coarse] = await Promise.all([
    qc.ensureQueryData(ohmIndexQuery),
    qc.ensureQueryData(ohmCoarseQuery),
  ]);
  if (!mayAct()) return;
  const s = useAppStore.getState();
  const active = activeOn(index.polities, day);
  let p = polityAt(active, coarse.ways, lon, lat, fine);
  if (p && live && s.mode === 'live') {
    const name = countryNearBorder(live, lon, lat, p.name);
    if (name !== p.name) p = active.find((q) => q.name === name) ?? p;
  }
  if (!p) {
    if (s.selectedCountry) s.selectCountry(null);
    return;
  }
  s.openCountry(toSelection(p));
  s.announce(`${p.name}`);
}

/** "1941", "1941-04" or "1941-04-14" as the first day it names. */
const firstDay = (d: string) => (d.length === 4 ? `${d}-01-01` : d.length === 7 ? `${d}-01` : d);

/**
 * When a version ends (ms). One still in force ends after every date, yet not at Infinity: one
 * saved while in force is then nearest to the version that lasted longest, not equally far from
 * all.
 */
const endMs = (end: string | null) =>
  end === null ? Number.MAX_SAFE_INTEGER : Date.parse(firstDay(end));

/** Of versions with one start, the one that ends when the saved one does, else nearest to it. */
function endingNearest(c: CountrySelection, versions: OhmPolity[]): OhmPolity | undefined {
  const gap = (p: OhmPolity) => (p.end === c.end ? 0 : Math.abs(endMs(p.end) - endMs(c.end)));
  let best: OhmPolity | undefined;
  for (const p of versions) if (!best || gap(p) < gap(best)) best = p;
  return best;
}

/**
 * The polity a saved selection stands for, as the borders index has it now. A country in the
 * viewing history keeps the label point and way indices of the data it was saved with, and a
 * rebuild may have changed them (the Kingdom of the Netherlands' name was once over the Bay of
 * Biscay): the same version — its name and Wikidata id, or either, with its start, ending when
 * it did or nearest then (OpenHistoricalMap has two States of Burma from 1 August 1943, one for
 * 17 days and one until 1945) — else the same country's version in force on that start; null
 * if the index has neither.
 */
export function currentPolity(c: CountrySelection, polities: OhmPolity[]): OhmPolity | null {
  const sameCountry = (p: OhmPolity) =>
    c.wikidata && p.wikidata ? p.wikidata === c.wikidata : p.name === c.name;
  const sameStart = polities.filter((p) => p.start === c.start);
  const version = (same: (p: OhmPolity) => boolean) => endingNearest(c, sameStart.filter(same));
  return (
    version((p) => p.name === c.name && p.wikidata === c.wikidata) ??
    version((p) => p.name === c.name) ??
    version(sameCountry) ??
    activeOn(polities, firstDay(c.start)).find(sameCountry) ??
    null
  );
}

/** How OpenHistoricalMap writes a date: "1941", "1941-04" or "1941-04-14". */
const OHM_DATE = /^\d{4}(-\d\d){0,2}$/;

const numbers = (v: unknown, length?: number): v is number[] =>
  Array.isArray(v) &&
  (length === undefined || v.length === length) &&
  v.every((x) => typeof x === 'number' && Number.isFinite(x));

/**
 * A country as the viewing history keeps it (the selection as opened), or null. An entry saved
 * by an older or another client may lack its end or Wikidata id, read as none; it cannot lack
 * the name and start that find it in the borders index, nor the label point, extent and ways
 * that show it without the index. A label saved with the land its name is written on after the
 * point (as the index has it) reads as the point.
 */
function asSelection(d: unknown): CountrySelection | null {
  if (typeof d !== 'object' || d === null) return null;
  const { name, start, end, wikidata, label, bbox, ways } = d as Record<string, unknown>;
  if (typeof name !== 'string' || typeof start !== 'string' || !OHM_DATE.test(start)) return null;
  if (!numbers(label) || label.length < 2 || !numbers(bbox, 4) || !numbers(ways)) return null;
  return {
    name,
    start,
    end: typeof end === 'string' && OHM_DATE.test(end) ? end : null,
    wikidata: typeof wikidata === 'string' ? wikidata : null,
    label: [label[0]!, label[1]!],
    bbox: bbox as [number, number, number, number],
    ways,
  };
}

/**
 * The country a viewing-history item reopens: one opened, or one picked in a search (its
 * result); null for any other item, or one that does not hold a country (asSelection).
 */
export function savedCountry(item: {
  kind: string;
  detail: Record<string, unknown>;
}): CountrySelection | null {
  if (item.kind === 'country') return asSelection(item.detail);
  const pick = item.kind === 'search' ? (item.detail.result as SearchPick | undefined) : undefined;
  return pick?.type === 'COUNTRY' && 'country' in pick ? asSelection(pick.country) : null;
}

/**
 * A country from the viewing history, as the borders index has it now (currentPolity): its
 * period on the timeline if needed, fly, open. The index loads on first use (in LIVE mode, or
 * with borders off), so if the user opens or flies to something else meanwhile, clicks a
 * country on the globe or reopens another entry, this one is dropped instead of taking the view
 * from it.
 */
export async function reopenCountry(qc: QueryClient, saved: CountrySelection): Promise<void> {
  const mayAct = beginOpen();
  const index = await qc.ensureQueryData(ohmIndexQuery).catch(() => null);
  if (!mayAct()) return;
  const s = useAppStore.getState();
  const now = index && currentPolity(saved, index.polities);
  const c = now ? toSelection(now) : saved;
  const day = currentDay();
  if (day < c.start || (c.end !== null && day >= c.end)) {
    const res: Resolution = c.start.length >= 10 ? 'day' : c.start.length >= 7 ? 'month' : 'year';
    s.setTime(parseIso(c.start), res);
  }
  s.setLayer('borders', true);
  s.openCountry(c);
  flyToCountry(c);
  s.announce(`Showing ${c.name}`);
}

/**
 * A country by name, as on the selected date (the assistant's open_country): the version in
 * force then, else the nearest one, whose period the timeline moves into. False: no such name;
 * null: another country was asked for while the index loaded (a click on the globe, a search
 * pick, a reopen), and that one stays.
 */
export async function showCountryNamed(qc: QueryClient, name: string): Promise<boolean | null> {
  // Only a later country open makes it give way, not what else the answer does: the rest of its
  // step (an event it opens, a place it marks) is applied while this waits.
  const run = ++opens;
  const index = await qc.ensureQueryData(ohmIndexQuery);
  if (run !== opens) return null;
  const exact = name.trim().toLowerCase();
  const matches = searchPolities(index.polities, name, currentDay(), 6);
  const m = matches.find((x) => x.polity.name.toLowerCase() === exact) ?? matches[0];
  if (!m) return false;
  showCountry(m);
  return true;
}

/**
 * A search result: move the timeline into the country's period if needed, fly, select. An open
 * still waiting for the borders data (a click, a reopen, the assistant's) gives way to it.
 */
export function showCountry(m: PolityMatch): void {
  ++opens;
  const s = useAppStore.getState();
  if (!m.activeNow) {
    const res: Resolution =
      m.polity.start.length >= 10 ? 'day' : m.polity.start.length >= 7 ? 'month' : 'year';
    s.setTime(parseIso(m.polity.start), res);
  }
  const c = toSelection(m.polity);
  s.setLayer('borders', true);
  s.openCountry(c);
  flyToCountry(c);
  s.announce(`Showing ${c.name}`);
}

/**
 * Keep a selected country in step with the timeline. When the date leaves the period of the
 * selected borders, the panel and outline move to the same country's borders of that day, or
 * its successor / predecessor, or whoever holds its land (followCountry); with nothing to
 * follow, the panel closes. Returns the unsubscribe function.
 */
export function followCountriesInTime(qc: QueryClient): () => void {
  let latest = 0;
  return useAppStore.subscribe(
    (s) => [s.selectedCountry, dayOf(s)] as const,
    async ([selected, day]) => {
      if (!selected) return;
      if (selected.start <= day && (!selected.end || selected.end > day)) return;
      const run = ++latest;
      const [index, coarse, succession] = await Promise.all([
        qc.ensureQueryData(ohmIndexQuery),
        qc.ensureQueryData(ohmCoarseQuery),
        qc.ensureQueryData(ohmSuccessionQuery),
      ]);
      const s = useAppStore.getState();
      // A newer date or another selection arrived while the data loaded.
      if (run !== latest || s.selectedCountry !== selected || dayOf(s) !== day) return;
      const result = followCountry(selected, index.polities, succession, day, coarse.ways);
      if (result.kind === 'keep') return;
      if (result.kind === 'close') {
        s.selectCountry(null);
        s.announce(`${selected.name} did not exist on this date`);
        return;
      }
      const next = toSelection(result.polity);
      s.selectCountry(next);
      if (next.name !== selected.name) s.announce(`Now ${next.name}`);
    },
    { equalityFn: (a, b) => a[0] === b[0] && a[1] === b[1] },
  );
}
