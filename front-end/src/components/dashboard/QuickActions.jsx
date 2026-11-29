
import { Link } from 'react-router-dom';

import {
    Users,
    CalendarDays,
    BedDouble,
    FlaskConical,
    Pill,
    Wallet,
    ChartColumn,
    Clock,
    FileText,
    ShieldCheck,
    Activity,
    LogOut,
    ArrowUpRight,
    Zap,
} from 'lucide-react';

import DashboardSection from './DashboardSection';

import {
    canAccessRoute,
} from '../../config/routePermissions';

const ACTIONS = [
    {
        title: 'Patients & EHR',
        description: 'Patient records',
        path: '/patients',
        icon: Users,
        theme: 'bg-brand-50 text-brand-600',
    },
    {
        title: 'Appointments',
        description: 'Scheduling and check-in',
        path: '/appointments',
        icon: CalendarDays,
        theme: 'bg-violet-50 text-violet-600',
    },
    {
        title: 'Bed management',
        description: 'Admissions and beds',
        path: '/beds',
        icon: BedDouble,
        theme: 'bg-emerald-50 text-emerald-600',
    },
    {
        title: 'Waiting room',
        description: 'Patient queue',
        path: '/waiting-room',
        icon: Clock,
        theme: 'bg-cyan-50 text-cyan-600',
    },
    {
        title: 'Discharge',
        description: 'Discharge workflow',
        path: '/discharge',
        icon: LogOut,
        theme: 'bg-rose-50 text-rose-600',
    },
    {
        title: 'Laboratory',
        description: 'Orders and results',
        path: '/lab',
        icon: FlaskConical,
        theme: 'bg-purple-50 text-purple-600',
    },
    {
        title: 'Pharmacy',
        description: 'Prescriptions and dispensing',
        path: '/pharmacy',
        icon: Pill,
        theme: 'bg-teal-50 text-teal-600',
    },
    {
        title: 'Billing & invoices',
        description: 'Invoices and payments',
        path: '/billing',
        icon: Wallet,
        theme: 'bg-amber-50 text-amber-600',
    },
    {
        title: 'Revenue',
        description: 'Financial performance',
        path: '/revenue',
        icon: ChartColumn,
        theme: 'bg-blue-50 text-blue-600',
    },
    {
        title: 'Occupancy forecasting',
        description: 'Capacity planning',
        path: '/occupancy',
        icon: Activity,
        theme: 'bg-indigo-50 text-indigo-600',
    },
    {
        title: 'Document vault',
        description: 'Authorized documents',
        path: '/documents',
        icon: FileText,
        theme: 'bg-slate-100 text-slate-600',
    },
    {
        title: 'Security audit',
        description: 'System activity',
        path: '/audit',
        icon: ShieldCheck,
        theme: 'bg-orange-50 text-orange-600',
    },
];

export default function QuickActions({ user }) {
    const actions = ACTIONS.filter(action =>
        canAccessRoute(user, action.path)
    );

    return (
        <DashboardSection
            title="Quick access"
            description="Access your authorized workstations"
            icon={Zap}
            empty={actions.length === 0}
            emptyMessage="No workstations are available
                          for your current permissions."
        >
            <div className="grid grid-cols-1 gap-3
                            sm:grid-cols-2
                            xl:grid-cols-3">

                {actions.map(action => {
                    const Icon = action.icon;

                    return (
                        <Link
                            key={action.path}
                            to={action.path}
                            className="group rounded-xl
                                       border border-slate-100
                                       p-4 transition-all
                                       hover:border-brand-200
                                       hover:bg-brand-50/30
                                       hover:shadow-soft"
                        >
                            <div className="flex items-start
                                            gap-3">

                                <div
                                    className={`shrink-0
                                        rounded-xl p-3
                                        ${action.theme}`}
                                >
                                    <Icon
                                        size={20}
                                        aria-hidden="true"
                                    />
                                </div>

                                <div className="min-w-0
                                                flex-1">
                                    <h3 className="text-sm
                                                   font-bold
                                                   text-slate-800
                                                   group-hover:
                                                   text-brand-600">
                                        {action.title}
                                    </h3>

                                    <p className="mt-1
                                                  text-xs
                                                  text-slate-500">
                                        {action.description}
                                    </p>
                                </div>

                                <ArrowUpRight
                                    size={16}
                                    className="shrink-0
                                               text-slate-400"
                                    aria-hidden="true"
                                />
                            </div>
                        </Link>
                    );
                })}

            </div>
        </DashboardSection>
    );
}
