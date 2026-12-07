
import React from 'react';
import LoadingSpinner from './LoadingSpinner';

export default function PageLoader({
    title = 'Loading...',
    message = 'Please wait while we retrieve the information.',
    fullScreen = false,
}) {
    return (
        <div
            className={`flex items-center justify-center p-6 ${fullScreen ? 'min-h-screen' : 'min-h-[50vh]'
                }`}
        >
            <div className="text-center">
                <img src={`${import.meta.env.BASE_URL}smartcare-logo.svg`} alt="SmartCare logo" className="w-16 h-16 mx-auto mb-3 object-contain rounded-lg" />
                <div className="w-20 h-20 mx-auto mb-5 rounded-3xl bg-brand-50 text-brand-600 flex items-center justify-center">
                    <LoadingSpinner
                        size="xl"
                        label={title}
                    />
                </div>

                <h2 className="text-lg font-extrabold text-slate-900">
                    {title}
                </h2>

                <p className="mt-2 text-sm text-slate-500 max-w-sm">
                    {message}
                </p>
            </div>
        </div>
    );
}
