
import { PERMISSIONS } from './permissions';

import { hasPermission } from '../utils/permissions';

import { canAccessDashboard } from './dashboard.config';

export const ROUTE_PERMISSIONS = Object.freeze({
    '/admin/staff': PERMISSIONS.STAFF_READ,
    '/admin/departments': PERMISSIONS.DEPARTMENTS_READ,
    '/admin/users': PERMISSIONS.USERS_READ,
    '/admin/roles': PERMISSIONS.ROLES_READ,
    '/admin/permissions': PERMISSIONS.PERMISSIONS_READ,
    '/patients': PERMISSIONS.PATIENTS_READ,
    '/appointments': PERMISSIONS.APPOINTMENTS_READ,
    '/waiting-room': PERMISSIONS.WAITING_READ,
    '/beds': PERMISSIONS.BEDS_READ,
    '/discharge': PERMISSIONS.DISCHARGE_READ,
    '/pharmacy': PERMISSIONS.PHARMACY_READ,
    '/lab': PERMISSIONS.LAB_READ,
    '/billing': PERMISSIONS.BILLING_READ,
    '/revenue': PERMISSIONS.REVENUE_READ,
    '/occupancy': PERMISSIONS.FORECAST_READ,
    '/portal': PERMISSIONS.PORTAL_APPOINTMENTS_READ,
    '/documents': PERMISSIONS.DOCUMENTS_READ,
    '/audit': PERMISSIONS.AUDIT_READ,
    '/admin/public-services': PERMISSIONS.STAFF_UPDATE,
});

export function canAccessRoute(user, path) {
    if (!user) return false;

    if (path === '/dashboard') {
        return canAccessDashboard(user);
    }

    const permission = ROUTE_PERMISSIONS[path];

    return Boolean(permission) &&
        hasPermission(user, permission);
}

export function getHomeRoute(user) {
    const preferredRoutes = [
        '/dashboard',
        '/patients',
        '/appointments',
        '/waiting-room',
        '/beds',
        '/discharge',
        '/lab',
        '/pharmacy',
        '/billing',
        '/revenue',
        '/occupancy',
        '/portal',
        '/documents',
        '/audit',
        '/admin/public-services',
        '/admin/staff',
        '/admin/departments',
        '/admin/users',
        '/admin/roles',
        '/admin/permissions',

    ];

    return preferredRoutes.find(
        path => canAccessRoute(user, path)
    ) || '/access-denied';
}
