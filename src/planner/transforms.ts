import type { ConfidenceLevel, RiskLevel } from '@/utils/powderScore';
import type { BandForecast, Resort, ResortForecast } from '@/types';
import { calculatePowderScore } from '@/utils/powderScore';

export interface PlannerDay {
  date: string;
  snowCm?: number;
  openingSnowCm?: number;
  snow72Cm?: number;
  snow7dCm?: number;
  windKph?: number;
  gustKph?: number;
  score?: number;
  risk: RiskLevel;
  confidence: ConfidenceLevel;
  confidenceReason: string;
  why: string;
  freezeRainRisk: RiskLevel;
  windRisk: RiskLevel;
}
export interface ResortPlan { resort: Resort; days: PlannerDay[]; fetchedAt?: string; error?: string }
export interface PlannerForecast { resort: Resort; fetchedAt: string; mid: BandForecast }
type ForecastInput = ResortForecast | PlannerForecast;

function dateInDenver(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function addPlannerDays(date: string, count: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}
export function buildPlannerDays(now = new Date()): string[] {
  const today = dateInDenver(now);
  return Array.from({ length: 14 }, (_, index) => addPlannerDays(today, index + 1));
}

const round = (value: number) => Math.round(value * 10) / 10;
const inWindow = (time: string, start: string, end: string) => time >= start && time < end;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const maxOrUndefined = (values: number[]) => values.length ? Math.max(...values) : undefined;

export function buildResortPlan(resort: Resort, forecast: ForecastInput | null, dates: string[], error?: string): ResortPlan {
  const band = forecast?.mid ?? (forecast as ResortForecast | null)?.top;
  const hourly = band?.hourly ?? [];
  const days = dates.map((date, index): PlannerDay => {
    const skiStart = `${date}T06:00`;
    const skiEnd = `${addPlannerDays(date, 1)}T06:00`;
    const openingStart = `${addPlannerDays(date, -1)}T18:00`;
    const trailing72Start = `${addPlannerDays(date, -3)}T06:00`;
    const trailing7dStart = `${addPlannerDays(date, -7)}T06:00`;
    const skiHours = hourly.filter((hour) => inWindow(hour.time, skiStart, skiEnd));
    const openingHours = hourly.filter((hour) => inWindow(hour.time, openingStart, skiStart));
    const trailing72 = hourly.filter((hour) => inWindow(hour.time, trailing72Start, skiStart));
    const trailing7d = hourly.filter((hour) => inWindow(hour.time, trailing7dStart, skiStart));
    if (!skiHours.length) return { date, risk: 'unknown', confidence: 'low', confidenceReason: 'Forecast coverage unavailable', why: 'Waiting for forecast coverage.', freezeRainRisk: 'unknown', windRisk: 'unknown' };

    const skiSnow = sum(skiHours.map((hour) => hour.snowfall));
    const snow72 = sum(trailing72.map((hour) => hour.snowfall));
    const snow7d = sum(trailing7d.map((hour) => hour.snowfall));
    const gust = maxOrUndefined(skiHours.map((hour) => hour.windGusts));
    const wind = maxOrUndefined(skiHours.map((hour) => hour.windSpeed));
    const freezing = maxOrUndefined(skiHours.map((hour) => hour.freezingLevelHeight));
    const score = calculatePowderScore({
      snow24hCm: skiSnow,
      snow72hCm: snow72,
      maxWindGustKph: gust,
      rainMm: sum(skiHours.map((hour) => hour.rain)),
      minFreezingLevelMarginM: freezing === undefined ? undefined : resort.elevation.mid - freezing,
      modelCount: band?.modelCount,
    });
    const confidence: ConfidenceLevel = index >= 7 ? 'low' : index >= 4 && score.confidence === 'high' ? 'medium' : score.confidence;
    const risk: RiskLevel = score.windRisk === 'high' || score.freezeRainRisk === 'high' ? 'high' : score.windRisk === 'moderate' || score.freezeRainRisk === 'moderate' ? 'moderate' : score.windRisk === 'unknown' && score.freezeRainRisk === 'unknown' ? 'unknown' : 'low';
    return {
      date,
      snowCm: round(skiSnow),
      openingSnowCm: round(sum(openingHours.map((hour) => hour.snowfall))),
      snow72Cm: round(snow72),
      snow7dCm: round(snow7d),
      windKph: wind === undefined ? undefined : round(wind),
      gustKph: gust === undefined ? undefined : round(gust),
      score: score.score,
      risk,
      confidence,
      confidenceReason: index >= 7 ? 'Extended range; model spread and timing uncertainty increase after day 7.' : `${band?.modelCount ?? 0}-model guidance with ${index < 4 ? 'near-term' : 'mid-range'} coverage.`,
      why: score.why,
      freezeRainRisk: score.freezeRainRisk,
      windRisk: score.windRisk,
    };
  });
  return { resort, days, fetchedAt: forecast?.fetchedAt, ...(error ? { error } : {}) };
}

export function rankResortPlans(plans: ResortPlan[], date: string): ResortPlan[] {
  return [...plans].sort((a, b) => {
    const av = a.days.find((day) => day.date === date)?.score;
    const bv = b.days.find((day) => day.date === date)?.score;
    if (av === undefined) return bv === undefined ? a.resort.name.localeCompare(b.resort.name) : 1;
    if (bv === undefined) return -1;
    return bv - av;
  });
}
