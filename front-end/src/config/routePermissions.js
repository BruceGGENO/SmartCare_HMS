
import { PERMISSIONS } from './permissions';
import { hasPermission } from '../utils/permissions';

export const ROUTE_PERMISSIONS = Object.freeze({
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
    '/outbox': PERMISSIONS.OUTBOX_READ,
});

export function canAccessRoute(user, path) {
    const permission = ROUTE_PERMISSIONS[path];

    return hasPermission(user, permission);
}

export function getHomeRoute(user) {
    const preferredRoutes = [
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
        '/outbox',
    ];

    return preferredRoutes.find(
        path => canAccessRoute(user, path)
    ) || '/access-denied';
}
