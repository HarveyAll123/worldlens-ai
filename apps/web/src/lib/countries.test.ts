import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { OhmIndex, OhmPolity } from '../globe/ohm';
import { ohmIndexQuery } from '../hooks/useData';
import { useAppStore, type CountrySelection } from '../state/store';
import { currentPolity, reopenCountry, toSelection } from './countries';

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
});
