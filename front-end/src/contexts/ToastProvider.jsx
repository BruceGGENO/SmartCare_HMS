
import React, {
    createContext,
    useContext,
    useState,
    useCallback,
    useMemo,
    useEffect,
    useRef,
} from 'react';

import {
    CheckCircle2,
    AlertCircle,
    AlertTriangle,
    Info,
    X,
} from 'lucide-react';

const ToastContext = createContext(null);

const variants = {
    success: {
        icon: CheckCircle2,
        card: 'bg-emerald-600 text-white border-emerald-700',
        style: 'bg-emerald-500/40 text-white',
        titleColor: 'text-white',
        bodyColor: 'text-emerald-50',
        closeColor: 'text-emerald-100 hover:text-white',
    },
    error: {
        icon: AlertCircle,
        card: 'bg-white border-rose-200',
        style: 'bg-rose-50 text-rose-600',
        titleColor: 'text-slate-900',
        bodyColor: 'text-slate-600',
        closeColor: 'text-slate-500 hover:text-slate-800',
    },
    warning: {
        icon: AlertTriangle,
        card: 'bg-white border-amber-200',
        style: 'bg-amber-50 text-amber-600',
        titleColor: 'text-slate-900',
        bodyColor: 'text-slate-600',
        closeColor: 'text-slate-500 hover:text-slate-800',
    },
    info: {
        icon: Info,
        card: 'bg-white border-brand-200',
        style: 'bg-brand-50 text-brand-600',
        titleColor: 'text-slate-900',
        bodyColor: 'text-slate-600',
        closeColor: 'text-slate-500 hover:text-slate-800',
    },
};

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const timers = useRef(new Map());
    const nextId = useRef(0);

    const dismiss = useCallback((id) => {
        window.clearTimeout(timers.current.get(id));
        timers.current.delete(id);

        setToasts(current =>
            current.filter(toast => toast.id !== id)
        );
    }, []);

    const notify = useCallback((
        message,
        type = 'info',
        duration = 5000
    ) => {
        const id = ++nextId.current;

        const toast = {
            id,
            message,
            type: variants[type] ? type : 'info',
        };

        setToasts(current => [...current, toast]);

        if (duration > 0) {
            const timer = window.setTimeout(
                () => dismiss(id),
                duration
            );

            timers.current.set(id, timer);
        }

        return id;
    }, [dismiss]);

    useEffect(() => {
        return () => {
            timers.current.forEach(timer =>
                window.clearTimeout(timer)
            );

            timers.current.clear();
        };
    }, []);

    const toast = useMemo(() => ({
        success: message =>
            notify(message, 'success'),

        error: message =>
            notify(message, 'error', 0),

        warning: message =>
            notify(message, 'warning', 0),

        info: message =>
            notify(message, 'info'),

        dismiss,
    }), [notify, dismiss]);

    return (
        <ToastContext.Provider value={toast}>
            {children}

            <div
                className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[100] space-y-3 max-h-[90vh] overflow-y-auto"
                aria-label="Notifications"
            >
                {toasts.map(item => {
                    const variant = variants[item.type];
                    const Icon = variant.icon;

                    return (
                        <div
                            key={item.id}
                            role={
                                item.type === 'error'
                                    ? 'alert'
                                    : 'status'
                            }
                            className={`border ${variant.card} rounded-2xl shadow-xl p-4 flex items-start gap-3`}
                        >
                            <div
                                className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${variant.style}`}
                            >
                                <Icon
                                    className="w-5 h-5"
                                    aria-hidden="true"
                                />
                            </div>

                            <div className="flex-1 min-w-0">
                                <p className={`text-sm font-bold capitalize ${variant.titleColor}`}>
                                    {item.type}
                                </p>

                                <p className={`text-xs mt-1 leading-relaxed break-words ${variant.bodyColor}`}>
                                    {item.message}
                                </p>
                            </div>

                            <button
                                type="button"
                                aria-label="Dismiss notification"
                                onClick={() => dismiss(item.id)}
                                className={`${variant.closeColor} p-1 rounded-lg`}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);

    if (!context) {
        throw new Error(
            'useToast must be used within ToastProvider.'
        );
    }

    return context;
}
