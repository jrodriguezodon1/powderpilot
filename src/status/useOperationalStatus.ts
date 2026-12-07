import { useCallback, useEffect, useRef, useState } from 'react';
import type { OperationalStatus } from './adapters';

export function useOperationalStatus(slug: string) {
  const [data, setData] = useState<OperationalStatus>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const requestId = useRef(0);
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    const id = ++requestId.current;
    const controller = new AbortController();
    setData(undefined);
    setLoading(true);
    setError('');
    fetch(`/api/status/${encodeURIComponent(slug)}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Status feed returned ${response.status}`);
        const type = response.headers.get('content-type') || '';
        if (!type.includes('json')) throw new Error('Status feed returned an invalid response');
        return response.json() as Promise<OperationalStatus>;
      })
      .then((next) => {
        if (id !== requestId.current) return;
        if (next.resortSlug !== slug) throw new Error('Status feed resort mismatch');
        setData(next);
      })
      .catch((cause) => {
        if (id !== requestId.current || (cause instanceof DOMException && cause.name === 'AbortError')) return;
        setError(cause instanceof Error ? cause.message : 'Status unavailable');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
    return () => controller.abort();
  }, [slug, refreshKey]);

  return { data, loading, error, refresh };
}