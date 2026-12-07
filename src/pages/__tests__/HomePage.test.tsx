import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { act, screen, waitFor } from '@testing-library/react';
import { HomePage } from '@/pages/HomePage';
import { renderWithProviders } from '@/test/test-utils';
import type { DailyMetrics, HourlyMetrics } from '@/types';

const daily: DailyMetrics[] = Array.from({ length: 4 }, (_, index) => ({
  date: `2026-12-0${7 + index}`,
  weatherCode: 73,
  temperatureMax: -4,
  temperatureMin: -12,
  apparentTemperatureMax: -7,
  apparentTemperatureMin: -16,
  uvIndexMax: 2,
  precipitationSum: 8,
  rainSum: 0,
  snowfallSum: index + 3,
  precipitationProbabilityMax: 80,
  windSpeedMax: 20,
  windGustsMax: 30,
}));
const hourly: HourlyMetrics[] = Array.from({ length: 72 }, (_, index) => ({
  time: new Date(Date.UTC(2026, 11, 7, index)).toISOString(),
  temperature: -8,
  apparentTemperature: -12,
  relativeHumidity: 85,
  precipitation: 1,
  rain: 0,
  snowfall: 1,
  precipitationProbability: 80,
  weatherCode: 73,
  windSpeed: 20,
  windDirection: 270,
  windGusts: 30,
  freezingLevelHeight: 2400,
}));

mock.module('@/data/openmeteo', () => ({
  fetchForecast: mock(async () => ({ band: 'mid', elevation: 3050, modelCount: 3, hourly, daily })),
  fetchHistorical: mock(async () => []),
  fetchMultiModelForecast: mock(async () => ({ band: 'mid', elevation: 3050, modelCount: 3, hourly, daily })),
}));
mock.module('@/data/nws', () => ({
  fetchNWSSnowfall: mock(async () => []),
  nwsToSnowMap: mock(() => new Map()),
}));

beforeEach(() => localStorage.clear());

async function renderHomePage() {
  await act(async () => renderWithProviders(<HomePage />));
  await waitFor(() => expect(screen.getAllByText('high confidence')).toHaveLength(6));
}

describe('PowderPilot Colorado home', () => {
  it('immediately compares the six launch resorts with no favorites', async () => {
    await renderHomePage();
    for (const name of ['Eldora', 'Winter Park', 'Copper Mountain', 'Breckenridge', 'Vail', 'Steamboat']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
  });

  it('uses the product name and positioning', async () => {
    await renderHomePage();
    expect(screen.getByRole('heading', { name: 'PowderPilot' })).toBeInTheDocument();
    expect(screen.getByText('Know where to ski tomorrow.')).toBeInTheDocument();
  });

  it('defaults to Powder Score ranking and explains the methodology', async () => {
    await renderHomePage();
    expect(screen.getByRole('combobox', { name: /sort by/i })).toHaveValue('score');
    expect(screen.getByText(/powder score combines/i)).toBeInTheDocument();
    expect(screen.getByText(/not a substitute for official avalanche/i)).toBeInTheDocument();
  });

  it('keeps search and removes personal easter eggs', async () => {
    await renderHomePage();
    expect(screen.getByLabelText('Search resorts')).toBeInTheDocument();
    expect(document.querySelector('[data-testid$="easter-egg"]')).toBeNull();
  });
});
