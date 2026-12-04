
const LOCALE = 'en-RW';
const TIME_ZONE = 'Africa/Kigali';

function toValidNumber(value) {
    if (
        value === null ||
        value === undefined ||
        (typeof value === 'string' && value.trim() === '') ||
        !['number', 'string'].includes(typeof value)
    ) {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function toValidDate(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCurrency(value) {
    const amount = toValidNumber(value);

    if (amount === null) return '—';

    return `${new Intl.NumberFormat(LOCALE, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount)} RWF`;
}

export function formatNumber(value, options = {}) {
    const number = toValidNumber(value);

    if (number === null) return '—';

    return new Intl.NumberFormat(
        LOCALE,
        options
    ).format(number);
}

export function formatDate(value) {
    const date = toValidDate(value);

    if (!date) return '—';

    return new Intl.DateTimeFormat(LOCALE, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: TIME_ZONE,
    }).format(date);
}

export function formatDateTime(value) {
    const date = toValidDate(value);

    if (!date) return '—';

    return new Intl.DateTimeFormat(LOCALE, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: TIME_ZONE,
    }).format(date);
}

export function formatTime(value) {
    const date = toValidDate(value);

    if (!date) return '—';

    return new Intl.DateTimeFormat(LOCALE, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: TIME_ZONE,
    }).format(date);
}

/**
 * Groups rows by formatted date so repeated dates are displayed once per group.
 */
export function groupByDate(rows, getDateValue) {
    const groups = [];
    const indexByLabel = new Map();

    for (const row of rows || []) {
        const label = formatDate(getDateValue(row));
        if (!indexByLabel.has(label)) {
            indexByLabel.set(label, groups.length);
            groups.push({ dateLabel: label, items: [] });
        }
        groups[indexByLabel.get(label)].items.push(row);
    }

    return groups;
}

export function formatPercentage(value, decimals = 1) {
    const number = toValidNumber(value);

    if (number === null) return '—';

    return `${formatNumber(number, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}%`;
}
