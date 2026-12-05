
import React from 'react';

import {
    AlertTriangle,
    RefreshCw,
    Home,
} from 'lucide-react';

export default class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);

        this.state = {
            hasError: false,
        };
    }

    static getDerivedStateFromError() {
        return {
            hasError: true,
        };
    }

    componentDidCatch(error, errorInfo) {
        if (import.meta.env.DEV) {
            console.error(
                'SmartCare rendering error:',
                error,
                errorInfo
            );
        }
    }

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl shadow-card p-8 text-center">

                    <div className="w-20 h-20 mx-auto rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mb-5">
                        <AlertTriangle
                            className="w-10 h-10"
                            aria-hidden="true"
                        />
                    </div>

                    <h1 className="text-2xl font-extrabold text-slate-900">
                        Something went wrong
                    </h1>

                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                        SmartCare encountered an unexpected
                        application error. Please reload the
                        page or return to the hospital website.
                    </p>

                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="mt-6 w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm py-3 rounded-2xl"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Reload Application
                    </button>

                    <a
                        href="/"
                        className="mt-3 w-full flex items-center justify-center gap-2 text-slate-600 hover:bg-slate-50 font-bold text-sm py-3 rounded-2xl"
                    >
                        <Home className="w-4 h-4" />
                        Return to Hospital Website
                    </a>

                </div>
            </div>
        );
    }
}
