
import React, { useEffect, useRef, useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';

export default function ConfirmDialog({
    open = false,
    title = 'Confirm action',
    message = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'danger',
    loading = false,
    confirmDisabled = false,
    children,
    onConfirm,
    onCancel,
}) {
    const dialogRef = useRef(null);
    const titleId = useId();
    const descriptionId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;

        if (!dialog) return;

        if (open && !dialog.open) {
            dialog.showModal();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    const danger = variant === 'danger';

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={loading}
            onCancel={event => {
                event.preventDefault();

                if (!loading) {
                    onCancel?.();
                }
            }}
            className="fixed m-auto w-[calc(100%-2rem)] max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-card backdrop:bg-slate-900/50 backdrop:backdrop-blur-sm sc-modal-in"
        >
            <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${
                    danger
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-brand-50 text-brand-600'
                }`}
            >
                <AlertTriangle
                    className="w-7 h-7"
                    aria-hidden="true"
                />
            </div>

            <h2
                id={titleId}
                className="text-xl font-extrabold text-slate-900"
            >
                {title}
            </h2>

            <p
                id={descriptionId}
                className="mt-3 text-sm text-slate-600 leading-relaxed"
            >
                {message}
            </p>

            {children && (
                <div className="mt-5">
                    {children}
                </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                    type="button"
                    autoFocus
                    disabled={loading}
                    onClick={onCancel}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-50"
                >
                    {cancelLabel}
                </button>

                <button
                    type="button"
                    disabled={
                        loading ||
                        confirmDisabled ||
                        !onConfirm
                    }
                    onClick={onConfirm}
                    className={`px-4 py-2.5 rounded-xl text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                        danger
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-brand-600 hover:bg-brand-700'
                    }`}
                >
                    {loading && (
                        <LoadingSpinner
                            size="sm"
                            label="Processing"
                        />
                    )}

                    {loading ? 'Processing...' : confirmLabel}
                </button>
            </div>
        </dialog>
    );
}
