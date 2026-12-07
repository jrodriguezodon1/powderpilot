import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, screen, waitFor } from '@testing-library/react';
import { useForecast } from '@/hooks/useWeather';
import { getResortBySlug } from '@/data/resorts';
import { renderWithProviders } from '@/test/test-utils';
import type { BandForecast } from '@/types';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const requests: Array<{ signal: AbortSignal; result: Deferred<BandForecast> }> = [];
const fetchMultiModelForecast = mock(async (...args: unknown[]) => {
  const result = deferred<BandForecast>();
  requests.push({ signal: args.at(-1) as AbortSignal, result });
  return result.promise;
});
const fetchNWSSnowfall = mock(async () => []);

mock.module('@/data/openmeteo', () => ({
  fetchMultiModelForecast,
  fetchHistorical: mock(async () => []),
}));
mock.module('@/data/nws', () => ({ fetchNWSSnowfall }));

function forecast(elevation: number, band: BandForecast['band']): BandForecast {
  return { band, elevation, modelCount: 3, utcOffsetSeconds: 0, hourly: [], daily: [] };
}

function Harness() {
  const result = useForecast(getResortBySlug('eldora-co'));
  return (
    <>
      <button type="button" onClick={result.refetch}>Refresh</button>
      <output>{result.forecast?.base.elevation ?? 'none'}</output>
    </>
  );
}

beforeEach(() => {
  requests.length = 0;
  fetchMultiModelForecast.mockClear();
  fetchNWSSnowfall.mockClear();
});

describe('useForecast cancellation', () => {
  it('aborts the prior load on refetch, ignores its late result, and aborts the active load on unmount', async () => {
    const view = renderWithProviders(<Harness />);
    await waitFor(() => expect(requests).toHaveLength(3));
    const firstSignals = requests.slice(0, 3).map((request) => request.signal);
    expect(new Set(firstSignals).size).toBe(1);

    await act(async () => {
      screen.getByRole('button', { name: 'Refresh' }).click();
    });
    await waitFor(() => expect(requests).toHaveLength(6));
    expect(firstSignals.every((signal) => signal.aborted)).toBe(true);

    const second = requests.slice(3, 6);
    expect(new Set(second.map((request) => request.signal)).size).toBe(1);
    await act(async () => {
      second[0]!.result.resolve(forecast(20, 'base'));
      second[1]!.result.resolve(forecast(21, 'mid'));
      second[2]!.result.resolve(forecast(22, 'top'));
    });
    await waitFor(() => expect(screen.getByText('20')).toBeInTheDocument());

    await act(async () => {
      requests[0]!.result.resolve(forecast(10, 'base'));
      requests[1]!.result.resolve(forecast(11, 'mid'));
      requests[2]!.result.resolve(forecast(12, 'top'));
    });
    expect(screen.getByText('20')).toBeInTheDocument();

    view.unmount();
    expect(second[0]!.signal.aborted).toBe(true);
  });
});
