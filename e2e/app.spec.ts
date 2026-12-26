import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { mockPayPalSdk, openApp } from './helpers';

test.describe('globe, time and events', () => {
  test('starts the globe in LIVE mode with a real UTC clock', async ({ page }) => {
    await openApp(page);
    const live = page.getByTestId('live-status');
    await expect(live).toContainText('LIVE');
    await expect(live).toContainText(/\d{1,2} [A-Z]{3} \d{4}/);
    await expect(live).toContainText(/\d{2}:\d{2}:\d{2} UTC/);
    const first = await live.innerText();
    await page.waitForTimeout(1500);
    expect(await live.innerText()).not.toBe(first); // the clock ticks
    await expect(page.getByTestId('globe').locator('canvas')).toBeVisible();
  });

  test('shows "Before 1800 — Coming Soon" and never goes before 1800', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('coming-soon')).toHaveText('Before 1800 — Coming Soon');
    const slider = page.getByTestId('timeline-track');
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('historical-status')).toContainText('Historical');
    await expect(page.getByTestId('historical-time')).toHaveText('1800');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('historical-time')).toHaveText('1800');
    await expect(slider).toHaveAttribute('aria-valuetext', '1800');
  });

  test('keyboard timeline navigation and Return to Live', async ({ page }) => {
    await openApp(page);
    const slider = page.getByTestId('timeline-track');
    await slider.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.getByTestId('historical-time')).toHaveText('1810');
    await page.getByTestId('return-to-live').click();
    await expect(page.getByTestId('live-status')).toBeVisible();
    await slider.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    await expect(page.getByTestId('live-status')).toBeVisible();
  });

  test('selecting a current (demo) event shows summary, sources and perspectives', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    await expect(page.getByTestId('demo-banner')).toContainText('DEMO');
    await expect(page.getByTestId('source-coverage')).toContainText('Pacific Wire (demo)');
    const spectrum = page.getByTestId('political-spectrum');
    await expect(spectrum).toContainText('Illustrative (demo)');
    const count = spectrum.getByRole('button', { name: 'Center-right · 1 publisher' });
    const matches = spectrum.getByTestId('spectrum-coverage');
    await count.click();
    await expect(count).toHaveAttribute('aria-expanded', 'true');
    await expect(matches).toContainText('Island Times (demo)');
    await expect(matches).toContainText("Tokyo 'closely monitoring' drills");
    await expect(matches).not.toContainText('Pacific Wire (demo)');
    await count.click();
    await expect(count).toHaveAttribute('aria-expanded', 'false');
    await expect(matches).toHaveCount(0);
    // Who reported it and where they are based; a country shows on the globe, outlined.
    const coverage = page.getByTestId('coverage-perspectives');
    await expect(coverage.getByTestId('coverage-publisher').first()).toBeVisible();
    await expect(coverage).toContainText('Pacific Wire (demo)');
    const country = coverage.getByTestId('coverage-country').first();
    await expect(country).toHaveAttribute('aria-pressed', 'false');
    await country.click();
    await expect(country).toHaveAttribute('aria-pressed', 'true');
    await country.click();
    await expect(country).toHaveAttribute('aria-pressed', 'false');
    await expect(coverage).toContainText('Illustrative rating (demo)');
    await page.getByTestId('compare-framing').click();
    await expect(page.getByTestId('source-framing')).toContainText('Differences in framing');
    await expect(page.getByTestId('source-framing')).toContainText(/claim|allegation/i);
    await expect(page.getByTestId('historical-context')).toContainText(
      'Third Taiwan Strait Crisis',
    );
  });

  test('clicking a participant marks its country and keeps the news card open', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    const taiwan = page.getByTestId('participant-country').filter({ hasText: 'Taiwan' });
    const china = page.getByTestId('participant-country').filter({ hasText: 'China' });
    const selection = page.getByTestId('mark-chip');
    await taiwan.click();
    await expect(taiwan).toHaveAttribute('aria-pressed', 'true');
    await expect(selection).toContainText('Taiwan');
    await china.focus();
    await page.keyboard.press('Enter');
    await expect(china).toHaveAttribute('aria-pressed', 'true');
    await expect(taiwan).toHaveAttribute('aria-pressed', 'false');
    await expect(selection).toContainText('China');
    await china.click();
    await expect(selection).toHaveCount(0);
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    await expect(page.getByTestId('live-status')).toContainText('LIVE');
  });

  test('THEN ↔ NOW moves both the timeline and the globe', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Scarborough' }).click();
    await page.getByTestId('context-item').filter({ hasText: 'arbitration' }).click();
    await expect(page.getByTestId('historical-time')).toHaveText('12 JUL 2016');
    await expect(page.getByTestId('event-title')).toContainText('arbitration');
  });

  async function mockNewsStory(
    page: Page,
    title: string,
    category: 'society' | 'disaster',
    rating: 'UNRATED' | 'MIXED',
    politicalRelevance: boolean,
  ) {
    const id = 'news-spectrum-sample';
    const demo = '/api/events/demo-news-taiwan-strait-drills';
    const loaded = await (await page.request.get(demo)).json();
    const coverage = await (await page.request.get(demo + '/sources')).json();
    const event = {
      ...loaded.event,
      id,
      title,
      category,
      participants: [],
      tags: [],
      whyItMatters: undefined,
      isDemo: false,
      articleCount: 1,
      sourceCount: 1,
      summary: title,
    };
    const source = {
      ...coverage.sources[0],
      id: 'test-paper',
      isDemo: false,
      name: 'Example Gazette',
      rating: { ...coverage.sources[0].rating, illustrative: false, value: rating },
    };
    const article = {
      ...coverage.articles[0],
      sourceId: source.id,
      headline: title,
      snippet: undefined,
      isDemo: false,
      url: 'https://example.org/news',
    };
    await page.route('**/api/events?*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          events: [{ ...event, politicalRelevance, publisherSpectrum: { [rating]: 1 } }],
          total: 1,
        },
      });
    });
    await page.route('**/api/events/' + id, (route) =>
      route.fulfill({ json: { event, actions: [] } }),
    );
    await page.route('**/api/events/' + id + '/sources', (route) =>
      route.fulfill({
        json: {
          ...coverage,
          eventId: id,
          isDemo: false,
          sources: [source],
          articles: [article],
          places: {},
        },
      }),
    );
    await page.route('**/api/events/' + id + '/context', (route) =>
      route.fulfill({ json: { related: [] } }),
    );
    return { id, source, article };
  }

  test('earthquake news keeps its sources and skips political labels and AI spectrum requests', async ({
    page,
  }) => {
    const title = 'Magnitude 5.2 earthquake shakes the east coast overnight';
    // A mixed publisher normally triggers a framing request on a political story.
    const { source, article } = await mockNewsStory(page, title, 'disaster', 'MIXED', false);
    const requests: string[] = [];
    await page.route('**/api/news/spectrum', (route) => {
      requests.push(...route.request().postDataJSON().ids);
      return route.fulfill({ json: { readings: {} } });
    });
    await openApp(page);
    const row = page.getByTestId('event-list-item').filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByTestId('news-spectrum-row')).toHaveCount(0);
    await row.click();
    const sources = page.getByTestId('source-coverage');
    const perspectives = page.getByTestId('coverage-perspectives');
    await expect(sources.getByRole('link', { name: title })).toHaveAttribute('href', article.url);
    await expect(perspectives).toContainText(source.name);
    await expect(page.getByTestId('political-spectrum')).toHaveCount(0);
    await expect(
      page.getByTestId('section-index').getByRole('button', { name: 'Spectrum' }),
    ).toHaveCount(0);
    await expect(sources).not.toContainText(/Mixed|Unrated/i);
    await expect(perspectives).not.toContainText(/Mixed|Unrated|Rating method/i);
    await expect(perspectives.getByTestId('coverage-rating')).toHaveCount(0);
    // Allow a mistakenly queued request to reach the 90 ms batching deadline.
    await page.waitForTimeout(180);
    expect(requests).toEqual([]);
  });

  test('a news row and its card share the verified AI estimate for an unrated outlet', async ({
    page,
  }) => {
    const title = 'City council votes to fund a new bus route';
    const { id, source, article } = await mockNewsStory(page, title, 'society', 'UNRATED', true);
    const batches: string[][] = [];
    await page.route('**/api/news/spectrum', (route) => {
      batches.push(route.request().postDataJSON().ids);
      return route.fulfill({
        json: {
          readings: {
            [id]: {
              position: 'CENTER',
              method: 'ai',
              model: 'gemini-test',
              confidence: 'low',
              basis: 'headline',
              articleId: article.id,
              sourceCount: 1,
              textCount: 1,
              quote: 'votes to fund a new bus route',
              reason: 'The headline reports a vote without endorsing the decision.',
            },
          },
        },
      });
    });
    await openApp(page);
    const row = page.getByTestId('event-list-item').filter({ hasText: title });
    await expect(row.getByTestId('news-spectrum-row')).toContainText(
      'AI framing · Center · low confidence',
    );
    await row.click();
    const estimate = page.getByTestId('framing-estimate');
    await expect(estimate).toContainText('Low confidence');
    await expect(estimate).toContainText('“votes to fund a new bus route”');
    await expect(estimate).toContainText('without endorsing the decision');
    await expect(estimate.getByRole('link')).toHaveAttribute('href', article.url);
    await expect(page.getByTestId('coverage-unrated')).toContainText('No documented');
    await page.getByRole('button', { name: 'Unrated · 1 publisher' }).click();
    const matches = page.getByTestId('spectrum-coverage');
    await expect(matches).toContainText(source.name);
    await expect(matches.getByRole('link', { name: title })).toHaveAttribute('href', article.url);
    expect(batches).toEqual([[id]]);
  });
});

test.describe('history and search', () => {
  test('search "Waterloo" opens the historical event with a Wikipedia link', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('search-input').fill('Waterloo');
    await expect(page.getByTestId('search-result').first()).toContainText('Battle of Waterloo');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('historical-time')).toHaveText('18 JUN 1815');
    await expect(page.getByTestId('event-title')).toHaveText('Battle of Waterloo');
    await expect(page.getByTestId('political-spectrum')).toContainText('no linked news coverage');
    const link = page.getByTestId('learn-more').getByRole('link', { name: /Read on Wikipedia/ });
    await expect(link).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Battle_of_Waterloo');
    // Wikipedia is unreachable in CI: the curated summary still shows (history provider failure).
    await expect(page.getByTestId('event-detail')).toContainText('Wellington');
    const prussia = page
      .getByTestId('participant-country')
      .filter({ hasText: 'Kingdom of Prussia' });
    await prussia.click();
    await expect(page.getByTestId('mark-chip')).toContainText('Kingdom of Prussia');
    await expect(page.getByTestId('historical-time')).toHaveText('18 JUN 1815');
    await expect(page.getByTestId('event-title')).toHaveText('Battle of Waterloo');
    await page.getByTestId('mark-chip-clear').click();
    await expect(prussia).toHaveAttribute('aria-pressed', 'false');
  });

  test('a campaign without a confirmed day stays searchable', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('search-input').fill('Baltic Sea campaigns');
    await page.getByTestId('search-result').filter({ hasText: 'Baltic Sea campaigns' }).click();
    await expect(page.getByTestId('event-title')).toHaveText('Baltic Sea campaigns');
    await expect(page.getByTestId('event-detail')).toContainText('No confirmed day');
    await expect(page.locator('[data-event-id="wd-Q2005006"]')).toHaveCount(0);
  });

  test('a day lists only what was happening on it (18 June 1815)', async ({ page }) => {
    // Jumps instead of flights.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    // The globe loads after the page: a flight asked for before it is there goes nowhere.
    await page.waitForFunction(
      () =>
        ((
          window as unknown as {
            __worldlens?: { diagnostics?: () => { framesRendered: number } };
          }
        ).__worldlens?.diagnostics?.().framesRendered ?? 0) > 0,
      null,
      { timeout: 60_000 },
    );
    const goTo = (day: [number, number, number]) =>
      page.evaluate(
        new Function(
          'd',
          `return (async () => {
            const url = performance.getEntriesByType('resource').map((e) => e.name)
              .find((n) => n.includes('/src/state/store.ts'));
            const { useAppStore } = await import(/* @vite-ignore */ url);
            const s = useAppStore.getState();
            // Far out, so the list is not narrowed to the view (Vienna, Louisiana).
            s.flyTo({ lat: 35, lon: -30, altitudeKm: 16000 });
            s.setTime(Date.UTC(d[0], d[1] - 1, d[2]), 'day');
          })()`,
        ) as (d: [number, number, number]) => Promise<void>,
        day,
      );
    const list = page.getByTestId('event-list');
    await goTo([1815, 6, 18]);
    await expect(page.getByTestId('historical-time')).toHaveText('18 JUN 1815');
    await expect(list).toContainText('Battle of Waterloo');
    await expect(list).toContainText('Siege of Gaeta'); // 28 May – 8 August 1815
    // Closed on 9 June; and sieges of 9–18 January and of 30 June – 12 August 1815 that were
    // dated only "1815", and so listed on every day of it.
    await expect(list).not.toContainText('Congress of Vienna');
    await expect(list).not.toContainText('Siege of Fort St. Philip');
    await expect(list).not.toContainText('Siege of Valenciennes');
    // Waterloo and Wavre are on the Belgian front. The siege of Gaeta
    // is in the list but has no reconstructed front in Italy on this day.
    await expect(list).toContainText('Battle of Wavre');
    const marked = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __worldlens: { diagnostics: () => { visibleEvents: number } };
            }
          ).__worldlens.diagnostics().visibleEvents,
      );
    const listed = await list.getByTestId('event-list-item').count();
    expect(listed).toBe(3);
    await expect.poll(marked).toBe(2);
    await page.getByTestId('layers-button').click();
    const other = page.getByTestId('setting-other-battles');
    await other.locator('..').click();
    await expect(other).toBeChecked();
    await expect.poll(marked).toBe(listed);
    await page.keyboard.press('Escape');
    await goTo([1815, 1, 10]);
    await expect(page.getByTestId('historical-time')).toHaveText('10 JAN 1815');
    await expect(list).toContainText('Siege of Fort St. Philip');
    await expect(list).not.toContainText('Battle of Waterloo');
  });

  test('news since 2000: its own group under the rest; a pick goes to its day', async ({
    page,
  }) => {
    // The test API has no Wikipedia: the bar's past-news answers are stubbed in the browser.
    const id = 'wnews-2011-03-14-0123456789ab';
    const title =
      'A hydrogen explosion damages a reactor building at the nuclear plant in Ōkuma, Japan.';
    const time = { start: '2011-03-14T00:00:00Z', precision: 'day', approximate: false };
    const location = {
      name: 'Ōkuma, Japan',
      lat: 37.4,
      lon: 141.03,
      precision: 'city',
      countryCode: 'JPN',
      confidence: 0.8,
    };
    const event = {
      id,
      kind: 'news',
      isDemo: false,
      title,
      summary: title,
      category: 'disaster',
      tags: ['Fukushima Daiichi nuclear disaster'],
      time,
      location,
      extraLocations: [],
      participants: [],
      references: [
        {
          title: 'Current events, 2011-03-14',
          url: 'https://en.wikipedia.org/wiki/Portal:Current_events/2011_March_14',
          publisher: 'Wikipedia',
          kind: 'encyclopedia',
          license: 'CC BY-SA 4.0',
        },
      ],
      importance: 2,
      confidence: 0.9,
      articleCount: 1,
      sourceCount: 1,
      hasTakeAction: false,
      provenance: { provider: 'wikipedia', retrievedAt: '2026-11-10T00:00:00Z' },
      updatedAt: '2011-03-14T00:00:00Z',
    };
    const searched: string[] = [];
    await page.route('**/api/config', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as { news: Record<string, unknown> };
      await route.fulfill({ response: res, json: { ...body, news: { ...body.news, past: true } } });
    });
    await page.route('**/api/search/past?*', async (route) => {
      searched.push(new URL(route.request().url()).searchParams.get('q')!);
      await route.fulfill({
        json: {
          available: true,
          results: [
            {
              type: 'NEWS',
              id,
              title,
              subtitle: location.name,
              lat: location.lat,
              lon: location.lon,
              altitude: 250_000,
              time,
              eventId: id,
              isDemo: false,
              score: 9,
            },
          ],
        },
      });
    });
    await page.route(`**/api/events/${id}`, (route) =>
      route.fulfill({ json: { event, actions: [] } }),
    );
    await openApp(page);
    await page.getByTestId('search-input').fill('Fukushima');
    await expect(page.getByTestId('search-past-heading')).toHaveText('News since 2000 · Wikipedia');
    const past = page.getByTestId('search-result-past');
    await expect(past).toContainText('hydrogen explosion');
    await expect(past).toContainText('14 Mar 2011 · Ōkuma, Japan');
    // One search after typing pauses, not one per letter.
    expect(searched).toEqual(['Fukushima']);
    await past.click();
    await expect(page.getByTestId('historical-time')).toHaveText('14 MAR 2011');
    await expect(page.getByTestId('event-title')).toContainText('hydrogen explosion');
  });

  test('keyboard search: "/" focuses, "Berlin 1945" moves to 1945', async ({ page }) => {
    await openApp(page);
    await page.locator('body').click({ position: { x: 600, y: 400 } });
    await page.keyboard.press('/');
    await expect(page.getByTestId('search-input')).toBeFocused();
    await page.keyboard.type('Berlin 1945');
    await expect(page.getByTestId('search-result').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('historical-time')).toHaveText('1945');
  });

  /** The Fall of the Berlin Wall's card, opened from search: its THEN ↔ NOW rows. */
  async function berlinWallLinks(page: Page, o: { phone?: boolean } = {}) {
    await openApp(page);
    if (o.phone) await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByTestId('search-input').fill('Berlin Wall');
    await page
      .getByTestId('search-result')
      .filter({ hasText: 'Fall of the Berlin Wall' })
      .first()
      .click();
    // Phones: the pick steps the sheet down so the flight shows; its handle opens the card.
    if (o.phone) await page.getByTestId('sheet-handle').click();
    await expect(page.getByTestId('event-title')).toHaveText('Fall of the Berlin Wall');
    return page.getByTestId('historical-context').getByTestId('context-item');
  }

  /**
   * German reunification (3 Oct 1990) is linked as "reunification PRECEDED_BY the fall of the
   * Wall" (9 Nov 1989): on the Wall's card that reads the other way round. It was labelled
   * "Earlier context".
   */
  async function expectLaterAndEarlier(links: Locator) {
    const reunification = links.filter({ hasText: 'German reunification' });
    await expect(reunification).toContainText('3 Oct 1990 · Later development');
    await expect(reunification).not.toContainText('Earlier context');
    await expect(links.filter({ hasText: 'Construction of the Berlin Wall begins' })).toContainText(
      '13 Aug 1961 · Earlier context',
    );
  }

  test('THEN ↔ NOW labels a link from the card’s side: a later event is not earlier context', async ({
    page,
  }) => {
    await expectLaterAndEarlier(await berlinWallLinks(page));
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('THEN ↔ NOW labels in the sheet: a later event is not earlier context', async ({
      page,
    }) => {
      await expectLaterAndEarlier(await berlinWallLinks(page, { phone: true }));
    });

    test('results open under the field when typing starts as the sheet opens', async ({ page }) => {
      // The search is answered at once, and the sheet grows for 3 s instead of 300 ms, so the
      // results surely come while it moves. The list stayed where the field was then: on a
      // fast connection, at the foot of the screen with a row or two showing.
      const answer = await (await page.request.get('/api/search?q=Berlin')).text();
      await page.route('**/api/search?*', (route) =>
        route.fulfill({ contentType: 'application/json', body: answer }),
      );
      await openApp(page);
      await page.addStyleTag({
        content: '#bottom-sheet { transition-duration: 3000ms !important; }',
      });
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      const field = page.getByTestId('search-input');
      await field.fill('Berlin');
      const list = page.getByTestId('search-results');
      await expect(list).toBeVisible();
      // The list showed while the sheet was still on its way up (the field ends at 388 px)…
      expect((await field.boundingBox())!.y).toBeGreaterThan(400);
      const sheet = page.getByTestId('bottom-sheet');
      const sheetTop = async () => (await sheet.boundingBox())!.y;
      await expect.poll(sheetTop, { timeout: 10_000 }).toBeLessThan(320);
      // …and once the sheet is open it sits 8 px under the field.
      await expect
        .poll(async () => {
          const f = (await field.boundingBox())!;
          return Math.round((await list.boundingBox())!.y - (f.y + f.height));
        })
        .toBe(8);
    });
  });
});

test.describe('borders of the day', () => {
  type Check = {
    names: number;
    countries: number;
    countryNames: string[];
    countryOverlaps: { name: string; with: string }[];
  };
  /** Where the globe's names are written now (GlobeController.labelCheck). */
  const labelCheck = (page: Page) =>
    page.evaluate(
      () =>
        (
          window as unknown as { __worldlens?: { labelCheck?: () => Check } }
        ).__worldlens?.labelCheck?.() ?? {
          names: 0,
          countries: 0,
          countryNames: [],
          countryOverlaps: [],
        },
    );
  /** A day and a view, set through the store as a link would (HIGH quality: the most names). */
  const showAt = async (
    page: Page,
    time: number,
    view: { lat: number; lon: number; altitudeKm: number },
  ) => {
    await page.evaluate(
      new Function(
        'arg',
        `return (async () => {
          const url = performance.getEntriesByType('resource').map((e) => e.name)
            .find((n) => n.includes('/src/state/store.ts'));
          const { useAppStore } = await import(/* @vite-ignore */ url);
          const s = useAppStore.getState();
          s.setQuality('HIGH');
          s.setTime(arg.time, 'day');
          s.flyTo(arg.view);
        })()`,
      ) as (arg: { time: number; view: typeof view }) => Promise<void>,
      { time, view },
    );
    await expect
      .poll(async () => (await labelCheck(page)).countries, { timeout: 30_000 })
      .toBeGreaterThan(0);
  };
  /** Opens the app with jumps instead of flights (the view settles at once), names loaded. */
  const openForNames = async (page: Page) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    // The globe loads after the page: place names once it has.
    await expect
      .poll(async () => (await labelCheck(page)).names, { timeout: 30_000 })
      .toBeGreaterThan(0);
  };
  /** No country's name written over another's (one painted frame may still be the last view's). */
  const noCountryOverlaps = (page: Page) =>
    expect
      .poll(async () => (await labelCheck(page)).countryOverlaps, { timeout: 5_000 })
      .toEqual([]);

  test('a past date shows its borders by itself; switched off, they stay off', async ({ page }) => {
    await openApp(page);
    const button = page.getByTestId('layers-button');
    const menu = page.getByRole('dialog', { name: 'Layers and settings' });
    const borders = page.getByTestId('layer-borders');
    const bordersOn = async (on: boolean) => {
      await button.click();
      await expect(menu).toBeVisible();
      await expect(borders).toBeChecked({ checked: on });
      await button.click();
      await expect(menu).toBeHidden();
    };
    // LIVE: today's borders are there to switch on.
    await bordersOn(false);
    // A search that leads into the past shows that day's borders, and the menu says so.
    await page.getByTestId('search-input').fill('Waterloo');
    await expect(page.getByTestId('search-result').first()).toContainText('Battle of Waterloo');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('historical-time')).toHaveText('18 JUN 1815');
    await bordersOn(true);
    // Back at LIVE they go again.
    await page.getByTestId('return-to-live').click();
    await expect(page.getByTestId('live-status')).toBeVisible();
    await bordersOn(false);
    // The timeline into the past: on again. Switched off there, they stay off on other dates.
    const track = page.getByTestId('timeline-track');
    await track.focus();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('historical-time')).toHaveText('1800');
    await button.click();
    await expect(borders).toBeChecked();
    await menu.getByText('Borders', { exact: true }).click();
    await expect(borders).not.toBeChecked();
    await button.click();
    await track.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.getByTestId('historical-time')).toHaveText('1810');
    await bordersOn(false);
  });

  test('two countries named on one spot get one name, not two written over each other', async ({
    page,
  }) => {
    await openForNames(page);
    // 1 January 1950 over the Solomon Islands: OpenHistoricalMap maps the British Western
    // Pacific Territories over the Protectorate, and both are named at the islands' heart.
    await showAt(page, Date.UTC(1950, 0, 1), { lat: -9.6, lon: 160, altitudeKm: 2500 });
    expect((await labelCheck(page)).countryOverlaps).toEqual([]);
  });

  test('neighbours’ names do not run into each other on a wide view', async ({ page }) => {
    await openForNames(page);
    // The day of Waterloo over Europe: the United Kingdom's name ran into the Netherlands',
    // Oldenburg's into Hanover's, Hesse's into Saxony's, the Papal States' into Tuscany's.
    await showAt(page, Date.UTC(1815, 5, 18), { lat: 48, lon: 9, altitudeKm: 3200 });
    await noCountryOverlaps(page);
    // The name with more land stands, whatever its bbox (the Netherlands' runs to Aruba).
    expect((await labelCheck(page)).countryNames).toContain(
      'United Kingdom of Great Britain and Ireland',
    );
  });

  test('New Spain is named on Mexico in 1800, not over Comancheria', async ({ page }) => {
    await openForNames(page);
    // Its mainland part then ran to Louisiana, and the heart of it was in Comancheria, which
    // OpenHistoricalMap maps over it: the two names were written over each other there.
    await showAt(page, Date.UTC(1800, 0, 1), { lat: 30, lon: -100, altitudeKm: 7000 });
    await noCountryOverlaps(page);
    const { countryNames } = await labelCheck(page);
    expect(countryNames).toContain('Viceroyalty of New Spain');
    expect(countryNames).toContain('Comancheria');
  });

  test.describe('phones', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('a past date shows its borders, and the Layers tab says so', async ({ page }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Search' }).click();
      await page.getByTestId('search-input').fill('Waterloo');
      await expect(page.getByTestId('search-result').first()).toContainText('Battle of Waterloo');
      await page.keyboard.press('Enter');
      // Phones show the date in the timeline (the top bar has only Return to Live).
      await expect(page.getByTestId('navigator-date')).toHaveText('18 JUN 1815');
      await expect(page.getByTestId('historical-status')).toBeVisible();
      await page.getByTestId('layers-button').click();
      await expect(page.getByTestId('layers-panel')).toBeVisible();
      await expect(page.getByTestId('layer-borders')).toBeChecked();
    });

    test('neighbours’ names do not run into each other on a narrow screen', async ({ page }) => {
      await openForNames(page);
      // Long names on a narrow screen: the United Kingdom's ran into the Netherlands' on the
      // day the Berlin Wall fell, and half of western Europe's on the day of Waterloo.
      await showAt(page, Date.UTC(1815, 5, 18), { lat: 48, lon: 9, altitudeKm: 3200 });
      await noCountryOverlaps(page);
      await showAt(page, Date.UTC(1989, 10, 9), { lat: 50.5, lon: 2, altitudeKm: 3500 });
      await noCountryOverlaps(page);
      expect((await labelCheck(page)).countryNames).toContain('United Kingdom');
    });
  });
});

test.describe('place names and clusters', () => {
  /** The app's store (Vite serves one instance of each module). */
  const store = `
    const url = performance.getEntriesByType('resource').map((e) => e.name)
      .find((n) => n.includes('/src/state/store.ts'));
    const { useAppStore } = await import(/* @vite-ignore */ url);`;

  test('loads detailed present-day borders only at close zoom and returns to dated lines', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const tiles: string[] = [];
    let overview = false;
    page.on('response', (r) => {
      if (r.ok() && r.url().endsWith('/live-borders/fills.json')) overview = true;
      if (r.ok() && /live-borders\/\d+_\d+\.json/.test(r.url())) tiles.push(r.url());
    });
    await openApp(page);
    await page.waitForFunction(() => '__worldlens' in window);
    expect(tiles).toHaveLength(0);
    await page.evaluate(
      new Function(`return (async()=>{ ${store}
      const s=useAppStore.getState();
      s.setQuality('MEDIUM');
      s.setLayer('borders',true);
      s.flyTo({lat:45,lon:56,altitudeKm:150});
    })()`) as () => Promise<void>,
    );
    const credit = page.locator('a[href*="terraecore/world-administrative-boundaries"]');
    await expect(credit.first()).toBeVisible({ timeout: 30000 });
    await expect.poll(() => tiles.length).toBeGreaterThan(0);
    await expect.poll(() => overview).toBe(true);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const w = window as unknown as {
            __worldlens: { diagnostics(): { territoryTiles: number } };
          };
          return w.__worldlens.diagnostics().territoryTiles;
        }),
      )
      .toBeGreaterThan(0);
    expect(tiles.length).toBeLessThan(15);
    await page.evaluate(
      new Function(`return (async()=>{ ${store}
      useAppStore.getState().setTime(Date.parse('1988-05-01T12:00Z'),'day');
    })()`) as () => Promise<void>,
    );
    await expect(credit).toHaveCount(0);
  });

  test('cities, rivers, seas and mountains are named — never over events or each other', async ({
    page,
  }) => {
    // Jumps instead of flights: each view settles at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    type Check = { names: number; obstacles: number; overlaps: { name: string; with: string }[] };
    // The globe loads after the page: no names until it has.
    const check = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __worldlens?: { labelCheck?: () => Check } }
          ).__worldlens?.labelCheck?.() ?? { names: 0, obstacles: 0, overlaps: [] },
      );
    await expect.poll(async () => (await check()).names, { timeout: 30_000 }).toBeGreaterThan(0);
    const views = [
      { lat: 22, lon: 60, altitudeKm: 19_000 },
      { lat: 47, lon: 10, altitudeKm: 2500 },
      { lat: 35, lon: 105, altitudeKm: 5000 },
      { lat: 40, lon: -95, altitudeKm: 4000 },
      { lat: 30, lon: 31, altitudeKm: 1200 },
      { lat: 51.5, lon: -0.1, altitudeKm: 300 },
    ];
    for (const v of views) {
      await page.evaluate(
        new Function(
          'v',
          `return (async () => { ${store} useAppStore.getState().flyTo(v); })()`,
        ) as (v: unknown) => Promise<void>,
        v,
      );
      await page.waitForTimeout(1500);
      const c = await check();
      expect(c.names, `names at ${JSON.stringify(v)}`).toBeGreaterThan(0);
      expect(c.overlaps, `overlaps at ${JSON.stringify(v)}`).toEqual([]);
    }
    // Off in the settings: no names.
    await page.evaluate(
      new Function(
        `return (async () => { ${store} useAppStore.getState().setLayer('places', false); })()`,
      ) as () => Promise<void>,
    );
    await expect.poll(async () => (await check()).names).toBe(0);
  });

  test("a front's name is never written over a place name", async ({ page }) => {
    // Jumps instead of flights: the view settles at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    type Check = { names: number; fronts: number; overlaps: { name: string; with: string }[] };
    const check = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __worldlens?: { labelCheck?: () => Check } }
          ).__worldlens?.labelCheck?.() ?? { names: 0, fronts: 0, overlaps: [] },
      );
    await expect.poll(async () => (await check()).names, { timeout: 30_000 }).toBeGreaterThan(0);
    const views = [
      // Today over Korea: the demarcation line's name was written over Sokcho.
      { day: null, view: { lat: 38, lon: 127, altitudeKm: 1200 }, fronts: 1 },
      // 1 November 1918 over Europe: the Italian Front's name over the Alps, the Serbian and
      // Macedonian fronts' over Bucharest.
      { day: Date.UTC(1918, 10, 1, 12), view: { lat: 47, lon: 15, altitudeKm: 4500 }, fronts: 3 },
    ];
    for (const v of views) {
      await page.evaluate(
        new Function(
          'v',
          `return (async () => { ${store}
            const s = useAppStore.getState();
            if (v.day !== null) s.setTime(v.day, 'day');
            s.flyTo(v.view); })()`,
        ) as (v: unknown) => Promise<void>,
        v,
      );
      await expect
        .poll(async () => (await check()).fronts, { timeout: 30_000 })
        .toBeGreaterThanOrEqual(v.fronts);
      await page.waitForTimeout(1500);
      const c = await check();
      expect(c.names, `names at ${JSON.stringify(v.view)}`).toBeGreaterThan(0);
      expect(c.overlaps, `overlaps at ${JSON.stringify(v.view)}`).toEqual([]);
    }
  });

  test('names stay sharp when the globe is rendered below the screen’s resolution', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    // The globe loads after the page. One canvas inside it, as ever: the names' canvas lies
    // over the globe, not in it.
    await expect(page.getByTestId('globe').locator('canvas')).toHaveCount(1, { timeout: 30_000 });
    // The lowest quality renders the 3D picture at a fraction of the screen's pixels.
    await page.evaluate(
      new Function(
        `return (async () => { ${store} useAppStore.getState().setQuality('LOW'); })()`,
      ) as () => Promise<void>,
    );
    const canvases = () =>
      page.evaluate(() => {
        const names = document.querySelector<HTMLCanvasElement>('[data-testid="place-names"]')!;
        const globe = document.querySelector<HTMLCanvasElement>('[data-testid="globe"] canvas')!;
        const pixels = names.getContext('2d')!.getImageData(0, 0, names.width, names.height).data;
        let solid = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! > 250) solid++;
        return {
          names: names.width,
          globe: globe.width,
          full: Math.round(names.clientWidth * Math.min(3, window.devicePixelRatio)),
          solid,
        };
      });
    // Names are drawn — letters with solid pixels — on a canvas of their own…
    await expect
      .poll(async () => (await canvases()).solid, { timeout: 30_000 })
      .toBeGreaterThan(200);
    const c = await canvases();
    // …that has every pixel of the screen, while the globe's own canvas has fewer.
    expect(c.names).toBe(c.full);
    expect(c.globe).toBeLessThan(c.names);
  });

  test('event titles are on the sharp text layer too, and a click on one opens its event', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    type Title = { id: string; text: string; x: number; y: number; width: number; height: number };
    const titles = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __worldlens?: { eventTitles?: () => Title[] } }
          ).__worldlens?.eventTitles?.() ?? [],
      );
    await expect.poll(async () => (await titles()).length, { timeout: 30_000 }).toBeGreaterThan(0);
    // Let the first view settle: titles are placed again when it has.
    await page.waitForTimeout(1500);
    const title = (await titles())[0]!;
    const globe = (await page.getByTestId('globe').boundingBox())!;
    const at = {
      x: globe.x + title.x + title.width / 2,
      y: globe.y + title.y + title.height / 2,
    };
    // Its plate is drawn there, on the canvas over the globe (it used to be a label inside the
    // 3D picture — soft on a screen with one pixel per CSS pixel): dark and see-through under
    // the letters, which are opaque.
    const pixels = await page.evaluate(({ x, y, width, height }) => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="place-names"]')!;
      const k = canvas.width / canvas.clientWidth;
      const data = canvas
        .getContext('2d')!
        .getImageData(
          Math.round(x * k),
          Math.round(y * k),
          Math.round(width * k),
          Math.round(height * k),
        ).data;
      let plate = 0;
      let letters = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! > 250 && data[i]! > 200) letters++;
        else if (data[i + 3]! > 100 && data[i]! < 60) plate++;
      }
      return { plate, letters, total: data.length / 4 };
    }, title);
    expect(pixels.plate).toBeGreaterThan(pixels.total * 0.4);
    expect(pixels.letters).toBeGreaterThan(40);
    // A click on it opens the event, as a click on its marker does.
    await page.mouse.click(at.x, at.y);
    await expect(page.getByTestId('event-title')).toContainText(
      title.text.replace(/…$/, '').slice(0, 16),
    );
  });

  test('marking a place: shown, named under the top bar, cleared with ×', async ({ page }) => {
    await openApp(page);
    await page.evaluate(async () => {
      const url = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((n) => n.includes('/src/ai/actionExecutor.ts'))!;
      const ex = (await import(/* @vite-ignore */ url)) as {
        runActions: (raw: unknown[]) => unknown;
      };
      ex.runActions([{ tool: 'highlight_place', args: { name: 'Nile', kind: 'river' } }]);
    });
    const chip = page.getByTestId('mark-chip');
    await expect(chip).toContainText('Nile');
    await expect(chip).toContainText('river');
    await page.getByTestId('mark-chip-clear').click();
    await expect(chip).toHaveCount(0);
  });

  test('the Kyiv marker follows the city even when stepping within a month', async ({ page }) => {
    await openApp(page);
    const go = (iso: string) =>
      page.evaluate(
        new Function(
          'iso',
          `return (async () => { ${store}
        useAppStore.getState().setTime(Date.parse(iso), 'month'); })()`,
        ) as (date: string) => Promise<void>,
        iso,
      );
    const marker = page.locator('[data-event-id="wd-Q700960"]');
    await go('1943-11-06');
    await expect(marker).toHaveCount(1);
    await go('1943-11-07');
    await expect(marker).toHaveCount(0);
    await go('1943-11-03');
    await expect(marker).toHaveCount(1);
    await go('1943-11-02');
    await expect(marker).toHaveCount(0);
  });

  test('dated actions within a year leave a gap between attacks', async ({ page }) => {
    await openApp(page);
    const go = (iso: string) =>
      page.evaluate(
        new Function(
          'iso',
          `return (async () => { ${store}
        useAppStore.getState().setTime(Date.parse(iso),'year'); })()`,
        ) as (date: string) => Promise<void>,
        iso,
      );
    const marker = page.locator('[data-event-id="wd-Q5507369"]');
    await go('1864-10-09');
    await expect(marker).toHaveCount(1);
    await go('1864-10-10');
    await expect(marker).toHaveCount(0);
    await go('1864-10-14');
    await expect(marker).toHaveCount(1);
  });

  test('explores the Afghan front and optionally shows other battle sites', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.getByTestId('layers-button').click();
    const select = page.getByTestId('front-coverage');
    await expect(select).toBeVisible();
    await select.selectOption('afghanistan-2021');
    const state = async () =>
      page.evaluate(
        new Function(`return (async()=>{ ${store}
      const s=useAppStore.getState();
      return [new Date(s.timeMs).toISOString().slice(0,10),s.showOffFrontBattles,s.flyRequest?.lon];
    })()`) as () => Promise<[string, boolean, number]>,
      );
    await expect.poll(async () => (await state()).slice(0, 2)).toEqual(['2021-08-12', false]);
    const other = page.getByTestId('setting-other-battles');
    await other.locator('..').click();
    await expect(other).toBeChecked();
    await select.selectOption('korean-war');
    await expect.poll(async () => (await state()).slice(0, 2)).toEqual(['1950-09-16', true]);
  });

  test('a war year: countries are filled with colour and the fronts are drawn', async ({
    page,
  }) => {
    await openApp(page);
    // Fills are off at the lowest graphics quality (the test browser's software renderer).
    await page.evaluate(
      new Function(
        `return (async () => { ${store}
          const s = useAppStore.getState();
          s.setQuality('MEDIUM');
          s.setTime(Date.parse('1942-11-18T12:00:00Z'), 'day'); })()`,
      ) as () => Promise<void>,
    );
    // The globe may still be starting: no diagnostics yet reads as nothing drawn.
    const drawn = () =>
      page.evaluate(() => {
        const d = (
          window as unknown as {
            __worldlens?: {
              diagnostics: () => {
                territories: number;
                warZones: number;
                frontlines: number;
                territoryTiles: number;
              };
            };
          }
        ).__worldlens?.diagnostics();
        return d
          ? {
              territories: d.territories,
              warZones: d.warZones,
              frontlines: d.frontlines,
              tiles: d.territoryTiles,
            }
          : null;
      });
    await expect
      .poll(
        async () => {
          const d = await drawn();
          // Countries, war zones (with the occupations in force), fronts — and tiles painted.
          return !!d && d.territories > 100 && d.warZones >= 4 && d.frontlines >= 4 && d.tiles > 0;
        },
        { timeout: 45_000 },
      )
      .toBe(true);
    // Back in LIVE there is no past date to colour and no reconstructed front.
    await page.getByTestId('return-to-live').first().click();
    await expect.poll(async () => (await drawn())?.territories, { timeout: 20_000 }).toBe(0);
  });

  test('a marked city: its boundary close up, a pin from far out, gone with ×', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The city lookup is answered here — the tests never ask OpenStreetMap. Lyon has limits
    // (some 10 km across); Depok, a city the globe's own names do not have, comes without.
    const city = (name: string, lat: number, lon: number, lines: number[][][] | null) => ({
      status: 'found',
      city: {
        name,
        kind: 'city',
        lat,
        lon,
        region: null,
        country: null,
        countryCode: null,
        osm: 'relation/1',
        wikidata: null,
        boundary: lines ? { osm: 'relation/1', lines } : null,
      },
      attribution: '© OpenStreetMap contributors',
    });
    const asked: string[] = [];
    await page.route('**/api/geo/city*', (route) => {
      const name = new URL(route.request().url()).searchParams.get('name') ?? '';
      asked.push(name);
      const lyon = [
        [
          [4.77, 45.71],
          [4.9, 45.71],
          [4.9, 45.81],
          [4.77, 45.81],
          [4.77, 45.71],
        ],
      ];
      return route.fulfill({
        json: name === 'Lyon' ? city('Lyon', 45.76, 4.83, lyon) : city(name, -6.4, 106.82, null),
      });
    });
    await openApp(page);
    const run = (actions: unknown[]) =>
      page.evaluate(async (list) => {
        const url = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .find((n) => n.includes('/src/ai/actionExecutor.ts'))!;
        const ex = (await import(/* @vite-ignore */ url)) as {
          runActions: (raw: unknown[]) => unknown;
        };
        ex.runActions(list);
      }, actions);
    /** The camera straight above the marked city, this high. */
    const above = (lat: number, lon: number, altitudeKm: number) =>
      page.evaluate(
        new Function(
          'view',
          `return (async () => { ${store} useAppStore.getState().flyTo(view); })()`,
        ) as (view: unknown) => Promise<void>,
        { lat, lon, altitudeKm },
      );
    type Mark = {
      name: string;
      hasLimits: boolean;
      limits: number;
      pin: number;
      pinAt: { x: number; y: number } | null;
    };
    /** Opaque white pixels in the pin's head, on the canvas the pin is painted on. */
    const pinPixels = (at: { x: number; y: number }) =>
      page.evaluate(({ x, y }) => {
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="place-names"]')!;
        const k = canvas.width / canvas.clientWidth;
        // The head's centre is 17 px above the tip, 8 px in radius.
        const data = canvas
          .getContext('2d')!
          .getImageData(
            Math.round((x - 6) * k),
            Math.round((y - 23) * k),
            Math.round(12 * k),
            Math.round(12 * k),
          ).data;
        let white = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i + 3]! > 200 && data[i]! > 200 && data[i + 1]! > 200) white++;
        return white;
      }, at);
    const mark = () =>
      page.evaluate(
        () =>
          (
            window as unknown as { __worldlens?: { cityMarks?: () => Mark[] } }
          ).__worldlens?.cityMarks?.()[0] ?? null,
      );

    // The globe loads after the page: a flight asked for before it is there goes nowhere.
    await page.waitForFunction(
      () =>
        ((
          window as unknown as {
            __worldlens?: { diagnostics?: () => { framesRendered: number } };
          }
        ).__worldlens?.diagnostics?.().framesRendered ?? 0) > 0,
      null,
      { timeout: 60_000 },
    );
    await run([{ tool: 'highlight_place', args: { name: 'Lyon', kind: 'city' } }]);
    const chip = page.getByTestId('mark-chip');
    await expect(chip).toContainText('Lyon');
    // The camera frames the limits: they are what is drawn, and OpenStreetMap is credited.
    await expect
      .poll(mark, { timeout: 30_000 })
      .toMatchObject({ name: 'Lyon', hasLimits: true, limits: 1, pin: 0 });
    expect(asked).toEqual(['Lyon']);
    await expect(page.locator('.credits')).toContainText('Marked city © OpenStreetMap');
    // Zoomed out, the limits are a speck: a pin stands there instead…
    await above(45.76, 4.83, 3000);
    await expect.poll(mark).toMatchObject({ limits: 0, pin: 1 });
    // …painted where the city is.
    expect(await pinPixels((await mark())!.pinAt!)).toBeGreaterThan(20);
    // …and on the way, some of each: one turns into the other.
    await above(45.76, 4.83, 390);
    await expect.poll(async () => (await mark())?.limits ?? 0).toBeGreaterThan(0.05);
    const mixed = (await mark())!;
    expect(mixed.limits).toBeLessThan(0.95);
    expect(mixed.pin).toBeCloseTo(1 - mixed.limits, 5);
    // Back in: the limits again.
    await above(45.76, 4.83, 30);
    await expect.poll(mark).toMatchObject({ limits: 1, pin: 0 });

    // A city without limits is a pin however close — also one found only in OpenStreetMap,
    // marked where the server says it is.
    await run([
      { tool: 'highlight_place', args: { name: 'none', kind: 'any' } },
      {
        tool: 'highlight_place',
        args: { name: 'Depok', kind: 'city', id: 'osm-r14525364', lat: -6.4, lon: 106.82 },
      },
    ]);
    await expect(chip).toContainText('Depok');
    await expect(chip).toContainText('city');
    await above(-6.4, 106.82, 20);
    await expect.poll(mark).toMatchObject({ name: 'Depok', hasLimits: false, limits: 0, pin: 1 });
    expect(await pinPixels((await mark())!.pinAt!)).toBeGreaterThan(20);
    // The × on its pill takes the pin away, and the credit with it.
    await page.getByTestId('mark-chip-clear').click();
    await expect(chip).toHaveCount(0);
    await expect.poll(mark).toBeNull();
    await expect(page.locator('.credits')).not.toContainText('Marked city');
  });

  test('a clicked cluster lists its events (news, history, battles) with Zoom in', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    // The list closes when the camera moves: wait until the globe has loaded and settled (it
    // has named places), so its first view cannot close the list under the test.
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (
                window as unknown as { __worldlens?: { labelCheck?: () => { names: number } } }
              ).__worldlens?.labelCheck?.().names ?? 0,
          ),
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0);
    const ids = await page
      .getByTestId('event-list-item')
      .evaluateAll((rows) => rows.slice(0, 3).map((r) => r.getAttribute('data-event-id')));
    await page.evaluate(
      new Function(
        'ids',
        `return (async () => { ${store} useAppStore.getState().setPlacePicker({ ids, x: 420, y: 320, zoomTo: { lat: 20, lon: 10, altitudeKm: 900 } }); })()`,
      ) as (ids: unknown) => Promise<void>,
      ids,
    );
    const picker = page.getByTestId('place-picker');
    await expect(picker).toBeVisible();
    await expect(picker.getByTestId('place-picker-item')).toHaveCount(ids.length);
    await picker.getByTestId('place-picker-zoom').click();
    await expect(picker).toHaveCount(0);
  });
});

test.describe('AI assistant (offline fallback — no API key in CI)', () => {
  test('downloads a historical PDF and converts the same answer to Word locally', async ({
    page,
  }, info) => {
    let requests = 0;
    page.on('request', (request) => {
      if (request.url().endsWith('/api/ai/chat')) requests++;
    });
    await openApp(page);
    await page.getByTestId('open-assistant').click();
    for (const [question, label, ext] of [
      ['Make a PDF about the Battle of Waterloo', 'PDF', 'pdf'],
      ['Turn that into a Word document', 'Word (.docx)', 'docx'],
    ] as const) {
      await page.getByTestId('assistant-input').fill(question);
      await page.getByTestId('assistant-send').click();
      const answer = page.getByTestId('assistant-reply').last();
      const button = answer.getByText('Download ' + label, { exact: true });
      await expect(button).toBeVisible();
      await expect(answer).toContainText('Battle of Waterloo');
      await answer.getByText('Read report').click();
      await expect(answer).toContainText('Wellington');
      const ready = page.waitForEvent('download', { timeout: 20_000 });
      await button.click();
      const download = await ready;
      expect(download.suggestedFilename()).toBe('worldlens-battle-of-waterloo.' + ext);
      const path = info.outputPath(download.suggestedFilename());
      await download.saveAs(path);
      const bytes = await readFile(path);
      expect(bytes.length).toBeGreaterThan(3000);
      expect(bytes.toString('ascii', 0, 5)).toMatch(ext === 'pdf' ? /^%PDF-/ : /^PK/);
    }
    expect(requests).toBe(1);
    await expect(page.getByTestId('live-status')).toBeVisible();
  });

  test('Create brief follows the selected event and labels synthetic stories', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    await page.getByTestId('ask-ai-brief').click();
    const answer = page.getByTestId('assistant-reply');
    await expect(answer.getByTestId('answer-downloads')).toContainText('Taiwan Strait');
    await answer.getByText('Read report').click();
    await expect(answer).toContainText('DEMO — This is a synthetic scenario.');
    await expect(answer.getByRole('button', { name: /Download Word/ })).toBeVisible();
  });

  test('"What is happening near Taiwan?" returns to live, flies and opens an event', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('timeline-track').focus();
    await page.keyboard.press('Home');
    await page.getByTestId('open-assistant').click();
    await page.getByTestId('assistant-input').fill('What is happening near Taiwan?');
    await page.getByTestId('assistant-send').click();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan');
    await expect(page.getByTestId('live-status')).toBeVisible();
    // Wide screens: the opened event shows in the card while the chat stays docked beside it.
    await expect(page.getByTestId('assistant-dock').getByTestId('assistant-reply')).toContainText(
      'LIVE',
    );
  });

  test('wide screens: the chat docks on the left, events open beside it', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('open-assistant').click();
    const dock = page.getByTestId('assistant-dock');
    await expect(dock).toBeVisible();
    // The card on the right keeps the events; a picked event opens there, the chat stays.
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    await expect(dock).toBeVisible();
    const chat = (await dock.boundingBox())!;
    const card = (await page.getByTestId('context-panel').boundingBox())!;
    expect(chat.x + chat.width).toBeLessThan(card.x);
    // A question of the user's own about the event, asked from the card (in Chat mode, so the
    // answer cannot open another event in the card).
    await dock.getByTestId('ai-mode-chat').click();
    await page.getByTestId('ask-ai-custom').click();
    await page.getByTestId('ask-ai-custom-input').fill('Which navies are taking part?');
    await page.keyboard.press('Enter');
    await expect(dock.getByText('Which navies are taking part?', { exact: true })).toHaveCount(1);
    await expect(dock.getByTestId('forwarded-from')).toContainText('Taiwan Strait');
    await expect(dock.getByTestId('assistant-reply')).toBeVisible();
    // The card is back on the button, still showing the event.
    await expect(page.getByTestId('ask-ai-custom')).toBeVisible();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    // Ask AI closes the docked chat again.
    await page.getByTestId('open-assistant').click();
    await expect(dock).toHaveCount(0);
  });

  test('"Ask AI" prompts on an event are sent to the assistant', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    // Three prompts fitted to the event (several sources → a coverage comparison).
    await expect(page.getByTestId('ask-ai-prompt')).toHaveCount(3);
    const question = 'How are different sources covering this?';
    await page.getByRole('button', { name: question }).click();
    await expect(page.getByTestId('assistant-reply')).toBeVisible();
    // The question shows which event it was asked from.
    await expect(page.getByTestId('forwarded-from')).toContainText('Taiwan Strait');
    // Asked once, although StrictMode runs the panel's mount effect twice in development.
    await expect(page.getByTestId('assistant').getByText(question, { exact: true })).toHaveCount(1);
  });

  test.describe('narrower screens: the chat and the events share one card', () => {
    test.use({ viewport: { width: 1100, height: 800 } });

    test('an event picked while chatting shows at once', async ({ page }) => {
      // Chat mode: an answer that opens an event would hand it the card by itself.
      await page.addInitScript(() => localStorage.setItem('worldlens.aiAgent', '0'));
      await openApp(page);
      await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
      await page.getByTestId('ask-ai-prompt').first().click();
      // The question takes the card over to the chat…
      await expect(page.getByTestId('assistant-reply')).toBeVisible();
      await expect(page.getByTestId('assistant-dock')).toHaveCount(0);
      await expect(page.getByTestId('event-detail')).toHaveCount(0);
      // …and opening the event from it turns the card back (it used to need Ask AI closed).
      await page.getByTestId('forwarded-from').click();
      await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
      await expect(page.getByTestId('open-assistant')).toHaveAttribute('aria-pressed', 'false');
    });
  });

  test('AI failure path still answers (offline assistant notice)', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('open-assistant').click();
    await page.getByTestId('assistant-input').fill('Return to live');
    await page.getByTestId('assistant-send').click();
    await expect(page.getByTestId('assistant-reply')).toContainText(
      /Offline assistant|AI is not configured/,
    );
  });
});

test.describe('accounts (test mailbox; accounts in memory)', () => {
  test('sign up with email, confirm the code, finish the profile; history and settings; sign in by username', async ({
    page,
  }) => {
    const stamp = `${Date.now() % 1_000_000}`;
    const email = `e2e-${stamp}@example.com`;
    const password = 'river stone lantern';
    await openApp(page, '/', { signInDialog: true });
    const dialog = page.getByTestId('auth-dialog');
    await expect(dialog.getByTestId('auth-sign-in')).toBeVisible();
    await expect(dialog.getByTestId('auth-guest')).toBeVisible();
    await dialog.getByTestId('auth-to-sign-up').click();
    await dialog.getByTestId('auth-email').fill(email);
    await dialog.getByTestId('auth-new-password').fill('short');
    await dialog.getByTestId('auth-confirm-password').fill('short');
    await dialog.getByTestId('auth-submit').click();
    await expect(dialog).toContainText('at least 12 characters');
    await dialog.getByTestId('auth-new-password').fill(password);
    await dialog.getByTestId('auth-confirm-password').fill(password);
    await dialog.getByTestId('auth-submit').click();
    await expect(dialog.getByTestId('auth-verify')).toContainText(email);
    const mail = (await (await page.request.get(`/api/test/mail?to=${email}`)).json()) as {
      code: string;
    };
    await dialog.getByTestId('auth-code').fill(mail.code);
    await dialog.getByTestId('auth-submit').click();

    // Name (last name optional) and a free username.
    await expect(dialog.getByTestId('auth-profile')).toBeVisible();
    await dialog.getByTestId('profile-first-name').fill('Ada');
    await dialog.getByTestId('profile-username').fill(`ada_${stamp}`);
    await expect(dialog).toContainText('is available');
    await dialog.getByTestId('auth-submit').click();
    await expect(dialog).toBeHidden();

    // What the account opens is its history.
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    await page.getByTestId('account-button').click();
    await page.getByTestId('menu-history').click();
    await expect(page.getByTestId('history-item').first()).toContainText('Taiwan Strait');

    // Searches are kept too; the history has its own search; deleting always asks first.
    await page.keyboard.press('Escape');
    await page.getByTestId('search-input').fill('Waterloo');
    await expect(page.getByTestId('search-result').first()).toContainText('Battle of Waterloo');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('event-title')).toHaveText('Battle of Waterloo');
    await page.getByTestId('account-button').click();
    await page.getByTestId('menu-history').click();
    const items = page.getByTestId('history-item');
    await expect(items.filter({ hasText: '“Waterloo”' })).toContainText('chose Battle of Waterloo');
    await page.getByTestId('history-search').fill('taiwan');
    await expect(items).toHaveCount(1);
    await page.getByTestId('history-search').fill('');
    await page.getByTestId('history-filter-search').click();
    await expect(items).toHaveCount(1);
    await page.getByTestId('history-filter-all').click();
    // An entry takes you back to what you saw (a news story: back to LIVE).
    await items.filter({ hasText: 'Taiwan Strait' }).click();
    await expect(page.getByTestId('account-panel')).toHaveCount(0);
    await expect(page.getByTestId('event-title')).toContainText('Taiwan Strait');
    await expect(page.getByTestId('live-status')).toBeVisible();

    // Ask AI suggests from what this account did; the AI settings decide what it may read.
    await page.getByTestId('open-assistant').click();
    await expect(page.getByTestId('assistant')).toContainText('For you');
    await expect(page.getByTestId('assistant')).toContainText('Battle of Waterloo');
    await page.getByTestId('open-assistant').click();
    await page.getByTestId('account-button').click();
    await page.getByTestId('menu-ai-settings').click();
    await expect(page.getByTestId('ai-memory')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('ai-reads-history').click();
    await expect(page.getByTestId('ai-reads-history')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('ai-reads-history').click();
    await expect(page.getByTestId('ai-reads-history')).toHaveAttribute('aria-checked', 'true');

    await page.getByTestId('account-tab-history').click();
    await page.getByTestId('history-select').click();
    await items.filter({ hasText: 'Taiwan Strait' }).click();
    await page.getByTestId('history-delete-selected').click();
    await expect(page.getByTestId('account-confirm')).toContainText('cannot be undone');
    await page.getByTestId('account-confirm-yes').click();
    await expect(items.filter({ hasText: 'Taiwan Strait' })).toHaveCount(0);
    await expect(items.filter({ hasText: 'Waterloo' }).first()).toBeVisible();
    await page.getByTestId('history-delete-all').click();
    await expect(page.getByTestId('account-confirm')).toContainText('whole history');
    await page.getByTestId('account-confirm-yes').click();
    await expect(page.getByTestId('history-empty')).toBeVisible();

    // A new username is confirmed first, then waits a month.
    await page.getByTestId('account-tab-settings').click();
    await page.getByTestId('account-new-username').fill(`ada.l_${stamp}`);
    await expect(page.getByTestId('account-settings')).toContainText('is available');
    await page.getByTestId('account-change-username').click();
    await expect(page.getByTestId('account-confirm')).toContainText('for a month');
    await page.getByTestId('account-confirm-yes').click();
    await expect(page.getByTestId('account-username')).toHaveText(`@ada.l_${stamp}`);
    await expect(page.getByTestId('account-username-wait')).toBeVisible();

    // The assistant only points in account settings: it opens them scrolled to a section, marked
    // for a moment; the user does the rest.
    await page.evaluate(async () => {
      const url = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((n) => n.includes('/src/ai/actionExecutor.ts'))!;
      const ex = (await import(/* @vite-ignore */ url)) as {
        runActions: (raw: unknown[]) => unknown;
      };
      ex.runActions([{ tool: 'open_panel', args: { panel: 'account', section: 'password' } }]);
    });
    const pointed = page.locator('[data-account-section="password"]');
    await expect(pointed).toHaveClass(/ring-1/);
    await expect(pointed).toBeInViewport();
    await expect(pointed).not.toHaveClass(/ring-1/, { timeout: 6000 });

    // A new email waits for its code — also after a reload — and the change can be cancelled.
    await page.getByTestId('account-change-email').click();
    await page.getByTestId('account-new-email').fill(`new-${email}`);
    await page.getByTestId('account-send-email-code').click();
    await expect(page.getByTestId('account-confirm')).toContainText('keeps using');
    await page.getByTestId('account-confirm-yes').click();
    await expect(page.getByTestId('account-email-pending')).toContainText(`new-${email}`);
    await page.reload();
    await page.getByTestId('account-button').click();
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('account-email-pending')).toContainText(`new-${email}`);
    await page.getByTestId('account-cancel-email').click();
    await expect(page.getByTestId('account-email-message')).toContainText('cancelled');
    await expect(page.getByTestId('account-email')).toHaveText(email);

    // Signed out, then back in with the username.
    await page.getByTestId('account-sign-out').click();
    await page.getByTestId('account-button').click();
    await dialog.getByTestId('auth-login').fill(`ada.l_${stamp}`);
    await dialog.getByTestId('auth-password').fill(password);
    await dialog.getByTestId('auth-submit').click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('account-button')).toHaveAttribute('aria-label', /ada\.l_/);

    // Deleting the account asks first and needs the password; then it is gone.
    await page.getByTestId('account-button').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('account-delete').click();
    await expect(page.getByTestId('account-delete-confirm')).toContainText('cannot be undone');
    await expect(page.getByTestId('account-delete-yes')).toBeDisabled();
    await page.getByTestId('account-delete-password').fill('not the password at all');
    await page.getByTestId('account-delete-yes').click();
    await expect(page.getByTestId('account-delete-message')).toContainText('not right');
    await page.getByTestId('account-delete-password').fill(password);
    await page.getByTestId('account-delete-yes').click();
    await expect(dialog).toContainText('were deleted');
    await expect(page.getByTestId('account-button')).toHaveAttribute('aria-label', 'Sign in');
  });

  test('guests: no account settings or history; the AI still answers', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('auth-dialog')).toHaveCount(0);
    await page.getByTestId('account-button').click();
    await expect(page.getByTestId('auth-sign-in')).toBeVisible();
    await page.getByTestId('auth-guest').click();
    await page.getByTestId('open-assistant').click();
    await page.getByTestId('assistant-input').fill('Return to live');
    await page.getByTestId('assistant-send').click();
    await expect(page.getByTestId('assistant-reply')).toBeVisible();
    // Nothing is kept for the next visit.
    await page.reload();
    await page.getByTestId('open-assistant').click();
    await expect(page.getByTestId('assistant-reply')).toHaveCount(0);
  });
});

test.describe('Take Action — PayPal sandbox (REST + SDK test doubles)', () => {
  test('explicit approval → server-verified capture', async ({ page }) => {
    await mockPayPalSdk(page, 'approve');
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Sulawesi' }).click();
    await page.getByTestId('review-action').click();
    const modal = page.getByTestId('take-action-modal');
    await expect(modal.getByTestId('sandbox-banner')).toHaveText(
      'SANDBOX DEMO — NO REAL MONEY TRANSFERRED',
    );
    await expect(modal).toContainText('WorldLens Sandbox Relief Fund');
    // PayPal is not loaded until the user acknowledges the sandbox terms.
    await expect(modal.getByTestId('paypal-button')).toHaveCount(0);
    await modal.getByTestId('amount-input').fill('25');
    await modal.getByTestId('sandbox-ack').check();
    await modal.getByTestId('paypal-button').click();
    const result = modal.getByTestId('payment-result');
    await expect(result).toHaveAttribute('data-state', 'CAPTURED');
    await expect(result).toContainText('25.00 USD');
    await expect(result).toContainText(/Capture ID/);
    await expect(result).toContainText('PayPal Orders API capture response');
  });

  test('cancellation in PayPal never reports success', async ({ page }) => {
    await mockPayPalSdk(page, 'cancel');
    await openApp(page);
    await page.getByTestId('event-list-item').filter({ hasText: 'Sylhet' }).click();
    await page.getByTestId('review-action').click();
    const modal = page.getByTestId('take-action-modal');
    await modal.getByTestId('sandbox-ack').check();
    await modal.getByTestId('paypal-button').click();
    await expect(modal.getByTestId('payment-cancelled')).toContainText('Nothing was charged');
    await expect(modal.getByTestId('payment-result')).toHaveCount(0);
  });

  test('"I have $20" opens the review screen, not a payment', async ({ page }) => {
    await mockPayPalSdk(page, 'approve');
    await openApp(page);
    await page.getByTestId('open-assistant').click();
    await page.getByTestId('quick-prompt').filter({ hasText: '$20' }).click();
    const modal = page.getByTestId('take-action-modal');
    await expect(modal).toBeVisible({ timeout: 30_000 });
    await expect(modal.getByTestId('amount-input')).toHaveValue('20');
    await expect(modal.getByTestId('payment-result')).toHaveCount(0);
  });
});

test.describe('provider failures', () => {
  test('news API failure keeps the globe and shows a notice', async ({ page }) => {
    await page.route('**/api/events?**', (r) =>
      r.fulfill({ status: 503, body: '{"error":"DOWN"}', contentType: 'application/json' }),
    );
    await openApp(page);
    await expect(page.getByTestId('event-list')).toContainText('could not be loaded');
    await expect(page.getByTestId('globe').locator('canvas')).toBeVisible();
  });
});

test.describe("the event card's index of sections", () => {
  /**
   * The demo story with as many articles as the API sends for a big story (200, its limit):
   * linked headlines, some 11,000 px of them above Coverage perspectives.
   */
  const longSourceList = (page: Page) =>
    page.route('**/api/events/demo-news-taiwan-strait-drills/sources', async (route) => {
      const response = await route.fetch();
      const data = (await response.json()) as { articles: Array<Record<string, unknown>> };
      const articles = Array.from({ length: 200 }, (_, i) => ({
        ...data.articles[i % data.articles.length],
        id: `article-${i}`,
        isDemo: false,
        url: `https://example.com/article-${i}`,
      }));
      await route.fulfill({ response, json: { ...data, articles } });
    });

  /**
   * Opens the story and picks Perspectives in its card's index. Every frame until Perspectives
   * is at the top of the card notes how far the card is scrolled and how far the app's root is
   * (overflow hidden: it is never to scroll).
   */
  async function pickPerspectives(page: Page) {
    await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).click();
    const list = page.getByTestId('event-detail-body');
    const section = page.getByTestId('coverage-perspectives');
    await expect(section).toBeAttached();
    await list.evaluate((el) => {
      const root = document.querySelector('#root > div')!;
      const frames: Array<{ list: number; root: number }> = [];
      (window as unknown as { __frames: typeof frames }).__frames = frames;
      const note = () => {
        frames.push({ list: el.scrollTop, root: root.scrollTop });
        requestAnimationFrame(note);
      };
      note();
    });
    await page.getByTestId('section-index').getByRole('button', { name: 'Perspectives' }).click();
    await expect
      .poll(async () => Math.abs((await section.boundingBox())!.y - (await list.boundingBox())!.y))
      .toBeLessThan(1);
    const frames = await page.evaluate(
      () => (window as unknown as { __frames: Array<{ list: number; root: number }> }).__frames,
    );
    return { frames, end: frames.at(-1)!.list, height: (await list.boundingBox())!.height };
  }

  test('jumps past a long source list and glides only the last stretch', async ({ page }) => {
    await longSourceList(page);
    await openApp(page);
    const { frames, end, height } = await pickPerspectives(page);
    expect(end).toBeGreaterThan(10_000);
    // A smooth scroll all the way streaked through every headline for over a second.
    expect(frames.filter((f) => f.list > 0 && f.list < end - height)).toEqual([]);
    expect(frames.filter((f) => f.root !== 0)).toEqual([]);
  });

  test('with reduced motion it jumps straight there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await longSourceList(page);
    await openApp(page);
    const { frames, end } = await pickPerspectives(page);
    expect(frames.filter((f) => f.list !== 0 && f.list !== end)).toEqual([]);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('tapping Left 1 shows the article and excerpt inside the event sheet', async ({
      page,
    }) => {
      await page.route('**/api/events/demo-news-taiwan-strait-drills/sources', async (route) => {
        const response = await route.fetch();
        const data = await response.json();
        // Supply a Left count on this fictional story to exercise the first bar.
        const outlet = data.sources.find((s: { id: string }) => s.id === 'demo-src-island-times');
        outlet.rating.value = 'LEFT';
        await route.fulfill({ response, json: data });
      });
      await openApp(page);
      const sheet = page.getByTestId('bottom-sheet');
      await page.getByTestId('sheet-handle').tap();
      await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
      await page.getByTestId('event-list-item').filter({ hasText: 'Taiwan Strait' }).tap();
      await page.getByTestId('section-index').getByRole('button', { name: 'Spectrum' }).tap();
      const spectrum = page.getByTestId('political-spectrum');
      await spectrum.getByRole('button', { name: 'Left · 1 publisher', exact: true }).tap();
      const panel = spectrum.getByTestId('spectrum-coverage');
      await expect(panel.getByText('Island Times (demo)')).toBeInViewport();
      await expect(panel).toContainText("Tokyo 'closely monitoring' drills");
      await expect(panel).toContainText('Officials said some activity took place');
      await expect(panel).not.toContainText('Pacific Wire (demo)');
      expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      expect(await page.locator('#root > div').evaluate((el) => el.scrollTop)).toBe(0);
    });

    test('only the card scrolls: the app stays on the screen', async ({ page }) => {
      await longSourceList(page);
      await openApp(page);
      const sheet = page.getByTestId('bottom-sheet');
      await page.getByTestId('sheet-handle').click();
      // The sheet grows for 300 ms: the story is picked once it is open.
      await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
      const { frames, end, height } = await pickPerspectives(page);
      expect(frames.filter((f) => f.list > 0 && f.list < end - height)).toEqual([]);
      // It used to scroll the app's root as well: everything slid up some 470 px and stayed.
      expect(frames.filter((f) => f.root !== 0)).toEqual([]);
      await expect(page.locator('header')).toBeInViewport();
      await expect(page.getByTestId('sheet-handle')).toBeInViewport();
      // Nothing else can scroll it either: the links' screen-reader text stays in the card.
      const root = page.locator('#root > div');
      expect(await root.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    });

    test('tabbing through the Layers tab scrolls its list, never the app', async ({ page }) => {
      await openApp(page);
      await page.getByTestId('layers-button').click();
      const panel = page.getByTestId('layers-panel');
      await expect(panel).toBeVisible();
      const sheet = page.getByTestId('bottom-sheet');
      await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
      const root = page.locator('#root > div');
      await panel.getByRole('checkbox').first().focus();
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('Tab');
        // The toggles' inputs are screen-reader-only: focus on one used to scroll the app's root,
        // sliding everything up some 400 px over a black band, with the row still out of sight.
        expect(await root.evaluate((el) => el.scrollTop)).toBe(0);
        const seen = await page.evaluate(() => {
          const el = document.activeElement;
          const list = document.querySelector('[data-testid=layers-panel] .overflow-y-auto');
          if (!el || !list?.contains(el)) return true; // focus has left the list
          const row = (el.closest('label') ?? el).getBoundingClientRect();
          const box = list.getBoundingClientRect();
          return row.bottom > box.top && row.top < box.bottom;
        });
        expect(seen).toBe(true);
      }
      await expect(page.locator('header')).toBeInViewport();
      await expect(page.getByTestId('sheet-handle')).toBeInViewport();
    });
  });
});

test.describe('touch screens: a tap opens a country; moving the globe does not', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('drags, holds, pinches, the touch that stops a spin and double taps open nothing; a tap does', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.waitForFunction(
      () =>
        ((
          window as unknown as {
            __worldlens?: { diagnostics?: () => { framesRendered: number } };
          }
        ).__worldlens?.diagnostics?.().framesRendered ?? 0) > 0,
      null,
      { timeout: 60_000 },
    );
    /** The camera straight above a point of the globe, this high (instant: reduced motion). */
    const above = (lat: number, lon: number, altitudeKm: number) =>
      page.evaluate(
        async (view) => {
          const url = performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .find((n) => n.includes('/src/state/store.ts'))!;
          const { useAppStore } = (await import(/* @vite-ignore */ url)) as {
            useAppStore: { getState: () => { flyTo: (v: unknown) => void } };
          };
          useAppStore.getState().flyTo(view);
        },
        { lat, lon, altitudeKm },
      );
    const altitude = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __worldlens: { diagnostics: () => { cameraAltitudeKm: number } };
            }
          ).__worldlens.diagnostics().cameraAltitudeKm,
      );
    // Real touches, as a phone sends them.
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number }[],
    ) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i })),
      });
    const globe = (await page.getByTestId('globe').boundingBox())!;
    // Over central Africa: land all round the middle of the screen.
    const c = {
      x: Math.round(globe.x + globe.width / 2),
      y: Math.round(globe.y + globe.height * 0.42),
    };
    const country = page.getByTestId('country-name');
    const reset = async () => {
      // Let the globe come to rest (a drag leaves it spinning), then put it back.
      await page.waitForTimeout(1200);
      await above(2, 22, 6000);
      await page.waitForTimeout(400);
    };
    const nothingOpened = async () => {
      await page.waitForTimeout(900);
      await expect(country).toHaveCount(0);
    };
    await reset();

    // A drag.
    await touch('touchStart', [c]);
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', [{ x: c.x + i * 8, y: c.y }]);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', []);
    await nothingOpened();
    await reset();

    // A drag that came back to where it began.
    await touch('touchStart', [c]);
    for (const dx of [8, 16, 24, 16, 8, 2]) {
      await touch('touchMove', [{ x: c.x + dx, y: c.y }]);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', []);
    await nothingOpened();
    await reset();

    // A press held.
    await touch('touchStart', [c]);
    await page.waitForTimeout(800);
    await touch('touchEnd', []);
    await nothingOpened();
    await reset();

    // A pinch.
    await touch('touchStart', [
      { x: c.x - 30, y: c.y },
      { x: c.x + 30, y: c.y },
    ]);
    for (let i = 1; i <= 6; i++) {
      await touch('touchMove', [
        { x: c.x - 30 - i * 6, y: c.y },
        { x: c.x + 30 + i * 6, y: c.y },
      ]);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', []);
    await nothingOpened();
    await reset();

    // A flick, then the touch that stops the spinning globe.
    await touch('touchStart', [c]);
    for (let i = 1; i <= 4; i++) {
      await touch('touchMove', [{ x: c.x + i * 30, y: c.y }]);
      await page.waitForTimeout(8);
    }
    await touch('touchEnd', []);
    await touch('touchStart', [c]);
    await page.waitForTimeout(40);
    await touch('touchEnd', []);
    await nothingOpened();
    await reset();

    // A double tap zooms in.
    const before = await altitude();
    await touch('touchStart', [c]);
    await page.waitForTimeout(50);
    await touch('touchEnd', []);
    await page.waitForTimeout(80);
    await touch('touchStart', [c]);
    await page.waitForTimeout(50);
    await touch('touchEnd', []);
    await expect.poll(altitude).toBeLessThan(before * 0.6);
    await nothingOpened();
    await reset();

    // A tap: the country there, as it was.
    await touch('touchStart', [c]);
    await page.waitForTimeout(60);
    await touch('touchEnd', []);
    await expect(country).toBeVisible({ timeout: 15_000 });
    await expect(country).not.toHaveText('');
  });
});

test.describe('the compass and laptop touchpads', () => {
  /** The camera as the app last reported it (when it stopped moving). */
  const camera = (page: Page) =>
    page.evaluate(async () => {
      const url = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((n) => n.includes('/src/state/store.ts'))!;
      const { useAppStore } = (await import(/* @vite-ignore */ url)) as {
        useAppStore: {
          getState: () => { camera: { lat: number; lon: number; altitudeKm: number } };
        };
      };
      return useAppStore.getState().camera;
    });
  /** Straight above a point, north up (flights arrive so; instant with reduced motion). */
  const above = (page: Page, lat: number, lon: number, altitudeKm: number) =>
    page.evaluate(
      async (view) => {
        const url = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .find((n) => n.includes('/src/state/store.ts'))!;
        const { useAppStore } = (await import(/* @vite-ignore */ url)) as {
          useAppStore: { getState: () => { flyTo: (v: unknown) => void } };
        };
        useAppStore.getState().flyTo(view);
      },
      { lat, lon, altitudeKm },
    );
  /**
   * One of Safari's own gesture events, at (x, y) on the globe: Safari sends them for a
   * touchpad's pinch and turn (a Mac's, an iPad's) — and on an iPhone or iPad for fingers on the
   * screen too, besides their touches. Chromium never does; these are made up.
   */
  const safari = (
    page: Page,
    type: 'gesturestart' | 'gesturechange' | 'gestureend',
    at: { x: number; y: number },
    scale: number,
    rotation: number,
  ) =>
    page.evaluate(
      ({ type, at, scale, rotation }) => {
        const canvas = document.querySelector('[data-testid=globe] canvas')!;
        const e = new Event(type, { bubbles: true, cancelable: true });
        canvas.dispatchEvent(Object.assign(e, { scale, rotation, clientX: at.x, clientY: at.y }));
      },
      { type, at, scale, rotation },
    );

  test('a click faces north, then switches 2D and 3D; dragged, it turns and tilts; keys too', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    const compass = page.getByTestId('compass');
    await expect(compass).toBeVisible();
    // Flights arrive looking straight down, north up.
    await expect(compass).toHaveAttribute('data-view', '2D');
    await expect(compass).toHaveAttribute('data-action', '3d');
    await compass.click();
    await expect(compass).toHaveAttribute('data-view', '3D');
    await expect(compass).toHaveAttribute('data-action', '2d');

    // Dragged sideways it turns the view; then a click faces north, keeping the tilt.
    const box = (await compass.boundingBox())!;
    const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(c.x - i * 8, c.y);
    await page.mouse.up();
    await expect(compass).toHaveAttribute('data-action', 'north');
    await expect(compass).toHaveAttribute('aria-label', /facing north-east/);
    await compass.click();
    await expect(compass).toHaveAttribute('data-action', '2d');
    await expect(compass).toHaveAttribute('data-view', '3D');
    await compass.click();
    await expect(compass).toHaveAttribute('data-view', '2D');
    // A drag is not a click: dragged down it tilts, and stays tilted.
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(c.x, c.y + i * 8);
    await page.mouse.up();
    await expect(compass).toHaveAttribute('data-view', '3D');
    // Let go within 7° of north, and it ends facing north.
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x - 8, c.y);
    await expect(compass).toHaveAttribute('data-action', 'north'); // turned about 5°
    await page.mouse.up();
    await expect(compass).toHaveAttribute('data-action', '2d');

    // Keys: arrows on the compass turn and tilt; anywhere, Google Earth's N (north), U
    // (straight down), O (2D ⇄ 3D) and R (both).
    await compass.click();
    await expect(compass).toHaveAttribute('data-view', '2D');
    await compass.focus();
    await page.keyboard.press('ArrowRight');
    await expect(compass).toHaveAttribute('data-action', 'north');
    await page.keyboard.press('ArrowUp');
    await expect(compass).toHaveAttribute('data-view', '3D');
    await page.keyboard.press('n');
    await expect(compass).toHaveAttribute('data-action', '2d');
    await page.keyboard.press('u');
    await expect(compass).toHaveAttribute('data-view', '2D');
    await page.keyboard.press('o');
    await expect(compass).toHaveAttribute('data-view', '3D');
    await page.keyboard.press('ArrowLeft');
    await expect(compass).toHaveAttribute('data-action', 'north');
    await page.keyboard.press('r');
    await expect(compass).toHaveAttribute('data-action', '3d'); // north up, straight down
    // Not while typing.
    await page.keyboard.press('ArrowLeft');
    await page.getByTestId('search-input').focus();
    await page.keyboard.press('n');
    await expect(compass).toHaveAttribute('data-action', 'north');
  });

  test('a two-finger swipe moves the globe, a pinch zooms, Shift + swipe tilts; a mouse wheel zooms, Shift + wheel tilts', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    // The globe is up (the compass shows with it) and has made its first flight.
    await expect(page.getByTestId('compass')).toBeVisible();
    await above(page, 10, 20, 6000);
    await expect.poll(async () => (await camera(page)).altitudeKm).toBeCloseTo(6000, -2);
    const globe = (await page.getByTestId('globe').boundingBox())!;
    await page.mouse.move(globe.x + globe.width * 0.35, globe.y + globe.height * 0.5);
    const gap = () => page.waitForTimeout(400); // one gesture ends, the next begins

    // Two fingers to the left (and a little up): the ground follows them, east comes into view.
    const start = await camera(page);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(12, 3);
    await expect.poll(async () => (await camera(page)).lon).toBeGreaterThan(start.lon + 1);
    const moved = await camera(page);
    expect(moved.altitudeKm).toBeCloseTo(start.altitudeKm, -2);
    await expect(page.getByTestId('compass')).toHaveAttribute('data-action', '3d');
    await gap();

    // A pinch (Chrome and Edge send it as a wheel with Ctrl): fingers apart come closer.
    await page.keyboard.down('Control');
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -20);
    await page.keyboard.up('Control');
    await expect
      .poll(async () => (await camera(page)).altitudeKm)
      .toBeLessThan(moved.altitudeKm * 0.6);
    const pinched = await camera(page);
    await gap();

    // Shift + swipe tilts: the view is 3D. (Test input reports every event as a wheel notch;
    // a touchpad's swipe drifts sideways a little, which tells it from a wheel.)
    await page.keyboard.down('Shift');
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0.5, 30);
    await page.keyboard.up('Shift');
    await expect(page.getByTestId('compass')).toHaveAttribute('data-view', '3D');
    await gap();

    // A mouse wheel's notch still zooms, as before (out, here).
    await page.getByTestId('compass').click(); // back to 2D first
    await expect(page.getByTestId('compass')).toHaveAttribute('data-view', '2D');
    await page.mouse.move(globe.x + globe.width * 0.35, globe.y + globe.height * 0.5);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(150);
    }
    await expect
      .poll(async () => (await camera(page)).altitudeKm)
      .toBeGreaterThan(pinched.altitudeKm * 1.2);
    await gap();

    // Shift + a mouse wheel tilts (Cesium alone ignores it).
    await page.keyboard.down('Shift');
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(150);
    }
    await page.keyboard.up('Shift');
    await expect(page.getByTestId('compass')).toHaveAttribute('data-view', '3D');
    await page.keyboard.press('r');
    await expect(page.getByTestId('compass')).toHaveAttribute('data-view', '2D');
    await gap();

    // The Scrolling setting: Move makes a mouse wheel move the globe too (south, scrolled down).
    await page.getByTestId('layers-button').click();
    await page.getByTestId('scrolling-move').click();
    await expect(page.getByTestId('scrolling-move')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('layers-button').click();
    await page.mouse.move(globe.x + globe.width * 0.35, globe.y + globe.height * 0.5);
    const before = await camera(page);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(150);
    }
    await expect.poll(async () => (await camera(page)).lat).toBeLessThan(before.lat - 1);
    expect((await camera(page)).altitudeKm).toBeCloseTo(before.altitudeKm, -2);
  });

  test("Safari's touchpad pinch and turn (its own gesture events) zoom and turn the view", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    const compass = page.getByTestId('compass');
    await expect(compass).toBeVisible();
    await above(page, 10, 20, 6000);
    await expect.poll(async () => (await camera(page)).altitudeKm).toBeCloseTo(6000, -2);
    await expect(compass).toHaveAttribute('data-action', '3d');
    const globe = (await page.getByTestId('globe').boundingBox())!;
    const at = { x: globe.x + globe.width * 0.5, y: globe.y + globe.height * 0.5 };
    // Fingers apart (twice the scale) and turned 30° clockwise.
    await safari(page, 'gesturestart', at, 1, 0);
    for (let k = 1; k <= 20; k++)
      await safari(page, 'gesturechange', at, 1 + k / 20, (30 * k) / 20);
    await safari(page, 'gestureend', at, 2, 30);
    await expect(compass).toHaveAttribute('aria-label', /facing north-west/);
    await expect.poll(async () => (await camera(page)).altitudeKm).toBeLessThan(6000 * 0.6);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('the compass is under the top bar, a tap tilts, a finger dragged on it turns', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openApp(page);
      const compass = page.getByTestId('compass');
      const box = (await compass.boundingBox())!;
      const header = (await page.locator('header').boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.width).toBeGreaterThanOrEqual(44); // a finger's size
      await compass.tap();
      await expect(compass).toHaveAttribute('data-view', '3D');
      const cdp = await page.context().newCDPSession(page);
      const c = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ ...p, id: 0 }] : [] });
      await touch('touchStart', c);
      for (let i = 1; i <= 8; i++) await touch('touchMove', { x: c.x - i * 8, y: c.y });
      await touch('touchEnd');
      await expect(compass).toHaveAttribute('data-action', 'north');
      // The drag opened nothing on the globe below.
      await expect(page.getByTestId('country-name')).toHaveCount(0);
    });

    test('two fingers: a pinch only zooms, a clear twist turns, side by side and up they tilt', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openApp(page);
      const compass = page.getByTestId('compass');
      const cdp = await page.context().newCDPSession(page);
      const globe = (await page.getByTestId('globe').boundingBox())!;
      const c = { x: globe.x + globe.width / 2, y: globe.y + globe.height * 0.42 };
      type Finger = { x: number; y: number; id: number };
      /** Two fingers `r` px either side of `at`, at `a`° (clockwise), `dy` px lower. */
      const fingers = (r: number, a: number, dy = 0, at = c): Finger[] => {
        const x = r * Math.cos((a * Math.PI) / 180);
        const y = r * Math.sin((a * Math.PI) / 180);
        return [
          { x: at.x + x, y: at.y + dy + y, id: 1 },
          { x: at.x - x, y: at.y + dy - y, id: 2 },
        ];
      };
      /** How far the camera moved (degrees of latitude and longitude). */
      const movedFrom = async (from: { lat: number; lon: number }) => {
        const now = await camera(page);
        return Math.hypot(now.lat - from.lat, now.lon - from.lon);
      };
      /** Real touches, as a phone sends them: `n` frames of fingers from t = 0 to 1. */
      const gesture = async (n: number, at: (t: number) => Finger[]) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
        for (let k = 1; k <= n; k++) {
          await page.waitForTimeout(16);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k / n) });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      /** Straight down and north up again (flights arrive so). */
      const reset = async () => {
        await above(page, 2, 22, 6000);
        await expect(compass).toHaveAttribute('data-action', '3d');
      };

      // A pinch twisting 20° and drifting up 25 px (as a thumb and a finger do): a zoom — it
      // used to turn the view as much as the fingers twisted.
      await reset();
      const before = (await camera(page)).altitudeKm;
      await gesture(30, (t) => fingers(50 + 100 * t, 20 * t, -25 * t));
      await expect.poll(async () => (await camera(page)).altitudeKm).toBeLessThan(before * 0.9);
      await page.waitForTimeout(500);
      await expect(compass).toHaveAttribute('data-action', '3d');

      // A clear twist turns the view with the fingers (clockwise: north goes left), about the
      // middle of the view from this far out — about the fingers, the whole globe swung round.
      await reset();
      const far = await camera(page);
      await gesture(40, (t) => fingers(90, 60 * t));
      await expect(compass).toHaveAttribute('data-action', 'north');
      await expect(compass).toHaveAttribute('aria-label', /facing north-west/);
      await expect(compass).toHaveAttribute('data-view', '2D');
      await compass.tap(); // north again, about the middle (and the camera is reported)
      await expect(compass).toHaveAttribute('data-action', '3d');
      expect(await movedFrom(far)).toBeLessThan(0.05);

      // Close to the ground it turns about the ground between the fingers, as a map does.
      await above(page, 2, 22, 300);
      await expect(compass).toHaveAttribute('data-action', '3d');
      const near = await camera(page);
      const below = { x: c.x, y: globe.y + globe.height / 2 + 150 };
      await gesture(40, (t) => fingers(90, 60 * t, 0, below));
      await expect(compass).toHaveAttribute('data-action', 'north');
      await compass.tap(); // north again about the middle, where the camera is: reported now
      await expect(compass).toHaveAttribute('data-action', '3d');
      expect(await movedFrom(near)).toBeGreaterThan(0.2);

      // Two fingers side by side going up together tilt it, and do not turn it — even set off
      // quickly (60 px at once: each finger's move alone made them look twisted by 22°).
      await reset();
      await gesture(10, (t) => fingers(75, 0, t === 0 ? 0 : -(50 + 100 * t)));
      await expect(compass).toHaveAttribute('data-view', '3D');
      await expect(compass).toHaveAttribute('data-action', '2d');
      await expect(page.getByTestId('country-name')).toHaveCount(0);
    });

    test("Safari's own pinch events: a touchpad's turn the view; with a finger on the screen, they are ignored", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openApp(page);
      const compass = page.getByTestId('compass');
      const cdp = await page.context().newCDPSession(page);
      const globe = (await page.getByTestId('globe').boundingBox())!;
      const c = { x: globe.x + globe.width / 2, y: globe.y + globe.height * 0.42 };
      const finger = (type: 'touchStart' | 'touchEnd') =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchStart' ? [{ ...c, id: 1 }] : [],
        });
      const turn30 = async () => {
        await safari(page, 'gesturechange', c, 1, 30);
        await safari(page, 'gestureend', c, 1, 30);
      };
      const reset = async () => {
        await above(page, 2, 22, 6000);
        await expect(compass).toHaveAttribute('data-action', '3d');
      };

      // No finger on the screen: an iPad's touchpad. It turns the view.
      await reset();
      await safari(page, 'gesturestart', c, 1, 0);
      await turn30();
      await expect(compass).toHaveAttribute('data-action', 'north');

      // A finger on the screen, in either order (Safari's gesturestart first, or the finger's
      // touch): the finger's gestures, not these — they turned the view a second time.
      for (const gestureFirst of [true, false]) {
        await reset();
        if (gestureFirst) await safari(page, 'gesturestart', c, 1, 0);
        await finger('touchStart');
        if (!gestureFirst) await safari(page, 'gesturestart', c, 1, 0);
        await turn30();
        await page.waitForTimeout(600); // held: not a tap
        await finger('touchEnd');
        await page.waitForTimeout(300);
        await expect(compass).toHaveAttribute('data-action', '3d');
      }
      await expect(page.getByTestId('country-name')).toHaveCount(0);
    });

    test("fingers landing during a flight let it land, even when Safari's gesturestart comes first", async ({
      page,
    }) => {
      await openApp(page); // flights move: no reduced motion here
      const cdp = await page.context().newCDPSession(page);
      const globe = (await page.getByTestId('globe').boundingBox())!;
      const c = { x: globe.x + globe.width / 2, y: globe.y + globe.height * 0.42 };
      await above(page, 2, 22, 6000);
      await expect.poll(async () => (await camera(page)).altitudeKm).toBeCloseTo(6000, -2);
      // To Paris; two fingers land on the way, Safari's gesturestart before their touches.
      await above(page, 48.85, 2.35, 3000);
      await page.waitForTimeout(300);
      await safari(page, 'gesturestart', c, 1, 0);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: c.x - 80, y: c.y, id: 1 },
          { x: c.x + 80, y: c.y, id: 2 },
        ],
      });
      await page.waitForTimeout(50);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await safari(page, 'gestureend', c, 1, 0);
      await expect
        .poll(async () => {
          const now = await camera(page);
          return Math.hypot(now.lat - 48.85, now.lon - 2.35);
        })
        .toBeLessThan(0.5);
    });
  });
});
