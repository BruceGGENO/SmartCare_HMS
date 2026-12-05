
import { Activity, CalendarDays } from 'lucide-react';

export default function DashboardWelcome({ user }) {
    const today = new Intl.DateTimeFormat('en-RW', {
        timeZone: 'Africa/Kigali',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(new Date());

    const displayName =
        user?.displayName ||
        user?.userName ||
        'SmartCare User';

    return (
        <section
            className="relative overflow-hidden rounded-2xl
                       bg-gradient-to-br from-brand-800
                       via-brand-700 to-brand-500
                       p-6 text-white shadow-card
                       sm:p-8"
        >
            <div
                className="pointer-events-none absolute
                           -right-16 -top-20 h-64 w-64
                           rounded-full bg-white/10"
                aria-hidden="true"
            />

            <div className="relative flex items-center
                            justify-between gap-6">

                <div className="min-w-0">
                    <p className="mb-3 text-xs font-bold
                                  uppercase tracking-widest
                                  text-brand-100">
                        SmartCare Hospital Management System
                    </p>

                    <h1 className="break-words text-2xl
                                   font-extrabold sm:text-3xl">
                        Welcome, {displayName}
                    </h1>

                    <p className="mt-3 max-w-xl text-sm
                                  leading-relaxed text-brand-50">
                        Monitor hospital operations and
                        access your authorized workstations
                        from one central dashboard.
                    </p>

                    <div className="mt-5 flex items-center
                                    gap-2 text-sm
                                    text-brand-100">
                        <CalendarDays
                            size={18}
                            aria-hidden="true"
                        />

                        <span>{today}</span>
                    </div>
                </div>

                <div className="hidden shrink-0 rounded-3xl
                                bg-white/10 p-6 md:block">
                    <Activity
                        size={72}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                </div>

            </div>
        </section>
    );
}
