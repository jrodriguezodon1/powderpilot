import { describe, expect, it } from 'bun:test';
import { buildPlannerDays, buildResortPlan, rankResortPlans } from '@/planner/transforms';
import type { HourlyMetrics, ResortForecast } from '@/types';
import { getResortBySlug } from '@/data/resorts';

const resort = getResortBySlug('copper-mountain-co')!;
const dates = Array.from({ length: 14 }, (_, i) => `2026-12-${String(7 + i).padStart(2, '0')}`);
const daily = dates.map((date, i) => ({ date, weatherCode: 73, temperatureMax: -4, temperatureMin: -12, apparentTemperatureMax: -7, apparentTemperatureMin: -16, uvIndexMax: 2, precipitationSum: 8, rainSum: i === 2 ? 6 : 0, snowfallSum: 14 - i, precipitationProbabilityMax: 80, windSpeedMax: 20, windGustsMax: i === 1 ? 76 : 30 }));
const hourly = dates.flatMap((date, day) => Array.from({ length: 24 }, (_, hour) => ({ time: `${date}T${String(hour).padStart(2, '0')}:00`, temperature: -8, apparentTemperature: -12, relativeHumidity: 85, precipitation: 1, rain: day === 2 ? .3 : 0, snowfall: (14 - day) / 24, precipitationProbability: 80, weatherCode: 73, windSpeed: 20, windDirection: 270, windGusts: day === 1 ? 76 : 30, freezingLevelHeight: day === 2 ? 3900 : 2400 })));
const forecast: ResortForecast = { resort, fetchedAt: '2026-12-06T12:00:00Z', base: { band: 'base', elevation: resort.elevation.base, modelCount: 3, daily, hourly }, mid: { band: 'mid', elevation: resort.elevation.mid, modelCount: 3, daily, hourly }, top: { band: 'top', elevation: resort.elevation.top, modelCount: 3, daily, hourly } };

const metric = (date: string, hour: number, snowfall: number): HourlyMetrics => ({
  time: `${date}T${String(hour).padStart(2, '0')}:00`, temperature: -8, apparentTemperature: -12,
  relativeHumidity: 85, precipitation: 0, rain: 0, snowfall, precipitationProbability: 0,
  weatherCode: 3, windSpeed: hour, windDirection: 270, windGusts: hour + 20, freezingLevelHeight: 2400,
});

describe('planner transforms', () => {
  it('creates exactly fourteen America/Denver planning dates', () => {
    expect(buildPlannerDays(new Date('2026-12-06T20:00:00Z'))).toEqual(dates);
  });

  it('builds daily decisions without mapping missing values to zero', () => {
    const plan = buildResortPlan(resort, forecast, dates);
    expect(plan.days).toHaveLength(14);
    expect(plan.days[0]?.snowCm).toBe(13.7);
    expect(plan.days[1]?.risk).toBe('high');
    expect(plan.days[2]?.risk).toBe('high');
    expect(plan.days[13]?.confidence).toBe('low');
    const missing = buildResortPlan(resort, null, dates);
    expect(missing.days[0]?.snowCm).toBeUndefined();
    expect(missing.days[0]?.score).toBeUndefined();
  });

  it('uses complete 6am-to-6am windows and includes the last date next morning', () => {
    const coverageDates = ['2026-12-06', ...dates, '2026-12-21'];
    const coverageHourly = coverageDates.flatMap((date) => Array.from({ length: 24 }, (_, hour) => metric(date, hour, date === '2026-12-21' && hour < 6 ? 2 : 0)));
    const midOnly = { resort, fetchedAt: forecast.fetchedAt, mid: { ...forecast.mid, hourly: coverageHourly } };
    const plan = buildResortPlan(resort, midOnly, dates);
    expect(plan.days).toHaveLength(14);
    expect(plan.days[13]?.snowCm).toBe(12);
    expect(plan.days[13]?.gustKph).toBe(43);
  });

  it('looks backward for 72-hour and 7-day snow instead of leaking future snow', () => {
    const selected = ['2026-12-08'];
    const times = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'];
    const leakageHourly = times.flatMap((date) => Array.from({ length: 24 }, (_, hour) => metric(date, hour, date >= '2026-12-09' ? 10 : 0)));
    const dailyRows = times.map((date) => ({ ...daily[0]!, date, snowfallSum: date >= '2026-12-09' ? 240 : 0 }));
    const plan = buildResortPlan(resort, { resort, fetchedAt: forecast.fetchedAt, mid: { ...forecast.mid, hourly: leakageHourly, daily: dailyRows } }, selected);
    expect(plan.days[0]?.snow72Cm).toBe(0);
    expect(plan.days[0]?.snow7dCm).toBe(0);
  });

  it('ranks available scores first and keeps failures legible', () => {
    const good = buildResortPlan(resort, forecast, dates);
    const failed = buildResortPlan(getResortBySlug('eldora-co')!, null, dates, 'Feed unavailable');
    const ranked = rankResortPlans([failed, good], dates[0]!);
    expect(ranked[0]?.resort.slug).toBe(resort.slug);
    expect(ranked[1]?.error).toBe('Feed unavailable');
  });
});
