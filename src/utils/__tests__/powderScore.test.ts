import { describe, expect, it } from 'bun:test';
import {
  POWDER_SCORE_WEIGHTS,
  calculatePowderScore,
  getNwsBlendedRollingForecastMetrics,
  getRollingForecastMetrics,
  updateDailySnowfallFromHourly,
} from '@/utils/powderScore';
import type { NWSSnowfallInterval } from '@/data/nws';
import type { HourlyMetrics } from '@/types';

const hour = (time: string, snowfall: number, windGusts = 30): HourlyMetrics => ({
  time,
  temperature: -8,
  apparentTemperature: -12,
  relativeHumidity: 85,
  precipitation: snowfall,
  rain: 0,
  snowfall,
  precipitationProbability: 80,
  weatherCode: 73,
  windSpeed: 20,
  windDirection: 270,
  windGusts,
  freezingLevelHeight: 2400,
});

describe('calculatePowderScore', () => {
  it('exposes inspectable weights that total 100', () => {
    expect(POWDER_SCORE_WEIGHTS).toEqual({
      snow24h: 50,
      snow72h: 25,
      wind: 15,
      freezeRain: 10,
    });
    expect(Object.values(POWDER_SCORE_WEIGHTS).reduce((sum, value) => sum + value, 0)).toBe(100);
  });

  it('rewards deep snow while penalizing dangerous wind and rain', () => {
    const ideal = calculatePowderScore({
      snow24hCm: 30,
      snow72hCm: 60,
      maxWindGustKph: 20,
      rainMm: 0,
      minFreezingLevelMarginM: 500,
      modelCount: 3,
    });
    const risky = calculatePowderScore({
      snow24hCm: 30,
      snow72hCm: 60,
      maxWindGustKph: 90,
      rainMm: 15,
      minFreezingLevelMarginM: -300,
      modelCount: 1,
    });

    expect(ideal.score).toBeGreaterThan(risky.score);
    expect(ideal.windRisk).toBe('low');
    expect(risky.windRisk).toBe('high');
    expect(risky.freezeRainRisk).toBe('high');
    expect(ideal.confidence).toBe('high');
    expect(risky.confidence).toBe('low');
  });

  it('is safe with partial or invalid data and always clamps to 0-100', () => {
    const partial = calculatePowderScore({ snow24hCm: Number.NaN, snow72hCm: 500 });
    const empty = calculatePowderScore({});

    expect(partial.score).toBeGreaterThanOrEqual(0);
    expect(partial.score).toBeLessThanOrEqual(100);
    expect(empty.score).toBeGreaterThanOrEqual(0);
    expect(empty.score).toBeLessThanOrEqual(100);
    expect(empty.confidence).toBe('low');
    expect(empty.why).toMatch(/limited forecast data/i);
  });

  it('produces a short human-readable explanation', () => {
    const result = calculatePowderScore({
      snow24hCm: 18,
      snow72hCm: 35,
      maxWindGustKph: 75,
      rainMm: 0,
      minFreezingLevelMarginM: 250,
      modelCount: 2,
    });

    expect(result.why.length).toBeLessThan(120);
    expect(result.why).toMatch(/snow/i);
    expect(result.why).toMatch(/wind/i);
  });
});

describe('getRollingForecastMetrics', () => {
  it('uses rolling 24h and 72h windows anchored to the reference time', () => {
    const hourly = [
      hour('2026-12-06T11:00:00.000Z', 100),
      hour('2026-12-06T12:00:00.000Z', 1),
      hour('2026-12-07T11:00:00.000Z', 2),
      hour('2026-12-07T12:00:00.000Z', 4),
      hour('2026-12-09T11:00:00.000Z', 8),
      hour('2026-12-09T12:00:00.000Z', 16),
    ];

    expect(getRollingForecastMetrics(hourly, 3000, new Date('2026-12-06T12:00:00.000Z'))).toEqual({
      snow24hCm: 6,
      snow72hCm: 30,
      maxWindGustKph: 30,
      rainMm: 0,
      minFreezingLevelMarginM: 600,
    });
  });

  it('treats each sum as the preceding hour with no previous-hour leakage and includes the far end', () => {
    const hourly = [
      hour('2026-12-06T12:00:00.000Z', 100), // [11:00, 12:00): elapsed
      hour('2026-12-06T13:00:00.000Z', 1),   // first hour
      hour('2026-12-07T12:00:00.000Z', 2),   // last hour, ending at +24h
      hour('2026-12-07T13:00:00.000Z', 100), // starts at +24h
    ];

    const result = getRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:00:00.000Z'),
    );

    expect(result.snow24hCm).toBe(3);
  });

  it('includes only the future fraction of partially elapsed and far-end hourly sums', () => {
    const hourly = [
      hour('2026-12-06T13:00:00.000Z', 10), // 30 future minutes
      hour('2026-12-07T13:00:00.000Z', 20), // 30 minutes inside the 24h window
    ];

    const result = getRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:30:00.000Z'),
    );

    expect(result.snow24hCm).toBe(15);
  });

  it('blends NWS intervals into only their matching hourly buckets', () => {
    const hourly = Array.from({ length: 30 }, (_, index) => (
      hour(new Date(Date.UTC(2026, 11, 6, 12 + index)).toISOString(), 1)
    ));
    const intervals: NWSSnowfallInterval[] = [{
      startTime: '2026-12-06T18:00:00.000Z',
      endTime: '2026-12-07T00:00:00.000Z',
      snowfallCm: 12,
    }];

    const result = getNwsBlendedRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:00:00.000Z'),
      intervals,
    );

    expect(result.snow24hCm).toBe(25.8);
    expect(result.snow72hCm).toBe(30.8);
  });

  it('applies explicit zero NWS guidance as a 30% downward blend', () => {
    const hourly = [hour('2026-12-06T13:00:00.000Z', 10)];
    const intervals: NWSSnowfallInterval[] = [{
      startTime: '2026-12-06T12:00:00.000Z',
      endTime: '2026-12-06T13:00:00.000Z',
      snowfallCm: 0,
    }];

    const result = getNwsBlendedRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:00:00.000Z'),
      intervals,
    );
    expect(result.snow24hCm).toBe(7);
  });

  it('blends NWS guidance against the preceding-hour model bucket', () => {
    const hourly = [
      hour('2026-12-06T12:00:00.000Z', 100),
      hour('2026-12-06T13:00:00.000Z', 10),
    ];
    const intervals: NWSSnowfallInterval[] = [{
      startTime: '2026-12-06T12:00:00.000Z',
      endTime: '2026-12-06T13:00:00.000Z',
      snowfallCm: 20,
    }];

    const result = getNwsBlendedRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:00:00.000Z'),
      intervals,
    );

    expect(result.snow24hCm).toBe(13);
  });

  it('does not apply elapsed NWS intervals to future rolling windows', () => {
    const hourly = [hour('2026-12-06T13:00:00.000Z', 10)];
    const intervals: NWSSnowfallInterval[] = [{
      startTime: '2026-12-06T00:00:00.000Z',
      endTime: '2026-12-06T06:00:00.000Z',
      snowfallCm: 60,
    }];

    const result = getNwsBlendedRollingForecastMetrics(
      hourly,
      3000,
      new Date('2026-12-06T12:00:00.000Z'),
      intervals,
    );
    expect(result.snow24hCm).toBe(10);
  });
});

describe('updateDailySnowfallFromHourly', () => {
  it('updates covered ski days without zeroing days absent from the hourly forecast', () => {
    const daily = [
      { date: '2026-12-05', snowfallSum: 9 },
      { date: '2026-12-06', snowfallSum: 4 },
    ];
    const hourly = [
      hour('2026-12-06T06:00:00.000Z', 2),
      hour('2026-12-07T05:00:00.000Z', 3),
    ];

    updateDailySnowfallFromHourly(daily, hourly);

    expect(daily).toEqual([
      { date: '2026-12-05', snowfallSum: 9 },
      { date: '2026-12-06', snowfallSum: 5 },
    ]);
  });
});
