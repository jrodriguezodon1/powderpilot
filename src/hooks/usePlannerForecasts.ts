import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BandForecast, Resort } from '@/types';
import { fetchMultiModelForecast } from '@/data/openmeteo';
import { modelsForCountry } from '@/utils/modelAverage';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';
import { useTimezone } from '@/context/TimezoneContext';
import type { PlannerForecast } from '@/planner/transforms';

export interface PlannerForecastResult { resort: Resort; forecast?: PlannerForecast; error?: string }
type ResortFetcher = (resort: Resort, signal?: AbortSignal) => Promise<PlannerForecast>;
type MultiModelFetcher = typeof fetchMultiModelForecast;
interface PlannerFetchDependencies {
  fetchMultiModel?: MultiModelFetcher;
  /** Reserved for a selected-mountain lazy enrichment; never called by the initial loader. */
  fetchNws?: (...args: never[]) => Promise<unknown>;
}

export async function loadPlannerForecasts(resorts: readonly Resort[], fetcher: ResortFetcher, concurrency = 3, signal?: AbortSignal): Promise<PlannerForecastResult[]> {
  const results: PlannerForecastResult[] = new Array(resorts.length);
  let cursor = 0;
  async function worker() {
    while (cursor < resorts.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const index = cursor++;
      const resort = resorts[index]!;
      try { results[index] = { resort, forecast: await fetcher(resort, signal) }; }
      catch (error) {
        if (signal?.aborted) throw error;
        results[index] = { resort, error: error instanceof Error ? error.message : 'Forecast unavailable' };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, resorts.length) }, worker));
  return results;
}

export async function fetchPlannerResortForecast(resort: Resort, signal?: AbortSignal, dependencies: PlannerFetchDependencies = {}): Promise<PlannerForecast> {
  const fetchMultiModel = dependencies.fetchMultiModel ?? fetchMultiModelForecast;
  const models = modelsForCountry(resort.country);
  const mid = await fetchMultiModel(resort.lat, resort.lon, resort.elevation.mid, 'mid', models, 16, 3, 'America/Denver', signal) as BandForecast;
  return { resort, fetchedAt: new Date().toISOString(), mid };
}

interface RequestEntry { promise: Promise<PlannerForecastResult[]>; controller: AbortController; consumers: number }
const requestCache = new Map<string, RequestEntry>();
export function usePlannerForecasts() {
  const { tz } = useTimezone();
  const [results, setResults] = useState<PlannerForecastResult[]>(() => COLORADO_IKON_RESORTS.map((resort) => ({ resort })));
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const lifecycleController = new AbortController();
    const current = ++generation.current;
    setLoading(true);
    const key = `${tz}:${nonce}`;
    let entry = requestCache.get(key);
    if (!entry) {
      const controller = new AbortController();
      const promise = loadPlannerForecasts(COLORADO_IKON_RESORTS, fetchPlannerResortForecast, 3, controller.signal).catch((error) => {
        requestCache.delete(key);
        throw error;
      });
      entry = { promise, controller, consumers: 0 };
      requestCache.set(key, entry);
    }
    entry.consumers += 1;
    entry.promise.then((next) => { if (generation.current === current && !lifecycleController.signal.aborted) setResults(next); })
      .catch(() => undefined)
      .finally(() => { if (generation.current === current && !lifecycleController.signal.aborted) setLoading(false); });
    return () => {
      lifecycleController.abort();
      entry.consumers -= 1;
      queueMicrotask(() => {
        if (entry.consumers === 0 && requestCache.get(key) === entry) {
          entry.controller.abort();
          requestCache.delete(key);
        }
      });
    };
  }, [tz, nonce]);
  const refetch = useCallback(() => {
    for (const entry of requestCache.values()) entry.controller.abort();
    requestCache.clear();
    setNonce((value) => value + 1);
  }, []);
  return useMemo(() => ({ results, loading, refetch }), [results, loading, refetch]);
}
