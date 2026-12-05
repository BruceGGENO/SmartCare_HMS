import React, { useState, useEffect, useRef } from 'react';
import { ClipboardList, Plus, RefreshCw, X, Eye, Search } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../contexts/ToastProvider';
import { getApiErrorMessage } from '../utils/apiError';
import { formatCurrency, formatDateTime, formatTime, groupByDate } from '../utils/formatters';
import PageHeader from './ui/PageHeader';

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500';
const primaryBtn =
  'inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition disabled:opacity-50';
const subtleBtn =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-brand-50 hover:border-brand-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-brand-700 transition disabled:opacity-50 whitespace-nowrap';

function formatColumnLabel(k) {
  return k
    .replace(/AtUtc$/, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bMrn\b/g, 'MRN')
    .replace(/\bIcd\b/g, 'ICD')
    .replace(/\bId\b/g, 'ID')
    .trim();
}

function displayValue(k, v, compactDate = false) {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (/Amount|Revenue|Price|Balance|TotalCash/i.test(k) && typeof v === 'number') {
    return formatCurrency(v);
  }
  if (/AtUtc$/.test(k)) return compactDate ? formatTime(v) : formatDateTime(v);
  return String(v);
}

function colVisibility(idx, total) {
  return idx >= 2 && idx < total - 1 ? 'hidden md:table-cell' : '';
}

export default function ContractWorkspace({ title, description, sections, notice }) {
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [filters, setFilters] = useState({});
  const [details, setDetails] = useState({});
  const [modalAction, setModalAction] = useState(null); // { action, row }
  const [formValues, setFormValues] = useState({});
  const [modalError, setModalError] = useState('');
  const [dynamicOptions, setDynamicOptions] = useState({});

  const lock = useRef(false);
  const generation = useRef(0);
  const dialogRef = useRef(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  async function load(forceRefresh = false) {
    const g = ++generation.current;
    setLoading(true);
    setErrors({});
    setData({});
    setDetails({});

    await Promise.all(
      sections
        .filter((s) => hasPermission(s.permission))
        .map(async (s) => {
          try {
            const r = await api.get(s.path, {
              params: s.query ? { [s.query]: filters[s.key] || undefined } : undefined,
              skipCache: forceRefresh,
            });
            if (g === generation.current) {
              setData((d) => ({ ...d, [s.key]: Array.isArray(r.data) ? r.data : [r.data] }));
            }
          } catch (e) {
            if (g === generation.current) {
              setErrors((d) => ({ ...d, [s.key]: getApiErrorMessage(e, 'Unable to load records.') }));
            }
          }
        })
    );

    if (g === generation.current) setLoading(false);
  }

  useEffect(() => {
    load();
    return () => {
      generation.current++;
    };
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (modalAction && !d.open) d.showModal();
    else if (!modalAction && d.open) d.close();
  }, [modalAction]);

  async function openActionModal(action, row = null) {
    if (!action.fields || action.fields.length === 0) {
      run(action, row, {});
      return;
    }
    setFormValues({});
    setModalError('');
    setModalAction({ action, row });

    const lookupFields = action.fields.filter((f) => f.optionsUrl);
    if (lookupFields.length > 0) {
      await Promise.all(
        lookupFields.map(async (f) => {
          try {
            const res = await api.get(f.optionsUrl);
            const items = (Array.isArray(res.data) ? res.data : [])
              .filter((item) => !f.optionFilter || f.optionFilter(item))
              .map((item) => ({
                value: item[f.optionValue || 'id'],
                label: f.optionLabel ? f.optionLabel(item) : String(item[f.optionValue || 'id']),
              }));
            setDynamicOptions((prev) => ({ ...prev, [f.key]: items }));
          } catch {
            // Keep empty options if user lacks lookup permission
          }
        })
      );
    }
  }

  function closeActionModal() {
    if (lock.current) return;
    setModalAction(null);
    setFormValues({});
    setModalError('');
  }

  async function run(a, row, body) {
    if (lock.current || !hasPermission(a.permission)) return false;
    if (
      (a.confirm || a.method === 'delete') &&
      !window.confirm(a.confirm || `${a.label}? Verify the selected record before continuing.`)
    ) {
      return false;
    }

    lock.current = true;
    setBusy(true);
    setMessage('');
    setModalError('');
    try {
      await api.request({
        method: a.method || 'post',
        url: a.path(row),
        data: a.body ? a.body(body, row) : body,
      });
      const okMsg = `${a.label} saved successfully.`;
      setMessage(okMsg);
      toast.success(okMsg);
      await load(true);
      return true;
    } catch (e) {
      const errMsg = getApiErrorMessage(e, 'Operation failed.');
      setModalError(errMsg);
      setMessage(errMsg);
      toast.error(errMsg);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modalAction) return;
    const { action, row } = modalAction;
    const body = {};
    for (const f of action.fields || []) {
      const v = formValues[f.key] ?? '';
      body[f.key] = v === '' ? null : f.type === 'number' ? Number(v) : v;
    }
    const ok = await run(action, row, body);
    if (ok) {
      setModalAction(null);
      setFormValues({});
    }
  }

  async function toggleDetails(s, row) {
    const key = s.key + ':' + row[s.id];
    if (details[key]) {
      setDetails((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    const g = generation.current;
    try {
      const results = await Promise.all(
        s.details
          .filter((d) => hasPermission(d.permission || s.permission))
          .map(async (d) => ({ ...d, rows: (await api.get(d.path(row))).data }))
      );
      if (g === generation.current) setDetails((x) => ({ ...x, [key]: results }));
    } catch (e) {
      if (g === generation.current) setMessage(getApiErrorMessage(e, 'Unable to load details.'));
    }
  }

  function renderSubTable(rows, columns) {
    if (!rows.length) {
      return <p className="text-xs text-slate-500 py-2">No records recorded yet.</p>;
    }
    return (
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {columns.map((k) => (
                <th key={k} className="px-3.5 py-2.5 font-semibold">
                  {formatColumnLabel(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                {columns.map((k) => (
                  <td key={k} className="px-3.5 py-2.5 text-slate-800">
                    {displayValue(k, r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderRows(s, rows) {
    const dateCol = s.columns.find((k) => /AtUtc$/.test(k));
    const groups = dateCol
      ? groupByDate(rows, (r) => r[dateCol])
      : [{ dateLabel: null, items: rows }];
    const colCount = s.columns.length + (s.actions || s.details ? 1 : 0);

    return groups.map((g) => (
      <React.Fragment key={g.dateLabel || 'all'}>
        {g.dateLabel && (
          <tr className="bg-slate-50/90">
            <td
              colSpan={colCount}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              {g.dateLabel}
            </td>
          </tr>
        )}
        {g.items.map((row, i) => {
          const detailKey = s.key + ':' + row[s.id];
          const isExpanded = Boolean(details[detailKey]);
          return (
            <React.Fragment key={row[s.id] ?? i}>
              <tr className="border-t border-slate-100 hover:bg-slate-50/70 transition-colors">
                {s.columns.map((k, ci) => (
                  <td
                    key={k}
                    className={`px-4 py-3.5 text-slate-800 ${colVisibility(ci, s.columns.length)}`}
                  >
                    {displayValue(k, row[k], Boolean(dateCol))}
                  </td>
                ))}
                {(s.actions || s.details) && (
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(s.actions || [])
                        .filter((a) => hasPermission(a.permission) && (!a.when || a.when(row)))
                        .map((a) => (
                          <button
                            key={a.label}
                            type="button"
                            className={subtleBtn}
                            disabled={busy || loading}
                            onClick={() => openActionModal(a, row)}
                          >
                            {a.label}
                          </button>
                        ))}
                      {s.details && (
                        <button
                          type="button"
                          className={
                            subtleBtn + (isExpanded ? ' bg-brand-50 border-brand-200 text-brand-700' : '')
                          }
                          disabled={busy || loading}
                          onClick={() => toggleDetails(s, row)}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isExpanded ? `Hide ${s.detailsLabel || 'details'}` : (s.detailsLabel || 'Details')}</span>
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
              {isExpanded && (
                <tr>
                  <td colSpan={colCount} className="p-4 sm:p-5 bg-slate-50/80 border-t border-slate-200">
                    <div className="space-y-4">
                      {details[detailKey].map((d) => {
                        const subRows = Array.isArray(d.rows)
                          ? d.rows
                          : d.extract
                          ? d.extract(d.rows)
                          : [d.rows];
                        return (
                          <div key={d.title} className="space-y-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                              {d.title}
                            </h3>
                            {renderSubTable(subRows, d.columns)}
                            {(d.actions || []).filter((a) => hasPermission(a.permission)).length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {(d.actions || [])
                                  .filter((a) => hasPermission(a.permission))
                                  .map((a) =>
                                    subRows
                                      .filter((r) => !a.when || a.when(r))
                                      .map((r, idx) => (
                                        <button
                                          key={a.label + idx}
                                          type="button"
                                          className={subtleBtn}
                                          disabled={busy}
                                          onClick={() =>
                                            openActionModal(
                                              { ...a, label: `${a.label} ${r.stepName || ''}`.trim() },
                                              r
                                            )
                                          }
                                        >
                                          {a.label} {r.stepName || ''}
                                        </button>
                                      ))
                                  )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    ));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        icon={ClipboardList}
        actions={
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition disabled:opacity-50"
            disabled={busy || loading}
            onClick={() => load(true)}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
      />

      {notice && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
          {notice}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-xs"
        >
          {message}
        </div>
      )}

      {sections
        .filter((s) => hasPermission(s.permission))
        .map((s) => {
          const createActions = (s.create || []).filter((a) => hasPermission(a.permission));
          const sectionRows = s.filterRows
            ? (data[s.key] || []).filter((r) => s.filterRows(r, { user, hasPermission }))
            : data[s.key] || [];
          return (
            <section
              key={s.key}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-soft space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">{s.title}</h2>
                {createActions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {createActions.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        className={primaryBtn}
                        disabled={busy || loading}
                        onClick={() => openActionModal(a, null)}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>{a.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {s.query && (
                <form
                  className="flex flex-col sm:flex-row gap-2 sm:max-w-md"
                  onSubmit={(e) => {
                    e.preventDefault();
                    load();
                  }}
                >
                  <div className="relative flex-1">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      className={inputClass + ' pl-10'}
                      placeholder={s.queryLabel || 'Search records…'}
                      value={filters[s.key] || ''}
                      onChange={(e) => setFilters((f) => ({ ...f, [s.key]: e.target.value }))}
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition disabled:opacity-50"
                    disabled={loading || busy}
                  >
                    Search
                  </button>
                </form>
              )}

              {errors[s.key] ? (
                <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
                  {errors[s.key]}
                </p>
              ) : loading ? (
                <p role="status" className="py-6 text-sm text-slate-500">
                  Loading records…
                </p>
              ) : !sectionRows.length ? (
                <p className="py-6 text-sm text-slate-500">No records found.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                      <tr>
                        {s.columns.map((k, ci) => (
                          <th key={k} className={`px-4 py-3 ${colVisibility(ci, s.columns.length)}`}>
                            {formatColumnLabel(k)}
                          </th>
                        ))}
                        {(s.actions || s.details) && <th className="px-4 py-3">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>{renderRows(s, sectionRows)}</tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}

      <dialog
        ref={dialogRef}
        aria-labelledby="workspace-modal-title"
        className="fixed m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-card backdrop:bg-slate-900/50"
        onCancel={(e) => {
          e.preventDefault();
          closeActionModal();
        }}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="workspace-modal-title" className="text-xl font-bold text-slate-900">
            {modalAction?.action?.label || 'Action'}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={closeActionModal}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleModalSubmit}>
          <fieldset disabled={busy} className="space-y-3">
            {(modalAction?.action?.fields || []).map((f) => {
              const selectOpts = f.options
                ? f.options.map((o) => ({ value: o, label: o }))
                : f.optionsUrl
                ? dynamicOptions[f.key] || []
                : null;
              return (
                <label key={f.key} className="block text-sm font-semibold text-slate-700">
                  {f.label || formatColumnLabel(f.key)}
                  {selectOpts ? (
                    <select
                      className={inputClass + ' mt-1'}
                      required={!f.optional}
                      value={formValues[f.key] ?? ''}
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    >
                      <option value="">Select…</option>
                      {selectOpts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={inputClass + ' mt-1'}
                      type={f.type || 'text'}
                      min={
                        f.type === 'number'
                          ? f.min ?? 1
                          : f.type === 'date'
                          ? f.min ?? '1900-01-01'
                          : undefined
                      }
                      max={f.type === 'date' ? f.max ?? todayIso : undefined}
                      step={f.step || undefined}
                      required={!f.optional}
                      value={formValues[f.key] ?? ''}
                      onChange={(e) => setFormValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  )}
                </label>
              );
            })}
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
              onClick={closeActionModal}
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
