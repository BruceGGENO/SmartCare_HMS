
const configuredUrl = import.meta.env.VITE_API_URL?.trim();

export const API_CONFIG = Object.freeze({
    baseURL: (configuredUrl || '/api').replace(/\/+$/, ''),
    timeout: 15000,
    healthTimeout: 5000,
    healthCheckInterval: 30000,
});
