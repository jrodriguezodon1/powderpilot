import { fetchOfficialStatus, isAllowedStatusSlug } from '../_status-service.js';
import type { OperationalStatus } from '../../src/status/adapters';

type QueryValue = string | string[] | undefined;
type RequestLike = { method?: string; query?: Record<string, QueryValue> };
type ResponseLike = {
  status: (code: number) => ResponseLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
};
type StatusFetcher = (slug: string) => Promise<OperationalStatus>;
type CacheEntry = { expiresAt: number; data: OperationalStatus };

const SUCCESS_CACHE_SECONDS = 120;
const successCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<OperationalStatus>>();

export function resetStatusCacheForTests() {
  successCache.clear();
  inFlight.clear();
}

async function getStatus(slug: string, fetcher: StatusFetcher) {
  const cached = successCache.get(slug);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  if (cached) successCache.delete(slug);
  const pending = inFlight.get(slug);
  if (pending) return pending;
  const request = fetcher(slug).then((data) => {
    successCache.set(slug, { data, expiresAt: Date.now() + SUCCESS_CACHE_SECONDS * 1000 });
    return data;
  }).finally(() => inFlight.delete(slug));
  inFlight.set(slug, request);
  return request;
}

export default async function handler(req: RequestLike, res: ResponseLike, fetcher: StatusFetcher = fetchOfficialStatus) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const query = req.query ?? {};
  if (Object.keys(query).some((key) => key !== 'slug')) {
    res.status(400).json({ error: 'Unexpected query parameter' });
    return;
  }
  const value = query.slug;
  if (Array.isArray(value)) {
    res.status(400).json({ error: 'Invalid resort parameter' });
    return;
  }
  if (!value || !isAllowedStatusSlug(value)) {
    res.status(404).json({ error: 'Unsupported resort' });
    return;
  }
  try {
    const data = await getStatus(value, fetcher);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=60');
    res.status(200).json(data);
  } catch {
    res.status(502).json({ error: 'Official status feed unavailable', resortSlug: value });
  }
}