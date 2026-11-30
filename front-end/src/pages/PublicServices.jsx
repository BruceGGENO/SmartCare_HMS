import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';

const base = '/public-services';
const cls = 'w-full rounded-xl border border-slate-200 p-3';

function apiError(err, fallback = 'Request failed') {
  const data = err.response?.data;
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof data?.title === 'string' && data.title.trim()) return data.title;
  if (data?.errors && typeof data.errors === 'object') {
    const first = Object.values(data.errors).flat().find(Boolean);
    if (first) return String(first);
  }
  if (err.message === 'Network Error') return 'Cannot reach the API. Is the backend running?';
  return err.message || fallback;
}

export default function PublicServices({ mode = 'doctors', embedded = false }) {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState(false);
  const [selected, setSelected] = useState('');
  const [action, setAction] = useState('doctors');

  useEffect(() => {
    if (!['doctors', 'book'].includes(mode)) return;
    api
      .get(`${base}/doctors`)
      .then((r) => {
        setDoctors(Array.isArray(r.data) ? r.data : []);
        setError('');
      })
      .catch((err) => setError(apiError(err, 'Doctor directory unavailable.')));
  }, [mode]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setResult('');
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      let path = mode;
      let body = { ...f };

      if (mode === 'register') {
        if (f.password !== f.confirm) throw new Error('Passwords do not match.');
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

      if (mode === 'visit') {
        const code = String(f.code || '').trim();
        if (code.length !== 48) {
          throw new Error(
            'Use the full 48-character hospital-issued visit code (from Staff → Doctor & Public Services → Issue family visit code). Random text will not work.'
          );
        }
        body.code = code;
        body.at = `${f.date}T${f.time}:00+02:00`;
        delete body.date;
        delete body.time;
      }

      if (mode === 'book') {
        body.at = `${f.date}T${f.time}:00+02:00`;
        delete body.date;
        delete body.time;
      }

      if (mode === 'manage') {
        path = `${f.action}/${encodeURIComponent(f.id)}`;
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

      const r = await api.post(`${base}/${path}`, body);
      if (mode === 'register') {
        setResult(r.data?.mrn || 'Registration successful');
        try {
          const authResult = await login(f.userName, f.password);
          if (authResult?.success) {
            navigate('/portal', { replace: true });
            return;
          }
        } catch {
          // Registration succeeded; manual sign-in remains available.
        }
        setError('Your account was created successfully. Please sign in to access your patient portal.');
        return;
      }
      setResult(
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
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (name, label, type = 'text', extra = {}) => (
    <label className="block text-sm font-semibold">
      {label}
      <input className={cls} name={name} type={type} required {...extra} />
    </label>
  );

  const doctor = doctors.find((d) => d.userId === selected);
  const titles = {
    doctors: 'Our Clinical Specialists',
    book: 'Book an Appointment',
    register: 'Create Patient Account',
    visit: 'Book a Patient Visit',
    manage: 'Doctor and Public Services Management',
  };

  return (
    <div className={embedded ? 'space-y-4' : 'max-w-3xl mx-auto p-6 space-y-4'}>
      {!embedded && (
        <Link to="/" className="text-brand-600">
          ← Hospital website
        </Link>
      )}
      <h2 className="text-2xl font-bold">{titles[mode]}</h2>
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
      ) : mode === 'book' && !user ? (
        <p>
          Sign in with your patient account to book.{' '}
          <Link className="text-brand-600" to="/login">
            Sign in
          </Link>{' '}
          or{' '}
          <Link className="text-brand-600" to="/register">
            create an account
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={existing}
                  onChange={(e) => setExisting(e.target.checked)}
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
              {field('password', 'Password', 'password', { minLength: 12, maxLength: 128 })}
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
                  onChange={(e) => setSelected(e.target.value)}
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
                    Array.from({ length: (doctor.endHour - doctor.startHour) * 2 }, (_, i) => {
                      const t = `${String(doctor.startHour + Math.floor(i / 2)).padStart(2, '0')}:${
                        i % 2 ? '30' : '00'
                      }`;
                      return (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      );
                    })}
                </select>
              </label>
              <p className="text-sm text-slate-500">Availability is confirmed when you submit.</p>
            </>
          )}

          {mode === 'visit' && (
            <>
              <p className="text-sm text-slate-600 rounded-xl bg-slate-50 p-3">
                Family visit codes are issued by staff after a patient is admitted. Path: Staff Login
                → <strong>Doctor &amp; Public Services</strong> → Issue family visit code (Admission
                ID). Paste the full 48-character code below. Sessions: 12:00–14:00 or 17:00–19:00
                (Kigali).
              </p>
              {field('code', 'Hospital-issued family visit code', 'text', {
                minLength: 48,
                maxLength: 48,
                pattern: '[A-Fa-f0-9]{48}',
                title: 'Exactly 48 hexadecimal characters from staff',
              })}
              {field('visitorName', 'Visitor full name')}
              {field('date', 'Visit date (Kigali)', 'date', {
                min: new Date().toISOString().slice(0, 10),
              })}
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
                  onChange={(e) => setAction(e.target.value)}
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
                  {field('startHour', 'Daily start hour', 'number', { min: 0, max: 23 })}
                  {field('endHour', 'Daily end hour', 'number', { min: 1, max: 24 })}
                </>
              )}
              <p className="text-sm">
                Demo doctor accounts (when seeded): <code>doctor</code>, <code>doctor.cardio</code>,{' '}
                <code>doctor.pedia</code>. To publish another: Admin → Users (copy Doctor user GUID)
                → Publish doctor profile here. Permissions: staff.update / patients.register /
                beds.assign.
              </p>
            </>
          )}

          <button
            disabled={busy || (mode === 'register' && Boolean(result))}
            className="bg-brand-600 text-white rounded-xl px-5 py-3 font-bold disabled:opacity-50"
          >
            {busy ? 'Submitting…' : 'Submit'}
          </button>
        </form>
      )}
    </div>
  );
}
