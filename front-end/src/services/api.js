
import axios from 'axios';
import { API_CONFIG } from '../config/api.config';
import { isTokenExpired } from '../utils/token';

import {
  getStoredToken,
  getSessionGeneration,
  saveSession,
  getEffectiveUser,
  clearSession,
} from './session';

import {
  buildCacheKey,
  getCacheRevision,
  getCachedResponse,
  setCachedResponse,
  invalidateCacheByPrefix,
} from './apiCache';

import { createSharedGet } from './sharedGet';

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

  const generation = getSessionGeneration();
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
      if (generation !== getSessionGeneration()) return null;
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
    config.smartcareSessionGeneration = getSessionGeneration();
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
      !PUBLIC_AUTH_ENDPOINTS.has(endpoint) &&
      endpoint !== '/auth/logout' &&
      originalRequest.smartcareSessionToken &&
      originalRequest.smartcareSessionGeneration === getSessionGeneration()
    ) {
      originalRequest._retry = true;
      const current = getStoredToken();
      const refreshed = current && current !== originalRequest.smartcareSessionToken && !isTokenExpired(current)
        ? current : await refreshAccessToken();

      if (refreshed && originalRequest.smartcareSessionGeneration === getSessionGeneration()) {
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

api.get = createSharedGet({
  request: api.get.bind(api),
  uri: (url, config) => buildCacheKey(api.getUri({ url, ...config })),
  scope: getSessionGeneration,
  revision: getCacheRevision,
  read: getCachedResponse,
  write: setCachedResponse,
  cancelled: () => new axios.CanceledError('Request cancelled or session changed.'),
});

export default api;
