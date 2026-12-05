
import {
    Users,
    CalendarDays,
    BedDouble,
    Wallet,
    Receipt,
    FlaskConical,
    Pill,
    Clock,
    UserCheck,
    RefreshCw,
    ChartColumn,
} from 'lucide-react';

import { useAuth } from '../services/AuthContext';

import useDashboardData from '../hooks/useDashboardData';

import DashboardWelcome from
    '../components/dashboard/DashboardWelcome';

import MetricCard from
    '../components/dashboard/MetricCard';

import DashboardSection from
    '../components/dashboard/DashboardSection';

import AppointmentActivity from
    '../components/dashboard/AppointmentActivity';

import BedOccupancy from
    '../components/dashboard/BedOccupancy';

import QuickActions from
    '../components/dashboard/QuickActions';

import RecentActivity from
    '../components/dashboard/RecentActivity';

import {
    formatNumber,
    formatCurrency,
    formatPercentage,
} from '../utils/formatters';

import {
    canAccessRoute,
} from '../config/routePermissions';

export default function Dashboard() {
    const { user } = useAuth();

    const {
        sections,
        refresh,
        isLoading,
        hasErrors,
    } = useDashboardData();

    const metrics = [
        {
            key: 'patients',
            title: 'Patient records',
            field: 'total',
            description: 'Records accessible to you',
            icon: Users,
            theme: 'blue',
            path: '/patients',
        },
        {
            key: 'appointments',
            title: "Today's active appointments",
            field: 'todayActive',
            description: 'Active appointments today (CAT)',
            icon: CalendarDays,
            theme: 'purple',
            path: '/appointments',
        },
        {
            key: 'beds',
            title: 'Available beds',
            field: 'available',
            description: 'Beds ready for admission',
            icon: BedDouble,
            theme: 'green',
            path: '/beds',
        },
        {
            key: 'waiting',
            title: 'Waiting patients',
            field: 'waiting',
            description: 'Checked in or in queue',
            icon: Clock,
            theme: 'cyan',
            path: '/waiting-room',
        },
        {
            key: 'waiting',
            title: 'In consultation',
            field: 'called',
            description: 'Called from waiting room',
            icon: UserCheck,
            theme: 'blue',
            path: '/patients',
        },
        {
            key: 'billing',
            title: 'Pending invoices',
            field: 'pendingInvoices',
            description: 'Invoices awaiting payment',
            icon: Receipt,
            theme: 'amber',
            path: '/billing',
        },
        {
            key: 'billing',
            title: 'Outstanding balance',
            field: 'outstandingBalance',
            description: 'Pending invoice balances',
            icon: Wallet,
            theme: 'rose',
            path: '/billing',
            currency: true,
        },
        {
            key: 'lab',
            title: 'Pending laboratory orders',
            field: 'pending',
            description: 'Orders awaiting results',
            icon: FlaskConical,
            theme: 'purple',
            path: '/lab',
        },
        {
            key: 'pharmacy',
            title: 'Active prescriptions',
            field: 'active',
            description: 'Prescriptions awaiting dispensing',
            icon: Pill,
            theme: 'green',
            path: '/pharmacy',
        },
    ].filter(metric => sections[metric.key]);

    return (
        <div className="space-y-6 pb-8">

            <DashboardWelcome user={user} />

            <div className="flex flex-wrap
                            items-center
                            justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold
                                   text-slate-900">
                        Hospital overview
                    </h2>

                    <p className="mt-1 text-sm
                                  text-slate-500">
                        Statistics based on your authorized
                        hospital records.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={refresh}
                    disabled={isLoading}
                    className="inline-flex items-center
                               gap-2 rounded-xl border
                               border-slate-200 bg-white
                               px-4 py-2.5 text-sm
                               font-semibold text-slate-700
                               hover:bg-brand-50
                               disabled:opacity-50"
                >
                    <RefreshCw
                        size={16}
                        className={
                            isLoading ? 'animate-spin' : ''
                        }
                    />

                    {isLoading
                        ? 'Refreshing...'
                        : 'Refresh dashboard'}
                </button>
            </div>

            {hasErrors && (
                <div
                    role="status"
                    className="rounded-xl border
                               border-amber-200
                               bg-amber-50 p-4
                               text-sm text-amber-800"
                >
                    Some dashboard sections are unavailable.
                    Other authorized sections remain accessible.
                </div>
            )}

            {metrics.length > 0 && (
                <div className="grid grid-cols-1 gap-4
                                sm:grid-cols-2
                                xl:grid-cols-4">
                    {metrics.map(metric => {
                        const section =
                            sections[metric.key];

                        const rawValue =
                            section.data?.[metric.field];

                        const value =
                            rawValue == null
                                ? '—'
                                : metric.currency
                                    ? formatCurrency(rawValue)
                                    : formatNumber(rawValue);

                        return (
                            <MetricCard
                                key={
                                    `${metric.key}-${metric.field}`
                                }
                                title={metric.title}
                                value={value}
                                description={metric.description}
                                icon={metric.icon}
                                theme={metric.theme}
                                status={section.status}
                                error={section.error}
                                onRetry={refresh}
                                to={
                                    canAccessRoute(
                                        user,
                                        metric.path
                                    )
                                        ? metric.path
                                        : undefined
                                }
                            />
                        );
                    })}
                </div>
            )}

            {(sections.appointments || sections.beds) && (
                <div className={`grid grid-cols-1 gap-6
                    ${sections.appointments &&
                        sections.beds
                        ? 'xl:grid-cols-2'
                        : ''
                    }`}>

                    {sections.appointments && (
                        <AppointmentActivity
                            section={sections.appointments}
                            onRetry={refresh}
                        />
                    )}

                    {sections.beds && (
                        <BedOccupancy
                            section={sections.beds}
                            onRetry={refresh}
                        />
                    )}
                </div>
            )}

            {sections.revenue && (
                <DashboardSection
                    title="Revenue overview"
                    description="Accessible financial summary"
                    icon={ChartColumn}
                    status={sections.revenue.status}
                    error={sections.revenue.error}
                    onRetry={refresh}
                >
                    {sections.revenue.data && (
                        <div className="grid grid-cols-1
                                        gap-4 sm:grid-cols-3">

                            {[
                                {
                                    label: 'Cash collected',
                                    field: 'cashCollected',
                                    theme:
                                        'bg-brand-50 text-brand-700',
                                },
                                {
                                    label: 'Earned revenue',
                                    field: 'earnedRevenue',
                                    theme:
                                        'bg-emerald-50 text-emerald-700',
                                },
                                {
                                    label: 'Deferred revenue',
                                    field: 'deferredRevenue',
                                    theme:
                                        'bg-amber-50 text-amber-700',
                                },
                            ].map(item => (
                                <div
                                    key={item.field}
                                    className={`rounded-xl
                                        p-5 ${item.theme}`}
                                >
                                    <p className="text-sm
                                                  font-medium">
                                        {item.label}
                                    </p>

                                    <p className="mt-2
                                                  break-words
                                                  text-xl
                                                  font-extrabold">
                                        {formatCurrency(
                                            sections.revenue
                                                .data[item.field]
                                        )}
                                    </p>
                                </div>
                            ))}

                        </div>
                    )}
                </DashboardSection>
            )}

            {sections.forecast && (
                <DashboardSection
                    title="Occupancy forecast"
                    description="Estimated future bed occupancy"
                    icon={BedDouble}
                    status={sections.forecast.status}
                    error={sections.forecast.error}
                    onRetry={refresh}
                    empty={
                        sections.forecast.data?.length === 0
                    }
                    emptyMessage="No forecast is available."
                >
                    <div className="space-y-4">
                        {sections.forecast.data?.map(point => (
                            <div key={point.date}>
                                <div className="mb-2 flex
                                                justify-between
                                                gap-3 text-sm">
                                    <span className="text-slate-600">
                                        {point.date}
                                    </span>

                                    <span className="font-bold
                                                     text-slate-800">
                                        {formatPercentage(
                                            point.predictedOccupancyPercent
                                        )}
                                    </span>
                                </div>

                                <div className="h-2.5
                                                overflow-hidden
                                                rounded-full
                                                bg-slate-100">
                                    <div
                                        className="h-full
                                                   rounded-full
                                                   bg-brand-500"
                                        style={{
                                            width: `${Math.min(
                                                100,
                                                Math.max(
                                                    0,
                                                    point.predictedOccupancyPercent
                                                )
                                            )
                                                }%`,
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <p className="mt-4 text-xs text-slate-500">
                        Forecast values are estimates,
                        not guaranteed future availability.
                    </p>
                </DashboardSection>
            )}

            <QuickActions user={user} />

            {sections.audit && (
                <RecentActivity
                    section={sections.audit}
                    onRetry={refresh}
                    canOpenAudit={
                        canAccessRoute(user, '/audit')
                    }
                />
            )}

        </div>
    );
}
