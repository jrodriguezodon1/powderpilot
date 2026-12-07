import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { PowderCard } from '@/components/PowderCard';
import { getResortBySlug } from '@/data/resorts';
import { renderWithProviders } from '@/test/test-utils';
import type { HourlyMetrics } from '@/types';

const hourly: HourlyMetrics[] = [
  ['2026-12-06T11:00:00Z', 100],
  ['2026-12-06T13:00:00Z', 1],
  ['2026-12-07T12:00:00Z', 2],
  ['2026-12-07T13:00:00Z', 4],
  ['2026-12-09T13:00:00Z', 8],
].map(([time, snowfall]) => ({
  time: String(time),
  temperature: -8,
  apparentTemperature: -12,
  relativeHumidity: 85,
  precipitation: Number(snowfall),
  rain: 0,
  snowfall: Number(snowfall),
  precipitationProbability: 80,
  weatherCode: 73,
  windSpeed: 20,
  windDirection: 270,
  windGusts: 30,
  freezingLevelHeight: 2400,
}));

const fetchNWSSnowfall = mock(async () => [] as Array<{ startTime: string; endTime: string; snowfallCm: number }>);
const fetchMultiModelForecast = mock(async () => ({
  band: 'mid' as const,
  elevation: 3000,
  modelCount: 3,
  daily: [],
  hourly,
}));

mock.module('@/data/openmeteo', () => ({
  fetchMultiModelForecast,
}));

mock.module('@/data/nws', () => ({
  fetchNWSSnowfall,
}));

beforeEach(() => {
  fetchNWSSnowfall.mockClear();
  fetchNWSSnowfall.mockImplementation(async () => []);
  fetchMultiModelForecast.mockClear();
  fetchMultiModelForecast.mockImplementation(async () => ({
    band: 'mid', elevation: 3000, modelCount: 3, daily: [], hourly,
  }));
});

describe('PowderCard accessibility', () => {
  it('uses a keyboard-activatable resort link without nesting the favorite button', async () => {
    const user = userEvent.setup();
    const resort = getResortBySlug('eldora-co')!;
    renderWithProviders(
      <Routes>
        <Route path="/" element={<PowderCard resort={resort} isFavorite={false} onToggleFavorite={() => {}} />} />
        <Route path="/resort/:slug" element={<h1>Resort detail</h1>} />
      </Routes>,
    );

    const link = screen.getByRole('link', { name: /eldora/i });
    expect(link.querySelector('button')).toBeNull();
    link.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('heading', { name: 'Resort detail' })).toBeInTheDocument();
  });

  it('uses the injected reference time for displayed and scored rolling windows', async () => {
    fetchNWSSnowfall.mockImplementation(async () => []);
    const resort = getResortBySlug('eldora-co')!;
    const onDataLoaded = mock(() => {});
    renderWithProviders(
      <PowderCard
        resort={resort}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onDataLoaded={onDataLoaded}
        referenceTime={new Date('2026-12-06T12:00:00Z')}
      />,
    );

    await waitFor(() => expect(onDataLoaded).toHaveBeenCalled());
    const data = onDataLoaded.mock.calls[0]![1];
    expect(data.snow24hCm).toBe(3);
    expect(data.snow72hCm).toBe(7);
    expect(screen.getByText('1.2"')).toBeInTheDocument();
    expect(screen.getByText('2.8"')).toBeInTheDocument();
  });

  it('uses NWS snowfall in both displayed windows and the Powder Score', async () => {
    fetchNWSSnowfall.mockImplementation(async () => [
      {
        startTime: '2026-12-06T12:00:00.000Z',
        endTime: '2026-12-06T13:00:00.000Z',
        snowfallCm: 202,
        sourceUpdatedAt: '2026-12-06T10:45:00.000Z',
      },
      { startTime: '2026-12-07T11:00:00.000Z', endTime: '2026-12-07T12:00:00.000Z', snowfallCm: 26 },
    ]);
    const resort = getResortBySlug('eldora-co')!;
    const onDataLoaded = mock(() => {});
    renderWithProviders(
      <PowderCard
        resort={resort}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onDataLoaded={onDataLoaded}
        referenceTime={new Date('2026-12-06T12:00:00Z')}
      />,
    );

    await waitFor(() => expect(onDataLoaded).toHaveBeenCalled());
    const data = onDataLoaded.mock.calls[0]![1];
    expect(data.snow24hCm).toBe(70.5);
    expect(data.snow72hCm).toBe(74.5);
    expect(data.nwsUpdatedAt).toBe('2026-12-06T10:45:00.000Z');
    expect(screen.getByText('27.8"')).toBeInTheDocument();
    expect(screen.getByText('29.3"')).toBeInTheDocument();
    expect(fetchNWSSnowfall).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/^NWS guidance /)).toBeInTheDocument();
  });

  it('falls back to the Open-Meteo windows when NWS is unavailable', async () => {
    fetchNWSSnowfall.mockImplementation(async () => { throw new Error('NWS unavailable'); });
    const resort = getResortBySlug('eldora-co')!;
    const onDataLoaded = mock(() => {});
    renderWithProviders(
      <PowderCard
        resort={resort}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onDataLoaded={onDataLoaded}
        referenceTime={new Date('2026-12-06T12:00:00Z')}
      />,
    );

    await waitFor(() => expect(onDataLoaded).toHaveBeenCalled());
    const data = onDataLoaded.mock.calls[0]![1];
    expect(data.snow24hCm).toBe(3);
    expect(data.snow72hCm).toBe(7);
    expect(screen.queryByText('Forecast unavailable')).toBeNull();
  });

  it('labels the actual completion time as Fetched, not Updated', async () => {
    const resort = getResortBySlug('eldora-co')!;
    const onDataLoaded = mock(() => {});
    renderWithProviders(
      <PowderCard
        resort={resort}
        isFavorite={false}
        onToggleFavorite={() => {}}
        onDataLoaded={onDataLoaded}
        referenceTime={new Date('2000-01-01T00:00:00.000Z')}
      />,
    );

    await waitFor(() => expect(onDataLoaded).toHaveBeenCalled());
    expect(onDataLoaded.mock.calls[0]![1].fetchedAt).not.toBe('2000-01-01T00:00:00.000Z');
    expect(screen.getByText(/^Fetched /)).toBeInTheDocument();
    expect(screen.queryByText(/^Updated /)).toBeNull();
    expect(screen.queryByText(/^NWS guidance /)).toBeNull();
  });

  it('aborts both provider requests when unmounted', async () => {
    let openMeteoSignal: AbortSignal | undefined;
    let nwsSignal: AbortSignal | undefined;
    fetchMultiModelForecast.mockImplementation(async (...args: unknown[]) => {
      openMeteoSignal = args.at(-1) as AbortSignal;
      return new Promise(() => {});
    });
    fetchNWSSnowfall.mockImplementation(async (...args: unknown[]) => {
      nwsSignal = args.at(-1) as AbortSignal;
      return new Promise(() => {});
    });
    const resort = getResortBySlug('eldora-co')!;
    const view = renderWithProviders(
      <PowderCard resort={resort} isFavorite={false} onToggleFavorite={() => {}} />,
    );
    await waitFor(() => expect(openMeteoSignal).toBeDefined());

    view.unmount();

    expect(openMeteoSignal?.aborted).toBe(true);
    expect(nwsSignal?.aborted).toBe(true);
  });
});