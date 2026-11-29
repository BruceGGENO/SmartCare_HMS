
import axios from 'axios';
import { API_CONFIG } from '../config/api.config';
import { isTokenExpired } from '../utils/token';

import {
  getStoredToken,
  clearSession,
} from './session';

export const SESSION_EXPIRED_EVENT =
  'smartcare:session-expired';

const PUBLIC_AUTH_ENDPOINTS = new Set([
  '/auth/login',
  '/auth/otp/request',
  '/auth/otp/login',
]);

const api = axios.create({
  baseURL: API_CONFIG.baseURL,
  timeout: API_CONFIG.timeout,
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

api.interceptors.request.use(config => {
  const endpoint = (config.url || '').split('?')[0];

  if (PUBLIC_AUTH_ENDPOINTS.has(endpoint)) {
    delete config.headers.Authorization;
    return config;
  }

  const token = getStoredToken();

  if (token) {
    if (isTokenExpired(token)) {
      expireSession(token);

      return Promise.reject(
        new axios.CanceledError(
          'Your session has expired.'
        )
      );
    }

    config.headers.Authorization = `Bearer ${token}`;
    config.smartcareSessionToken = token;
  }

  return config;
});

api.interceptors.response.use(
  response => response,

  error => {
    const status = error.response?.status;

    if (status === 401) {
      expireSession(
        error.config?.smartcareSessionToken
      );
    }

    return Promise.reject(error);
  }
);

export default api;
