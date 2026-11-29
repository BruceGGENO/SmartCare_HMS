import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';
import { Calendar, User, Clock, CheckCircle, XCircle, Plus } from 'lucide-react';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import StatusBadge from '../components/ui/StatusBadge';

import { useToast } from '../contexts/ToastProvider';
import { getApiErrorMessage } from '../utils/apiError';
import { formatDateTime } from '../utils/formatters';

export default function Appointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [form, setForm] = useState({
    patientId: '',
    doctorUserId: '',
    department: 'General Outpatient',
    scheduledAtUtc: ''
  });
  const [message, setMessage] = useState('');
  const { hasPermission } = useAuth();

  const [appointmentToCancel, setAppointmentToCancel] =
    useState(null);

  const [cancelReason, setCancelReason] = useState('');

  const [cancelling, setCancelling] = useState(false);

  const [cancelError, setCancelError] = useState('');

  const [loadError, setLoadError] = useState('');

  const toast = useToast();

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/appointments');
      setAppointments(res.data || []);

      if (hasPermission('appointments.patients.read')) {
        const pRes = await api.get('/appointments/patients');
        setPatients(pRes.data || []);
      }
      if (hasPermission('appointments.doctors.read')) {
        const dRes = await api.get('/appointments/doctors');
        setDoctors(dRes.data || []);
        if (dRes.data && dRes.data.length > 0) {
          setForm(f => ({ ...f, doctorUserId: dRes.data[0].userId }));
        }
      }
    } catch (err) {
      setLoadError(
        getApiErrorMessage(
          err,
          'Unable to retrieve appointments.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleBook = async (e) => {
    e.preventDefault();
    try {
      if (!form.patientId || !form.doctorUserId || !form.scheduledAtUtc) throw new Error('Select patient, doctor and time');
      await api.post('/appointments', {...form,patientId:Number(form.patientId),scheduledAtUtc:new Date(form.scheduledAtUtc).toISOString()});
      setMessage('Appointment booked successfully!');
      setShowModal(false);
      loadData();
    } catch (err) {
      alert(getApiErrorMessage(err, 'Booking failed'));
    }
  };

  const handleCancel = (appointment) => {
    setAppointmentToCancel(appointment);
    setCancelReason('');
    setCancelError('');
  };

  const closeCancelDialog = () => {
    if (cancelling) return;

    setAppointmentToCancel(null);
    setCancelReason('');
    setCancelError('');
  };

  const confirmCancellation = async () => {
    if (
      cancelling ||
      !appointmentToCancel ||
      !cancelReason.trim() ||
      !hasPermission('appointments.cancel')
    ) {
      return;
    }

    const id = appointmentToCancel.id;

    if (!Number.isInteger(id) || id <= 0) {
      setCancelError('Invalid appointment identifier.');
      return;
    }

    setCancelling(true);
    setCancelError('');

    try {
      await api.post(
        `/appointments/${id}/cancel`,
        {
          reason: cancelReason.trim(),
        }
      );

      setAppointmentToCancel(null);
      setCancelReason('');

      toast.success(
        'Appointment cancelled successfully.'
      );

      await loadData();

    } catch (err) {
      setCancelError(
        getApiErrorMessage(
          err,
          'Unable to cancel the appointment.'
        )
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleCheckIn = async (code) => {
    try {
      await api.post('/appointments/check-in', { code });
      alert('Checked in successfully!');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Check-in failed');
    }
  };

  const bookedCount = appointments.filter(a => a.status === 'Booked').length;
  const checkedInCount = appointments.filter(a => a.status === 'CheckedIn').length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Appointments Management</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">Scheduled clinical consultations, check-in codes & triage flow</p>
          </div>
        </div>
        {hasPermission('appointments.book') && (
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-5 py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-brand-600/25 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Book Appointment</span>
          </button>
        )}
      </div>

      {/* Quick Pastel KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-soft flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Consultations</p>
            <p className="text-2xl font-extrabold text-slate-900">{appointments.length}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-soft flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Awaiting Check-In</p>
            <p className="text-2xl font-extrabold text-slate-900">{bookedCount}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-soft flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Checked In Today</p>
            <p className="text-2xl font-extrabold text-slate-900">{checkedInCount}</p>
          </div>
        </div>
      </div>

      {message && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-sm flex items-center justify-between font-medium">
          <span>{message}</span>
          <button onClick={() => setMessage('')} className="font-bold">×</button>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-soft">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <span className="font-bold text-sm text-slate-800">Consultation Schedule ({appointments.length})</span>
          <button onClick={loadData} className="text-xs bg-brand-50 text-brand-700 hover:bg-brand-100 px-3 py-1.5 rounded-xl font-bold transition">Refresh List</button>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <LoadingSpinner
              size="lg"
              label="Loading appointments..."
              showLabel
              className="text-brand-600"
            />
          </div>
        ) : loadError ? (
          <ErrorState
            title="Unable to load appointments"
            message={loadError}
            onRetry={loadData}
          />
        ) : appointments.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No scheduled appointments found"
            description="New consultations will appear here once they have been successfully booked."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Scheduled At</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Check-In Code</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/50 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{a.patientName}</p>
                      <p className="text-xs text-slate-400">{a.patientMrn}</p>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">{a.doctorName}</td>
                    <td className="py-3.5 px-4 text-slate-600">{a.department}</td>
                    <td className="py-3.5 px-4 text-slate-600 font-mono text-xs">
                      {formatDateTime(a.scheduledAtUtc)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        status={a.status}
                        variant={
                          a.status === 'CheckedIn'
                            ? 'success'
                            : a.status === 'Booked'
                              ? 'info'
                              : a.status === 'Cancelled'
                                ? 'danger'
                                : 'neutral'
                        }
                      />
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-brand-600">{a.status === 'Booked' ? a.checkInCode : '—'}</td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      {a.status === 'Booked' && hasPermission('appointments.checkin') && (
                        <button
                          onClick={() => handleCheckIn(a.checkInCode)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-medium"
                        >
                          Check In
                        </button>
                      )}
                      {a.status === 'Booked' && hasPermission('appointments.cancel') && (
                        <button
                          onClick={() => handleCancel(a)}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>


      <ConfirmDialog
        open={Boolean(appointmentToCancel)}
        title="Cancel Appointment?"
        message="Please confirm that you want to cancel this scheduled consultation."
        confirmLabel="Confirm Cancellation"
        cancelLabel="Keep Appointment"
        variant="danger"
        loading={cancelling}
        confirmDisabled={!cancelReason.trim()}
        onConfirm={confirmCancellation}
        onCancel={closeCancelDialog}
      >
        {appointmentToCancel && (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">
                Appointment Details
              </p>

              <p className="mt-2 text-sm font-bold text-slate-900">
                {appointmentToCancel.patientName}
              </p>

              <p className="text-xs text-slate-600 mt-1">
                {appointmentToCancel.department}
              </p>

              <p className="text-xs text-slate-500 mt-1">
                {formatDateTime(
                  appointmentToCancel.scheduledAtUtc
                )}
              </p>
            </div>

            <div>
              <label
                htmlFor="cancellation-reason"
                className="block text-xs font-bold text-slate-700 mb-2"
              >
                Cancellation Reason
                <span className="text-rose-600"> *</span>
              </label>

              <textarea
                id="cancellation-reason"
                value={cancelReason}
                onChange={event =>
                  setCancelReason(event.target.value)
                }
                disabled={cancelling}
                required
                rows={4}
                placeholder="Enter the reason for cancellation..."
                className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50"
              />

              <p className="mt-1 text-xs text-slate-400">
                A cancellation reason is required.
              </p>
            </div>

            {cancelError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                {cancelError}
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>

      {/* Booking Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-900 mb-4">Book Clinical Consultation</h3>
            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Select Patient</label>
                <select
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  value={form.patientId}
                  onChange={(e) => setForm({ ...form, patientId: parseInt(e.target.value) })}
                >
                  {patients.map(p => (
                    <option key={p.patientId} value={p.patientId}>{p.fullName} ({p.mrn})</option>
                  ))}
                  <option value="">Select patient</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Assigned Doctor</label>
                <select
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  value={form.doctorUserId}
                  onChange={(e) => setForm({ ...form, doctorUserId: e.target.value })}
                  required
                >
                  {doctors.map(d => (
                    <option key={d.userId} value={d.userId}>{d.displayName}</option>
                  ))}
                  {doctors.length === 0 && <option value="">No doctors available</option>}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Department</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Consultation Date & Time</label>
                <input
                  type="datetime-local"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  value={form.scheduledAtUtc}
                  onChange={(e) => setForm({ ...form, scheduledAtUtc: e.target.value })}
                  required
                />
              </div>

              <div className="flex gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
