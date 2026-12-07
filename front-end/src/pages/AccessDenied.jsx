
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ShieldAlert,
    ArrowLeft,
    LogOut,
} from 'lucide-react';

import { useAuth } from '../services/AuthContext';
import { getHomeRoute } from '../config/routePermissions';

export default function AccessDenied() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const homeRoute = getHomeRoute(user);

    return (
        <div className="min-h-[65vh] flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-card p-8 text-center">

                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <ShieldAlert className="w-8 h-8" />
                </div>

                <p className="text-xs font-extrabold tracking-widest text-rose-600 uppercase mb-2">
                    Error 403
                </p>

                <h1 className="text-2xl font-extrabold text-slate-900 mb-3">
                    Access Denied
                </h1>

                <p className="text-sm text-slate-600 leading-relaxed">
                    You do not have the required permissions
                    to access this page.
                </p>

                <p className="text-xs text-slate-500 leading-relaxed mt-3">
                    Please contact your system administrator
                    if you believe you should have access.
                </p>

                <div className="mt-7 space-y-3">

                    {homeRoute !== '/access-denied' && (
                        <button
                            type="button"
                            onClick={() =>
                                navigate(homeRoute, { replace: true })
                            }
                            className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm py-3 rounded-2xl transition"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Return to Workstation
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={logout}
                        className="w-full flex items-center justify-center gap-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 font-bold text-sm py-3 rounded-2xl transition"
                    >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                    </button>

                </div>
            </div>
        </div>
    );
}
