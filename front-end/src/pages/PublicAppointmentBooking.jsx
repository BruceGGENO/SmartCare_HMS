import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';

const base = '/public-services';
const input = 'w-full rounded-xl border border-slate-200 p-3';
const primary = 'bg-brand-600 text-white rounded-xl px-5 py-3 font-semibold disabled:opacity-50';
const kigaliDate = (days = 0) => new Date(Date.now() + 7200000 + days * 86400000).toISOString().slice(0, 10);
const message = e => e.response?.data?.message || (e.response?.status === 403 ? 'Please sign in with an authorized patient account.' : e.response?.status === 429 || e.response?.status === 503 ? 'Too many requests. Wait a minute and refresh.' : 'Unable to complete the request. Please try again.');

export default function PublicAppointmentBooking({ embedded = false }) {
  const { user, initializing, logout } = useAuth();
  const allowed = user?.permissions?.includes('portal.appointments.read');
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(kigaliDate);
  const [slots, setSlots] = useState([]);
  const [time, setTime] = useState('');
  const [revision, setRevision] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [slotError, setSlotError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const lock = useRef(false);
  const key = `${doctorId}|${date}|${revision}`;
  const ready = Boolean(doctorId && date && loadedKey === key);
  const refresh = () => { setTime(''); setRevision(v => v + 1); };
  useEffect(() => {
    if (!allowed) return;
    const c = new AbortController();
    api.get(`${base}/doctors`, { signal: c.signal }).then(r => { if (!c.signal.aborted) setDoctors(Array.isArray(r.data) ? r.data : []); }).catch(e => { if (!c.signal.aborted) setError(message(e)); });
    return () => c.abort();
  }, [allowed, user]);
  useEffect(() => {
    if (!allowed || !doctorId || !date) return;
    const c = new AbortController();
    setSlotError('');
    api.get(`${base}/available-slots`, { params: { doctorId, date }, signal: c.signal }).then(r => {
      if (c.signal.aborted) return;
      setSlots(Array.isArray(r.data) ? r.data : []); setLoadedKey(key);
    }).catch(e => { if (!c.signal.aborted) { setSlots([]); setLoadedKey(key); setSlotError(message(e)); } });
    return () => c.abort();
  }, [allowed, user, doctorId, date, key]);
  const submit = async e => {
    e.preventDefault();
    if (lock.current || !allowed || !ready || !slots.some(s => s.time === time && s.available)) return;
    lock.current = true; setBusy(true); setError('');
    const doctor = doctors.find(d => d.userId === doctorId);
    const snapshot = { doctor: doctor?.name, department: doctor?.department, date, time };
    try {
      const r = await api.post(`${base}/book`, { doctorId, at: `${date}T${time}:00+02:00` });
      setConfirmation({ ...snapshot, code: r.data.code });
      refresh();
    } catch (e) {
      setError(e.response?.status === 409 ? 'Booking could not be confirmed. Availability has been refreshed; choose another slot or check your portal.' : message(e));
      refresh();
    } finally { lock.current = false; setBusy(false); }
  };
  return <div className={embedded ? 'space-y-4' : 'max-w-3xl mx-auto p-6 space-y-4'}>
    {!embedded && <><Link to="/" className="text-brand-600">&larr; Hospital website</Link><h2 className="text-2xl font-bold">Book an Appointment</h2></>}
    {initializing ? <p role="status">Checking your session...</p> : !allowed ? <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 space-y-4 text-center">
      <h3 className="text-xl font-bold">Patient Account Required</h3><p>Please sign in with a patient account or create one to book an appointment.</p>
      {user ? <button type="button" className={primary} onClick={logout}>Sign out to switch accounts</button> : <div className="flex flex-wrap justify-center gap-3"><Link className={primary} to="/login">Sign In</Link><Link className="border border-brand-600 text-brand-600 rounded-xl px-5 py-3" to="/register">Create an Account</Link></div>}
    </div> : confirmation ? <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-4">
      <h3 className="text-xl font-bold text-emerald-800">Appointment Confirmed!</h3><p>{confirmation.doctor} &mdash; {confirmation.department}</p><p>{confirmation.date} at {confirmation.time} (Kigali time)</p>
      <div className="bg-white rounded-xl p-4"><p className="text-sm">Check-in code</p><strong className="text-2xl tracking-wider">{confirmation.code}</strong></div>
      <p>Present this code at reception. Your appointment is available in your patient portal.</p><div className="flex flex-wrap gap-3"><Link className={primary} to="/portal">View My Appointments</Link><button type="button" className="text-brand-600 font-semibold" onClick={() => { setConfirmation(null); refresh(); }}>Book another appointment</button></div>
    </section> : <form onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl p-3">{error}</p>}
      <label className="block">Doctor<select className={input} required value={doctorId} disabled={busy} onChange={e => { setDoctorId(e.target.value); refresh(); setError(''); }}><option value="">Select doctor</option>{doctors.map(d => <option key={d.userId} value={d.userId}>{d.name} &mdash; {d.department}</option>)}</select></label>
      <label className="block">Consultation date (Kigali)<input className={input} type="date" required min={kigaliDate()} max={kigaliDate(60)} value={date} disabled={busy} onChange={e => { setDate(e.target.value); refresh(); setError(''); }} /></label>
      <div className="flex justify-between items-center"><h3 className="font-semibold">Appointment times</h3><button type="button" className="text-brand-600" disabled={busy || !doctorId || !date} onClick={refresh}>Refresh times</button></div>
      {!doctorId || !date ? <p>Select a doctor and date.</p> : !ready ? <p role="status">Checking availability...</p> : slotError ? <p role="alert" className="text-rose-700">{slotError}</p> : <><p className="text-sm text-slate-600">Green: available. Gray: unavailable. Blue: selected.</p><div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{slots.map(s => <button type="button" key={s.time} disabled={busy || !s.available} aria-pressed={time === s.time} className={`rounded-lg border p-3 font-semibold ${!s.available ? 'bg-slate-100 text-slate-500 line-through' : time === s.time ? 'bg-brand-600 text-white' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`} onClick={() => setTime(s.time)}>{s.time}</button>)}</div>{!slots.some(s => s.available) && <p>No available times. Select another date.</p>}</>}
      <p className="text-sm text-slate-500">Availability is checked again when you confirm.</p><button className={primary} disabled={busy || !ready || !time || !slots.some(s => s.time === time && s.available)}>{busy ? 'Booking...' : 'Confirm Appointment'}</button>
    </form>}
  </div>;
}
