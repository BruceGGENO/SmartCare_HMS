import {
    isTokenExpired,
    getTokenPermissions,
} from '../utils/token';
import { clearAllApiCache } from './apiCache';

const SESSION_HINT_KEY = 'smartcare_session_active';

// Keep access token and user claims in memory only (not localStorage/sessionStorage)
// so XSS cannot read tokens from Web Storage; page reloads silently refresh via HttpOnly cookie.
let memoryToken = null;
let memoryUser = null;
let sessionGeneration = 0;
export const getSessionGeneration = () => sessionGeneration;
function identity(user) {
    return JSON.stringify([user?.userId, user?.userName, [...(user?.roles || [])].sort(), [...(user?.permissions || [])].sort()]);
}

// Clean up any legacy localStorage token keys on load.
try {
    localStorage.removeItem('smartcare_token');
    localStorage.removeItem('smartcare_user');
} catch {
    // Ignore storage access errors.
}

export function hasSessionHint() {
    try {
        return localStorage.getItem(SESSION_HINT_KEY) === '1';
    } catch {
        return false;
    }
}

export function getStoredToken() {
    return memoryToken;
}

export function getStoredUser() {
    return memoryUser;
}

export function saveSession(token, user) {
    if (
        isTokenExpired(token) ||
        !user ||
        typeof user !== 'object' ||
        !Array.isArray(user.permissions)
    ) {
        throw new Error('Invalid authentication session.');
    }

    if (identity(memoryUser) !== identity(user)) {
        sessionGeneration++;
        clearAllApiCache();
    }
    memoryToken = token;
    memoryUser = user;

    try {
        localStorage.setItem(SESSION_HINT_KEY, '1');
    } catch {
        // Ignore storage access errors.
    }
}

export function clearSession() {
    sessionGeneration++;
    memoryToken = null;
    memoryUser = null;

    try {
        localStorage.removeItem(SESSION_HINT_KEY);
        localStorage.removeItem('smartcare_token');
        localStorage.removeItem('smartcare_user');
    } catch {
        // Ignore storage access errors.
    }

    clearAllApiCache();
}

export function getStoredSession() {
    const token = getStoredToken();
    const user = getStoredUser();

    if (
        !token ||
        isTokenExpired(token) ||
        !user ||
        !Array.isArray(user.permissions)
    ) {
        return null;
    }

    return { token, user };
}

export function getEffectiveUser(token, user) {
    if (
        isTokenExpired(token) ||
        !user ||
        !Array.isArray(user.permissions)
    ) {
        return null;
    }

    const tokenPermissions = new Set(
        getTokenPermissions(token)
    );

    return {
        ...user,
        permissions: [...new Set(
            user.permissions.filter(
                permission => tokenPermissions.has(permission)
            )
        )],
    };
}
