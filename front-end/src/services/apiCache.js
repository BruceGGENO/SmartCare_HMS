const CACHE_PREFIX = 'smartcare_cache:';
const DEFAULT_TTL_MS = 2 * 60 * 1000; // 2 minutes
const REFERENCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const REFERENCE_PATHS = [
  '/public-services/doctors',
  '/appointments/doctors',
  '/lab/tests',
  '/pharmacy/drugs',
  '/admin/departments',
  '/admin/roles',
  '/admin/permissions',
];

export function buildCacheKey(url, params) {
  const cleanUrl = (url || '').split('?')[0];
  const query = params
    ? JSON.stringify(
        Object.keys(params)
          .sort()
          .reduce((acc, k) => {
            if (params[k] !== undefined) acc[k] = params[k];
            return acc;
          }, {})
      )
    : '';
  return `${cleanUrl}${query ? `?${query}` : ''}`;
}

function getTtl(url) {
  const cleanUrl = (url || '').split('?')[0];
  return REFERENCE_PATHS.some((p) => cleanUrl.startsWith(p))
    ? REFERENCE_TTL_MS
    : DEFAULT_TTL_MS;
}

export function getCachedResponse(key) {
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;

    const entry = JSON.parse(raw);
    if (!entry || typeof entry.expiresAt !== 'number' || Date.now() > entry.expiresAt) {
      sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }

    return entry.data;
  } catch {
    return null;
  }
}

export function setCachedResponse(key, url, data) {
  try {
    const payload = JSON.stringify({
      data,
      expiresAt: Date.now() + getTtl(url),
    });
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, payload);
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function invalidateCacheByPrefix(url) {
  try {
    const cleanUrl = (url || '').split('?')[0];
    const resourceRoot = '/' + cleanUrl.split('/').filter(Boolean).slice(0, 1).join('/');
    const keysToRemove = [];

    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        const cachedPath = k.slice(CACHE_PREFIX.length);
        const matchesBooking =
          (cleanUrl.startsWith('/public-services/book') || cleanUrl.startsWith('/appointments')) &&
          (cachedPath.startsWith('/portal') || cachedPath.startsWith('/appointments'));
        if (
          !resourceRoot ||
          cachedPath.startsWith(resourceRoot) ||
          cachedPath.startsWith('/dashboard') ||
          matchesBooking
        ) {
          keysToRemove.push(k);
        }
      }
    }

    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors.
  }
}

export function clearAllApiCache() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors.
  }
}
