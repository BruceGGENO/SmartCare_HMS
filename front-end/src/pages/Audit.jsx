
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';

import {
  Shield,
  RefreshCw,
} from 'lucide-react';

import api from '../services/api';

import { useToast } from '../contexts/ToastProvider';

import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import StatusBadge from '../components/ui/StatusBadge';
import PageHeader from '../components/ui/PageHeader';

import { formatTime, groupByDate } from '../utils/formatters';

import {
  getApiErrorMessage,
  isRequestCancelled,
} from '../utils/apiError';

function getOutcomeVariant(outcome) {
  switch (String(outcome ?? '').toLowerCase()) {
    case 'success':
      return 'success';

    case 'failed':
    case 'failure':
    case 'error':
    case 'denied':
      return 'danger';

    case 'warning':
      return 'warning';

    default:
      return 'neutral';
  }
}

export default function Audit() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const requestRef = useRef(null);
  const toast = useToast();

  const loadData = useCallback(async (
    showNotification = false
  ) => {
    requestRef.current?.abort();

    const controller = new AbortController();
    requestRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const response = await api.get('/audit', {
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!Array.isArray(response.data)) {
        throw new Error(
          'Unexpected audit response format.'
        );
      }

      setLogs(response.data);

      if (showNotification) {
        toast.success(
          'Audit records refreshed successfully.'
        );
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        isRequestCancelled(err)
      ) {
        return;
      }

      const message = getApiErrorMessage(
        err,
        'Unable to retrieve audit records.'
      );

      setError(message);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [toast]);

  useEffect(() => {
    loadData();

    return () => {
      requestRef.current?.abort();
    };
  }, [loadData]);

  return (
    <div className="space-y-6">

      <PageHeader
        title="Security & Clinical Audit Trail"
        description="Chronological log of sensitive user and system events"
        icon={Shield}
        actions={
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 rounded-xl text-sm font-semibold shadow-sm transition"
          >
            {loading ? (
              <LoadingSpinner
                size="sm"
                label="Refreshing audit records"
              />
            ) : (
              <RefreshCw
                className="w-4 h-4 text-slate-500"
                aria-hidden="true"
              />
            )}

            <span>
              {loading
                ? 'Refreshing...'
                : 'Refresh Audit'}
            </span>
          </button>
        }
      />

      <div
        aria-busy={loading}
        className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
      >
        <div className="p-4 border-b border-slate-100 font-semibold text-sm text-slate-700">
          Recent Security Audit Events
          {!loading && !error && ` (${logs.length})`}
        </div>

        {loading ? (
          <div className="py-12 flex justify-center text-brand-600">
            <LoadingSpinner
              size="lg"
              label="Loading security events..."
              showLabel
            />
          </div>
        ) : error ? (
          <ErrorState
            title="Unable to load audit records"
            message={error}
            onRetry={() => loadData(true)}
          />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="No audit records found"
            description="Security and system events will appear here when they are recorded."
            actionLabel="Refresh Audit"
            onAction={() => loadData(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">

              <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">
                    Time (Kigali)
                  </th>

                  <th className="py-3 px-4">
                    Action
                  </th>

                  <th className="py-3 px-4 hidden sm:table-cell">
                    Entity Type
                  </th>

                  <th className="py-3 px-4 hidden lg:table-cell">
                    Entity ID
                  </th>

                  <th className="py-3 px-4 hidden lg:table-cell">
                    Actor ID
                  </th>

                  <th className="py-3 px-4">
                    Outcome
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 font-mono text-xs">
                {groupByDate(logs, log => log.occurredAtUtc).map(group => (
                  <React.Fragment key={group.dateLabel}>
                    <tr className="bg-slate-50/80 font-sans">
                      <td
                        colSpan={6}
                        className="py-2 px-4 text-xs font-bold text-slate-600 uppercase tracking-wider"
                      >
                        {group.dateLabel}
                      </td>
                    </tr>
                    {group.items.map(log => (
                      <tr
                        key={log.auditLogId}
                        className="hover:bg-slate-50/50"
                      >
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {formatTime(
                            log.occurredAtUtc
                          )}
                        </td>

                        <td className="py-3 px-4 font-semibold text-brand-600">
                          {log.action}
                        </td>

                        <td className="py-3 px-4 text-slate-700 hidden sm:table-cell">
                          {log.entityType}
                        </td>

                        <td
                          title={String(log.entityId ?? '')}
                          className="py-3 px-4 text-slate-400 truncate max-w-[120px] hidden lg:table-cell"
                        >
                          {log.entityId ?? '\u2014'}
                        </td>

                        <td
                          title={String(log.actorUserId ?? '')}
                          className="py-3 px-4 text-slate-500 truncate max-w-[120px] hidden lg:table-cell"
                        >
                          {log.actorUserId ?? 'Anonymous'}
                        </td>

                        <td className="py-3 px-4">
                          <StatusBadge
                            status={log.outcome}
                            variant={getOutcomeVariant(
                              log.outcome
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
