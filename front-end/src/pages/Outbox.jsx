import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Mail, MessageSquare, Send, CheckCircle2, Search, Clock } from 'lucide-react';
import { formatTime, groupByDate } from '../utils/formatters';
import SegmentedControl from '../components/ui/SegmentedControl';

export default function Outbox() {
  const [error,setError]=useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterChannel, setFilterChannel] = useState('');

  const loadOutbox = async () => {
    try {
      const res = await api.get('/auth/outbox');
      setMessages(res.data);
    } catch (err) {
      setError("Unable to load outbox records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOutbox();
  }, []);

  const filtered = filterChannel
    ? messages.filter((m) => m.channel.toLowerCase() === filterChannel.toLowerCase())
    : messages;

  return (
    <div className="space-y-6">{error && <p role="alert">{error}</p>}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Send className="w-7 h-7 text-brand-600" />
            Outbox Stub & Delivery Audit
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Pluggable SMS & Email Notifications Gateway · Auditable Delivery Outbox Proof
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            ariaLabel="Filter outbox channel"
            value={filterChannel}
            onChange={setFilterChannel}
            options={[
              { value: '', label: 'All' },
              { value: 'SMS', label: 'SMS' },
              { value: 'Email', label: 'Email' },
            ]}
          />
        </div>
      </div>

      {/* Outbox Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500 tracking-wider">
              <tr>
                <th className="px-4 sm:px-6 py-3.5">Channel</th>
                <th className="px-4 sm:px-6 py-3.5 hidden sm:table-cell">Recipient</th>
                <th className="px-4 sm:px-6 py-3.5">Subject</th>
                <th className="px-4 sm:px-6 py-3.5">Status</th>
                <th className="px-4 sm:px-6 py-3.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-xs text-slate-400">Loading outbox messages...</td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-xs text-slate-400">No outbox records found.</td>
                </tr>
              ) : (
                groupByDate(filtered, (m) => m.createdAtUtc).map((group) => (
                  <React.Fragment key={group.dateLabel}>
                    <tr className="bg-slate-50/80">
                      <td colSpan="5" className="px-4 sm:px-6 py-2 text-xs font-bold text-slate-600 uppercase tracking-wider">
                        {group.dateLabel}
                      </td>
                    </tr>
                    {group.items.map((m) => (
                      <tr key={m.outboxId} className="hover:bg-slate-50 transition">
                        <td className="px-4 sm:px-6 py-4">
                          <div className="flex items-center gap-2">
                            {m.channel === 'SMS' ? (
                              <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                            )}
                            <span className="font-bold text-xs text-slate-900 font-mono">
                              {m.channel}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 sm:px-6 py-4 font-mono text-xs font-semibold text-slate-800 hidden sm:table-cell">
                          {m.recipient}
                        </td>
                        <td className="px-4 sm:px-6 py-4">
                          <span className="font-semibold text-slate-900 block text-xs">{m.subject}</span>
                          <p className="hidden md:line-clamp-2 text-xs text-slate-600 mt-0.5">{m.body}</p>
                        </td>
                        <td className="px-4 sm:px-6 py-4">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-xs text-slate-400 font-mono whitespace-nowrap">
                          {formatTime(m.createdAtUtc)}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
