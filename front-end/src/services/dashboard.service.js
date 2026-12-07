
import api from './api';

import {
    DASHBOARD_SOURCES,
    DASHBOARD_CONFIG,
} from '../config/dashboard.config';

import { hasPermission } from '../utils/permissions';

export function getAuthorizedSources(user) {
    return DASHBOARD_SOURCES.filter(source =>
        hasPermission(user, source.permission)
    );
}

export async function fetchDashboardSource(
    source,
    signal
) {
    const response = await api.get(source.endpoint, {
        params: source.params,
        signal,
    });

    return response.data;
}

export function requireArray(data) {
    if (!Array.isArray(data)) {
        throw new Error(
            'Unexpected API response format.'
        );
    }

    return data;
}

export function requireNumber(value) {
    if (
        value === null ||
        value === undefined ||
        !['number', 'string'].includes(typeof value) ||
        (typeof value === 'string' &&
            value.trim() === '')
    ) {
        throw new Error('Missing numeric value.');
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        throw new Error('Invalid numeric value.');
    }

    return number;
}

export function getKigaliDateKey(value = new Date()) {
    if (value === null || value === '') {
        return null;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: DASHBOARD_CONFIG.timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date);

    const getPart = type =>
        parts.find(part => part.type === type)?.value;

    return [
        getPart('year'),
        getPart('month'),
        getPart('day'),
    ].join('-');
}

export function summarizePatients(data) {
    const patients = requireArray(data);

    return {
        total: patients.length,
    };
}


export function summarizeAppointments(
    data,
    now = new Date()
) {
    const appointments = requireArray(data);
    const today = getKigaliDateKey(now);

    const dailyCounts = new Map();

    let booked = 0;
    let checkedIn = 0;
    let cancelled = 0;
    let completed = 0;
    let noShow = 0;
    let inQueue = 0;
    let called = 0;
    let other = 0;
    let todayActive = 0;

    for (const appointment of appointments) {
        const dateKey = getKigaliDateKey(
            appointment.scheduledAtUtc ?? null
        );

        if (!dateKey) {
            throw new Error('Invalid appointment date.');
        }

        const status = normalizeStatus(
            appointment.status
        );

        dailyCounts.set(
            dateKey,
            (dailyCounts.get(dateKey) || 0) + 1
        );

        switch (status) {
            case 'booked':
                booked++;
                break;

            case 'checkedin':
                checkedIn++;
                break;

            case 'cancelled':
                cancelled++;
                break;

            case 'completed':
                completed++;
                break;

            case 'noshow':
                noShow++;
                break;

            case 'inqueue':
                inQueue++;
                break;

            case 'called':
                called++;
                break;

            default:
                other++;
        }

        if (
            dateKey === today &&
            [
                'booked',
                'checkedin',
                'inqueue',
                'called',
            ].includes(status)
        ) {
            todayActive++;
        }
    }

    return {
        total: appointments.length,
        today: dailyCounts.get(today) || 0,
        todayActive,
        booked,
        checkedIn,
        cancelled,
        completed,
        noShow,
        inQueue,
        called,
        other,
        dailyCounts: Object.fromEntries(dailyCounts),
    };
}


export function summarizeBilling(data) {
    const invoices = requireArray(data);

    return {
        pendingInvoices: invoices.length,
        outstandingBalance: invoices.reduce(
            (total, invoice) =>
                total + requireNumber(invoice.balance),
            0
        ),
    };
}

export function summarizeRevenue(data) {
    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        throw new Error(
            'Invalid revenue response.'
        );
    }

    return {
        cashCollected: requireNumber(
            data.totalCashCollected
        ),
        earnedRevenue: requireNumber(
            data.totalEarnedRevenue
        ),
        deferredRevenue: requireNumber(
            data.totalDeferredRevenue
        ),
        activePackages: requireNumber(
            data.activePackagesCount
        ),
        remainingSessions: requireNumber(
            data.remainingSessions
        ),
        earnedPercentage: requireNumber(
            data.earnedPercentage
        ),
    };
}

export function summarizeAudit(data) {
    return requireArray(data)
        .map(item => ({
            id: item.auditLogId,
            action: item.action,
            entityType: item.entityType,
            outcome: item.outcome,
            occurredAtUtc: item.occurredAtUtc,
        }))
        .sort(
            (a, b) =>
                new Date(b.occurredAtUtc).getTime() -
                new Date(a.occurredAtUtc).getTime()
        )
        .slice(
            0,
            DASHBOARD_CONFIG.recentActivityLimit
        );
}


function normalizeStatus(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        throw new Error('Invalid record status.');
    }

    return value.trim().toLowerCase();
}

export function summarizeBeds(data) {
    const beds = requireArray(data);

    const total = beds.length;

    const occupied = beds.filter(
        bed => normalizeStatus(bed.status) === 'occupied'
    ).length;

    const available = beds.filter(
        bed => normalizeStatus(bed.status) === 'available'
    ).length;

    const other = total - occupied - available;

    return {
        total,
        occupied,
        available,
        other,
        occupancyRate:
            total > 0
                ? (occupied / total) * 100
                : null,
    };
}

export function summarizeWards(data) {
    return {
        total: requireArray(data).length,
    };
}


export function summarizeLab(data) {
    const orders = requireArray(data);

    const ordered = orders.filter(
        order =>
            normalizeStatus(order.status) === 'ordered'
    ).length;

    const completed = orders.filter(
        order =>
            normalizeStatus(order.status) === 'completed'
    ).length;

    return {
        total: orders.length,
        pending: ordered,
        completed,
        other: orders.length - ordered - completed,
    };
}



export function summarizePharmacy(data) {
    const prescriptions = requireArray(data);

    const active = prescriptions.filter(
        prescription =>
            normalizeStatus(prescription.status) ===
            'active'
    ).length;

    const dispensed = prescriptions.filter(
        prescription =>
            normalizeStatus(prescription.status) ===
            'dispensed'
    ).length;

    return {
        total: prescriptions.length,
        active,
        dispensed,
        other:
            prescriptions.length - active - dispensed,
    };
}



export function summarizeWaiting(data) {
    const queue = requireArray(data);

    const checkedIn = queue.filter(
        item =>
            normalizeStatus(item.status) === 'checkedin'
    ).length;

    const inQueue = queue.filter(
        item =>
            normalizeStatus(item.status) === 'inqueue'
    ).length;

    const called = queue.filter(
        item =>
            normalizeStatus(item.status) === 'called'
    ).length;

    return {
        total: queue.length,
        checkedIn,
        inQueue,
        called,
        waiting: checkedIn + inQueue,
        other:
            queue.length - checkedIn - inQueue - called,
    };
}


export function summarizeForecast(data) {
    return requireArray(data)
        .map(point => ({
            date: point.forecastDate,
            totalBeds: requireNumber(point.totalBeds),
            currentOccupiedBeds: requireNumber(
                point.currentOccupiedBeds
            ),
            predictedOccupiedBeds: requireNumber(
                point.predictedOccupiedBeds
            ),
            predictedOccupancyPercent: requireNumber(
                point.predictedOccupancyPercent
            ),
            method: point.method,
        }))
        .sort((a, b) =>
            a.date.localeCompare(b.date)
        );
}
