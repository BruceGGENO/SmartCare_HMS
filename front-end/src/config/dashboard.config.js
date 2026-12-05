
import { PERMISSIONS } from './permissions';
import { hasAnyPermission } from '../utils/permissions';

export const DASHBOARD_SOURCES = Object.freeze([
    {
        key: 'patients',
        endpoint: '/patients',
        permission: PERMISSIONS.PATIENTS_READ,
    },
    {
        key: 'appointments',
        endpoint: '/appointments',
        permission: PERMISSIONS.APPOINTMENTS_READ,
    },
    {
        key: 'beds',
        endpoint: '/beds',
        permission: PERMISSIONS.BEDS_READ,
    },
    {
        key: 'billing',
        endpoint: '/billing/invoices/pending',
        permission: PERMISSIONS.BILLING_READ,
    },
    {
        key: 'revenue',
        endpoint: '/revenue/summary',
        permission: PERMISSIONS.REVENUE_READ,
    },
    {
        key: 'lab',
        endpoint: '/lab/orders',
        permission: PERMISSIONS.LAB_READ,
    },
    {
        key: 'pharmacy',
        endpoint: '/pharmacy/prescriptions',
        permission: PERMISSIONS.PHARMACY_READ,
    },
    {
        key: 'waiting',
        endpoint: '/waiting/queue',
        permission: PERMISSIONS.WAITING_READ,
    },
    {
        key: 'forecast',
        endpoint: '/forecast/occupancy',
        permission: PERMISSIONS.FORECAST_READ,
        params: { days: 7 },
    },
    {
        key: 'audit',
        endpoint: '/audit',
        permission: PERMISSIONS.AUDIT_READ,
        params: { take: 5 },
    },
]);

export const DASHBOARD_PERMISSIONS = Object.freeze([
    ...new Set(
        DASHBOARD_SOURCES.map(source => source.permission)
    ),
]);

export const DASHBOARD_CONFIG = Object.freeze({
    timeZone: 'Africa/Kigali',
    locale: 'en-RW',
    currency: 'RWF',
    appointmentChartDays: 7,
    recentActivityLimit: 5,
});

export function canAccessDashboard(user) {
    return hasAnyPermission(
        user,
        DASHBOARD_PERMISSIONS
    );
}
