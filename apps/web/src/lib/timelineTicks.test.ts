import { describe, expect, it } from 'vitest';
import { RESOLUTIONS, trackSpan, utcMs, type Resolution } from '@worldlens/shared';
import { labelWidth, timelineTicks, type Tick } from './timelineTicks';

const NOW = utcMs(2026, 10, 30, 10, 30);

function layout(view: Resolution, centerMs: number, trackPx: number) {
  const { startMs, endMs } = trackSpan(centerMs, view, NOW);
  const ticks = timelineTicks(startMs, endMs, view, trackPx);
  const x = (t: Tick) => ((t.ms - startMs) / (endMs - startMs)) * trackPx;
  return { ticks, x, labels: ticks.map((t) => t.label) };
}

describe('timeline ticks', () => {
  // A Fold cover screen's track is ~260 px (~180 px beside "Before 1800"); desktops ~800.
  const widths = [180, 260, 400, 620, 800, 1700];
  const centers = [NOW, utcMs(1944, 6, 6), utcMs(1815, 6, 18)];

  it('keeps labels apart and on the track at every zoom and width', () => {
    for (const view of RESOLUTIONS)
      for (const center of centers)
        for (const width of widths) {
          const { ticks, x } = layout(view, center, width);
          const where = `${view} @ ${width}px around ${new Date(center).toISOString()}`;
          expect(ticks.length, where).toBeGreaterThan(0);
          expect(ticks.length, where).toBeLessThanOrEqual(10);
          ticks.forEach((t, i) => {
            expect(x(t) + labelWidth(t.label), where).toBeLessThanOrEqual(width);
            const next = ticks[i + 1];
            if (next) expect(x(next) - x(t), where).toBeGreaterThanOrEqual(labelWidth(t.label));
          });
        }
  });

  it('labels hours as times on round hours, with the date at midnight', () => {
    // Phones used to get "27 Oct 2026, 23:00 UTC" three times over in 260 px.
    const phone = layout('hour', NOW, 260);
    expect(phone.labels.slice(0, 2)).toEqual(['28 Oct', '29 Oct']);
    for (const t of phone.ticks) expect(new Date(t.ms).getUTCHours()).toBe(0);
    const desktop = layout('hour', NOW, 800);
    expect(desktop.labels).toEqual(['12:00', '28 Oct', '12:00', '29 Oct', '12:00', '30 Oct']);
    for (const t of desktop.ticks) expect(new Date(t.ms).getUTCHours() % 12).toBe(0);
  });

  it('puts days on the 1st and 15th on phones (the year at New Year), Mondays on desktops', () => {
    // 19 Nov 1939 – 20 Jan 1940; "15 Jan" would run past the end of the track.
    const phone = layout('day', utcMs(1939, 12, 20), 260);
    expect(phone.labels).toEqual(['1 Dec', '15 Dec', '1940']);
    const desktop = layout('day', utcMs(1939, 12, 20), 800);
    for (const t of desktop.ticks) expect(new Date(t.ms).getUTCDay()).toBe(1);
    expect(desktop.labels[0]).toBe('20 Nov 1939');
  });

  it('keeps the overview on round years', () => {
    expect(layout('century', NOW, 180).labels).toEqual(['1800', '1850', '1900', '1950']);
    expect(layout('century', NOW, 680).labels).toEqual([
      '1800',
      '1840',
      '1880',
      '1920',
      '1960',
      '2000',
    ]);
  });

  it('shortens month labels on phones and keeps the year at January', () => {
    expect(layout('month', utcMs(1940, 1, 1), 800).labels[0]).toMatch(/^[A-Z][a-z]{2} 19\d\d$/);
    for (const label of layout('month', utcMs(1940, 1, 1), 260).labels)
      expect(label).toMatch(/^([A-Z][a-z]{2}|[A-Z][a-z]{2} \d{4}|\d{4})$/);
  });
});

/**
 * Labels as the browser draws them: 10 px Inter with tabular figures, measured in Chromium
 * (summed this way, they matched 1,214 measured label texts of every kind the zoom levels
 * make to 0.02 px). A label starts 5 px right of its tick: the tick's 1 px line, then 4 px.
 */
const DRAWN_INSET = 5;
const DRAWN_DIGIT = 6.484375;
const DRAWN_SPACE = 2.6875; // ":" too
const DRAWN_MONTH: Record<string, number> = {
  Jan: 17.234375,
  Feb: 17.46875,
  Mar: 18.421875,
  Apr: 16.796875,
  May: 20.125,
  Jun: 17.53125,
  Jul: 14.046875,
  Aug: 18.953125,
  Sep: 18.375,
  Oct: 16.640625,
  Nov: 18.96875,
  Dec: 18.765625,
};

function drawnWidth(label: string): number {
  return label
    .split(/([ :])/)
    .filter(Boolean)
    .reduce((px, part) => {
      if (part === ' ' || part === ':') return px + DRAWN_SPACE;
      if (/^\d+$/.test(part)) return px + part.length * DRAWN_DIGIT;
      const month = DRAWN_MONTH[part];
      if (month === undefined) throw new Error(`no measured width for "${part}" in "${label}"`);
      return px + month;
    }, 0);
}

/** LIVE: the window ends now. The navigator lays labels out for its track rounded down. */
function drawnLive(view: Resolution, nowMs: number, trackWidth: number) {
  const { startMs, endMs } = trackSpan(nowMs, view, nowMs);
  return timelineTicks(startMs, endMs, view, Math.floor(trackWidth)).map((t) => {
    const left = ((t.ms - startMs) / (endMs - startMs)) * trackWidth + DRAWN_INSET;
    return { label: t.label, left, right: left + drawnWidth(t.label) };
  });
}

describe('tick labels as drawn', () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  it('never estimates a label narrower than it is drawn', () => {
    const labels = ['12:00', '1941'];
    for (const month of Object.keys(DRAWN_MONTH)) {
      labels.push(month, `${month} 1941`);
      for (const day of [1, 11]) labels.push(`${day} ${month}`, `${day} ${month} 1941`);
    }
    for (const label of labels)
      expect(labelWidth(label), label).toBeGreaterThanOrEqual(DRAWN_INSET + drawnWidth(label));
  });

  it('drops the hour label that ran past the track on a Fold inner screen', () => {
    // e2e/responsive.spec.ts at 707 px wide, 16 Dec 2026 04:29 UTC: on the 622.484 px track
    // "16 Dec" (midnight, 4.5 h before now) was kept but drawn to 623.14 px.
    const labels = drawnLive('hour', utcMs(2026, 12, 16, 4, 29), 622.484);
    expect(labels.map((l) => l.label)).toEqual(['12:00', '14 Dec', '12:00', '15 Dec', '12:00']);
    for (const l of labels) expect(l.right).toBeLessThanOrEqual(622.484);
  });

  it('keeps LIVE labels apart and on the track at the e2e widths, whatever the time', () => {
    // The track at e2e/responsive.spec.ts's screens, 320 px to 2560 px wide (it stops growing).
    const tracks = [235.484, 259.484, 290.484, 345.484, 622.484, 679.484, 795.484];
    const sweeps: Array<[Resolution, number, number, number]> = [
      // Hours through a day with the widest midnight label ("11 May") and the day that failed.
      ['hour', utcMs(2026, 5, 11), DAY, 5 * MINUTE],
      ['hour', utcMs(2026, 12, 16), DAY, 5 * MINUTE],
      ['day', utcMs(2026, 1, 1), 365 * DAY, 12 * HOUR],
    ];
    const problems: string[] = [];
    for (const width of tracks)
      for (const [view, from, span, step] of sweeps)
        for (let now = from; now < from + span; now += step) {
          const labels = drawnLive(view, now, width);
          const where = `${view} @ ${width}px, ${new Date(now).toISOString()}`;
          if (labels.length === 0) problems.push(`${where}: no labels`);
          labels.forEach((l, i) => {
            if (l.right > width) problems.push(`${where}: "${l.label}" ends at ${l.right}`);
            const before = labels[i - 1];
            if (before && l.left < before.right) problems.push(`${where}: "${l.label}" overlaps`);
          });
        }
    expect(problems.slice(0, 5)).toEqual([]);
  });
});
