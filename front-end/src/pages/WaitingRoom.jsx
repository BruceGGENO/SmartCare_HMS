import React, { useState } from 'react';
import Workspace from '../components/ContractWorkspace';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../contexts/ToastProvider';
import { getApiErrorMessage } from '../utils/apiError';

const a = (label, permission, path, fields = [], when, body, method) => ({
  label,
  permission,
  path,
  fields,
  when,
  body,
  method,
});

const sections = [
  {
    key: 'queue',
    title: 'Queue',
    permission: 'waiting.read',
    path: '/waiting/queue',
    query: 'station',
    queryLabel: 'Filter by station (e.g. Doctor)',
    id: 'appointmentId',
    columns: [
      'appointmentId',
      'patientName',
      'doctorName',
      'department',
      'status',
      'calledAtUtc',
    ],
    actions: [
      a(
        'Call patient',
        'waiting.manage',
        (r) => `/waiting/appointments/${r.appointmentId}/call`,
        [],
        (r) => ['CheckedIn', 'InQueue'].includes(r.status)
      ),
    ],
  },
];

export default function WaitingRoom() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handlePhoneCheckIn = async (e) => {
    e.preventDefault();
    const value = phone.trim();
    if (!value) return;
    setCheckingIn(true);
    try {
      const res = await api.post('/appointments/check-in', { code: value });
      toast.success(`${res.data?.patientName || 'Patient'} checked in and added to waiting room.`);
      setPhone('');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Check-in failed.'));
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div className="space-y-4">
      {hasPermission('appointments.checkin') && (
        <form
          onSubmit={handlePhoneCheckIn}
          className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-soft flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <div className="flex-1">
            <label htmlFor="waiting-phone-checkin" className="block text-xs font-bold text-slate-700 mb-1">
              Reception Check-In by Patient Phone Number
            </label>
            <input
              id="waiting-phone-checkin"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter patient phone number (e.g. 0790993171)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <button
            type="submit"
            disabled={checkingIn || !phone.trim()}
            className="sm:mt-5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition disabled:opacity-50 whitespace-nowrap"
          >
            {checkingIn ? 'Checking In…' : 'Check In by Phone'}
          </button>
        </form>
      )}

      <Workspace
        key={refreshKey}
        title="Waiting Room"
        description="Live checked-in patient queue — call patients by name"
        notice="Patients appear here after reception checks them in by phone number."
        sections={sections}
      />
    </div>
  );
}
