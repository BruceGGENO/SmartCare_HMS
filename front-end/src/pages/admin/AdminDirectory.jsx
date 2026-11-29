import React, { useEffect, useState } from 'react';
import AccessManagement from './AccessManagement';
import AdminOperations from './AdminOperations';
import { Shield } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import { adminService } from '../../services/admin.service';
const config = {
 staff: ['Staff Management', ['staffNumber','fullName','departmentName','jobTitle','isActive']],
 departments: ['Departments', ['name','isActive']],
 users: ['User Management', ['userName','displayName','isActive']],
 roles: ['Role Management', ['roleName']],
 permissions: ['Permission Catalog', ['permissionCode','description']],
};
export default function AdminDirectory({ module }) {
 if (module === 'roles') return <AccessManagement/>;
 return ['staff','departments','users'].includes(module) ? <AdminOperations key={module} module={module}/> : <ReadOnlyDirectory key={module} module={module}/>;
}
function ReadOnlyDirectory({ module }) {
 const [rows,setRows] = useState([]);
 const [loading,setLoading] = useState(true);
 const [error,setError] = useState('');
 const [refresh,setRefresh] = useState(0);
 const [query,setQuery] = useState('');
 const [title,columns] = config[module];
 useEffect(() => {
  const controller = new AbortController();
  setLoading(true); setError(''); setRows([]);
  const request = module === 'users' ? adminService.users(undefined, controller.signal) : adminService[module](controller.signal);
  request.then(data => { if (!controller.signal.aborted) { if (!Array.isArray(data)) throw new Error('Invalid response'); setRows(data); } }).catch(() => { if (!controller.signal.aborted) setError('Unable to load records. Check your access or API connection.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
  return () => controller.abort();
 }, [module,refresh]);
 const visible = rows.filter(row => columns.some(c => String(row[c] ?? '').toLowerCase().includes(query.toLowerCase())));
 return <section>
  <PageHeader title={title} description="Administration directory — live backend records" icon={Shield} actions={<button className="rounded-xl border px-4 py-2" onClick={() => setRefresh(v=>v+1)}>Refresh</button>} />
  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-soft">
   <label className="block text-sm font-semibold mb-2" htmlFor="admin-search">Filter loaded records</label>
   <input id="admin-search" className="border border-slate-300 rounded-xl px-3 py-2 w-full sm:w-80" value={query} onChange={e=>setQuery(e.target.value)} />
   {loading ? <p role="status" className="py-6">Loading records…</p> : error ? <p role="alert" className="py-6 text-red-700">{error}</p> : <><p className="py-3 text-sm text-slate-500">{visible.length} of {rows.length} loaded records</p><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{columns.map(c=><th key={c} className="p-3 bg-slate-50">{c.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={r.userId ?? r.staffId ?? r.departmentId ?? r.roleName ?? r.permissionCode ?? i} className="border-t border-slate-100">{columns.map(c=><td key={c} className="p-3">{c==='isActive' ? (r[c]?'Active':'Inactive') : String(r[c] ?? '—')}</td>)}</tr>)}</tbody></table></div>{!visible.length && <p className="py-6 text-slate-500">No matching records.</p>}</>}
  </div>
 </section>;
}
