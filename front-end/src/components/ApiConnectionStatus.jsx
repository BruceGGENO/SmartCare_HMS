
import React from 'react';
import { Loader2, PauseCircle, Wifi, WifiOff } from 'lucide-react';
import useApiHealth from '../hooks/useApiHealth';

const states = {
    checking: {
        label: 'Connecting...',
        container:
            'bg-amber-50 text-amber-800 border-amber-200',
        Icon: Loader2,
        iconClass: 'animate-spin',
    },

    connected: {
        label: 'API Connected',
        container:
            'bg-emerald-50 text-emerald-800 border-emerald-200',
        Icon: Wifi,
        iconClass: '',
    },

    disconnected: {
        label: 'API Disconnected',
        container:
            'bg-rose-50 text-rose-800 border-rose-200',
        Icon: WifiOff,
        iconClass: '',
    },

    passive: {
        label: 'Standby',
        container:
            'bg-slate-50 text-slate-700 border-slate-200',
        Icon: PauseCircle,
        iconClass: '',
    },
};

export default function ApiConnectionStatus() {
    const status = useApiHealth();
    const current = states[status] || states.passive;
    const { Icon } = current;

    return (
        <div
            role="status"
            aria-live="polite"
            className={`
        flex items-center gap-1.5
        px-3.5 py-2 rounded-xl border
        text-xs font-bold whitespace-nowrap
        ${current.container}
      `}
        >
            <Icon
                aria-hidden="true"
                className={`w-3.5 h-3.5 shrink-0 ${current.iconClass}`}
            />

            {current.label}
        </div>
    );
}
