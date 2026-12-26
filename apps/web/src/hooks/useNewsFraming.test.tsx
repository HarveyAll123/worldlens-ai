import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { NEWS_BATCH_SIZE, type NewsReading } from '@worldlens/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useNewsFraming, useVisibleNewsFraming } from './useNewsFraming';

const reading: NewsReading = {
  method: 'local',
  position: 'CENTER',
  confidence: 'low',
  basis: 'title',
  reason: 'Test',
  quote: 'Test',
  sourceCount: 1,
  textCount: 1,
  fallback: 'disabled',
};
const results = (ids: string[]) => ({
  readings: Object.fromEntries(ids.map((id) => [id, reading])),
});

function Row({ id }: { id: string }) {
  const { ref, query } = useVisibleNewsFraming(id, 'Title', true);
  return (
    <span data-testid={id} ref={ref}>
      {query.data?.position ?? query.status}
    </span>
  );
}

function Detail({ title = 'Title' }: { title?: string }) {
  const query = useNewsFraming('0', title, true);
  return <div data-testid="detail">{query.data?.position ?? query.status}</div>;
}

describe('news framing requests', () => {
  let client: QueryClient;
  let notify: (entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[]) => void;
  const rows = (count: number) => (
    <QueryClientProvider client={client}>
      {Array.from({ length: count }, (_, i) => (
        <Row key={i} id={String(i)} />
      ))}
    </QueryClientProvider>
  );
  const show = (ids: number[], visible = true) =>
    act(() => {
      notify(
        ids.map((id) => ({
          target: screen.getByTestId(String(id)),
          isIntersecting: visible,
        })),
      );
    });
  const advance = (ms = 150) => act(() => vi.advanceTimersByTimeAsync(ms));
  beforeEach(() => {
    client = new QueryClient();
    vi.useFakeTimers();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(handler: typeof notify) {
          notify = handler;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    cleanup();
    client.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('batches visible rows, skips scrolled-away rows and reuses the result in detail until a title changes', async () => {
    const request = vi.spyOn(api, 'newsSpectrum').mockImplementation(async (ids) => results(ids));
    const { rerender } = render(rows(30));
    await advance();
    expect(request).not.toHaveBeenCalled();
    show([0, 1, 2]);
    show([1], false);
    await advance();
    expect(request.mock.calls).toEqual([[['0', '2']]]);
    expect(screen.getByTestId('0').textContent).toBe('CENTER');
    rerender(
      <QueryClientProvider client={client}>
        <Detail />
      </QueryClientProvider>,
    );
    await advance();
    expect(screen.getByTestId('detail').textContent).toBe('CENTER');
    expect(request).toHaveBeenCalledTimes(1);
    rerender(
      <QueryClientProvider client={client}>
        <Detail title="Updated" />
      </QueryClientProvider>,
    );
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('limits concurrent batches and lets the next screen join an in-flight result', async () => {
    const request = vi
      .spyOn(api, 'newsSpectrum')
      .mockImplementation(
        (ids) => new Promise((resolve) => setTimeout(() => resolve(results(ids)), 500)),
      );
    const size = 2 * NEWS_BATCH_SIZE + 3;
    const { rerender } = render(rows(size));
    show(Array.from({ length: size }, (_, i) => i));
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
    for (const [ids] of request.mock.calls) expect(ids).toHaveLength(NEWS_BATCH_SIZE);
    rerender(
      <QueryClientProvider client={client}>
        <Detail />
      </QueryClientProvider>,
    );
    await advance(1100);
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('detail').textContent).toBe('CENTER');
  });

  it('keeps valid readings from a partial response without automatically retrying missing IDs', async () => {
    const request = vi.spyOn(api, 'newsSpectrum').mockResolvedValue(results(['0']));
    render(rows(2));
    show([0, 1]);
    await advance(10000);
    show([1], false);
    show([1]);
    await advance();
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('0').textContent).toBe('CENTER');
    expect(screen.getByTestId('1').textContent).toBe('error');
  });
});
