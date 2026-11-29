import {
    isTokenExpired,
    getTokenPermissions,
} from '../utils/token';

const SESSION_KEYS = Object.freeze({
    TOKEN: 'smartcare_token',
    USER: 'smartcare_user',
});

export function getStoredToken() {
    return localStorage.getItem(SESSION_KEYS.TOKEN);
}

export function getStoredUser() {
    try {
        const stored = localStorage.getItem(
            SESSION_KEYS.USER
        );

        return stored ? JSON.parse(stored) : null;
    } catch {
        return null;
    }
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

    localStorage.setItem(SESSION_KEYS.TOKEN, token);

    localStorage.setItem(
        SESSION_KEYS.USER,
        JSON.stringify(user)
    );
}

export function clearSession() {
    localStorage.removeItem(SESSION_KEYS.TOKEN);
    localStorage.removeItem(SESSION_KEYS.USER);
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
        clearSession();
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