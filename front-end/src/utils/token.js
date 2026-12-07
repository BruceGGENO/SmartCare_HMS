export function decodeToken(token) {
    if (typeof token !== 'string' || !token) {
        return null;
    }

    try {
        const parts = token.split('.');

        if (parts.length !== 3) {
            return null;
        }

        const base64 = parts[1]
            .replace(/-/g, '+')
            .replace(/_/g, '/');

        const padded = base64.padEnd(
            Math.ceil(base64.length / 4) * 4,
            '='
        );

        const bytes = Uint8Array.from(
            atob(padded),
            character => character.charCodeAt(0)
        );

        return JSON.parse(
            new TextDecoder().decode(bytes)
        );
    } catch {
        return null;
    }
}


export function getTokenExpiration(token) {
    const payload = decodeToken(token);

    if (!Number.isFinite(payload?.exp)) {
        return null;
    }

    const expiration = payload.exp * 1000;

    return Number.isFinite(expiration)
        ? expiration
        : null;
}

export function isTokenExpired(token) {
    const expiration = getTokenExpiration(token);

    return expiration === null ||
        Date.now() >= expiration;
}

/**
 * Returns the remaining token lifetime in milliseconds.
 */
export function getTokenRemainingTime(token) {
    const expiration = getTokenExpiration(token);

    if (expiration === null) {
        return 0;
    }

    return Math.max(0, expiration - Date.now());
}

export function getTokenPermissions(token) {
    const payload = decodeToken(token);
    const claims = payload?.permission;

    if (typeof claims === 'string') {
        return [claims];
    }

    if (!Array.isArray(claims)) {
        return [];
    }

    return [...new Set(
        claims.filter(
            permission => typeof permission === 'string'
        )
    )];
}