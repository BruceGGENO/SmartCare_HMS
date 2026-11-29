
import React from 'react';

const styles = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    info: 'bg-brand-50 text-brand-700 border-brand-200',
    neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

const dots = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    info: 'bg-brand-500',
    neutral: 'bg-slate-400',
};

export default function StatusBadge({
    status,
    variant = 'neutral',
    showDot = true,
    className = '',
}) {
    const style = styles[variant] || styles.neutral;
    const dot = dots[variant] || dots.neutral;

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap ${style} ${className}`}
        >
            {showDot && (
                <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full ${dot}`}
                />
            )}

            {status ?? 'Unknown'}
        </span>
    );
}
