import React, { useEffect, useState, useRef } from 'react';
import { Shield, Plus } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { useAuth } from '../../services/AuthContext';
import { useToast } from '../../contexts/ToastProvider';
import { getApiErrorMessage } from '../../utils/apiError';
import { formatPrefixedName, getRolePrefixInfo } from '../../utils/userPrefix';
import { adminService as api } from '../../services/admin.service';
import http from '../../services/api';
import { invalidateCacheByPrefix } from '../../services/apiCache';

const cfg = {
  staff: {
    title: 'Staff Management',
    id: 'staffId',
    cols: ['staffNumber', 'fullName', 'userName', 'departmentName', 'jobTitle', 'isActive'],
    create: 'staff.create',
    edit: 'staff.update',
    status: 'staff.status.manage',
  },
  departments: {
    title: 'Departments',
    id: 'departmentId',
    cols: ['name', 'isActive'],
    create: 'departments.manage',
    edit: 'departments.manage',
    status: 'departments.manage',
  },
  users: {
    title: 'User Management',
    id: 'userId',
    cols: ['userName', 'displayName', 'isActive'],
    create: 'users.create',
    edit: 'users.update',
    status: 'users.status.manage',
  },
};

const fieldClass =
  'w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500';
const btn =
  'rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50';
const primary =
  'rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const label = (k) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (x) => x.toUpperCase());

const STANDARD_JOB_TITLES = [
  'Doctor',
  'Nurse',
  'Lab Technician',
  'Pharmacist',
  'Receptionist',
  'Hospital Admin',
  'Super Admin',
];

const STANDARD_DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Pediatrics',
  'Neurology',
  'Orthopedics',
  'Dermatology',
  'Emergency & Trauma',
  'Laboratory & Diagnostics',
  'Pharmacy',
  'Administration & Reception',
];

export default function AdminOperations({ module }) {
  const c = cfg[module];
  const { user, hasPermission: can } = useAuth();
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [mode, setMode] = useState(null);
  const [target, setTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [jobTitles, setJobTitles] = useState(STANDARD_JOB_TITLES);
  const [customDept, setCustomDept] = useState(false);
  const [userRolesMap, setUserRolesMap] = useState({});
  const [userNameMap, setUserNameMap] = useState({});
  const [selectedId, setSelectedId] = useState('');
  const [lookupsReady, setLookupsReady] = useState(false);

  const dialog = useRef(null);
  const lock = useRef(false);
  const canDepartments = can('departments.read');
  const canUsers = can('users.read');
  const canStaff = can('staff.read');
  const canOnboardLogin = can('users.create') && can('users.roles.manage') && canUsers;

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setError('');
    setSelectedId('');

    const mainRequest =
      module === 'users' ? api.users(undefined, ac.signal) : api[module](ac.signal);
    const staffLookup =
      module === 'users' && canStaff ? api.staff(ac.signal).catch(() => []) : Promise.resolve([]);
    const usersLookup =
      module === 'staff' && canUsers ? api.users(undefined, ac.signal).catch(() => []) : Promise.resolve([]);

    Promise.all([mainRequest, staffLookup, usersLookup])
      .then(async ([data, staffList, userList]) => {
        if (ac.signal.aborted) return;
        if (!Array.isArray(data)) throw Error('Invalid response');

        if (module === 'staff') {
          const unameMap = {};
          for (const u of userList || []) {
            if (u.userId && u.userName) unameMap[u.userId] = u.userName;
          }
          setUserNameMap(unameMap);
          setRows(data.map((s) => ({ ...s, userName: s.userId ? (unameMap[s.userId] || '—') : 'No login' })));
          return;
        }

        setRows(data);

        if (module === 'users') {
          const map = {};
          for (const s of staffList || []) {
            if (s.userId && s.jobTitle) map[s.userId] = s.jobTitle;
          }
          // Resolve roles for users not linked to a staff record
          const missing = data.filter((u) => !map[u.userId]);
          if (missing.length) {
            const roleEntries = await Promise.all(
              missing.map(async (u) => {
                try {
                  const roles = await api.userRoles(u.userId, ac.signal);
                  return [u.userId, roles?.[0] || ''];
                } catch {
                  return [u.userId, ''];
                }
              })
            );
            for (const [uid, roleName] of roleEntries) {
              if (roleName) map[uid] = roleName;
            }
          }
          if (!ac.signal.aborted) setUserRolesMap(map);
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(getApiErrorMessage(e));
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });

    return () => ac.abort();
  }, [module, refresh, canStaff, canUsers]);

  useEffect(() => {
    if (module !== 'staff' || !['create', 'edit'].includes(mode)) return;
    const ac = new AbortController();
    setLookupsReady(false);

    Promise.all([
      api.departments(ac.signal),
      canUsers ? api.users(undefined, ac.signal) : Promise.resolve([]),
      can('roles.read') ? api.roles(ac.signal).catch(() => []) : Promise.resolve([]),
    ])
      .then(async ([d, u, dbRoles]) => {
        if (ac.signal.aborted) return;
        setDepartments(d);
        setUsers(u);

        const roleTitles = (dbRoles || [])
          .map((r) => r.roleName)
          .filter((name) => name && !['Patient', 'Billing Staff'].includes(name));
        setJobTitles([...new Set([...roleTitles, ...STANDARD_JOB_TITLES])]);

        const map = {};
        for (const s of rows) {
          if (s.userId && s.jobTitle) map[s.userId] = s.jobTitle;
        }
        const missing = (u || []).filter((x) => !map[x.userId]);
        if (missing.length && canUsers) {
          const roleEntries = await Promise.all(
            missing.map(async (x) => {
              try {
                const roles = await api.userRoles(x.userId, ac.signal);
                return [x.userId, roles?.[0] || ''];
              } catch {
                return [x.userId, ''];
              }
            })
          );
          for (const [uid, roleName] of roleEntries) {
            if (roleName) map[uid] = roleName;
          }
        }
        if (!ac.signal.aborted) {
          setUserRolesMap((prev) => ({ ...prev, ...map }));
          setLookupsReady(true);
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) setFormError(getApiErrorMessage(e));
      });

    return () => ac.abort();
  }, [module, mode, canUsers, rows]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (mode && mode !== 'status' && !d.open) d.showModal();
    else if ((!mode || mode === 'status') && d.open) d.close();
  }, [mode]);

  function open(m, r = null) {
    setTarget(r);
    setFormError('');
    setLookupsReady(false);
    setCustomDept(
      Boolean(r?.name && !STANDARD_DEPARTMENTS.includes(r.name))
    );
    setForm(
      r
        ? {
            ...r,
            userName: '',
            password: '',
            createLogin: false,
            publishDoctor: r.jobTitle === 'Doctor',
            startHour: 8,
            endHour: 17,
          }
        : {
            staffNumber: '',
            fullName: '',
            departmentId: '',
            jobTitle: '',
            userId: '',
            name: '',
            userName: '',
            displayName: '',
            password: '',
            createLogin: canOnboardLogin,
            publishDoctor: true,
            startHour: 8,
            endHour: 17,
          }
    );
    setMode(m);
  }

  function close() {
    if (lock.current) return;
    setMode(null);
    setForm({});
    setTarget(null);
    setFormError('');
  }

  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFormError('');
    try {
      if (mode === 'status') {
        if (module === 'staff') await api.setStaffStatus(target.staffId, !target.isActive);
        else if (module === 'users') await api.setUserStatus(target.userId, !target.isActive);
        else
          await api.updateDepartment(target.departmentId, {
            name: target.name,
            isActive: !target.isActive,
          });
      } else if (mode === 'password') {
        if (form.password.length < 12 || form.password.length > 128)
          throw Error('Password must contain 12–128 characters.');
        await api.resetPassword(target.userId, form.password);
      } else if (module === 'staff') {
        const data = {
          staffNumber: form.staffNumber.trim(),
          fullName: form.fullName.trim(),
          departmentId: Number(form.departmentId),
          jobTitle: form.jobTitle.trim(),
          userId: form.userId || null,
        };
        if (!data.staffNumber || !data.fullName || !data.jobTitle || !data.departmentId)
          throw Error('Complete all required fields.');

        if (!data.userId && canOnboardLogin && form.createLogin) {
          const uname = form.userName.trim();
          if (!uname || form.password.length < 12 || form.password.length > 128)
            throw Error('Username and a password of 12–128 characters are required to create a login.');
          if (data.jobTitle === 'Doctor' && form.publishDoctor) {
            const sh = Number(form.startHour);
            const eh = Number(form.endHour);
            if (Number.isNaN(sh) || Number.isNaN(eh) || sh < 0 || eh > 24 || sh >= eh)
              throw Error('Consultation start hour must be earlier than end hour.');
          }

          let createdUser = null;
          try {
            await api.createUser({
              userName: uname,
              displayName: data.fullName,
              password: form.password,
            });
          } catch (createErr) {
            if (createErr.response?.status !== 409) throw createErr;
          }

          const matchedUsers = await api.users(uname);
          createdUser = (matchedUsers || []).find(
            (u) => u.userName.toLowerCase() === uname.toLowerCase()
          );
          if (!createdUser?.userId)
            throw Error('Username already exists or could not be retrieved.');

          const linkedElsewhere = rows.find(
            (s) => s.userId === createdUser.userId && s.staffId !== target?.staffId
          );
          if (linkedElsewhere)
            throw Error(
              `Username "${uname}" is already linked to ${linkedElsewhere.fullName}. Enter a different username.`
            );

          await api.setUserRole(createdUser.userId, data.jobTitle, true);
          data.userId = createdUser.userId;
        }

        if (mode === 'create') {
          await api.createStaff(data);
        } else {
          await api.updateStaff(target.staffId, data);
        }

        if (data.userId && data.jobTitle === 'Doctor' && form.publishDoctor && can('staff.update')) {
          const dept = departments.find((d) => d.departmentId === data.departmentId);
          await http.post('/public-services/doctors', {
            userId: data.userId,
            specialty: dept?.name || 'General Medicine',
            startHour: Number(form.startHour ?? 8),
            endHour: Number(form.endHour ?? 17),
          });
          invalidateCacheByPrefix('/public-services');
        }
      } else if (module === 'departments') {
        const name = form.name.trim();
        if (!name) throw Error('Department name is required.');
        if (mode === 'create') await api.createDepartment(name);
        else await api.updateDepartment(target.departmentId, { name, isActive: target.isActive });
      } else {
        const displayName = form.displayName.trim();
        if (!displayName) throw Error('Display name is required.');
        if (mode === 'create') {
          if (!form.userName.trim() || form.password.length < 12 || form.password.length > 128)
            throw Error('Username and a password of 12–128 characters are required.');
          await api.createUser({
            userName: form.userName.trim(),
            displayName,
            password: form.password,
          });
        } else {
          await api.updateUser(target.userId, { displayName });
        }
      }
      toast.success('Changes saved successfully.');
      setMode(null);
      setForm({});
      setTarget(null);
      setRefresh((v) => v + 1);
    } catch (e) {
      const msg = e.response || e.isAxiosError ? getApiErrorMessage(e) : e.message;
      setFormError(msg);
      if (mode === 'status') toast.error(msg);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const input = (k, max, type = 'text', min) => (
    <label className="block text-sm font-semibold" key={k}>
      {label(k)}
      <input
        className={fieldClass + ' mt-1'}
        type={type}
        required
        maxLength={max}
        minLength={min}
        autoComplete={type === 'password' ? 'new-password' : 'off'}
        value={form[k] ?? ''}
        onChange={(e) => change(k, e.target.value)}
      />
    </label>
  );

  const getRowDisplayName = (r) => {
    if (module === 'staff') return formatPrefixedName(r.fullName, r.jobTitle);
    if (module === 'users') return formatPrefixedName(r.displayName, userRolesMap[r.userId]);
    return r.name ?? '—';
  };

  const getOptionLabel = (r) => {
    if (module === 'staff') {
      const roleLabel = getRolePrefixInfo(r.jobTitle).label || r.jobTitle;
      const uname = r.userName && r.userName !== 'No login' ? ` (@${r.userName})` : '';
      return `${formatPrefixedName(r.fullName, r.jobTitle)}${uname} — ${roleLabel} (${r.departmentName})`;
    }
    const roleName = userRolesMap[r.userId];
    const roleLabel = getRolePrefixInfo(roleName).label;
    return `${formatPrefixedName(r.displayName, roleName)} (@${r.userName})${roleLabel ? ` — ${roleLabel}` : ''}`;
  };

  // In User Management, show only Patient accounts so staff are not duplicated across both tables.
  const baseRows =
    module === 'users'
      ? rows.filter((r) => userRolesMap[r.userId] === 'Patient')
      : rows;

  const visible = baseRows.filter((r) => {
    const q = query.toLowerCase();
    if (getRowDisplayName(r).toLowerCase().includes(q)) return true;
    return c.cols.some((k) =>
      String(k === 'isActive' ? (r[k] ? 'Active' : 'Inactive') : r[k] ?? '')
        .toLowerCase()
        .includes(q)
    );
  });

  const self = (r) =>
    module === 'users' && String(r.userId).toLowerCase() === String(user?.userId).toLowerCase();
  const canForm = module !== 'staff' || canDepartments;
  const selectedRecord = baseRows.find((r) => String(r[c.id]) === String(selectedId)) || null;

  return (
    <section>
      <PageHeader
        title={c.title}
        description={
          module === 'users'
            ? 'Patient login accounts — staff accounts are managed in Staff Management'
            : 'Administration — live backend records'
        }
        icon={Shield}
        actions={
          <div className="flex gap-2">
            <button className={btn} disabled={loading || busy} onClick={() => setRefresh((v) => v + 1)}>
              Refresh
            </button>
            {can(c.create) && canForm && (
              <button
                className={primary + ' flex items-center gap-2'}
                disabled={loading || busy || !!error}
                onClick={() => open('create')}
              >
                <Plus size={16} /> Add {module === 'staff' ? 'staff' : module === 'users' ? 'user' : 'department'}
              </button>
            )}
          </div>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft space-y-4">
        {['users', 'staff'].includes(module) && !loading && !error && baseRows.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <label className="block text-sm font-semibold text-slate-800" htmlFor="admin-quick-select">
              Quick select {module === 'staff' ? 'staff member' : 'patient account'} for CRUD actions
            </label>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <select
                id="admin-quick-select"
                className={fieldClass + ' bg-white sm:flex-1'}
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                <option value="">
                  Choose a {module === 'staff' ? 'staff member (Dr., RN, Pharm., Lab Tech…)' : 'patient account'}…
                </option>
                {baseRows.map((r) => (
                  <option key={r[c.id]} value={r[c.id]}>
                    {getOptionLabel(r)}
                    {!r.isActive ? ' [Inactive]' : ''}
                  </option>
                ))}
              </select>
              {selectedRecord && (
                <div className="flex flex-wrap gap-2 shrink-0">
                  {can(c.edit) && canForm && (
                    <button type="button" className={btn + ' bg-white'} onClick={() => open('edit', selectedRecord)}>
                      Edit
                    </button>
                  )}
                  {can(c.status) && !self(selectedRecord) && (
                    <button type="button" className={btn + ' bg-white'} onClick={() => open('status', selectedRecord)}>
                      {selectedRecord.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                  {module === 'users' && can('users.password.reset') && !self(selectedRecord) && (
                    <button type="button" className={btn + ' bg-white'} onClick={() => open('password', selectedRecord)}>
                      Reset password
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold mb-2" htmlFor="admin-filter">
            Filter loaded records
          </label>
          <input
            id="admin-filter"
            className={fieldClass + ' sm:w-80'}
            placeholder="Search records…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {!canForm && (
            <p className="text-sm text-slate-500 mt-2">Staff editing requires department directory access.</p>
          )}
        </div>

        {loading ? (
          <p role="status" className="py-6">
            Loading records…
          </p>
        ) : error ? (
          <p role="alert" className="py-6 text-red-700">
            {error}
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              {visible.length} of {baseRows.length} loaded records
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {c.cols.map((k) => (
                      <th key={k} className="bg-slate-50 p-3">
                        {label(k)}
                      </th>
                    ))}
                    <th className="bg-slate-50 p-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r[c.id]} className="border-t border-slate-100">
                      {c.cols.map((k) => (
                        <td key={k} className="p-3">
                          {k === 'isActive' ? (
                            <span
                              className={
                                'rounded-full px-2 py-1 text-xs font-semibold ' +
                                (r[k] ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')
                              }
                            >
                              {r[k] ? 'Active' : 'Inactive'}
                            </span>
                          ) : (module === 'staff' && k === 'fullName') || (module === 'users' && k === 'displayName') ? (
                            getRowDisplayName(r)
                          ) : (
                            String(r[k] ?? '—')
                          )}
                        </td>
                      ))}
                      <td className="p-3">
                        <div className="flex flex-wrap gap-2">
                          {can(c.edit) && canForm && (
                            <button className={btn} onClick={() => open('edit', r)}>
                              Edit
                            </button>
                          )}
                          {can(c.status) && !self(r) && (
                            <button className={btn} onClick={() => open('status', r)}>
                              {r.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                          {module === 'users' && can('users.password.reset') && !self(r) && (
                            <button className={btn} onClick={() => open('password', r)}>
                              Reset password
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!visible.length && <p className="py-6 text-slate-500">No matching records.</p>}
          </>
        )}
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="admin-form-title"
        className="fixed m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-card backdrop:bg-slate-900/50"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <h2 id="admin-form-title" className="text-xl font-bold mb-4">
          {mode === 'password' ? 'Reset password' : mode === 'edit' ? 'Edit record' : 'Create record'}
        </h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <fieldset disabled={busy} className="space-y-3">
            {mode === 'password' ? (
              <>
                <p className="text-sm text-slate-600">
                  Reset password for {formatPrefixedName(target?.displayName, userRolesMap[target?.userId])} ({target?.userName}). Existing sessions will be invalidated.
                </p>
                {input('password', 128, 'password', 12)}
              </>
            ) : module === 'users' ? (
              <>
                {mode === 'create' && input('userName', 100)}
                {input('displayName', 200)}
                {mode === 'create' && input('password', 128, 'password', 12)}
              </>
            ) : module === 'departments' ? (
              <>
                <label className="block text-sm font-semibold">
                  Department
                  <select
                    required={!customDept}
                    className={fieldClass + ' mt-1'}
                    value={customDept ? '__custom__' : form.name ?? ''}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomDept(true);
                        change('name', '');
                      } else {
                        setCustomDept(false);
                        change('name', e.target.value);
                      }
                    }}
                  >
                    <option value="">Select department</option>
                    {STANDARD_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                    <option value="__custom__">Other (enter custom name)</option>
                  </select>
                </label>
                {customDept && input('name', 100)}
              </>
            ) : (
              <>
                {input('staffNumber', 50)}
                {input('fullName', 200)}
                <label className="block text-sm font-semibold">
                  Job Title
                  <select
                    required
                    className={fieldClass + ' mt-1'}
                    value={form.jobTitle ?? ''}
                    onChange={(e) => change('jobTitle', e.target.value)}
                  >
                    <option value="">Select job title</option>
                    {form.jobTitle && !jobTitles.includes(form.jobTitle) && (
                      <option value={form.jobTitle}>{form.jobTitle}</option>
                    )}
                    {jobTitles.map((title) => (
                      <option key={title} value={title}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Department
                  <select
                    required
                    className={fieldClass}
                    value={form.departmentId ?? ''}
                    onChange={(e) => change('departmentId', e.target.value)}
                  >
                    <option value="">Select department</option>
                    {departments
                      .filter((d) => d.isActive || d.departmentId === target?.departmentId)
                      .map((d) => (
                        <option key={d.departmentId} value={d.departmentId}>
                          {d.name}
                          {!d.isActive ? ' (inactive)' : ''}
                        </option>
                      ))}
                  </select>
                </label>
                {(mode === 'create' || !form.userId) && canOnboardLogin && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={Boolean(form.createLogin)}
                        onChange={(e) => change('createLogin', e.target.checked)}
                      />
                      <span>Create login account &amp; assign role automatically</span>
                    </label>
                    {form.createLogin && (
                      <>
                        {input('userName', 100)}
                        {input('password', 128, 'password', 12)}
                        {form.jobTitle === 'Doctor' && (
                          <div className="pt-1 border-t border-slate-200 space-y-2">
                            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(form.publishDoctor)}
                                onChange={(e) => change('publishDoctor', e.target.checked)}
                              />
                              <span>Publish to Book an Appointment immediately</span>
                            </label>
                            {form.publishDoctor && (
                              <div className="grid grid-cols-2 gap-2">
                                <label className="block text-xs font-semibold">
                                  Start hour
                                  <input
                                    className={fieldClass + ' mt-1'}
                                    type="number"
                                    min={0}
                                    max={23}
                                    required
                                    value={form.startHour ?? 8}
                                    onChange={(e) => change('startHour', e.target.value)}
                                  />
                                </label>
                                <label className="block text-xs font-semibold">
                                  End hour
                                  <input
                                    className={fieldClass + ' mt-1'}
                                    type="number"
                                    min={1}
                                    max={24}
                                    required
                                    value={form.endHour ?? 17}
                                    onChange={(e) => change('endHour', e.target.value)}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
                {mode === 'edit' && form.jobTitle === 'Doctor' && form.userId && can('staff.update') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(form.publishDoctor)}
                        onChange={(e) => change('publishDoctor', e.target.checked)}
                      />
                      <span>Publish / update hours in Book an Appointment</span>
                    </label>
                    {form.publishDoctor && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs font-semibold">
                          Start hour
                          <input
                            className={fieldClass + ' mt-1'}
                            type="number"
                            min={0}
                            max={23}
                            required
                            value={form.startHour ?? 8}
                            onChange={(e) => change('startHour', e.target.value)}
                          />
                        </label>
                        <label className="block text-xs font-semibold">
                          End hour
                          <input
                            className={fieldClass + ' mt-1'}
                            type="number"
                            min={1}
                            max={24}
                            required
                            value={form.endHour ?? 17}
                            onChange={(e) => change('endHour', e.target.value)}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </fieldset>
          {formError && (
            <p role="alert" className="text-sm text-red-700">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn} disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              className={primary}
              disabled={busy || (module === 'staff' && !lookupsReady)}
              type="submit"
            >
              {busy ? 'Saving…' : mode === 'password' ? 'Confirm reset' : 'Save'}
            </button>
          </div>
        </form>
      </dialog>

      <ConfirmDialog
        open={mode === 'status'}
        title={target?.isActive ? 'Deactivate record?' : 'Activate record?'}
        message={`${target?.isActive ? 'Deactivate' : 'Activate'} ${
          target ? getRowDisplayName(target) : 'this record'
        }?`}
        confirmLabel={target?.isActive ? 'Deactivate' : 'Activate'}
        variant={target?.isActive ? 'danger' : 'primary'}
        loading={busy}
        onConfirm={save}
        onCancel={close}
      >
        {formError && (
          <p role="alert" className="text-red-700 text-sm">
            {formError}
          </p>
        )}
      </ConfirmDialog>
    </section>
  );
}
