
import React from 'react';

import {
    Navigate,
    Outlet,
    useLocation,
} from 'react-router-dom';

import {
    LoaderCircle,
    WifiOff,
    RefreshCw,
} from 'lucide-react';

import { useAuth } from '../services/AuthContext';

export default function ProtectedRoute({
    permission,
    children,
}) {
    const {
        initializing,
        sessionError,
        isAuthenticated,
        hasPermission,
        restoreSession,
        logout,
    } = useAuth();

    const location = useLocation();

    if (initializing) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div
                    role="status"
                    className="text-center"
                >
                    <LoaderCircle className="w-10 h-10 mx-auto text-brand-600 animate-spin mb-4" />

                    <p className="text-sm font-bold text-slate-700">
                        Validating your session...
                    </p>
                </div>
            </div>
        );
    }

    if (sessionError) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl shadow-card p-8 text-center">

                    <WifiOff className="w-12 h-12 mx-auto text-amber-500 mb-4" />

                    <h1 className="text-xl font-extrabold text-slate-900">
                        Connection Unavailable
                    </h1>

                    <p className="text-sm text-slate-500 mt-3">
                        {sessionError}
                    </p>

                    <button
                        type="button"
                        onClick={restoreSession}
                        className="mt-6 w-full bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm py-3 rounded-2xl flex items-center justify-center gap-2"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Retry Connection
                    </button>

                    <button
                        type="button"
                        onClick={logout}
                        className="mt-3 text-sm font-bold text-slate-500 hover:text-rose-600"
                    >
                        Return to Sign In
                    </button>

                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return (
            <Navigate
                to="/login"
                state={{ from: location }}
                replace
            />
        );
    }

    if (permission && !hasPermission(permission)) {
        return (
            <Navigate
                to="/access-denied"
                replace
            />
        );
    }

    return children ?? <Outlet />;
}
