
import { Link } from 'react-router-dom';

import {
    ArrowUpRight,
    AlertCircle,
    RefreshCw,
} from 'lucide-react';

import LoadingSpinner from '../ui/LoadingSpinner';

const THEMES = {
    blue: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    purple: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    cyan: 'bg-cyan-50 text-cyan-600',
};

export default function MetricCard({
    title,
    value,
    description,
    icon: Icon,
    theme = 'blue',
    status = 'success',
    error,
    to,
    onRetry,
}) {
    return (
        <article
            className="min-w-0 rounded-2xl border
                       border-slate-100 bg-white p-5
                       shadow-soft transition-shadow
                       hover:shadow-card"
            aria-busy={status === 'loading'}
        >
            <div className="mb-4 flex items-center
                            justify-between">

                <div
                    className={`flex h-11 w-11
                        items-center justify-center
                        rounded-xl
                        ${THEMES[theme] || THEMES.blue}`}
                >
                    {Icon && (
                        <Icon
                            size={22}
                            aria-hidden="true"
                        />
                    )}
                </div>

                {to && (
                    <Link
                        to={to}
                        aria-label={`Open ${title} workstation`}
                        className="rounded-lg p-2
                                   text-slate-400
                                   hover:bg-brand-50
                                   hover:text-brand-600"
                    >
                        <ArrowUpRight size={18} />
                    </Link>
                )}
            </div>

            <h2 className="text-sm font-semibold
                           text-slate-500">
                {title}
            </h2>

            <div className="mt-2 min-h-10">
                {status === 'loading' ? (
                    <LoadingSpinner size="md" />
                ) : status === 'error' ? (
                    <div className="flex items-center
                                    gap-2 text-rose-600">
                        <AlertCircle size={17} />

                        <span className="text-sm
                                         font-semibold">
                            Unavailable
                        </span>
                    </div>
                ) : (
                    <p className="break-words text-2xl
                                  font-extrabold
                                  text-slate-900
                                  xl:text-3xl">
                        {value ?? '—'}
                    </p>
                )}
            </div>

            {status === 'error' ? (
                <div className="mt-2">
                    <p className="text-xs text-slate-500">
                        {error || 'Unable to retrieve data.'}
                    </p>

                    {onRetry && (
                        <button
                            type="button"
                            onClick={onRetry}
                            className="mt-3 inline-flex
                                       items-center gap-2
                                       text-xs font-bold
                                       text-brand-600
                                       hover:text-brand-800"
                        >
                            <RefreshCw size={14} />
                            Retry
                        </button>
                    )}
                </div>
            ) : (
                <p className="mt-2 text-xs
                              leading-relaxed
                              text-slate-500">
                    {description}
                </p>
            )}
        </article>
    );
}
