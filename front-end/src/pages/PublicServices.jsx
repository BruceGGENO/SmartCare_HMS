import PublicAppointmentBooking from './PublicAppointmentBooking';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';

const base = '/public-services';
const cls = 'w-full rounded-xl border border-slate-200 p-3';

function ExistingPublicServices({ mode = 'doctors', embedded = false }) {
    const { user, login } = useAuth();
    const navigate = useNavigate();
    const isPatient = Boolean(
        user?.permissions?.includes('portal.appointments.read')
    );

    const requiresAuth = ['book', 'visit'].includes(mode);

    const requiresPatient = mode === 'book';
    const [doctors, D] = useState([]);
    const [error, E] = useState('');
    const [result, R] = useState('');
    const [busy, B] = useState(false);
    const [existing, X] = useState(false);
    const [selected, S] = useState('');
    const [action, A] = useState('doctors');

    useEffect(() => {
        if (['doctors', 'book'].includes(mode)) {
            api
                .get(base + '/doctors')
                .then((r) => D(r.data))
                .catch(() => E('Doctor directory unavailable.'));
        }
    }, [mode]);

    const submit = async (e) => {
        e.preventDefault();
        if (busy) return;

        B(true);
        E('');
        R('');

        const f = Object.fromEntries(new FormData(e.currentTarget));

        try {
            let path = mode;
            let body = f;

            if (mode === 'register') {
                if (f.password !== f.confirm) throw Error('Passwords do not match.');
                delete body.confirm;
                if (existing) {
                    delete body.fullName;
                    delete body.phone;
                    delete body.birth;
                    delete body.sex;
                } else {
                    delete body.activationCode;
                }
            }

            if (mode === 'book' || mode === 'visit') {
                body.at = f.date + 'T' + f.time + ':00+02:00';
                delete body.date;
                delete body.time;
            }

            if (mode === 'manage') {
                path = f.action + '/' + encodeURIComponent(f.id);
                body = {};
                if (f.action === 'doctors') {
                    path = 'doctors';
                    body = {
                        userId: f.id,
                        specialty: f.specialty,
                        startHour: Number(f.startHour),
                        endHour: Number(f.endHour),
                    };
                }
            }

            const r = await api.post(base + '/' + path, body);
            if (mode === 'register') {
                const authResult = await login(
                    f.userName,
                    f.password
                );

                if (authResult.success) {
                    navigate('/portal', { replace: true });
                    return;
                }

                R(r.data.mrn || 'Registration successful');

                E(
                    'Your account was created successfully. ' +
                    'Please sign in to access your patient portal.'
                );

                return;
            }
            R(
                r.data.code ||
                r.data.pass ||
                r.data.mrn ||
                (r.data.accepted === false
                    ? 'Pass rejected'
                    : r.data.accepted
                        ? 'Pass accepted'
                        : 'Saved')
            );
        } catch (err) {
            E(err.response?.data?.message || err.message || 'Request failed');
        } finally {
            B(false);
        }
    };

    const field = (name, label, type = 'text', extra = {}) => (
        <label className="block text-sm font-semibold">
            {label}
            <input className={cls} name={name} type={type} required {...extra} />
        </label>
    );

    const doctor = doctors.find((d) => d.userId === selected);

    return (
        <div className={embedded ? 'space-y-4' : 'max-w-3xl mx-auto p-6 space-y-4'}>
            {!embedded && (
                <Link to="/" className="text-brand-600">
                    ← Hospital website
                </Link>
            )}

            <h2 className="text-2xl font-bold">
                {
                    {
                        doctors: 'Our Clinical Specialists',
                        book: 'Book an Appointment',
                        register: 'Create Patient Account',
                        visit: 'Book a Patient Visit',
                        manage: 'Doctor and Public Services Management',
                    }[mode]
                }
            </h2>

            {error && (
                <p role="alert" className="bg-rose-50 text-rose-700 p-3 rounded-xl">
                    {error}
                </p>
            )}

            {result && (
                <div className="bg-emerald-50 p-4 rounded-xl break-all" role="status">
                    {mode === 'register' ? 'Account created. MRN: ' : 'Result: '}
                    {result}
                    {mode === 'register' && (
                        <Link className="block text-brand-600" to="/login">
                            Sign in
                        </Link>
                    )}
                </div>
            )}

            {mode === 'doctors' ? (
                <>
                    {doctors.length === 0 && !error && <p>No published doctors yet.</p>}
                    {doctors.map((d) => (
                        <div key={d.userId} className="border rounded-xl p-4">
                            <strong>{d.name}</strong>
                            <p>
                                {d.specialty} · {d.department}
                            </p>
                            <p>
                                Consultation hours: {d.startHour}:00–{d.endHour}:00 (Kigali)
                            </p>
                            <Link to="/public-booking" className="text-brand-600">
                                Book visit
                            </Link>
                        </div>
                    ))}
                </>
            ) : requiresAuth && (!user || (requiresPatient && !isPatient)) ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-4">

                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-100">
                        <svg
                            className="h-8 w-8 text-brand-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 15v2m-6 4h12a2 2 0 002-2v-7a2 2 0 00-2-2H6a2 2 0 00-2 2v7a2 2 0 002 2zm2-11V7a4 4 0 118 0v3"
                            />
                        </svg>
                    </div>

                    <h3 className="text-xl font-bold text-slate-800">
                        {requiresPatient ? 'Patient Account Required' : 'Account Required'}
                    </h3>

                    <p className="text-sm text-slate-600">
                        {user
                            ? 'Please sign in using an authorized account to access this service.'
                            : 'Please sign in or create an account to continue using this service.'}
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3">

                        <Link
                            to="/login"
                            className="flex-1 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl px-5 py-3 text-center"
                        >
                            Sign In
                        </Link>

                        <Link
                            to="/register"
                            className="flex-1 border border-brand-600 text-brand-600 hover:bg-brand-50 font-semibold rounded-xl px-5 py-3 text-center"
                        >
                            Create an Account
                        </Link>

                    </div>

                    <p className="text-xs text-slate-500">
                        Your personal information is kept secure and confidential.
                    </p>

                </div>
            ) : (
                <form onSubmit={submit} className="space-y-4">
                    {mode === 'register' && (
                        <>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={existing}
                                    onChange={(e) => X(e.target.checked)}
                                />{' '}
                                I already have a hospital record
                            </label>
                            {existing ? (
                                field('activationCode', 'Hospital-issued activation code')
                            ) : (
                                <>
                                    {field('fullName', 'Full name')}
                                    {field('phone', 'Phone number', 'tel', {
                                        pattern: '(?:\\+250|0)7[0-9]{8}',
                                    })}
                                    {field('birth', 'Date of birth', 'date')}
                                    <label>
                                        Sex
                                        <select name="sex" className={cls}>
                                            <option>Male</option>
                                            <option>Female</option>
                                            <option>Other</option>
                                        </select>
                                    </label>
                                </>
                            )}
                            {field('userName', 'Username', 'text', { minLength: 3, maxLength: 100 })}
                            {field('password', 'Password', 'password', {
                                minLength: 12,
                                maxLength: 128,
                            })}
                            {field('confirm', 'Confirm password', 'password')}
                        </>
                    )}

                    {mode === 'book' && (
                        <>
                            <label>
                                Doctor
                                <select
                                    name="doctorId"
                                    required
                                    className={cls}
                                    value={selected}
                                    onChange={(e) => S(e.target.value)}
                                >
                                    <option value="">Select doctor</option>
                                    {doctors.map((d) => (
                                        <option key={d.userId} value={d.userId}>
                                            {d.name} — {d.department}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            {field('date', 'Consultation date (Kigali)', 'date', {
                                min: new Date().toISOString().slice(0, 10),
                            })}
                            <label>
                                Preferred time
                                <select name="time" required className={cls}>
                                    {doctor &&
                                        Array.from(
                                            { length: (doctor.endHour - doctor.startHour) * 2 },
                                            (_, i) =>
                                                `${String(
                                                    doctor.startHour + Math.floor(i / 2)
                                                ).padStart(2, '0')}:${i % 2 ? '30' : '00'}`
                                        ).map((t) => <option key={t}>{t}</option>)}
                                </select>
                            </label>
                            <p className="text-sm text-slate-500">
                                Availability is confirmed when you submit.
                            </p>
                        </>
                    )}

                    {mode === 'visit' && (
                        <>
                            {field('code', 'Hospital-issued family visit code')}
                            {field('visitorName', 'Visitor full name')}
                            {field('date', 'Visit date (Kigali)', 'date')}
                            <label>
                                Visiting session
                                <select className={cls} name="time">
                                    <option value="12:00">12:00–14:00</option>
                                    <option value="17:00">17:00–19:00</option>
                                </select>
                            </label>
                        </>
                    )}

                    {mode === 'manage' && (
                        <>
                            <label>
                                Operation
                                <select
                                    className={cls}
                                    name="action"
                                    value={action}
                                    onChange={(e) => A(e.target.value)}
                                >
                                    <option value="doctors">Publish doctor profile</option>
                                    <option value="activation">Issue patient activation code</option>
                                    <option value="visit-code">Issue family visit code</option>
                                    <option value="verify-pass">Validate and consume visitor pass</option>
                                </select>
                            </label>
                            {field(
                                'id',
                                action === 'doctors'
                                    ? 'Linked doctor user GUID'
                                    : action === 'activation'
                                        ? 'Patient ID'
                                        : action === 'visit-code'
                                            ? 'Admission ID'
                                            : 'Visitor pass GUID'
                            )}
                            {action === 'doctors' && (
                                <>
                                    {field('specialty', 'Specialty')}
                                    {field('startHour', 'Daily start hour', 'number', {
                                        min: 0,
                                        max: 23,
                                    })}
                                    {field('endHour', 'Daily end hour', 'number', { min: 1, max: 24 })}
                                </>
                            )}
                            <p className="text-sm">
                                Issue codes only after in-person identity or visit authorization checks.
                                Share privately.
                            </p>
                        </>
                    )}

                    <button
                        disabled={busy}
                        className="bg-brand-600 text-white rounded-xl px-5 py-3 font-bold disabled:opacity-50"
                    >
                        {busy ? 'Submitting…' : 'Submit'}
                    </button>
                </form>
            )}
        </div>
    );
}

export default function PublicServices(props) {
  return props?.mode === 'book' ? <PublicAppointmentBooking embedded={props.embedded} /> : <ExistingPublicServices {...props} />;
}
