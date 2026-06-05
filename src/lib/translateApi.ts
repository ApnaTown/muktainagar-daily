/**
 * MyMemory translation client (EN ⇄ MR) with multi-layer caching.
 *
 * Goal: keep API usage as low as possible.
 *
 *   1. **In-memory Map** — instant, survives across components in the SPA.
 *   2. **localStorage** — survives reloads & new sessions on the same device.
 *      Capped to MAX_CACHE entries (LRU-ish).
 *   3. **Pending-promise dedupe** — concurrent calls for the same phrase
 *      share a single in-flight request.
 *
 * Phase 2 will add a shared DB cache so translations are shared across users.
 * Until then, repeated phrases (e.g. "Main Road", "Muktainagar") still cost
 * only one API call per device, total.
 */
const CACHE_KEY = 'md.tx.cache.v1';
const MAX_CACHE = 500;
const ENDPOINT = 'https://api.mymemory.translated.net/get';

type Direction = 'en|mr' | 'mr|en';

let memCache: Map<string, string> | null = null;
const pending = new Map<string, Promise<string>>();

function normalize(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

function cacheKey(text: string, dir: Direction): string {
  return `${dir}::${normalize(text)}`;
}

function loadCache(): Map<string, string> {
  if (memCache) return memCache;
  memCache = new Map();
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const obj = JSON.parse(raw) as Record<string, string>;
      Object.entries(obj).forEach(([k, v]) => memCache!.set(k, v));
    }
  } catch {
    /* corrupt cache — ignore */
  }
  return memCache;
}

function persistCache() {
  if (!memCache) return;
  try {
    // LRU trim: keep most-recently-inserted MAX_CACHE entries
    const entries = Array.from(memCache.entries());
    const trimmed = entries.slice(-MAX_CACHE);
    if (trimmed.length !== entries.length) {
      memCache = new Map(trimmed);
    }
    const obj: Record<string, string> = {};
    trimmed.forEach(([k, v]) => (obj[k] = v));
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {
    /* quota — ignore */
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** Synchronous cache check (no network). Returns null on miss. */
export function getCachedTranslation(text: string, dir: Direction = 'en|mr'): string | null {
  const k = cacheKey(text, dir);
  if (!k.endsWith('::') && k.split('::')[1]) {
    return loadCache().get(k) ?? null;
  }
  return null;
}

/** Translate text via MyMemory, using all cache layers first. */
export async function translate(text: string, dir: Direction = 'en|mr'): Promise<string> {
  const src = text.trim();
  if (!src) return '';
  const k = cacheKey(src, dir);
  const cache = loadCache();
  const hit = cache.get(k);
  if (hit) return hit;
  if (pending.has(k)) return pending.get(k)!;

  const promise = (async () => {
    const url = `${ENDPOINT}?q=${encodeURIComponent(src)}&langpair=${dir}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`MyMemory ${res.status}`);
    const json = (await res.json()) as {
      responseData?: { translatedText?: string; match?: number };
      responseStatus?: number;
    };
    const raw = json?.responseData?.translatedText || '';
    const out = decodeEntities(raw);
    // Don't cache obvious garbage / error messages
    if (out && json?.responseStatus !== 403 && !/^MYMEMORY WARNING/i.test(out)) {
      cache.set(k, out);
      persistCache();
    }
    return out;
  })().finally(() => pending.delete(k));

  pending.set(k, promise);
  return promise;
}

/** Convenience wrapper for the common EN → MR direction. */
export const translateEnToMr = (text: string) => translate(text, 'en|mr');
