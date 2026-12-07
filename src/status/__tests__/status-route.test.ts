import { beforeEach, describe, expect, it, mock } from 'bun:test';
import handler, { resetStatusCacheForTests } from '../../../api/status/[slug]';
import type { OperationalStatus } from '../adapters';

const status: OperationalStatus = {
  resortSlug: 'arapahoe-basin-co',
  observedAt: '2026-12-07T12:00:00Z',
  sourceUrl: 'https://example.test/status',
  sourceLabel: 'Official feed',
  trails: [],
  lifts: [],
  coverage: { trails: true, lifts: true },
  warning: 'Prototype',
};

function response() {
  const headers = new Map<string, string>();
  let statusCode = 0;
  let body: unknown;
  return {
    value: { get statusCode() { return statusCode; }, get body() { return body; }, headers },
    api: {
      status(code: number) { statusCode = code; return this; },
      json(value: unknown) { body = value; },
      setHeader(name: string, value: string) { headers.set(name.toLowerCase(), value); },
    },
  };
}

describe('status route', () => {
  beforeEach(() => resetStatusCacheForTests());

  it('rejects every unexpected query parameter before upstream fetch', async () => {
    const upstream = mock(async () => status);
    const res = response();
    await handler({ method: 'GET', query: { slug: 'arapahoe-basin-co', cacheBust: '1' } }, res.api, upstream);
    expect(res.value.statusCode).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
    expect(res.value.headers.get('cache-control')).toContain('no-store');
  });

  it('deduplicates in-flight requests and caches only successful data for 120 seconds', async () => {
    let resolve!: (value: OperationalStatus) => void;
    const upstream = mock(() => new Promise<OperationalStatus>((done) => { resolve = done; }));
    const first = response();
    const second = response();
    const one = handler({ method: 'GET', query: { slug: 'arapahoe-basin-co' } }, first.api, upstream);
    const two = handler({ method: 'GET', query: { slug: 'arapahoe-basin-co' } }, second.api, upstream);
    expect(upstream).toHaveBeenCalledTimes(1);
    resolve(status);
    await Promise.all([one, two]);
    const third = response();
    await handler({ method: 'GET', query: { slug: 'arapahoe-basin-co' } }, third.api, upstream);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(third.value.headers.get('cache-control')).toBe('public, s-maxage=120, stale-while-revalidate=60');
  });

  it('does not cache upstream failures or expose raw error details', async () => {
    const upstream = mock(async () => { throw new Error('secret bearer token abc123'); });
    const first = response();
    await handler({ method: 'GET', query: { slug: 'arapahoe-basin-co' } }, first.api, upstream);
    const second = response();
    await handler({ method: 'GET', query: { slug: 'arapahoe-basin-co' } }, second.api, upstream);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(first.value.statusCode).toBe(502);
    expect(first.value.body).toEqual({ error: 'Official status feed unavailable', resortSlug: 'arapahoe-basin-co' });
    expect(first.value.headers.get('cache-control')).toContain('no-store');
  });
});
