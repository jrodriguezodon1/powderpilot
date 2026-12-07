import { describe, expect, it, mock } from 'bun:test';
import { fetchPlannerResortForecast, loadPlannerForecasts } from '@/hooks/usePlannerForecasts';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';

describe('centralized planner forecast loader', () => {
  it('limits concurrency and isolates resort failures', async () => {
    let active = 0;
    let maxActive = 0;
    const fetcher = mock(async (resort: (typeof COLORADO_IKON_RESORTS)[number]) => {
      active += 1; maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      if (resort.slug === 'eldora-co') throw new Error('offline');
      return { resort } as never;
    });
    const results = await loadPlannerForecasts(COLORADO_IKON_RESORTS, fetcher, 3);
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(results).toHaveLength(9);
    expect(results.find((r) => r.resort.slug === 'eldora-co')?.error).toBe('offline');
    expect(fetcher).toHaveBeenCalledTimes(9);
  });

  it('fetches only mid elevation with a 16-day horizon and 3 past days, without eager NWS', async () => {
    const openMeteo = mock(async (_lat: number, _lon: number, elevation: number, band: string) => ({ band, elevation, modelCount: 3, hourly: [], daily: [] }));
    const nws = mock(async () => []);
    const resort = COLORADO_IKON_RESORTS[0]!;
    const result = await fetchPlannerResortForecast(resort, undefined, { fetchMultiModel: openMeteo as never, fetchNws: nws });
    expect(openMeteo).toHaveBeenCalledTimes(1);
    expect(openMeteo.mock.calls[0]?.slice(2, 8)).toEqual([resort.elevation.mid, 'mid', expect.any(Array), 16, 3, 'America/Denver']);
    expect(nws).not.toHaveBeenCalled();
    expect(result.mid.band).toBe('mid');
  });
});
