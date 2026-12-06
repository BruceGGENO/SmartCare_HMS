import React, { useEffect, useRef, useState } from 'react';
import {
  UserCheck,
  RefreshCw,
  Plus,
  Search,
  FlaskConical,
  Pill,
  FilePlus2,
  AlertTriangle,
  Eye,
  X,
  CheckCircle2,
  BedDouble,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../contexts/ToastProvider';
import { getApiErrorMessage } from '../utils/apiError';
import { formatDateTime } from '../utils/formatters';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500';
const subtleBtn =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-brand-50 hover:border-brand-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-brand-700 transition disabled:opacity-50 whitespace-nowrap';
const primaryBtn =
  'inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition disabled:opacity-50';

const SEVERITIES = ['Mild', 'Moderate', 'Severe', 'Life-threatening'];

export default function Patients() {
  const { hasPermission: can } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('queue'); // 'queue' | 'lab' | 'registry' | 'icd'
  const [patients, setPatients] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [registryPage, setRegistryPage] = useState(1);
  const [registryTotal, setRegistryTotal] = useState(0);
  const registrySize = 25;
  const [waitingQueue, setWaitingQueue] = useState([]);
  const [labOrders, setLabOrders] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [icdCodes, setIcdCodes] = useState([]);
  const [labTests, setLabTests] = useState([]);
  const [drugs, setDrugs] = useState([]);
  const [availableBeds, setAvailableBeds] = useState([]);
  const [completedIds, setCompletedIds] = useState(() => {
    try {
      return new Set(JSON.parse(sessionStorage.getItem('smartcare_completed_visits') || '[]'));
    } catch {
      return new Set();
    }
  });

  const [query, setQuery] = useState('');
  const [icdQuery, setIcdQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // History panel state
  const [historyPatientId, setHistoryPatientId] = useState(null);
  const [historyData, setHistoryData] = useState({ allergies: [], diagnoses: [] });
  const [historyLoading, setHistoryLoading] = useState(false);

  // Modal state
  const [modal, setModal] = useState(null); // { type: 'register'|'allergy'|'diagnosis'|'lab'|'pharmacy', patient }
  const [form, setForm] = useState({});
  const [modalError, setModalError] = useState('');

  const dialogRef = useRef(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  const canLabRead = can('lab.read');
  const canLabOrder = can('lab.order');
  const canPharmRead = can('pharmacy.read');
  const canPharmPrescribe = can('pharmacy.prescribe');
  const canClinicalRead = can('patients.clinical.read');
  const canClinicalWrite = can('patients.clinical.write');
  const canIcd = can('patients.icd.read');
  const canRegister = can('patients.register');
  const canBedsRead = can('beds.read');
  const canBedsAssign = can('beds.assign');
  const canWaitingRead = can('waiting.read');

  async function loadAll(forceRefresh = false) {
    setLoading(true);
    setError('');
    try {
      const [pRes, lRes, rxRes, icdRes, wRes] = await Promise.all([
        api.get('/patients', {
          params: { q: query.trim() || undefined, activeConsultation: true },
          skipCache: forceRefresh,
        }),
        canLabRead
          ? api.get('/lab/orders', { skipCache: forceRefresh }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        canPharmRead
          ? api.get('/pharmacy/prescriptions', { skipCache: forceRefresh }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        canIcd
          ? api
              .get('/patients/icd', { params: icdQuery.trim() ? { q: icdQuery.trim() } : undefined })
              .catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        canWaitingRead
          ? api.get('/waiting/queue', { skipCache: forceRefresh }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
      ]);

      setPatients(Array.isArray(pRes.data) ? pRes.data : []);
      setLabOrders(Array.isArray(lRes.data) ? lRes.data : []);
      setPrescriptions(Array.isArray(rxRes.data) ? rxRes.data : []);
      setIcdCodes(Array.isArray(icdRes.data) ? icdRes.data : []);
      setWaitingQueue(Array.isArray(wRes.data) ? wRes.data : []);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Unable to load patient records.'));
    } finally {
      setLoading(false);
    }
  }

  async function loadRegistry(page = 1) {
    setLoading(true); setError('');
    try {
      const result = await api.get('/patients', { params: { q: query.trim() || undefined, page, pageSize: registrySize } });
      setRegistry(result.data || []);
      setRegistryPage(page);
      setRegistryTotal(Number(result.headers['x-total-count'] ?? result.data?.length ?? 0));
    } catch (e) { setError(getApiErrorMessage(e, 'Unable to load patient registry.')); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (modal && !d.open) d.showModal();
    else if (!modal && d.open) d.close();
  }, [modal]);

  function markVisitCompleted(patientId) {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      next.add(patientId);
      try {
        sessionStorage.setItem('smartcare_completed_visits', JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }

  function reopenPatientInQueue(patientId) {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      next.delete(patientId);
      try {
        sessionStorage.setItem('smartcare_completed_visits', JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }

  async function openModal(type, patient = null) {
    setForm(
      type === 'register'
        ? { mrn: '', fullName: '', dateOfBirth: '', phone: '', sex: 'Male' }
        : type === 'allergy'
        ? { substance: '', reaction: '', severity: '' }
        : type === 'diagnosis'
        ? { icdCode: '', notes: '' }
        : type === 'lab'
        ? { labTestId: '' }
        : type === 'bed'
        ? { bedId: '' }
        : { drugId: '', dose: '', quantity: 1 }
    );
    setModalError('');
    setModal({ type, patient });

    if (type === 'lab' && labTests.length === 0 && canLabRead) {
      api.get('/lab/tests').then((r) => setLabTests(r.data || [])).catch(() => {});
    }
    if (type === 'pharmacy' && canPharmRead) {
      api.get('/pharmacy/drugs', { skipCache: true }).then((r) => setDrugs(r.data || [])).catch(() => {});
    }
    if (type === 'diagnosis' && icdCodes.length === 0 && canIcd) {
      api.get('/patients/icd').then((r) => setIcdCodes(r.data || [])).catch(() => {});
    }
    if (type === 'bed' && canBedsRead) {
      api
        .get('/beds', { skipCache: true })
        .then((r) => setAvailableBeds((r.data || []).filter((b) => b.status === 'Available')))
        .catch(() => {});
    }
  }

  function closeModal() {
    if (busy) return;
    setModal(null);
    setModalError('');
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modal || busy) return;
    setBusy(true);
    setModalError('');

    try {
      const { type, patient } = modal;
      if (type === 'register') {
        await api.post('/patients', {
          mrn: form.mrn.trim(),
          fullName: form.fullName.trim(),
          dateOfBirth: form.dateOfBirth || null,
          phone: form.phone?.trim() || null,
          sex: form.sex || null,
        });
        toast.success(`Patient ${form.fullName.trim()} registered successfully.`);
      } else if (type === 'allergy') {
        await api.post(`/patients/${patient.patientId}/allergies`, {
          substance: form.substance.trim(),
          reaction: form.reaction?.trim() || null,
          severity: form.severity || null,
        });
        toast.success(`Allergy recorded for ${patient.fullName}.`);
      } else if (type === 'diagnosis') {
        await api.post(`/patients/${patient.patientId}/diagnoses`, {
          icdCode: form.icdCode,
          notes: form.notes?.trim() || null,
        });
        toast.success(`Diagnosis recorded for ${patient.fullName}.`);
      } else if (type === 'lab') {
        await api.post('/lab/orders', {
          patientId: patient.patientId,
          labTestId: Number(form.labTestId),
        });
        reopenPatientInQueue(patient.patientId);
        toast.success(`${patient.fullName} sent to Lab.`);
      } else if (type === 'bed') {
        await api.post('/beds/admit', {
          patientId: patient.patientId,
          bedId: Number(form.bedId),
        });
        markVisitCompleted(patient.patientId);
        toast.success(`${patient.fullName} admitted to bed.`);
      } else if (type === 'pharmacy') {
        await api.post('/pharmacy/prescriptions', {
          patientId: patient.patientId,
          drugId: Number(form.drugId),
          dose: form.dose.trim(),
          quantity: Number(form.quantity),
        });
        markVisitCompleted(patient.patientId);
        toast.success(`Prescription sent to Pharmacy for ${patient.fullName}. Visit completed.`);
      }

      setModal(null);
      if (historyPatientId === patient?.patientId) {
        loadHistory(patient.patientId);
      }
      if (tab === 'registry') await loadRegistry(registryPage); else await loadAll();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Operation failed.');
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory(patientId) {
    if (historyPatientId === patientId) {
      setHistoryPatientId(null);
      return;
    }
    setHistoryPatientId(patientId);
    setHistoryLoading(true);
    try {
      const [aRes, dRes] = await Promise.all([
        canClinicalRead ? api.get(`/patients/${patientId}/allergies`) : Promise.resolve({ data: [] }),
        canClinicalRead ? api.get(`/patients/${patientId}/diagnoses`) : Promise.resolve({ data: [] }),
      ]);
      setHistoryData({ allergies: aRes.data || [], diagnoses: dRes.data || [] });
    } catch {
      toast.error('Unable to load clinical history.');
    } finally {
      setHistoryLoading(false);
    }
  }

  // Pipeline grouping:
  // 1) In Lab: active lab orders whose patient hasn't been prescribed/completed *after* the order
  const latestRxByPatient = new Map();
  for (const rx of prescriptions) {
    const prev = latestRxByPatient.get(rx.patientId);
    const rxTime = new Date(rx.prescribedAtUtc || 0).getTime();
    if (!prev || rxTime > prev) latestRxByPatient.set(rx.patientId, rxTime);
  }

  const inLabOrders = labOrders.filter((o) => {
    if (completedIds.has(o.patientId)) return false;
    const orderTime = new Date(o.orderedAtUtc || 0).getTime();
    const rxTime = latestRxByPatient.get(o.patientId);
    // If a prescription was issued after this lab order, they moved to Pharmacy
    if (rxTime && rxTime >= orderTime) return false;
    return true;
  });

  const inLabPatientIds = new Set(inLabOrders.map((o) => o.patientId));
  const calledPatientIds = new Set(
    waitingQueue.filter((w) => w.status === 'Called').map((w) => w.patientId)
  );

  // 2) Active Consultation Queue: only patients called from the Waiting Room, not currently in Lab and not marked completed/prescribed
  const activeQueue = patients.filter(
    (p) =>
      calledPatientIds.has(p.patientId) &&
      !inLabPatientIds.has(p.patientId) &&
      !completedIds.has(p.patientId)
  );

  const patientMap = new Map(patients.map((p) => [p.patientId, p]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patients & Clinical Pipeline"
        description="Consult patients, send to Lab, and prescribe to Pharmacy"
        icon={UserCheck}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => tab === 'registry' ? loadRegistry(registryPage) : loadAll(true)}
              disabled={loading || busy}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            {canRegister && (
              <button type="button" className={primaryBtn} onClick={() => openModal('register')}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Register Patient</span>
              </button>
            )}
          </div>
        }
      />

      {/* Pipeline Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'queue', label: `Active Consultation (${activeQueue.length})` },
          ...(canLabRead ? [{ id: 'lab', label: `In Lab / Results (${inLabOrders.length})` }] : []),
          { id: 'registry', label: 'All Patients' },
          ...(canIcd ? [{ id: 'icd', label: 'ICD-10 Lookup' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={loading || busy}
            onClick={() => { setTab(t.id); if (t.id === 'registry') loadRegistry(1); else if (tab === 'registry') loadAll(); }}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition border ${
              tab === t.id
                ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'registry' && <div className="flex items-center justify-between gap-3">
        <button disabled={loading || registryPage <= 1} onClick={() => loadRegistry(registryPage - 1)} className={subtleBtn}>Previous</button>
        <span>Page {registryPage} of {Math.max(1, Math.ceil(registryTotal / registrySize))} · {registryTotal} records</span>
        <button disabled={loading || registryPage * registrySize >= registryTotal} onClick={() => loadRegistry(registryPage + 1)} className={subtleBtn}>Next</button>
      </div>}
      {/* Main Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-soft space-y-4">
        {tab !== 'icd' && (
          <form
            className="flex flex-col sm:flex-row gap-2 sm:max-w-md"
            onSubmit={(e) => {
              e.preventDefault();
              if (tab === 'registry') loadRegistry(1); else loadAll();
            }}
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                className={inputClass + ' pl-10'}
                placeholder="Search by name, MRN, or phone…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              Search
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="py-8 text-sm text-slate-500">
            Loading clinical records…
          </p>
        ) : tab === 'lab' ? (
          /* TAB 2: IN LAB TABLE */
          inLabOrders.length === 0 ? (
            <p className="py-8 text-sm text-slate-500">No patients currently in the Lab.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Lab Test</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 hidden md:table-cell">Result</th>
                    <th className="px-4 py-3 hidden lg:table-cell">Ordered</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {inLabOrders.map((o) => {
                    const patientObj = patientMap.get(o.patientId) || {
                      patientId: o.patientId,
                      fullName: o.patientName,
                    };
                    const isReady = o.status === 'Completed';
                    return (
                      <tr key={o.labOrderId} className="border-t border-slate-100 hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-semibold text-slate-900">{o.patientName}</td>
                        <td className="px-4 py-3.5 text-slate-700">{o.testName}</td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            status={isReady ? 'Result Ready' : 'In Lab'}
                            variant={isReady ? 'success' : 'warning'}
                          />
                        </td>
                        <td className="px-4 py-3.5 hidden md:table-cell text-slate-700">
                          {o.resultValue ? `${o.resultValue}${o.resultNotes ? ` (${o.resultNotes})` : ''}` : 'Awaiting lab…'}
                        </td>
                        <td className="px-4 py-3.5 hidden lg:table-cell text-slate-500">
                          {formatDateTime(o.orderedAtUtc)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {canPharmPrescribe && (
                              <button
                                type="button"
                                className={subtleBtn}
                                onClick={() => openModal('pharmacy', patientObj)}
                              >
                                <Pill className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                <span>Send to Pharmacy</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className={subtleBtn}
                              onClick={() => {
                                markVisitCompleted(o.patientId);
                                toast.success(`${o.patientName} marked as completed.`);
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                              <span>Done</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'icd' ? (
          /* TAB 4: ICD-10 LOOKUP */
          <div className="space-y-4">
            <form
              className="flex flex-col sm:flex-row gap-2 sm:max-w-md"
              onSubmit={(e) => {
                e.preventDefault();
                loadAll();
              }}
            >
              <input
                className={inputClass}
                placeholder="Search ICD-10 code or description…"
                value={icdQuery}
                onChange={(e) => setIcdQuery(e.target.value)}
              />
              <button
                type="submit"
                className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Search
              </button>
            </form>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">ICD-10 Code</th>
                    <th className="px-4 py-3">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {icdCodes.map((c) => (
                    <tr key={c.code} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700">{c.code}</td>
                      <td className="px-4 py-3 text-slate-700">{c.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* TAB 1 (ACTIVE QUEUE) & TAB 3 (ALL PATIENTS REGISTRY) */
          (() => {
            const list = tab === 'queue' ? activeQueue : registry;
            if (!list.length) {
              return (
                <p className="py-8 text-sm text-slate-500">
                  {tab === 'queue'
                    ? 'No patients in active consultation. Reception must check in the patient by phone number, then a Doctor or Nurse must call them from the Waiting Room.'
                    : 'No patient records found.'}
                </p>
              );
            }
            return (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-4 py-3">MRN</th>
                      <th className="px-4 py-3">Full Name</th>
                      <th className="px-4 py-3 hidden md:table-cell">DOB</th>
                      <th className="px-4 py-3 hidden md:table-cell">Phone</th>
                      <th className="px-4 py-3 hidden lg:table-cell">Sex</th>
                      <th className="px-4 py-3">Clinical Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((p) => {
                      const isExpanded = historyPatientId === p.patientId;
                      const canAct = tab === 'queue' || calledPatientIds.has(p.patientId);
                      return (
                        <React.Fragment key={p.patientId}>
                          <tr className="border-t border-slate-100 hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-600">{p.mrn}</td>
                            <td className="px-4 py-3.5 font-semibold text-slate-900">{p.fullName}</td>
                            <td className="px-4 py-3.5 hidden md:table-cell text-slate-600">
                              {p.dateOfBirth || '—'}
                            </td>
                            <td className="px-4 py-3.5 hidden md:table-cell text-slate-600">
                              {p.phone || '—'}
                            </td>
                            <td className="px-4 py-3.5 hidden lg:table-cell text-slate-600">
                              {p.sex || '—'}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canAct && canClinicalWrite && (
                                  <>
                                    <button
                                      type="button"
                                      className={subtleBtn}
                                      onClick={() => openModal('allergy', p)}
                                    >
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                                      <span>Allergy</span>
                                    </button>
                                    <button
                                      type="button"
                                      className={subtleBtn}
                                      onClick={() => openModal('diagnosis', p)}
                                    >
                                      <FilePlus2 className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                                      <span>Diagnosis</span>
                                    </button>
                                  </>
                                )}
                                {canAct && canLabOrder && (
                                  <button
                                    type="button"
                                    className={subtleBtn}
                                    onClick={() => openModal('lab', p)}
                                  >
                                    <FlaskConical className="w-3.5 h-3.5 text-purple-600" aria-hidden="true" />
                                    <span>Send to Lab</span>
                                  </button>
                                )}
                                {canAct && canPharmPrescribe && (
                                  <button
                                    type="button"
                                    className={subtleBtn}
                                    onClick={() => openModal('pharmacy', p)}
                                  >
                                    <Pill className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                    <span>Send to Pharmacy</span>
                                  </button>
                                )}
                                {canAct && canBedsAssign && (
                                  <button
                                    type="button"
                                    className={subtleBtn}
                                    onClick={() => openModal('bed', p)}
                                  >
                                    <BedDouble className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                                    <span>Admit to Bed</span>
                                  </button>
                                )}
                                {canClinicalRead && (
                                  <button
                                    type="button"
                                    className={
                                      subtleBtn +
                                      (isExpanded ? ' bg-brand-50 border-brand-200 text-brand-700' : '')
                                    }
                                    onClick={() => loadHistory(p.patientId)}
                                  >
                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{isExpanded ? 'Hide History' : 'History'}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={6} className="p-4 bg-slate-50/80 border-t border-slate-200">
                                {historyLoading ? (
                                  <p className="text-xs text-slate-500">Loading history…</p>
                                ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                        Allergies
                                      </h3>
                                      {historyData.allergies.length === 0 ? (
                                        <p className="text-xs text-slate-500">No allergies recorded.</p>
                                      ) : (
                                        <ul className="space-y-1.5 text-xs text-slate-700">
                                          {historyData.allergies.map((a) => (
                                            <li key={a.allergyId} className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                                              <span>
                                                <strong>{a.substance}</strong>
                                                {a.reaction ? ` — ${a.reaction}` : ''}
                                              </span>
                                              <span className="text-slate-500">{a.severity || '—'}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                        Diagnoses
                                      </h3>
                                      {historyData.diagnoses.length === 0 ? (
                                        <p className="text-xs text-slate-500">No diagnoses recorded.</p>
                                      ) : (
                                        <ul className="space-y-1.5 text-xs text-slate-700">
                                          {historyData.diagnoses.map((d) => (
                                            <li key={d.diagnosisId} className="border-b border-slate-100 pb-1">
                                              <strong className="text-brand-700">{d.icdCode}</strong> — {d.icdDescription}
                                              {d.notes && <p className="text-slate-500 mt-0.5">{d.notes}</p>}
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()
        )}
      </section>

      {/* MODAL */}
      <dialog
        ref={dialogRef}
        aria-labelledby="patient-modal-title"
        className="fixed m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-card backdrop:bg-slate-900/50"
        onCancel={(e) => {
          e.preventDefault();
          closeModal();
        }}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="patient-modal-title" className="text-xl font-bold text-slate-900">
            {modal?.type === 'register'
              ? 'Register Patient'
              : modal?.type === 'allergy'
              ? `Record Allergy — ${modal.patient?.fullName}`
              : modal?.type === 'diagnosis'
              ? `Record Diagnosis — ${modal.patient?.fullName}`
              : modal?.type === 'lab'
              ? `Send to Lab — ${modal.patient?.fullName}`
              : modal?.type === 'bed'
              ? `Admit to Bed — ${modal.patient?.fullName}`
              : `Send to Pharmacy — ${modal?.patient?.fullName}`}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={closeModal}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleModalSubmit}>
          <fieldset disabled={busy} className="space-y-3">
            {modal?.type === 'register' && (
              <>
                <label className="block text-sm font-semibold">
                  MRN
                  <input
                    className={inputClass + ' mt-1'}
                    required
                    value={form.mrn ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, mrn: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Full Name
                  <input
                    className={inputClass + ' mt-1'}
                    required
                    value={form.fullName ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, fullName: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Date of Birth
                  <input
                    className={inputClass + ' mt-1'}
                    type="date"
                    min="1900-01-01"
                    max={todayIso}
                    value={form.dateOfBirth ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, dateOfBirth: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Phone
                  <input
                    className={inputClass + ' mt-1'}
                    type="tel"
                    value={form.phone ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, phone: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Sex
                  <select
                    className={inputClass + ' mt-1'}
                    value={form.sex ?? 'Male'}
                    onChange={(e) => setForm((v) => ({ ...v, sex: e.target.value }))}
                  >
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </label>
              </>
            )}

            {modal?.type === 'allergy' && (
              <>
                <label className="block text-sm font-semibold">
                  Substance
                  <input
                    className={inputClass + ' mt-1'}
                    required
                    placeholder="e.g. Penicillin, Peanuts"
                    value={form.substance ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, substance: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Reaction
                  <input
                    className={inputClass + ' mt-1'}
                    placeholder="e.g. Skin rash, Swelling"
                    value={form.reaction ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, reaction: e.target.value }))}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Severity
                  <select
                    className={inputClass + ' mt-1'}
                    value={form.severity ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, severity: e.target.value }))}
                  >
                    <option value="">Select severity…</option>
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {modal?.type === 'diagnosis' && (
              <>
                <label className="block text-sm font-semibold">
                  Diagnosis (ICD-10)
                  <select
                    className={inputClass + ' mt-1'}
                    required
                    value={form.icdCode ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, icdCode: e.target.value }))}
                  >
                    <option value="">Select ICD-10 diagnosis…</option>
                    {icdCodes.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.description}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Clinical Notes
                  <input
                    className={inputClass + ' mt-1'}
                    placeholder="Optional notes"
                    value={form.notes ?? ''}
                    onChange={(e) => setForm((v) => ({ ...v, notes: e.target.value }))}
                  />
                </label>
              </>
            )}

            {modal?.type === 'lab' && (
              <label className="block text-sm font-semibold">
                Lab Test
                <select
                  className={inputClass + ' mt-1'}
                  required
                  value={form.labTestId ?? ''}
                  onChange={(e) => setForm((v) => ({ ...v, labTestId: e.target.value }))}
                >
                  <option value="">Select lab test…</option>
                  {labTests.map((t) => (
                    <option key={t.labTestId} value={t.labTestId}>
                      {t.name} ({t.specimen})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {modal?.type === 'bed' && (
              <label className="block text-sm font-semibold">
                Available Bed
                <select
                  className={inputClass + ' mt-1'}
                  required
                  value={form.bedId ?? ''}
                  onChange={(e) => setForm((v) => ({ ...v, bedId: e.target.value }))}
                >
                  <option value="">Select available bed…</option>
                  {availableBeds.map((b) => (
                    <option key={b.bedId} value={b.bedId}>
                      {b.wardName} — {b.code}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {modal?.type === 'pharmacy' && (() => {
              const selectedDrug = drugs.find((d) => String(d.drugId) === String(form.drugId));
              const maxQty = selectedDrug?.stockQty > 0 ? Math.min(selectedDrug.stockQty, 500) : 500;
              return (
                <>
                  <label className="block text-sm font-semibold">
                    Medication
                    <select
                      className={inputClass + ' mt-1'}
                      required
                      value={form.drugId ?? ''}
                      onChange={(e) => setForm((v) => ({ ...v, drugId: e.target.value }))}
                    >
                      <option value="">Select medication…</option>
                      {drugs.map((d) => (
                        <option key={d.drugId} value={d.drugId} disabled={d.stockQty <= 0}>
                          {d.name} {d.strength} ({d.stockQty > 0 ? `${d.stockQty} in stock` : 'Out of stock'})
                        </option>
                      ))}
                    </select>
                    {selectedDrug && (
                      <span className="block text-xs font-normal text-slate-500 mt-1">
                        Available stock: {selectedDrug.stockQty} unit(s)
                      </span>
                    )}
                  </label>
                  <label className="block text-sm font-semibold">
                    Dosage
                    <input
                      className={inputClass + ' mt-1'}
                      required
                      minLength={2}
                      maxLength={80}
                      placeholder="e.g. 500mg twice daily"
                      value={form.dose ?? ''}
                      onChange={(e) => setForm((v) => ({ ...v, dose: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Quantity
                    <input
                      className={inputClass + ' mt-1'}
                      type="number"
                      min={1}
                      max={maxQty}
                      required
                      value={form.quantity ?? 1}
                      onChange={(e) => setForm((v) => ({ ...v, quantity: e.target.value }))}
                    />
                  </label>
                </>
              );
            })()}
          </fieldset>

          {modalError && (
            <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {modalError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700"
              disabled={busy}
              onClick={closeModal}
            >
              Cancel
            </button>
            <button type="submit" className={primaryBtn} disabled={busy}>
              {busy ? 'Saving…' : 'Confirm'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
