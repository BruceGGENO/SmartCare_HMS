
import { CalendarDays } from 'lucide-react';

import DashboardSection from './DashboardSection';

import {
    getKigaliDateKey,
} from '../../services/dashboard.service';

import {
    formatNumber,
} from '../../utils/formatters';

function getLastSevenDays(dailyCounts = {}) {
    const todayKey = getKigaliDateKey();

    const today = new Date(
        `${todayKey}T12:00:00Z`
    );

    return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(today);

        date.setUTCDate(
            date.getUTCDate() - (6 - index)
        );

        const key = getKigaliDateKey(date);

        return {
            key,
            label: new Intl.DateTimeFormat('en-RW', {
                weekday: 'short',
                timeZone: 'Africa/Kigali',
            }).format(date),

            fullDate: new Intl.DateTimeFormat('en-RW', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'Africa/Kigali',
            }).format(date),

            count: dailyCounts[key] ?? 0,
            isToday: index === 6,
        };
    });
}

export default function AppointmentActivity({
    section,
    onRetry,
}) {
    const days = getLastSevenDays(
        section?.data?.dailyCounts
    );

    const maximum = Math.max(
        1,
        ...days.map(day => day.count)
    );

    const total = days.reduce(
        (sum, day) => sum + day.count,
        0
    );

    return (
        <DashboardSection
            title="Appointment activity"
            description="Last seven calendar days (CAT)"
            icon={CalendarDays}
            status={section?.status || 'loading'}
            error={section?.error}
            onRetry={onRetry}
            empty={total === 0}
            emptyMessage="No appointments were returned
                          for this period."
        >
            <div
                className="grid grid-cols-7 gap-2
                           sm:gap-4"
                role="group"
                aria-label="Seven-day appointment chart"
            >
                {days.map(day => (
                    <div
                        key={day.key}
                        className="flex min-w-0
                                   flex-col items-center"
                        title={`${day.fullDate}: ${day.count}
                                appointments`}
                    >
                        <span className="mb-2 text-xs
                                         font-bold
                                         text-slate-700">
                            {formatNumber(day.count)}
                        </span>

                        <div className="flex h-36 w-full
                                        items-end
                                        justify-center">
                            <div
                                className={`w-full max-w-10
                                    rounded-t-md
                                    ${day.isToday
                                        ? 'bg-brand-600'
                                        : 'bg-brand-200'
                                    }`}
                                style={{
                                    height: `${(day.count / maximum)
                                        * 100
                                        }%`,
                                }}
                            />
                        </div>

                        <span className="mt-3 text-xs
                                         font-medium
                                         text-slate-500">
                            {day.label}
                        </span>
                    </div>
                ))}
            </div>

            <div className="mt-6 flex items-center
                            justify-between border-t
                            border-slate-100 pt-4">
                <span className="text-sm text-slate-500">
                    Appointments in period
                </span>

                <span className="text-lg font-bold
                                 text-slate-900">
                    {formatNumber(total)}
                </span>
            </div>

            <p className="mt-2 text-xs text-slate-400">
                Includes all appointment statuses within
                the records accessible to your account.
            </p>
        </DashboardSection>
    );
}
