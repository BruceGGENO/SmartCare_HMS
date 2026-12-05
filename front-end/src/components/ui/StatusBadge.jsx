
import React from 'react';
import {
    AlertTriangle,
    CheckCircle2,
    Info,
    MinusCircle,
    XCircle,
} from 'lucide-react';

const styles = {
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
    info: 'bg-brand-50 text-brand-800 border-brand-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

const icons = {
    success: CheckCircle2,
    warning: AlertTriangle,
    danger: XCircle,
    info: Info,
    neutral: MinusCircle,
};

export default function StatusBadge({
    status,
    variant = 'neutral',
    showDot = true,
    className = '',
}) {
    const style = styles[variant] || styles.neutral;
    const Icon = icons[variant] || icons.neutral;

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${style} ${className}`}
        >
            {showDot && (
                <Icon
                    aria-hidden="true"
                    className="w-3.5 h-3.5 shrink-0"
                />
            )}

            {status ?? 'Unknown'}
        </span>
    );
}
