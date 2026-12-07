import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import { useOperationalStatus } from '../useOperationalStatus';
import type { OperationalStatus } from '../adapters';

const payload = (resortSlug: string): OperationalStatus => ({
  resortSlug,
  observedAt: '2026-12-07T12:00:00Z',
  sourceUrl: 'https://example.test/status',
  sourceLabel: 'Official feed',
  trails: [], lifts: [], coverage: { trails: true, lifts: true }, warning: 'Prototype',
});
const jsonResponse = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => mock.restore());

describe('useOperationalStatus lifecycle', () => {
  it('clears previous resort data and aborts its request when the slug changes', async () => {
    const signals: AbortSignal[] = [];
    globalThis.fetch = mock(async (url: string | URL | Request, init?: RequestInit) => {
      signals.push(init!.signal as AbortSignal);
      const slug = String(url).split('/').pop()!;
      return jsonResponse(payload(slug));
    }) as typeof fetch;
    const { result, rerender } = renderHook(({ slug }) => useOperationalStatus(slug), { initialProps: { slug: 'arapahoe-basin-co' } });
    await waitFor(() => expect(result.current.data?.resortSlug).toBe('arapahoe-basin-co'));
    rerender({ slug: 'copper-mountain-co' });
    expect(result.current.data).toBeUndefined();
    expect(result.current.loading).toBe(true);
    expect(signals[0]!.aborted).toBe(true);
    await waitFor(() => expect(result.current.data?.resortSlug).toBe('copper-mountain-co'));
  });

  it('retains static geometry by exposing no stale status data after a failed refresh', async () => {
    let calls = 0;
    globalThis.fetch = mock(async () => ++calls === 1 ? jsonResponse(payload('arapahoe-basin-co')) : jsonResponse({ error: 'unavailable' }, 502)) as typeof fetch;
    const { result } = renderHook(() => useOperationalStatus('arapahoe-basin-co'));
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.refresh());
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.error).toMatch(/502/));
    expect(result.current.data).toBeUndefined();
  });

  it('ignores a late response and payloads whose resortSlug does not match the request', async () => {
    const resolvers: Array<(response: Response) => void> = [];
    globalThis.fetch = mock(() => new Promise<Response>((resolve) => resolvers.push(resolve))) as typeof fetch;
    const { result, rerender } = renderHook(({ slug }) => useOperationalStatus(slug), { initialProps: { slug: 'arapahoe-basin-co' } });
    await waitFor(() => expect(resolvers).toHaveLength(1));
    rerender({ slug: 'copper-mountain-co' });
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => { resolvers[0]!(jsonResponse(payload('arapahoe-basin-co'))); });
    expect(result.current.data).toBeUndefined();
    await act(async () => { resolvers[1]!(jsonResponse(payload('eldora-co'))); });
    await waitFor(() => expect(result.current.error).toMatch(/mismatch/i));
    expect(result.current.data).toBeUndefined();
  });
});
