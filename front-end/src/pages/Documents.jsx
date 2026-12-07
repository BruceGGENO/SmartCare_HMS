import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  RefreshCw,
  Download,
  Printer,
  Search,
  Users,
  CalendarCheck,
  FlaskConical,
  Pill,
  BedDouble,
} from 'lucide-react';
import api from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import { formatDateTime } from '../utils/formatters';
import { getApiErrorMessage } from '../utils/apiError';

const ACTION_LABELS = {
  'Auth.Login': 'User Sign-In',
  'Auth.MfaChallenge': 'Authenticator Challenge',
  'Auth.MfaVerify': 'Authenticator Verified',
  'Patient.Register': 'Patient Registered',
  'Patient.AddAllergy': 'Allergy Recorded',
  'Patient.AddDiagnosis': 'Diagnosis Recorded',
  'Appointment.Book': 'Appointment Booked',
  'Appointment.Reschedule': 'Appointment Rescheduled',
  'Appointment.Cancel': 'Appointment Cancelled',
  'Appointment.CheckIn': 'Patient Checked In (Phone)',
  'Waiting.Enter': 'Entered Waiting Queue',
  'Waiting.Call': 'Patient Called for Consultation',
  'Lab.Order': 'Lab Test Ordered',
  'Lab.Result': 'Lab Result Filed',
  'Pharmacy.Prescribe': 'Prescription Created',
  'Pharmacy.Dispense': 'Medication Dispensed',
  'Beds.Admit': 'Patient Admitted to Bed',
  'Beds.Transfer': 'Patient Bed Transferred',
  'Beds.Free': 'Bed Freed',
  'Discharge.Initiate': 'Discharge Initiated',
  'Discharge.CompleteStep': 'Discharge Step Completed',
  'Discharge.Complete': 'Discharge Completed',
  'Admin.CreateUser': 'User Account Created',
  'Revenue.PurchasePackage': 'Package Purchased',
  'Revenue.ConsumeSession': 'Package Session Consumed',
};

function formatAction(action) {
  return ACTION_LABELS[action] || action;
}

export default function Documents() {
  const [report, setReport] = useState(null);
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/documents/report', {
        params: {
          scope,
          q: query.trim() || undefined,
        },
        skipCache: forceRefresh,
      });
      setReport(res.data);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Unable to load activity report.'));
    } finally {
      setLoading(false);
    }
  }, [scope, query]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportCsv = () => {
    const rows = report?.activities || [];
    const header = 'Time,Staff,Action,EntityType,EntityId,Outcome';
    const lines = rows.map((r) =>
      [
        r.occurredAtUtc,
        `"${String(r.actorName || '').replace(/"/g, '""')}"`,
        `"${formatAction(r.action)}"`,
        r.entityType,
        r.entityId || '',
        r.outcome,
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartcare-activity-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const s = report?.summary || {};
  const activities = report?.activities || [];

  const cards = [
    {
      label: 'Patients Registered',
      value: s.totalPatients ?? 0,
      sub: 'Total patient records',
      icon: Users,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Consultations Completed',
      value: s.appointmentsCompleted ?? 0,
      sub: `${s.appointmentsWaiting ?? 0} waiting · ${s.appointmentsCalled ?? 0} in consultation · ${s.appointmentsBooked ?? 0} booked`,
      icon: CalendarCheck,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Lab Orders',
      value: s.labOrdersCompleted ?? 0,
      sub: `${s.labOrdersPending ?? 0} pending results`,
      icon: FlaskConical,
      tone: 'bg-purple-50 text-purple-600',
    },
    {
      label: 'Prescriptions Dispensed',
      value: s.prescriptionsDispensed ?? 0,
      sub: `${s.prescriptionsActive ?? 0} awaiting dispensing`,
      icon: Pill,
      tone: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Discharges Completed',
      value: s.dischargesCompleted ?? 0,
      sub: `${s.admissionsActive ?? 0} currently admitted`,
      icon: BedDouble,
      tone: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity & Work Report"
        description="Summary of clinical, laboratory, pharmacy, and operational work completed"
        icon={FileText}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              onClick={() => loadReport(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!activities.length}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition"
            >
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </button>
          </div>
        }
      />

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Hospital Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{c.label}</span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${c.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">{c.value}</p>
              <p className="text-xs text-slate-500">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Activity Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {report?.scope === 'all' ? 'All Hospital Activity Log' : 'My Completed Activity Log'}
            </h2>
            <p className="text-xs text-slate-500">
              Showing up to 100 most recent recorded actions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {report?.isAdmin && (
              <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    scope === 'all' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All Hospital
                </button>
                <button
                  type="button"
                  onClick={() => setScope('mine')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    scope === 'mine' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  My Actions
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadReport(true);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter actions..."
                  className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </form>
          </div>
        </div>

        {loading && !report ? (
          <p className="py-8 text-sm text-slate-500">Loading activity report...</p>
        ) : activities.length === 0 ? (
          <p className="py-8 text-sm text-slate-500">No recorded actions match your current filter.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Action Done</th>
                  <th className="px-4 py-3 hidden md:table-cell">Record</th>
                  <th className="px-4 py-3">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((a) => (
                  <tr key={a.auditLogId} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(a.occurredAtUtc)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{a.actorName}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{formatAction(a.action)}</td>
                    <td className="px-4 py-3 hidden md:table-cell text-xs text-slate-600">
                      {a.entityType}{a.entityId ? ` #${a.entityId}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.outcome.startsWith('Failure') ? 'Cancelled' : 'Completed'} label={a.outcome} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
