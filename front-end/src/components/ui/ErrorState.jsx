
import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';

export default function ErrorState({
    title = 'Something went wrong',
    message = 'We could not retrieve the requested information.',
    onRetry,
    retrying = false,
}) {
    return (
        <div
            role="alert"
            className="flex flex-col items-center justify-center py-12 px-6 text-center"
        >
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
                <AlertCircle
                    className="w-8 h-8"
                    aria-hidden="true"
                />
            </div>

            <h3 className="text-base font-extrabold text-slate-900">
                {title}
            </h3>

            <p className="mt-2 text-sm text-slate-500 max-w-sm">
                {message}
            </p>

            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    disabled={retrying}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition"
                >
                    {retrying ? (
                        <LoadingSpinner
                            size="sm"
                            label="Retrying"
                        />
                    ) : (
                        <RefreshCw
                            className="w-4 h-4"
                            aria-hidden="true"
                        />
                    )}

                    {retrying ? 'Retrying...' : 'Try Again'}
                </button>
            )}
        </div>
    );
}
