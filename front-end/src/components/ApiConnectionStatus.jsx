
import React from 'react';
import useApiHealth from '../hooks/useApiHealth';

const states = {
    checking: {
        label: 'Connecting...',
        container:
            'bg-amber-50 text-amber-700 border-amber-200',
        dot: 'bg-amber-400 animate-pulse',
    },

    connected: {
        label: 'API Connected',
        container:
            'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-400',
    },

    disconnected: {
        label: 'API Disconnected',
        container:
            'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-500',
    },
};

export default function ApiConnectionStatus() {
    const status = useApiHealth();
    const current = states[status];

    return (
        <div
            role="status"
            aria-live="polite"
            className={`
        flex items-center gap-2
        px-4 py-2 rounded-xl border
        text-xs font-bold whitespace-nowrap
        ${current.container}
      `}
        >
            <span
                aria-hidden="true"
                className={`
          w-2 h-2 rounded-full
          ${current.dot}
        `}
            />

            {current.label}
        </div>
    );
}
