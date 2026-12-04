
import axios from 'axios';
import { API_CONFIG } from '../config/api.config';
import { isTokenExpired } from '../utils/token';

import {
  getStoredToken,
  saveSession,
  getEffectiveUser,
  clearSession,
} from './session';

import {
  buildCacheKey,
  getCachedResponse,
  setCachedResponse,
  invalidateCacheByPrefix,
} from './apiCache';

export const SESSION_EXPIRED_EVENT =
  'smartcare:session-expired';

export const SESSION_REFRESHED_EVENT =
  'smartcare:session-refreshed';

const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/login/mfa',
  '/auth/refresh',
  '/public-services/register',
  '/public-services/doctors',
  '/public-services/visit',
]);

const api = axios.create({
  baseURL: API_CONFIG.baseURL,
  timeout: API_CONFIG.timeout,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

function expireSession(token) {
  // Ignore responses belonging to an older session.
  if (!token || getStoredToken() !== token) {
    return;
  }

  clearSession();

  window.dispatchEvent(
    new Event(SESSION_EXPIRED_EVENT)
  );
}

let refreshPromise = null;

export async function refreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = axios
    .post(
      `${API_CONFIG.baseURL}/auth/refresh`,
      {},
      {
        timeout: API_CONFIG.timeout,
        withCredentials: true,
        headers: { 'Content-Type': 'application/json' },
      }
    )
    .then(response => {
      const accessToken = response.data?.accessToken;
      const effectiveUser = getEffectiveUser(
        accessToken,
        response.data?.user
      );

      if (!accessToken || !effectiveUser) {
        return null;
      }

      saveSession(accessToken, effectiveUser);

      window.dispatchEvent(
        new CustomEvent(SESSION_REFRESHED_EVENT, {
          detail: { token: accessToken, user: effectiveUser },
        })
      );

      return accessToken;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

api.interceptors.request.use(async config => {
  const endpoint = (config.url || '').split('?')[0];

  const method = (config.method || 'get').toLowerCase();

  const isPublicEndpoint =
    PUBLIC_AUTH_ENDPOINTS.has(endpoint) &&
    (
      endpoint !== '/public-services/doctors' ||
      method === 'get'
    );

  if (isPublicEndpoint) {
    delete config.headers.Authorization;
    return config;
  }

  let token = getStoredToken();

  if (token && isTokenExpired(token)) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      expireSession(token);

      return Promise.reject(
        new axios.CanceledError(
          'Your session has expired.'
        )
      );
    }
    token = refreshed;
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    config.smartcareSessionToken = token;
  }

  return config;
});

api.interceptors.response.use(
  response => {
    const method = (response.config?.method || 'get').toLowerCase();
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      invalidateCacheByPrefix(response.config?.url);
    }
    return response;
  },

  async error => {
    const status = error.response?.status;
    const originalRequest = error.config;
    const endpoint = (originalRequest?.url || '').split('?')[0];

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      endpoint !== '/auth/login' &&
      endpoint !== '/auth/refresh'
    ) {
      originalRequest._retry = true;
      const refreshed = await refreshAccessToken();

      if (refreshed) {
        originalRequest.headers.Authorization = `Bearer ${refreshed}`;
        originalRequest.smartcareSessionToken = refreshed;
        return api(originalRequest);
      }

      expireSession(
        originalRequest.smartcareSessionToken
      );
    }

    return Promise.reject(error);
  }
);

const inFlightGets = new Map();
const rawGet = api.get.bind(api);

api.get = (url, config = {}) => {
  const skipCache =
    Boolean(config.skipCache) ||
    Boolean(config.responseType && config.responseType !== 'json') ||
    (url || '').split('?')[0] === '/auth/me';

  if (skipCache) {
    return rawGet(url, config);
  }

  const key = buildCacheKey(url, config.params);
  const cached = getCachedResponse(key);
  if (cached !== null) {
    return Promise.resolve({
      data: cached,
      status: 200,
      statusText: 'OK',
      headers: {},
      config: { ...config, url },
      fromCache: true,
    });
  }

  if (inFlightGets.has(key)) {
    return inFlightGets.get(key);
  }

  const { signal: _ignoredSignal, ...sharedConfig } = config;
  const pending = rawGet(url, sharedConfig)
    .then(response => {
      if (response.status >= 200 && response.status < 300) {
        setCachedResponse(key, url, response.data);
      }
      return response;
    })
    .finally(() => {
      inFlightGets.delete(key);
    });

  inFlightGets.set(key, pending);
  return pending;
};

export default api;
