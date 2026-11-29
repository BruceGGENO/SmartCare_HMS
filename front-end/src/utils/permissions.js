
export function getUserPermissions(user) {
    if (!Array.isArray(user?.permissions)) {
        return [];
    }

    return user.permissions.filter(
        permission => typeof permission === 'string'
    );
}

export function hasPermission(user, permission) {
    if (typeof permission !== 'string' || !permission) {
        return false;
    }

    return getUserPermissions(user).includes(permission);
}


export function hasAnyPermission(user, permissions) {
    if (!Array.isArray(permissions) || permissions.length === 0) {
        return false;
    }

    return permissions.some(
        permission => hasPermission(user, permission)
    );
}


export function hasAllPermissions(user, permissions) {
    if (!Array.isArray(permissions) || permissions.length === 0) {
        return false;
    }

    return permissions.every(
        permission => hasPermission(user, permission)
    );
}
