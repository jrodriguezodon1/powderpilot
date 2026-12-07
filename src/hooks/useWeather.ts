import { useState, useEffect, useCallback, useRef } from 'react';
import type { Resort, ResortForecast, BandForecast, HistoricalSnowDay } from '@/types';
import { fetchHistorical, fetchMultiModelForecast } from '@/data/openmeteo';
import { clearFetchCache } from '@/data/retryFetch';
import { fetchNWSSnowfall } from '@/data/nws';
import type { NWSSnowfallInterval } from '@/data/nws';
import { modelsForCountry } from '@/utils/modelAverage';
import { blendHourlyWithNWS, updateDailySnowfallFromHourly } from '@/utils/powderScore';
import { useTimezone } from '@/context/TimezoneContext';

/* ── NWS blending helper ─────────────────────────── */

/**
 * Apply NWS blending to a single BandForecast's daily snowfall sums.
 * Mutates the band in place and returns it for convenience.
 */
function applyNWSBlend(
  band: BandForecast,
  intervals: NWSSnowfallInterval[],
  referenceTime: Date,
): BandForecast {
  if (intervals.length === 0) return band;
  band.hourly = blendHourlyWithNWS(
    band.hourly,
    intervals,
    referenceTime,
    band.utcOffsetSeconds,
  );
  updateDailySnowfallFromHourly(band.daily, band.hourly);
  return band;
}

/* ── useForecast ─────────────────────────────────── */

interface UseForecastResult {
  forecast: ResortForecast | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useForecast(resort: Resort | undefined): UseForecastResult {
  const [forecast, setForecast] = useState<ResortForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { tz } = useTimezone();
  const activeController = useRef<AbortController | null>(null);

  const load = useCallback(async (fresh = false) => {
    if (!resort) return;
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    const { signal } = controller;
    const isActive = () => !signal.aborted && activeController.current === controller;
    if (fresh) clearFetchCache();
    if (isActive()) setLoading(true);
    if (isActive()) setError(null);
    try {
      const models = modelsForCountry(resort.country);

      // Fetch multi-model forecasts for all 3 bands in parallel
      const [base, mid, top] = await Promise.all([
        fetchMultiModelForecast(resort.lat, resort.lon, resort.elevation.base, 'base', models, 7, 0, tz, signal),
        fetchMultiModelForecast(resort.lat, resort.lon, resort.elevation.mid, 'mid', models, 7, 0, tz, signal),
        fetchMultiModelForecast(resort.lat, resort.lon, resort.elevation.top, 'top', models, 7, 0, tz, signal),
      ]);

      // For US resorts, fetch NWS snowfall and blend (non-blocking)
      if (resort.country === 'US') {
        try {
          const intervals = await fetchNWSSnowfall(resort.lat, resort.lon, signal);
          if (intervals.length > 0) {
            const fetchedAt = new Date();
            applyNWSBlend(base, intervals, fetchedAt);
            applyNWSBlend(mid, intervals, fetchedAt);
            applyNWSBlend(top, intervals, fetchedAt);
          }
        } catch {
          // NWS is optional — proceed without blending
        }
      }

      if (!isActive()) return;
      setForecast({
        resort,
        fetchedAt: new Date().toISOString(),
        base,
        mid,
        top,
      });
    } catch (e) {
      if (isActive()) setError(e instanceof Error ? e.message : 'Failed to load forecast');
    } finally {
      if (isActive()) setLoading(false);
    }
  }, [resort, tz]);

  useEffect(() => {
    void load(false);
    return () => {
      activeController.current?.abort();
      activeController.current = null;
    };
  }, [load]);

  const refetch = useCallback(() => { void load(true); }, [load]);

  return { forecast, loading, error, refetch };
}

/* ── useHistorical ───────────────────────────────── */

interface UseHistoricalResult {
  data: HistoricalSnowDay[];
  loading: boolean;
  error: string | null;
}

export function useHistorical(
  resort: Resort | undefined,
  startDate: string,
  endDate: string,
): UseHistoricalResult {
  const [data, setData] = useState<HistoricalSnowDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { tz } = useTimezone();

  useEffect(() => {
    if (!resort) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchHistorical(
      resort.lat,
      resort.lon,
      resort.elevation.mid,
      startDate,
      endDate,
      tz,
      controller.signal,
    )
      .then((days) => {
        if (!cancelled) setData(days);
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : 'Failed to load history');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [resort, startDate, endDate, tz]);

  return { data, loading, error };
}
