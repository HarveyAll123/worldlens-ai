import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { buildDemoNews, HISTORICAL_EVENTS } from '@worldlens/shared/data';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OhmPolity } from '../globe/ohm';
import { ohmIndexQuery } from '../hooks/useData';
import { useAppStore } from '../state/store';
import { Participants } from './EventDetail';

const news = buildDemoNews(Date.UTC(2026, 0, 1)).events.find(
  (e) => e.id === 'demo-news-taiwan-strait-drills',
)!;
const state = useAppStore.getState;
let client: QueryClient;

beforeEach(() => {
  client = new QueryClient();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  state().openEvent(news.id);
});

afterEach(() => {
  cleanup();
  client.clear();
  useAppStore.setState(useAppStore.getInitialState(), true);
  vi.unstubAllGlobals();
});

describe('country participants', () => {
  it('flies to the clicked country, previews another without moving, and toggles the pin', () => {
    const { unmount } = render(
      <QueryClientProvider client={client}>
        <Participants e={news} />
      </QueryClientProvider>,
    );
    const china = screen.getByRole('button', { name: 'China (PRC) (scenario)' });
    const taiwan = screen.getByRole('button', { name: 'Taiwan (scenario)' });
    fireEvent.click(china);
    expect(china.getAttribute('aria-pressed')).toBe('true');
    expect(state().highlightIso3).toBe('CHN');
    expect(state().selectedEventId).toBe(news.id);
    const flight = state().flyRequest;
    expect(flight?.label).toBe('China');
    fireEvent.pointerOver(taiwan, { pointerType: 'mouse' });
    expect(state().participantPreview).toBe('TWN');
    expect(state().highlightIso3).toBe('CHN');
    expect(state().flyRequest).toBe(flight);
    fireEvent.pointerOut(taiwan);
    expect(state().participantPreview).toBeNull();
    expect(state().highlightIso3).toBe('CHN');
    fireEvent.click(china);
    expect(state().highlightIso3).toBeNull();
    expect(china.getAttribute('aria-pressed')).toBe('false');
    fireEvent.pointerOver(china, { pointerType: 'mouse' });
    unmount();
    expect(state().participantPreview).toBeNull();
  });

  it('selects the dated outlines without moving the timeline or opening a different card', () => {
    const day = Date.UTC(1941, 5, 22);
    const event = {
      ...HISTORICAL_EVENTS[0]!,
      participants: [
        { type: 'state' as const, name: 'Nazi Germany' },
        { type: 'country' as const, name: 'Soviet Union' },
        { type: 'organization' as const, name: 'France' },
        { type: 'country' as const, name: 'East Germany' },
      ],
    };
    state().setTime(day, 'day');
    state().openEvent(event.id);
    const reich: OhmPolity = {
      name: 'German Reich',
      start: '1939',
      end: '1945',
      wikidata: null,
      label: [12, 50],
      bbox: [5, 46, 25, 56],
      ways: [3, 4],
      tier: 2,
    };
    client.setQueryData(ohmIndexQuery.queryKey, {
      retrieved: '2026-10-15',
      tileDeg: 30,
      tiles: new Set<string>(),
      carried: [],
      polities: [
        { ...reich, end: '1939', start: '1930', ways: [1, 2] },
        reich,
        { ...reich, name: 'Soviet Union', ways: [5, 6] },
        { ...reich, name: 'East Germany', start: '1949', end: '1990' },
      ],
    });
    render(
      <QueryClientProvider client={client}>
        <Participants e={event} />
      </QueryClientProvider>,
    );
    expect(screen.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Nazi Germany' }));
    expect(state().highlightPolity?.ways).toEqual([3, 4]);
    expect(state().highlightIso3).toBeNull();
    expect(state().selectedEventId).toBe(event.id);
    expect(state().timeMs).toBe(day);
    expect(state().flyRequest).toMatchObject({ lat: 50, lon: 12 });
    act(() => state().returnToLive());
    expect(state().highlightPolity).toBeNull();
  });
});
