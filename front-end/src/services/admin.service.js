import api from './api';
const get = async (path, params, signal) => (await api.get(`/admin/${path}`, { params, signal })).data;
const write = async (method, path, data, params) => { await api.request({ method, url: `/admin/${path}`, data, params }); };
export const adminService = {
  users: (q, signal) => get('users', { q }, signal),
  roles: signal => get('roles', undefined, signal),
  permissions: signal => get('permissions', undefined, signal),
  departments: signal => get('departments', undefined, signal),
  staff: signal => get('staff', undefined, signal),
  userRoles: (id, signal) => get(`users/${id}/roles`, undefined, signal),
  userPermissions: (id, signal) => get(`users/${id}/permissions`, undefined, signal),
  rolePermissions: (roleName, signal) => get('roles/permissions', { roleName }, signal),
  createUser: data => write('post', 'users', data),
  updateUser: (id, data) => write('put', `users/${id}`, data),
  setUserStatus: (id, isActive) => write('patch', `users/${id}/status`, { isActive }),
  resetPassword: (id, password) => write('post', `users/${id}/password-reset`, { password }),
  createRole: roleName => write('post', 'roles', { roleName }),
  setUserRole: (id, roleName, grant) => write('put', `users/${id}/roles`, { roleName, grant }),
  setRolePermission: (roleName, permissionCode, grant) => write('put', 'roles/permissions', { permissionCode, grant }, { roleName }),
  createDepartment: name => write('post', 'departments', { name }),
  updateDepartment: (id, data) => write('put', `departments/${id}`, data),
  createStaff: data => write('post', 'staff', data),
  updateStaff: (id, data) => write('put', `staff/${id}`, data),
  setStaffStatus: (id, isActive) => write('patch', `staff/${id}/status`, { isActive }),
};
