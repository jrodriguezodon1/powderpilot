/** NWS Weather.gov quantitative snowfall client (US only). */

import { fetchJSONWithRetry, isAbortError } from '@/data/retryFetch';
import { getConfiguredSourceUrl, resolveNwsUserAgent } from '@/config/source';

const NWS_BASE = 'https://api.weather.gov';

interface NWSPointsResponse {
  properties: { gridId: string; gridX: number; gridY: number };
}

export interface NWSGridValue {
  validTime: string;
  value: number | null;
}

interface NWSGridDataResponse {
  properties: {
    updateTime?: string;
    snowfallAmount?: { uom: string; values: NWSGridValue[] };
  };
}

export interface NWSSnowfallInterval {
  /** Inclusive UTC interval start. */
  startTime: string;
  /** Exclusive UTC interval end. */
  endTime: string;
  /** Total snowfall guidance over this interval, in cm. */
  snowfallCm: number;
  /** NWS grid product update time, when supplied by Weather.gov. */
  sourceUpdatedAt?: string;
}

function durationMs(duration: string): number | null {
  const match = duration.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!match) return null;
  const milliseconds = (
    Number(match[1] ?? 0) * 24 * 60 * 60
    + Number(match[2] ?? 0) * 60 * 60
    + Number(match[3] ?? 0) * 60
    + Number(match[4] ?? 0)
  ) * 1000;
  return milliseconds > 0 ? milliseconds : null;
}

function unitToCentimeters(uom: string): number {
  const normalized = uom.toLowerCase();
  if (normalized.endsWith(':mm') || normalized.includes('millimeter')) return 0.1;
  if (normalized.endsWith(':cm') || normalized.includes('centimeter')) return 1;
  return 100;
}

export function parseNwsSnowfallValues(
  values: NWSGridValue[],
  uom: string,
  updateTime?: string,
): NWSSnowfallInterval[] {
  const multiplier = unitToCentimeters(uom);
  const parsedUpdateTime = updateTime ? Date.parse(updateTime) : Number.NaN;
  const sourceUpdatedAt = Number.isFinite(parsedUpdateTime)
    ? new Date(parsedUpdateTime).toISOString()
    : undefined;
  const intervals: NWSSnowfallInterval[] = [];

  for (const entry of values) {
    if (entry.value === null || entry.value < 0) continue;
    const [startText, durationText, ...extra] = entry.validTime.split('/');
    const start = Date.parse(startText ?? '');
    const length = durationMs(durationText ?? '');
    if (extra.length > 0 || !Number.isFinite(start) || length === null) continue;

    intervals.push({
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + length).toISOString(),
      snowfallCm: Math.round(entry.value * multiplier * 100) / 100,
      ...(sourceUpdatedAt ? { sourceUpdatedAt } : {}),
    });
  }

  return intervals.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

async function nwsFetch<T>(url: string, signal?: AbortSignal): Promise<T> {
  return fetchJSONWithRetry<T>(
    url,
    {
      signal,
      headers: {
        Accept: 'application/geo+json',
        'User-Agent': resolveNwsUserAgent(getConfiguredSourceUrl() ?? undefined),
      },
    },
    { label: 'NWS' },
  );
}

export async function fetchNWSGridpoint(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<{ gridId: string; gridX: number; gridY: number }> {
  const url = `${NWS_BASE}/points/${lat.toFixed(4)},${lon.toFixed(4)}`;
  const data = await nwsFetch<NWSPointsResponse>(url, signal);
  return data.properties;
}

/**
 * Fetch interval-preserving NWS snowfall guidance. Optional provider failures
 * return no guidance; caller cancellation is always propagated.
 */
export async function fetchNWSSnowfall(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<NWSSnowfallInterval[]> {
  try {
    const { gridId, gridX, gridY } = await fetchNWSGridpoint(lat, lon, signal);
    const url = `${NWS_BASE}/gridpoints/${gridId}/${gridX},${gridY}`;
    const data = await nwsFetch<NWSGridDataResponse>(url, signal);
    const snowfall = data.properties.snowfallAmount;
    return snowfall
      ? parseNwsSnowfallValues(snowfall.values, snowfall.uom, data.properties.updateTime)
      : [];
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw error;
    return [];
  }
}
