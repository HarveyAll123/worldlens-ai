import { useQuery } from '@tanstack/react-query';
import { NEWS_BATCH_SIZE, type NewsReading } from '@worldlens/shared';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

const BATCH_DELAY = 90;
const MAX_REQUESTS = 2;

interface Pending {
  id: string;
  resolve: (reading: NewsReading) => void;
  reject: (error: unknown) => void;
}

// Share a brief batching window across event lists, clusters, search and the open story.
// The server sees only event IDs. React Query caches each answer separately.
const queue = new Set<Pending>();
const inFlight = new Map<string, Promise<NewsReading>>();
let timer: ReturnType<typeof setTimeout> | undefined;
let active = 0;

function schedule() {
  if (timer || !queue.size || active >= MAX_REQUESTS) return;
  timer = setTimeout(() => {
    timer = undefined;
    while (queue.size && active < MAX_REQUESTS) {
      const batch = Array.from(queue).slice(0, NEWS_BATCH_SIZE);
      for (const item of batch) queue.delete(item);
      void fetchBatch(batch);
    }
  }, BATCH_DELAY);
}

async function fetchBatch(batch: Pending[]) {
  active++;
  try {
    const ids = [...new Set(batch.map((item) => item.id))];
    const { readings } = await api.newsSpectrum(ids);
    for (const item of batch) {
      const reading = readings[item.id];
      if (reading && Object.hasOwn(readings, item.id)) item.resolve(reading);
      else item.reject(new Error('No reading returned for this story.'));
    }
  } catch (error) {
    for (const item of batch) item.reject(error);
  } finally {
    active--;
    schedule();
  }
}

function enqueue(id: string, title: string, signal: AbortSignal) {
  // A list can unmount while a request is on the wire, e.g. when opening a story.
  // Keep the same promise available to the new observer until that batch settles.
  const key = JSON.stringify([id, title]);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = new Promise<NewsReading>((resolve, reject) => {
    signal.throwIfAborted();
    const item = { id, resolve, reject };
    queue.add(item);
    signal.addEventListener(
      'abort',
      () => {
        // Dropping one row must never cancel a shared request for its neighbours.
        if (queue.delete(item)) {
          inFlight.delete(key);
          reject(signal.reason);
        }
      },
      { once: true },
    );
    schedule();
  }).finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function useNewsFraming(id: string, title: string, enabled: boolean) {
  return useQuery({
    queryKey: ['news-spectrum', id, title],
    queryFn: ({ signal }) => enqueue(id, title, signal),
    // Scrolling out and back in would otherwise retry a failed request on each pass.
    // A manual refetch in the open card can still recover it.
    enabled: (query) => enabled && !!id && query.state.status !== 'error',
    // React Query aborts pending work when the last visible observer goes away.
    subscribed: enabled && !!id,
    staleTime: (query) => (query.state.data?.method === 'local' ? 60_000 : 10 * 60_000),
    gcTime: 15 * 60_000,
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

// A single observer respects clipping by scrolling ancestors as well as the viewport.
const listeners = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

export function useVisibleNewsFraming(id: string, title: string, enabled: boolean) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled || typeof IntersectionObserver === 'undefined') return;
    observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
    });
    listeners.set(node, setVisible);
    observer.observe(node);
    return () => {
      listeners.delete(node);
      observer?.unobserve(node);
      if (!listeners.size) {
        observer?.disconnect();
        observer = undefined;
      }
    };
  }, [enabled]);
  const query = useNewsFraming(
    id,
    title,
    enabled && (visible || typeof IntersectionObserver === 'undefined'),
  );
  return { ref, query };
}
