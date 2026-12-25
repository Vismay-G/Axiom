interface CacheRecord<T> {
  expiresAt: number;
  value: T;
}

export interface ProviderHealth {
  name: string;
  ok: boolean;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  latencyMs: number | null;
}

const cache = new Map<string, CacheRecord<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const healthMap = new Map<string, ProviderHealth>();

function getHealthEntry(name: string): ProviderHealth {
  let entry = healthMap.get(name);
  if (!entry) {
    entry = {
      name,
      ok: true,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastError: null,
      consecutiveFailures: 0,
      latencyMs: null,
    };
    healthMap.set(name, entry);
  }
  return entry;
}

export function getProviderHealthSnapshot(): ProviderHealth[] {
  return Array.from(healthMap.values()).map((x) => ({ ...x }));
}

export function clearIntelligenceCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const k of cache.keys()) {
    if (k.startsWith(prefix)) cache.delete(k);
  }
}

export async function cachedFetchJson<T>(
  key: string,
  url: string,
  options: {
    provider: string;
    ttlMs?: number;
    forceRefresh?: boolean;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<{ data: T; fromCache: boolean; stale: boolean }> {
  const ttlMs = options.ttlMs ?? 180_000;
  const now = Date.now();
  const cached = cache.get(key) as CacheRecord<T> | undefined;

  if (!options.forceRefresh && cached && cached.expiresAt > now) {
    return { data: cached.value, fromCache: true, stale: false };
  }

  const existing = inflight.get(key) as Promise<{ data: T; fromCache: boolean; stale: boolean }> | undefined;
  if (!options.forceRefresh && existing) {
    return existing;
  }

  const health = getHealthEntry(options.provider);
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const requestPromise = (async (): Promise<{ data: T; fromCache: boolean; stale: boolean }> => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(
      () => controller.abort(new Error('Request timed out')),
      options.timeoutMs ?? 18_000,
    );

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      cache.set(key, { expiresAt: Date.now() + ttlMs, value: data });
      health.ok = true;
      health.consecutiveFailures = 0;
      health.lastSuccessAt = new Date().toISOString();
      health.lastError = null;
      health.latencyMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);
      return { data, fromCache: false, stale: false };
    } catch (err) {
      health.ok = false;
      health.consecutiveFailures += 1;
      health.lastErrorAt = new Date().toISOString();
      health.lastError = err instanceof Error ? err.message : 'Request failed';
      if (cached) {
        return { data: cached.value, fromCache: true, stale: true };
      }
      throw err;
    } finally {
      globalThis.clearTimeout(timer);
      inflight.delete(key);
    }
  })();

  inflight.set(key, requestPromise);
  return requestPromise;
}

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState === 'visible';
}

export function computeBackoffMs(baseMs: number, failures: number, maxMs = 120_000): number {
  if (failures <= 0) return baseMs;
  return Math.min(maxMs, baseMs * 2 ** Math.min(failures, 6));
}
