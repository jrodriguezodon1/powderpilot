interface RetryFetchOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  label?: string;
  /** Cache TTL in ms. Default 5 min. Set to 0 to disable caching. */
  cacheTtlMs?: number;
  /** Total request timeout in ms. Default 15 seconds. Set to 0 to disable. */
  timeoutMs?: number;
}

const DEFAULT_MAX_RETRIES = 8;
const DEFAULT_BASE_DELAY_MS = 400;
const DEFAULT_MAX_DELAY_MS = 30_000;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_TIMEOUT_MS = 15_000;
export const FETCH_CACHE_MAX_AGE_MS = 60 * 60 * 1000;
const FETCH_CACHE_TAG_STORAGE_KEY = 'pow_weather_cache_updated_at';

/* ── Response cache + in-flight deduplication ──── */

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;
let cacheTaggedAt: number | null = null;

function readPersistedCacheTag(): number | null {
  if (typeof localStorage === 'undefined') return null;

  try {
    const raw = localStorage.getItem(FETCH_CACHE_TAG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeCacheTag(value: number | null): void {
  cacheTaggedAt = value;

  if (typeof localStorage === 'undefined') return;

  try {
    if (value === null) {
      localStorage.removeItem(FETCH_CACHE_TAG_STORAGE_KEY);
      return;
    }

    localStorage.setItem(FETCH_CACHE_TAG_STORAGE_KEY, String(value));
  } catch {
    // Ignore storage failures — the in-memory cache still works.
  }
}

function getCacheTag(): number | null {
  return cacheTaggedAt ?? readPersistedCacheTag();
}

function clearFetchCacheState(): void {
  cacheGeneration += 1;
  responseCache.clear();
  inflightRequests.clear();
  writeCacheTag(null);
}

function clearStaleFetchCache(maxAgeMs: number = FETCH_CACHE_MAX_AGE_MS): void {
  const taggedAt = getCacheTag();
  if (taggedAt === null) return;
  if (Date.now() - taggedAt < maxAgeMs) return;
  clearFetchCacheState();
}

export function shouldClearWeatherCachesOnStartup(
  maxAgeMs: number = FETCH_CACHE_MAX_AGE_MS,
): boolean {
  const taggedAt = getCacheTag();
  if (taggedAt === null) return true;
  return Date.now() - taggedAt >= maxAgeMs;
}

/** Return a stable opaque digest so header values never appear in cache-key logs. */
function cacheVaryDigest(value: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

function normalizedHeaders(headers?: HeadersInit): Array<[string, string]> {
  if (!headers) return [];
  return Array.from(new Headers(headers).entries())
    .map(([name, value]): [string, string] => [name.toLowerCase(), value])
    .sort(([leftName, leftValue], [rightName, rightValue]) => (
      leftName.localeCompare(rightName) || leftValue.localeCompare(rightValue)
    ));
}

/**
 * Build a deterministic cache key from the method and response-relevant
 * RequestInit fields. The vary digest keeps credentials/header values opaque.
 * Abort signals are deliberately excluded because they do not affect content.
 */
function cacheKey(url: string, init?: RequestInit): string {
  const method = init?.method?.toUpperCase() ?? 'GET';
  const vary = JSON.stringify({
    method,
    headers: normalizedHeaders(init?.headers),
    body: init?.body === undefined || init.body === null ? null : String(init.body),
    cache: init?.cache ?? null,
    credentials: init?.credentials ?? null,
    integrity: init?.integrity ?? null,
    keepalive: init?.keepalive ?? null,
    mode: init?.mode ?? null,
    redirect: init?.redirect ?? null,
    referrer: init?.referrer ?? null,
    referrerPolicy: init?.referrerPolicy ?? null,
  });
  return `${method}:${url}:${cacheVaryDigest(vary)}`;
}

/**
 * Clear all cached responses so the next fetch hits the network.
 * In-flight requests are left alone — they will resolve naturally and
 * populate the (now-empty) cache when they complete.
 */
export function clearFetchCache(): void {
  clearFetchCacheState();
}

function shouldRetryStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }

  const retryAt = Date.parse(value);
  if (Number.isNaN(retryAt)) return null;
  return Math.max(0, retryAt - Date.now());
}

function retryDelayMs(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  retryAfterHeader: string | null,
): number {
  const exponential = Math.min(baseDelayMs * (2 ** attempt), maxDelayMs);
  const retryAfter = parseRetryAfterMs(retryAfterHeader);
  return Math.max(exponential, retryAfter ?? 0);
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const handleAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', handleAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

export async function fetchJSONWithRetry<T>(
  url: string,
  init?: RequestInit,
  options: RetryFetchOptions = {},
): Promise<T> {
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const key = cacheKey(url, init);
  const callerSignal = init?.signal;
  const requestController = new AbortController();
  const forwardAbort = () => requestController.abort(callerSignal?.reason);
  if (callerSignal?.aborted) forwardAbort();
  else callerSignal?.addEventListener('abort', forwardAbort, { once: true });
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout = timeoutMs > 0
    ? setTimeout(() => requestController.abort(
      new DOMException(`${options.label ?? 'HTTP'} request timed out`, 'TimeoutError'),
    ), timeoutMs)
    : undefined;
  const requestSignal = requestController.signal;
  const requestInit = { ...init, signal: requestSignal };
  const canDeduplicate = !callerSignal;

  // Check response cache
  if (cacheTtlMs > 0) {
    clearStaleFetchCache();

    const cached = responseCache.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      if (timeout) clearTimeout(timeout);
      callerSignal?.removeEventListener('abort', forwardAbort);
      return cached.data as T;
    }

    // Deduplicate concurrent requests to the same URL + init.
    // NOTE: There is a narrow race window where a request can fail and its
    // `finally` block hasn't run yet — a new caller arriving in that gap
    // could miss the inflight entry and start a duplicate fetch.  This is
    // harmless (just an extra network call) and not worth the complexity of
    // fixing with extra synchronisation.
    const inflight = canDeduplicate ? inflightRequests.get(key) : undefined;
    if (inflight) {
      try {
        return await inflight as T;
      } finally {
        if (timeout) clearTimeout(timeout);
        callerSignal?.removeEventListener('abort', forwardAbort);
      }
    }
  }

  const doFetch = async (): Promise<T> => {
    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
    const maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
    const label = options.label ?? 'HTTP';

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, requestInit);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(`${label} request failed`);
        if (requestSignal.aborted || isAbortError(error)) throw lastError;
        if (attempt === maxRetries) throw lastError;
        await sleep(retryDelayMs(attempt, baseDelayMs, maxDelayMs, null), requestSignal);
        continue;
      }

      if (res.ok) {
        return res.json() as Promise<T>;
      }

      const httpError = new Error(`${label} ${res.status}: ${res.statusText}`);
      if (!shouldRetryStatus(res.status) || attempt === maxRetries) {
        throw httpError;
      }

      lastError = httpError;
      await sleep(
        retryDelayMs(
          attempt,
          baseDelayMs,
          maxDelayMs,
          res.headers.get('Retry-After'),
        ),
        requestSignal,
      );
    }

    throw lastError ?? new Error(`${label} request failed`);
  };

  try {
    if (cacheTtlMs > 0 && canDeduplicate) {
      const generation = cacheGeneration;
      const promise = doFetch();
      inflightRequests.set(key, promise);
      try {
        const result = await promise;
        if (generation === cacheGeneration) {
          const now = Date.now();
          responseCache.set(key, { data: result, expiresAt: now + cacheTtlMs });
          writeCacheTag(now);
        }
        return result;
      } finally {
        if (inflightRequests.get(key) === promise) {
          inflightRequests.delete(key);
        }
      }
    }

    const result = await doFetch();
    if (cacheTtlMs > 0) {
      const now = Date.now();
      responseCache.set(key, { data: result, expiresAt: now + cacheTtlMs });
      writeCacheTag(now);
    }
    return result;
  } finally {
    if (timeout) clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', forwardAbort);
  }
}
