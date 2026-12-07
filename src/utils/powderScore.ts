import type { HourlyMetrics } from '@/types';
import type { NWSSnowfallInterval } from '@/data/nws';

export const POWDER_SCORE_WEIGHTS = {
  snow24h: 50,
  snow72h: 25,
  wind: 15,
  freezeRain: 10,
} as const;

export type RiskLevel = 'low' | 'moderate' | 'high' | 'unknown';
export type ConfidenceLevel = 'low' | 'medium' | 'high';

export interface PowderScoreInput {
  snow24hCm?: number;
  snow72hCm?: number;
  maxWindGustKph?: number;
  rainMm?: number;
  minFreezingLevelMarginM?: number;
  modelCount?: number;
}

export interface PowderScoreResult {
  score: number;
  confidence: ConfidenceLevel;
  windRisk: RiskLevel;
  freezeRainRisk: RiskLevel;
  why: string;
  contributions: Record<keyof typeof POWDER_SCORE_WEIGHTS, number | null>;
}

const valid = (value: number | undefined): value is number => Number.isFinite(value);
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export interface RollingForecastMetrics {
  snow24hCm: number;
  snow72hCm: number;
  maxWindGustKph?: number;
  rainMm?: number;
  minFreezingLevelMarginM?: number;
}

function timestampMs(time: string, utcOffsetSeconds = 0): number {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(time);
  const parsed = Date.parse(hasZone ? time : `${time}Z`);
  return hasZone ? parsed : parsed - utcOffsetSeconds * 1000;
}

const HOUR_MS = 60 * 60 * 1000;

function overlapFraction(bucketStart: number, bucketEnd: number, windowStart: number, windowEnd: number): number {
  return Math.max(0, Math.min(bucketEnd, windowEnd) - Math.max(bucketStart, windowStart)) / HOUR_MS;
}

/**
 * Open-Meteo hourly snowfall and precipitation are sums for [timestamp - 1h, timestamp).
 * Rolling totals prorate sums by temporal overlap, so elapsed portions of the current
 * bucket and portions beyond the far boundary are excluded conservatively.
 */
export function getRollingForecastMetrics(
  hourly: HourlyMetrics[],
  elevationM: number,
  referenceTime: Date,
): RollingForecastMetrics {
  const start = referenceTime.getTime();
  const end24 = start + 24 * HOUR_MS;
  const end72 = start + 72 * HOUR_MS;
  const next72 = hourly.flatMap((row) => {
    const bucketEnd = timestampMs(row.time);
    const bucketStart = bucketEnd - HOUR_MS;
    const fraction72 = overlapFraction(bucketStart, bucketEnd, start, end72);
    return Number.isFinite(bucketEnd) && fraction72 > 0
      ? [{ row, bucketStart, bucketEnd, fraction72 }]
      : [];
  });

  return {
    snow24hCm: next72.reduce(
      (sum, { row, bucketStart, bucketEnd }) => (
        sum + row.snowfall * overlapFraction(bucketStart, bucketEnd, start, end24)
      ),
      0,
    ),
    snow72hCm: next72.reduce((sum, { row, fraction72 }) => sum + row.snowfall * fraction72, 0),
    maxWindGustKph: next72.length ? Math.max(...next72.map(({ row }) => row.windGusts)) : undefined,
    rainMm: next72.length
      ? next72.reduce((sum, { row, fraction72 }) => sum + row.rain * fraction72, 0)
      : undefined,
    minFreezingLevelMarginM: next72.length
      ? Math.min(...next72.map(({ row }) => elevationM - row.freezingLevelHeight))
      : undefined,
  };
}

export function getNwsBlendedRollingForecastMetrics(
  hourly: HourlyMetrics[],
  elevationM: number,
  referenceTime: Date,
  nwsIntervals: NWSSnowfallInterval[],
  utcOffsetSeconds = 0,
): RollingForecastMetrics {
  if (nwsIntervals.length === 0) {
    return getRollingForecastMetrics(hourly, elevationM, referenceTime);
  }

  const metrics = getRollingForecastMetrics(
    blendHourlyWithNWS(hourly, nwsIntervals, referenceTime, utcOffsetSeconds),
    elevationM,
    referenceTime,
  );
  return {
    ...metrics,
    snow24hCm: Math.round(metrics.snow24hCm * 100) / 100,
    snow72hCm: Math.round(metrics.snow72hCm * 100) / 100,
  };
}

/** Blend interval totals into overlapping preceding-hour model buckets. */
export function blendHourlyWithNWS(
  hourly: HourlyMetrics[],
  nwsIntervals: NWSSnowfallInterval[],
  referenceTime: Date,
  utcOffsetSeconds = 0,
  nwsWeight = 0.3,
): HourlyMetrics[] {
  const referenceMs = referenceTime.getTime();
  const intervals = nwsIntervals
    .map((interval) => ({
      ...interval,
      startMs: Date.parse(interval.startTime),
      endMs: Date.parse(interval.endTime),
    }))
    .filter((interval) => (
      Number.isFinite(interval.startMs)
      && Number.isFinite(interval.endMs)
      && interval.endMs > interval.startMs
      && interval.endMs > referenceMs
    ));

  return hourly.map((row) => {
    const bucketEnd = timestampMs(row.time, utcOffsetSeconds);
    const bucketStart = bucketEnd - HOUR_MS;
    if (!Number.isFinite(bucketEnd) || bucketEnd <= referenceMs) return row;

    const futureStart = Math.max(bucketStart, referenceMs);
    const futureFraction = (bucketEnd - futureStart) / HOUR_MS;
    let hasGuidance = false;
    let nwsFutureSnowfall = 0;
    for (const interval of intervals) {
      const overlapMs = Math.max(
        0,
        Math.min(bucketEnd, interval.endMs) - Math.max(futureStart, interval.startMs),
      );
      if (overlapMs === 0) continue;
      hasGuidance = true;
      nwsFutureSnowfall += interval.snowfallCm * (overlapMs / (interval.endMs - interval.startMs));
    }
    if (!hasGuidance) return row;

    // Store an equivalent full-bucket total. Rolling-window prorating then yields
    // exactly the blended future amount without leaking elapsed NWS guidance.
    const equivalentNwsBucketTotal = nwsFutureSnowfall / futureFraction;
    return {
      ...row,
      snowfall: (1 - nwsWeight) * row.snowfall + nwsWeight * equivalentNwsBucketTotal,
    };
  });
}

/** Recompute covered 6am–6am ski days while preserving uncovered daily data. */
export function updateDailySnowfallFromHourly<T extends { date: string; snowfallSum: number }>(
  daily: T[],
  hourly: HourlyMetrics[],
): void {
  for (const day of daily) {
    const next = new Date(`${day.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const nextDate = next.toISOString().slice(0, 10);
    const covered = hourly.filter((row) => {
      const date = row.time.slice(0, 10);
      const hour = Number(row.time.slice(11, 13));
      return date === day.date && hour >= 6 || date === nextDate && hour < 6;
    });
    if (covered.length > 0) {
      day.snowfallSum = covered.reduce((total, row) => total + row.snowfall, 0);
    }
  }
}

export function calculatePowderScore(input: PowderScoreInput): PowderScoreResult {
  const snow24 = valid(input.snow24hCm) ? Math.max(0, input.snow24hCm) : undefined;
  const snow72 = valid(input.snow72hCm) ? Math.max(0, input.snow72hCm) : undefined;
  const wind = valid(input.maxWindGustKph) ? Math.max(0, input.maxWindGustKph) : undefined;
  const rain = valid(input.rainMm) ? Math.max(0, input.rainMm) : undefined;
  const freezeMargin = valid(input.minFreezingLevelMarginM) ? input.minFreezingLevelMarginM : undefined;

  const windRisk: RiskLevel = wind === undefined ? 'unknown' : wind >= 70 ? 'high' : wind >= 45 ? 'moderate' : 'low';
  const freezeRainRisk: RiskLevel = rain === undefined && freezeMargin === undefined
    ? 'unknown'
    : (rain ?? 0) >= 5 || (freezeMargin ?? Infinity) < 0
      ? 'high'
      : (rain ?? 0) > 0 || (freezeMargin ?? Infinity) < 250
        ? 'moderate'
        : 'low';

  const factors = {
    snow24h: snow24 === undefined ? null : clamp(snow24 / 30),
    snow72h: snow72 === undefined ? null : clamp(snow72 / 60),
    wind: wind === undefined ? null : clamp(1 - Math.max(0, wind - 25) / 65),
    freezeRain: rain === undefined && freezeMargin === undefined
      ? null
      : clamp(1 - (rain ?? 0) / 10 - Math.max(0, 250 - (freezeMargin ?? 250)) / 750),
  };

  let availableWeight = 0;
  let weightedTotal = 0;
  const contributions = {} as PowderScoreResult['contributions'];
  for (const key of Object.keys(POWDER_SCORE_WEIGHTS) as Array<keyof typeof POWDER_SCORE_WEIGHTS>) {
    const factor = factors[key];
    if (factor === null) {
      contributions[key] = null;
      continue;
    }
    const contribution = factor * POWDER_SCORE_WEIGHTS[key];
    contributions[key] = Math.round(contribution * 10) / 10;
    weightedTotal += contribution;
    availableWeight += POWDER_SCORE_WEIGHTS[key];
  }
  const score = availableWeight === 0 ? 0 : Math.round(clamp(weightedTotal / availableWeight) * 100);
  const presentFactors = Object.values(factors).filter((value) => value !== null).length;
  const modelCount = valid(input.modelCount) ? input.modelCount : 0;
  const confidence: ConfidenceLevel = presentFactors === 4 && modelCount >= 3
    ? 'high'
    : presentFactors >= 3 && modelCount >= 2
      ? 'medium'
      : 'low';

  let why = 'Limited forecast data; score is provisional.';
  if (snow24 !== undefined || snow72 !== undefined) {
    const snowPhrase = (snow24 ?? 0) >= 20 ? 'Strong 24h snow' : (snow72 ?? 0) >= 25 ? 'Useful 72h snow' : 'Light snow forecast';
    const riskPhrase = windRisk === 'high' ? 'high wind risk' : freezeRainRisk === 'high' ? 'rain/freezing risk' : 'manageable weather risks';
    why = `${snowPhrase}; ${riskPhrase}.`;
  }

  return { score: Math.min(100, Math.max(0, score)), confidence, windRisk, freezeRainRisk, why, contributions };
}
