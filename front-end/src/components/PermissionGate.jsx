
import React from 'react';
import { useAuth } from '../services/AuthContext';

import {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
} from '../utils/permissions';

export default function PermissionGate({
    permission,
    permissions,
    mode = 'all',
    fallback = null,
    children,
}) {
    const { user } = useAuth();

    if (!user) {
        return fallback;
    }

    let allowed = false;

    if (permission && permissions) {
        return fallback;
    }

    if (permission) {
        allowed = hasPermission(user, permission);
    } else if (Array.isArray(permissions)) {
        if (mode === 'any') {
            allowed = hasAnyPermission(user, permissions);
        } else if (mode === 'all') {
            allowed = hasAllPermissions(user, permissions);
        }
    }

    return allowed ? children : fallback;
}
