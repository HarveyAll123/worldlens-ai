import { beforeEach, describe, expect, it } from 'vitest';
import { sheetTabOpen, useAppStore } from './store';

const sheet = () => {
  const s = useAppStore.getState();
  return { view: s.sheet, open: s.sheetExpanded };
};

describe('phone top-bar buttons and the bottom sheet', () => {
  beforeEach(() =>
    useAppStore.setState({
      sheet: 'events',
      sheetExpanded: false,
      selectedEventId: null,
      selectedCountry: null,
    }),
  );

  it('opens the tab of the button that was tapped', () => {
    const { toggleSheetTab } = useAppStore.getState();
    toggleSheetTab('layers');
    expect(sheet()).toEqual({ view: 'layers', open: true });
    // The events (panel) button used to reopen whatever tab was showing last: Layers.
    toggleSheetTab('events');
    expect(sheet()).toEqual({ view: 'events', open: true });
    toggleSheetTab('search');
    expect(sheet()).toEqual({ view: 'search', open: true });
  });

  it('closes the sheet when the open tab is tapped again, back to the events', () => {
    const { toggleSheetTab } = useAppStore.getState();
    toggleSheetTab('layers');
    toggleSheetTab('layers');
    expect(sheet()).toEqual({ view: 'events', open: false });
    toggleSheetTab('events');
    expect(sheet()).toEqual({ view: 'events', open: true });
    toggleSheetTab('events');
    expect(sheet()).toEqual({ view: 'events', open: false });
  });

  it('treats an open event as the Events tab', () => {
    useAppStore.getState().selectEvent('hist-battle-of-waterloo');
    const { toggleSheetTab } = useAppStore.getState();
    toggleSheetTab('events');
    expect(sheet()).toEqual({ view: 'detail', open: true });
    expect(sheetTabOpen(useAppStore.getState(), 'events')).toBe(true);
    toggleSheetTab('events');
    expect(sheet()).toEqual({ view: 'detail', open: false });
  });
});

describe('opening an event or a country the user picked', () => {
  const weimar = {
    name: 'Weimar Republic',
    start: '1918-11-09',
    end: '1933-03-23',
    wikidata: 'Q41304',
    label: [10, 51] as [number, number],
    bbox: [5.9, 47.3, 22.9, 55.1] as [number, number, number, number],
    ways: [1],
  };
  beforeEach(() =>
    useAppStore.setState({
      sheet: 'assistant',
      sheetExpanded: false,
      selectedEventId: null,
      selectedCountry: null,
      assistantOpen: true,
      chatDocked: false,
    }),
  );

  it('turns the shared card from the chat to it (it used to stay on the chat)', () => {
    useAppStore.getState().openEvent('hist-battle-of-waterloo');
    expect(useAppStore.getState().selectedEventId).toBe('hist-battle-of-waterloo');
    expect(useAppStore.getState().assistantOpen).toBe(false);
    // Phones: the sheet opens on it.
    expect(sheet()).toEqual({ view: 'detail', open: true });

    useAppStore.setState({ assistantOpen: true, sheet: 'assistant' });
    useAppStore.getState().openCountry(weimar);
    expect(useAppStore.getState().selectedCountry).toEqual(weimar);
    expect(useAppStore.getState().selectedEventId).toBeNull();
    expect(useAppStore.getState().assistantOpen).toBe(false);
    expect(sheet()).toEqual({ view: 'detail', open: true });
  });

  it('keeps the docked chat open beside the card on wide screens', () => {
    useAppStore.setState({ chatDocked: true });
    useAppStore.getState().openCountry(weimar);
    expect(useAppStore.getState().assistantOpen).toBe(true);
    useAppStore.getState().openEvent('hist-battle-of-waterloo');
    expect(useAppStore.getState().selectedCountry).toBeNull();
    expect(useAppStore.getState().assistantOpen).toBe(true);
    // A closed chat stays closed.
    useAppStore.setState({ assistantOpen: false });
    useAppStore.getState().openEvent('hist-anschluss');
    expect(useAppStore.getState().assistantOpen).toBe(false);
  });
});

describe('borders of the day on a past date', () => {
  const WATERLOO = Date.UTC(1815, 5, 18);
  const VE_DAY = Date.UTC(1945, 4, 8);
  const borders = () => useAppStore.getState().layers.borders;
  beforeEach(() => {
    useAppStore.getState().returnToLive();
    useAppStore.setState((s) => ({
      layers: { ...s.layers, borders: false, places: true },
      bordersChosen: false,
    }));
  });

  it('shows them on a past date, however it was reached, and not at LIVE', () => {
    // The timeline, a search result, a related event, the assistant: all set the time.
    useAppStore.getState().setTime(WATERLOO, 'day');
    expect(useAppStore.getState().mode).toBe('historical');
    expect(borders()).toBe(true);
    useAppStore.getState().returnToLive();
    expect(borders()).toBe(false);
    // Scrubbing back to the present is LIVE too.
    useAppStore.getState().setTime(VE_DAY, 'day');
    expect(borders()).toBe(true);
    useAppStore.getState().setTime(Date.now(), 'day');
    expect(useAppStore.getState().mode).toBe('live');
    expect(borders()).toBe(false);
  });

  it('keeps borders switched off by hand off, on every date and after LIVE', () => {
    useAppStore.getState().setTime(WATERLOO, 'day');
    useAppStore.getState().setLayer('borders', false);
    useAppStore.getState().setTime(VE_DAY, 'day');
    expect(borders()).toBe(false);
    useAppStore.getState().returnToLive();
    useAppStore.getState().setTime(WATERLOO, 'day');
    expect(borders()).toBe(false);
  });

  it('keeps borders switched on by hand at LIVE (today’s borders)', () => {
    useAppStore.getState().setLayer('borders', true);
    useAppStore.getState().setTime(WATERLOO, 'day');
    useAppStore.getState().returnToLive();
    expect(borders()).toBe(true);
  });

  it('leaves the other layers as they are, and the layers untouched while the date moves', () => {
    // Another layer set by hand does not stop the borders following the time.
    useAppStore.getState().setLayer('places', false);
    useAppStore.getState().setTime(WATERLOO, 'day');
    const layers = useAppStore.getState().layers;
    expect(layers).toMatchObject({ borders: true, places: false });
    // The same object: nothing that reads the layers re-renders while the past is scrubbed.
    useAppStore.getState().setTime(VE_DAY, 'day');
    expect(useAppStore.getState().layers).toBe(layers);
  });
});
