
import { Link } from 'react-router-dom';

import {
    ShieldCheck,
    Activity,
    ArrowRight,
} from 'lucide-react';

import DashboardSection from './DashboardSection';

import {
    formatDateTime,
} from '../../utils/formatters';

function formatAction(action) {
    if (typeof action !== 'string' || !action.trim()) {
        return 'System activity';
    }

    return action
        .replace(/[._-]/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2');
}

export default function RecentActivity({
    section,
    onRetry,
    canOpenAudit = false,
}) {
    const activities = section?.data || [];

    return (
        <DashboardSection
            title="Recent system activity"
            description="Latest accessible audit events"
            icon={ShieldCheck}
            status={section?.status || 'loading'}
            error={section?.error}
            onRetry={onRetry}
            empty={activities.length === 0}
            emptyMessage="No recent audit events are available."
        >
            <div className="divide-y divide-slate-100">
                {activities.map(activity => (
                    <div
                        key={activity.id}
                        className="flex items-start
                                   gap-3 py-4 first:pt-0"
                    >
                        <div className="shrink-0 rounded-xl
                                        bg-brand-50 p-3
                                        text-brand-600">
                            <Activity
                                size={18}
                                aria-hidden="true"
                            />
                        </div>

                        <div className="min-w-0 flex-1">
                            <h3 className="break-words
                                           text-sm font-bold
                                           text-slate-800">
                                {formatAction(
                                    activity.action
                                )}
                            </h3>

                            <p className="mt-1 text-xs
                                          text-slate-500">
                                {activity.entityType ||
                                    'System'}

                                {activity.outcome &&
                                    ` · ${activity.outcome}`}
                            </p>

                            <p className="mt-2 text-xs
                                          text-slate-400">
                                {formatDateTime(
                                    activity.occurredAtUtc
                                )} CAT
                            </p>
                        </div>
                    </div>
                ))}
            </div>

            {canOpenAudit && (
                <Link
                    to="/audit"
                    className="mt-4 inline-flex
                               items-center gap-2
                               text-sm font-bold
                               text-brand-600
                               hover:text-brand-800"
                >
                    View audit trail

                    <ArrowRight size={16} />
                </Link>
            )}
        </DashboardSection>
    );
}
