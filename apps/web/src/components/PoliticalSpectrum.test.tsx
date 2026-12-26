import { coveragePublishers } from '@worldlens/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { buildDemoNews, HISTORICAL_EVENTS, NEWS_SOURCES } from '@worldlens/shared/data';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { EventDetail } from './EventDetail';
import { needsReading, NewsSpectrumRow } from './NewsFraming';
import { PoliticalSpectrum } from './PoliticalSpectrum';

const demo = buildDemoNews(Date.UTC(2026, 0, 1));
const story = demo.events[0]!;
const article = demo.articles.get(story.id)![0]!;
const demoSource = (value: string) =>
  NEWS_SOURCES.find((s) => s.isDemo && s.rating.value === value)!;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('political spectrum on event cards', () => {
  it('keeps ordinary reporting and publisher locations without political labels or framing requests', () => {
    const client = new QueryClient();
    const event = {
      ...story,
      id: 'news-survey',
      isDemo: false,
      category: 'science' as const,
      title: 'Researchers finish an Arctic sea-ice survey',
      summary: 'The team collected ice samples over the summer.',
      tags: ['climate'],
      participants: [],
      sourceCount: 2,
      articleCount: 1,
    };
    const outlet = { ...demoSource('CENTER-RIGHT'), name: 'Science Daily', isDemo: false };
    const report = {
      ...article,
      sourceId: outlet.id,
      isDemo: false,
      headline: event.title,
      url: 'https://example.org/ice',
    };
    client.setQueryData(['event', event.id], { event, actions: [] });
    client.setQueryData(['related', event.id], { related: [] });
    client.setQueryData(['sources', event.id], {
      isDemo: false,
      articles: [report],
      sources: [outlet, demoSource('UNRATED')],
      places: { [outlet.id]: { name: 'Norway', iso3: 'NOR', lat: 60, lon: 11 } },
    });
    render(
      <QueryClientProvider client={client}>
        <NewsSpectrumRow item={event} />
        <EventDetail id={event.id} onBack={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId('news-spectrum-row')).toBeNull();
    expect(screen.queryByTestId('political-spectrum')).toBeNull();
    expect(screen.getByTestId('section-index').textContent).not.toContain('Spectrum');
    expect(screen.getByTestId('source-coverage').textContent).not.toMatch(/Center-right|unrated/i);
    expect(screen.getByRole('link', { name: /Researchers finish/ }).getAttribute('href')).toBe(
      report.url,
    );
    const coverage = screen.getByTestId('coverage-perspectives');
    expect(coverage.textContent).toContain(outlet.name);
    expect(coverage.textContent).not.toMatch(/rating|Center-right|unrated/i);
    expect(screen.getByTestId('coverage-country').textContent).toContain('Norway');
    expect(screen.getByTestId('compare-framing')).toBeTruthy();
    expect(client.getQueryCache().findAll({ queryKey: ['news-spectrum'] })).toHaveLength(0);
  });

  it('uses the server decision on compact search rows even if the title omits the political context', () => {
    const item = {
      id: 'wnews-sample',
      title: 'More details emerge',
      isDemo: false,
      publisherSpectrum: { LEFT: 1 },
    };
    const client = new QueryClient();
    const view = (politicalRelevance: boolean) => (
      <QueryClientProvider client={client}>
        <NewsSpectrumRow item={{ ...item, politicalRelevance }} />
      </QueryClientProvider>
    );
    const { rerender } = render(view(true));
    expect(screen.getByTestId('news-spectrum-row').textContent).toContain('Publishers · Left');
    rerender(view(false));
    expect(screen.queryByTestId('news-spectrum-row')).toBeNull();
  });

  it('omits the spectrum for nonpolitical historical events even with known outlets', () => {
    const event = {
      ...HISTORICAL_EVENTS[0]!,
      category: 'science' as const,
      title: 'Discovery of a new element',
      summary: 'Chemists identified a new metal.',
      tags: [],
    };
    render(<PoliticalSpectrum event={event} publishers={[demoSource('CENTER-LEFT')]} />);
    expect(screen.queryByTestId('political-spectrum')).toBeNull();
  });

  it('checks the text of automatically categorized news, including political context in the summary', () => {
    const event = {
      ...story,
      isDemo: false,
      category: 'politics' as const,
      provenance: { provider: 'gdelt' as const },
      title: 'Players return to the tennis court',
      summary: 'The tournament starts on Friday.',
      tags: [],
    };
    const publishers = [demoSource('CENTER')];
    const { rerender } = render(
      <PoliticalSpectrum event={{ ...event, sourceCount: 1 }} publishers={publishers} />,
    );
    expect(screen.queryByTestId('political-spectrum')).toBeNull();
    rerender(
      <PoliticalSpectrum
        event={{
          ...event,
          sourceCount: 1,
          category: 'society',
          summary: 'City council votes on public funding for the tournament.',
        }}
        publishers={publishers}
      />,
    );
    expect(screen.getByTestId('political-spectrum')).toBeTruthy();
  });

  it('requests a single framing estimate when publisher positions are absent, incomplete or disagree', () => {
    expect(needsReading({})).toBe(true);
    expect(needsReading({ MIXED: 1 })).toBe(true);
    expect(needsReading({ CENTER: 1, UNRATED: 1 })).toBe(true);
    expect(needsReading({ RIGHT: 1, LEFT: 1 }, 2)).toBe(true);
    expect(needsReading({ RIGHT: 1 }, 3)).toBe(true);
    expect(needsReading({ 'CENTER-RIGHT': 2 }, 2)).toBe(false);
  });

  it('shows the same estimate in the list and detail, with its actual evidence and a separate publisher rating', () => {
    const client = new QueryClient();
    const event = { ...story, id: 'news-sample', isDemo: false, sourceCount: 1 };
    const publisher = { ...demoSource('UNRATED'), name: 'Daily Example', isDemo: false };
    const headline = 'Opinion — We should strengthen unions to improve pay';
    const a = {
      ...article,
      sourceId: publisher.id,
      isDemo: false,
      url: 'https://example.org/story',
      headline,
    };
    client.setQueryData(['news-spectrum', event.id, event.title], {
      method: 'ai',
      model: 'gemini-test',
      confidence: 'low',
      sourceCount: 1,
      textCount: 1,
      position: 'CENTER-LEFT',
      reason: 'The headline explicitly supports stronger unions.',
      quote: 'We should strengthen unions',
      articleId: a.id,
      basis: 'headline',
    });
    render(
      <QueryClientProvider client={client}>
        <NewsSpectrumRow item={event} />
        <PoliticalSpectrum event={event} articles={[a]} publishers={[publisher]} />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('news-spectrum-row').textContent).toContain(
      'AI framing · Center-left · low confidence',
    );
    const reading = screen.getByTestId('framing-estimate');
    expect(reading.textContent).toContain('AI framing · Center-left');
    expect(reading.textContent).toContain('Low confidence');
    expect(reading.textContent).toContain('“We should strengthen unions”');
    expect(reading.textContent).toContain('stronger unions');
    expect(reading.textContent).toContain('gemini-test');
    expect(reading.textContent).toContain('Only one headline');
    expect(
      screen.getByRole('link', { name: /Headline · Daily Example/ }).getAttribute('href'),
    ).toBe(a.url);
    expect(screen.getByTestId('coverage-unrated').textContent).toContain('No documented');
  });

  it('keeps a labelled title-only estimate with a retry if the service cannot be reached', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const event = { ...story, id: 'news-offline', isDemo: false, title: 'Council meets on Monday' };
    await client.prefetchQuery({
      queryKey: ['news-spectrum', event.id, event.title],
      queryFn: async () => {
        throw new Error('offline');
      },
    });
    render(
      <QueryClientProvider client={client}>
        <PoliticalSpectrum event={event} publishers={[]} />
      </QueryClientProvider>,
    );
    const reading = screen.getByTestId('framing-estimate');
    expect(reading.textContent).toContain('Local framing · Center');
    expect(reading.textContent).toContain('direction is unclear');
    expect(reading.textContent).toContain('“Council meets on Monday”');
    expect(screen.getByRole('button', { name: 'Retry AI' })).toBeTruthy();
  });

  it('links the publisher rating to its evidence and method on the event card', () => {
    const client = new QueryClient();
    const outlet = demoSource('CENTER-RIGHT');
    const rating = {
      ...outlet.rating,
      source: 'Wikipedia contributors (CC BY-SA 4.0)',
      sourceUrl: 'https://en.wikipedia.org/w/index.php?oldid=123',
      methodology: 'Test rating method',
    };
    client.setQueryData(['event', story.id], {
      event: { ...story, sourceCount: 1, articleCount: 1 },
      actions: [],
    });
    client.setQueryData(['related', story.id], { related: [] });
    client.setQueryData(['sources', story.id], {
      isDemo: true,
      sources: [{ ...outlet, rating }],
      articles: [{ ...article, sourceId: outlet.id }],
    });
    render(
      <QueryClientProvider client={client}>
        <EventDetail id={story.id} onBack={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('political-spectrum').textContent).toContain(
      '1 of 1 publisher rated',
    );
    expect(screen.getByTestId('source-coverage').textContent).toContain('Center-right');
    expect(screen.getByRole('link', { name: /Wikipedia contributors/ }).getAttribute('href')).toBe(
      rating.sourceUrl,
    );
    expect(screen.getByRole('link', { name: /CC BY-SA/ }).getAttribute('href')).toBe(
      'https://creativecommons.org/licenses/by-sa/4.0/',
    );
    fireEvent.click(screen.getByText('Rating method'));
    expect(screen.getByText(rating.methodology).closest('details')?.open).toBe(true);
  });

  it('counts each publisher once, even with repeated headlines or a truncated article list', () => {
    const left = demoSource('CENTER-LEFT');
    const publishers = coveragePublishers({
      isDemo: true,
      sources: [left, left, demoSource('MIXED'), demoSource('CENTER-RIGHT')],
      articles: [left.id, left.id, 'missing', 'missing'].map((sourceId, i) => ({
        ...article,
        id: String(i),
        sourceId,
      })),
    });
    expect(publishers.find((s) => s.id === 'missing')?.rating.value).toBe('UNRATED');
    render(<PoliticalSpectrum event={{ ...story, sourceCount: 4 }} publishers={publishers} />);
    expect(screen.getByText(/3 of 4 publishers rated · Illustrative/)).toBeTruthy();
    const chart = screen.getByRole('group', { name: 'Publishers by political orientation' });
    const controls = within(chart).getAllByRole('button');
    expect(controls.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Left · 0 publishers',
      'Center-left · 1 publisher',
      'Center · 0 publishers',
      'Center-right · 1 publisher',
      'Right · 0 publishers',
      'Mixed · 1 publisher',
      'Unrated · 1 publisher',
    ]);
    expect(controls[0]!.hasAttribute('disabled')).toBe(true);
  });

  it('opens the actual Left reports for one publisher and switches or closes the selection', () => {
    const outlet = demoSource('CENTER-LEFT');
    const left = {
      ...outlet,
      isDemo: false,
      name: 'The Local Herald',
      rating: { ...outlet.rating, value: 'LEFT' as const },
    };
    const mixed = demoSource('MIXED');
    const articles = [
      {
        ...article,
        id: 'original',
        sourceId: left.id,
        headline: 'Budget proposed',
        snippet: 'The new budget raises transport spending.',
        isDemo: false,
        url: 'https://example.org/budget',
        publishedAt: '2025-08-01T12:00:00Z',
      },
      {
        ...article,
        id: 'follow-up',
        sourceId: left.id,
        headline: 'Budget approved',
        snippet: 'Council votes on the proposal.',
        isDemo: false,
        url: 'https://example.org/approval',
        publishedAt: '2025-08-02T12:00:00Z',
      },
      {
        ...article,
        id: 'other',
        sourceId: mixed.id,
        headline: 'A different story',
        url: 'https://example.org/fictional',
      },
    ];
    const view = (
      <PoliticalSpectrum
        event={{ ...story, sourceCount: 2, articleCount: 3 }}
        publishers={[left, mixed]}
        articles={articles}
      />
    );
    const { rerender } = render(view);
    const button = screen.getByRole('button', { name: 'Left · 1 publisher' });
    expect(screen.queryByTestId('spectrum-coverage')).toBeNull();
    fireEvent.click(button);
    const panel = screen.getByTestId('spectrum-coverage');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.textContent).toContain('The Local Herald');
    expect(panel.textContent).toContain('2 articles');
    expect(panel.textContent).toContain('The new budget raises transport spending.');
    expect(panel.textContent).not.toContain('A different story');
    expect(
      within(panel)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['https://example.org/approval', 'https://example.org/budget']);
    const mixedControl = screen.getByRole('button', { name: 'Mixed · 1 publisher' });
    fireEvent.click(mixedControl);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('spectrum-coverage').textContent).toContain('A different story');
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(mixedControl);
    expect(screen.queryByTestId('spectrum-coverage')).toBeNull();
    fireEvent.click(button);
    rerender(
      <PoliticalSpectrum
        event={{ ...story, id: 'another' }}
        publishers={[left]}
        articles={articles}
      />,
    );
    expect(screen.queryByTestId('spectrum-coverage')).toBeNull();
  });

  it('retrieves a missing publisher’s older articles beyond a capped preview, only on selection', async () => {
    const client = new QueryClient();
    const publisher = demoSource('CENTER-LEFT');
    const other = demoSource('CENTER-RIGHT');
    const older = { ...article, sourceId: publisher.id, headline: 'Report outside the preview' };
    const request = vi
      .spyOn(api, 'publisherArticles')
      .mockResolvedValueOnce({ articles: [older], hasMore: true })
      .mockResolvedValueOnce({
        articles: [{ ...older, id: 'earlier', headline: 'Earlier report' }],
        hasMore: false,
      });
    render(
      <QueryClientProvider client={client}>
        <PoliticalSpectrum
          event={{ ...story, sourceCount: 2, articleCount: 3 }}
          publishers={[publisher, other]}
          articles={[{ ...article, sourceId: other.id }]}
        />
      </QueryClientProvider>,
    );
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Center-left · 1 publisher' }));
    expect(await screen.findByText(older.headline)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more articles' }));
    expect(await screen.findByText('Earlier report')).toBeTruthy();
    expect(request.mock.calls.map((args) => args.slice(0, 3))).toEqual([
      [story.id, publisher.id, 0],
      [story.id, publisher.id, 1],
    ]);
    expect(screen.queryByRole('button', { name: 'Show more articles' })).toBeNull();
  });

  it('explains missing coverage and renders unsafe source URLs as plain text', () => {
    const outlet = demoSource('UNRATED');
    const { rerender } = render(
      <PoliticalSpectrum event={{ ...story, articleCount: 0 }} publishers={[outlet]} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unrated · 1 publisher' }));
    expect(screen.getByTestId('spectrum-coverage').textContent).toContain(
      'No article is available',
    );
    rerender(
      <PoliticalSpectrum
        event={{ ...story, articleCount: 1 }}
        publishers={[outlet]}
        articles={[
          {
            ...article,
            sourceId: outlet.id,
            headline: 'Unsafe URL',
            url: 'javascript:alert(1)',
            isDemo: false,
          },
        ]}
      />,
    );
    expect(screen.getByText('Unsafe URL')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows the limits of partial or unrated coverage without implying a centrist rating', () => {
    render(
      <PoliticalSpectrum
        event={{ ...story, sourceCount: 2 }}
        publishers={[demoSource('UNRATED')]}
      />,
    );
    expect(screen.getByText(/Partial coverage · 1 of 2/)).toBeTruthy();
    expect(screen.getByTestId('coverage-unrated').textContent).toMatch(/No documented/);
    expect(screen.queryByRole('button', { name: /^Center ·/ })).toBeNull();
  });

  it('distinguishes reference-only history from news without publishers', () => {
    const { rerender } = render(
      <PoliticalSpectrum event={HISTORICAL_EVENTS[0]!} publishers={[]} />,
    );
    expect(screen.getByText(/References · Wikipedia/)).toBeTruthy();
    rerender(<PoliticalSpectrum event={{ ...story, sourceCount: 0 }} publishers={[]} />);
    expect(screen.getByText(/No news publishers/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Center ·/ })).toBeNull();
  });

  it('distinguishes a failed request from missing ratings and offers a retry', () => {
    const retry = vi.fn();
    const { rerender } = render(<PoliticalSpectrum event={story} publishers={[]} loading />);
    expect(screen.getByRole('status').textContent).toContain('Loading publishers');
    rerender(<PoliticalSpectrum event={story} publishers={[]} onRetry={retry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('coverage-unrated')).toBeNull();
  });
});
