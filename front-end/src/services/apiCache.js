// Bounded, in-memory cache. Never persist hospital API payloads in Web Storage.
const MAX_ENTRIES = 100;
const entries = new Map();
let revision = 0;
const referenceTtl = new Map([
  ['/public-services/doctors', 60_000],
  ['/appointments/doctors', 30_000],
  ['/lab/tests', 60_000],
  ['/patients/icd', 60_000],
]);

// Remove payloads left by previous releases.
try {
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('smartcare_cache:')) sessionStorage.removeItem(key);
  }
} catch { /* Storage may be disabled. */ }

export const getCacheRevision = () => revision;
export function buildCacheKey(uri) {
  const parsed = new URL(uri, 'https://smartcare.invalid');
  parsed.searchParams.sort(); // preserves repeated-value order
  return parsed.href;
}
export function getCachedResponse(key) {
  const entry = entries.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    entries.delete(key);
    return undefined;
  }
  return entry.response;
}
export function setCachedResponse(key, url, response) {
  const ttl = referenceTtl.get(url.split('?')[0]);
  if (!ttl) return;
  entries.delete(key);
  entries.set(key, { response, expiresAt: Date.now() + ttl });
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
}
// Writes may affect other modules (e.g. dispensing completes appointments).
// Conservative invalidation avoids stale cross-module results.
export function invalidateCacheByPrefix() { clearAllApiCache(); }
export function clearAllApiCache() {
  revision++;
  entries.clear();
}
