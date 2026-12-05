
import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({
    icon: Icon = Inbox,
    title = 'No records found',
    description = 'There is no information to display at the moment.',
    actionLabel,
    onAction,
}) {
    return (
        <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-4">
                <Icon
                    className="w-8 h-8"
                    aria-hidden="true"
                />
            </div>

            <h3 className="text-base font-extrabold text-slate-900">
                {title}
            </h3>

            <p className="mt-2 text-sm text-slate-500 max-w-sm">
                {description}
            </p>

            {actionLabel && onAction && (
                <button
                    type="button"
                    onClick={onAction}
                    className="mt-5 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold transition"
                >
                    {actionLabel}
                </button>
            )}
        </div>
    );
}
