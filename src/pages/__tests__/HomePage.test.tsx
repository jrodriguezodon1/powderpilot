import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, screen, waitFor } from '@testing-library/react';
import { HomePage } from '@/pages/HomePage';
import { renderWithProviders } from '@/test/test-utils';
import type { DailyMetrics, HourlyMetrics } from '@/types';

const daily: DailyMetrics[] = Array.from({ length: 14 }, (_, index) => ({ date: `2026-12-${String(7 + index).padStart(2, '0')}`, weatherCode: 73, temperatureMax: -4, temperatureMin: -12, apparentTemperatureMax: -7, apparentTemperatureMin: -16, uvIndexMax: 2, precipitationSum: 8, rainSum: 0, snowfallSum: index + 3, precipitationProbabilityMax: 80, windSpeedMax: 20, windGustsMax: 30 }));
const hourly: HourlyMetrics[] = daily.flatMap((day) => Array.from({ length: 24 }, (_, hour) => ({ time: `${day.date}T${String(hour).padStart(2, '0')}:00`, temperature: -8, apparentTemperature: -12, relativeHumidity: 85, precipitation: 1, rain: 0, snowfall: 1, precipitationProbability: 80, weatherCode: 73, windSpeed: 20, windDirection: 270, windGusts: 30, freezingLevelHeight: 2400 })));
mock.module('@/data/openmeteo', () => ({ fetchMultiModelForecast: mock(async (_a: number, _b: number, elevation: number, band: string) => ({ band, elevation, modelCount: 3, hourly, daily })), fetchForecast: mock(), fetchHistorical: mock(async () => []) }));
mock.module('@/data/nws', () => ({ fetchNWSSnowfall: mock(async () => []) }));
mock.module('react-map-gl/maplibre', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="map">{children}</div>, Marker: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, NavigationControl: () => <div /> }));

beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/'); });

describe('PowderPilot decision workspace', () => {
  it('answers where, when, why, risk and confidence for all nine mountains', async () => {
    await act(async () => renderWithProviders(<HomePage />));
    await waitFor(() => expect(screen.getAllByText(/high confidence/i).length).toBeGreaterThan(0));
    for (const name of ['Arapahoe Basin', 'Copper Mountain', 'Eldora', 'Steamboat', 'Winter Park', 'Aspen Mountain (Ajax)', 'Aspen Highlands', 'Buttermilk', 'Snowmass']) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    expect(screen.queryByText('Vail')).toBeNull();
    expect(screen.queryByText('Breckenridge')).toBeNull();
    expect(screen.getByText(/Decision rationale/i)).toBeInTheDocument();
    expect(screen.getByText(/14-day decision matrix/i)).toBeInTheDocument();
    expect(screen.queryByText('Know where to ski tomorrow.')).toBeNull();
  });
});
