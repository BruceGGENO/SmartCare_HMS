
import React from 'react';
import { LoaderCircle } from 'lucide-react';

const sizes = {
    xs: 'w-3 h-3',
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-10 h-10',
};

export default function LoadingSpinner({
    size = 'md',
    label = 'Loading...',
    showLabel = false,
    className = '',
}) {
    return (
        <span
            role="status"
            className={`inline-flex items-center justify-center gap-2 ${className}`}
        >
            <LoaderCircle
                aria-hidden="true"
                className={`${sizes[size] || sizes.md} animate-spin motion-reduce:animate-none`}
            />

            <span className={showLabel ? 'text-sm font-medium' : 'sr-only'}>
                {label}
            </span>
        </span>
    );
}
