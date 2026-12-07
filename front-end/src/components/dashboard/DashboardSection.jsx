
import LoadingSpinner from '../ui/LoadingSpinner';
import ErrorState from '../ui/ErrorState';
import EmptyState from '../ui/EmptyState';

export default function DashboardSection({
    title,
    description,
    icon: Icon,
    status = 'success',
    error,
    empty = false,
    emptyMessage = 'No records are currently available.',
    onRetry,
    children,
    className = '',
}) {
    return (
        <section
            className={`min-w-0 rounded-2xl
                        border border-slate-100
                        bg-white p-5 shadow-soft
                        sm:p-6 ${className}`}
            aria-busy={status === 'loading'}
        >
            <header className="mb-5 flex items-start
                               gap-3">

                {Icon && (
                    <div className="rounded-xl
                                    bg-brand-50 p-3
                                    text-brand-600">
                        <Icon
                            size={20}
                            aria-hidden="true"
                        />
                    </div>
                )}

                <div className="min-w-0">
                    <h2 className="text-lg font-bold
                                   text-slate-900">
                        {title}
                    </h2>

                    {description && (
                        <p className="mt-1 text-sm
                                      text-slate-500">
                            {description}
                        </p>
                    )}
                </div>
            </header>

            {status === 'loading' ? (
                <div className="flex min-h-40
                                items-center
                                justify-center">
                    <LoadingSpinner
                        size="lg"
                        label="Loading dashboard section..."
                        showLabel
                    />
                </div>
            ) : status === 'error' ? (
                <ErrorState
                    title="Unable to load this section"
                    message={error}
                    onRetry={onRetry}
                />
            ) : empty ? (
                <EmptyState
                    title="No data available"
                    description={emptyMessage}
                />
            ) : (
                children
            )}
        </section>
    );
}
