
import React from 'react';

export default function PageHeader({
    title,
    description,
    icon: Icon,
    actions,
    children,
}) {
    return (
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-start gap-4 min-w-0">
                {Icon && (
                    <div className="w-12 h-12 shrink-0 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
                        <Icon
                            className="w-6 h-6"
                            aria-hidden="true"
                        />
                    </div>
                )}

                <div className="min-w-0">
                    <h1 className="text-2xl font-extrabold text-slate-900">
                        {title}
                    </h1>

                    {description && (
                        <p className="mt-1 text-sm text-slate-500">
                            {description}
                        </p>
                    )}

                    {children}
                </div>
            </div>

            {actions && (
                <div className="flex items-center flex-wrap gap-2 shrink-0">
                    {actions}
                </div>
            )}
        </header>
    );
}
