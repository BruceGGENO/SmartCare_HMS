
import React from 'react';

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom';

import {
  AuthProvider,
  useAuth,
} from './services/AuthContext';

import {
  ROUTE_PERMISSIONS,
  canAccessRoute,
} from './config/routePermissions';

import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import Home from './pages/Home';
import Login from './pages/Login';
import Patients from './pages/Patients';
import Appointments from './pages/Appointments';
import Beds from './pages/Beds';
import WaitingRoom from './pages/WaitingRoom';
import Discharge from './pages/Discharge';
import Pharmacy from './pages/Pharmacy';
import Lab from './pages/Lab';
import Billing from './pages/Billing';
import Revenue from './pages/Revenue';
import Occupancy from './pages/Occupancy';
import Portal from './pages/Portal';
import Documents from './pages/Documents';
import Audit from './pages/Audit';
import PublicServices from './pages/PublicServices';
import AccessDenied from './pages/AccessDenied';
import Dashboard from './pages/Dashboard';

import AdminDirectory from './pages/admin/AdminDirectory';

const protectedPages = [
  { path: '/admin/staff', Component: () => <AdminDirectory module="staff" /> },
  { path: '/admin/departments', Component: () => <AdminDirectory module="departments" /> },
  { path: '/admin/users', Component: () => <AdminDirectory module="users" /> },
  { path: '/admin/roles', Component: () => <AdminDirectory module="roles" /> },
  { path: '/admin/permissions', Component: () => <AdminDirectory module="permissions" /> },

  { path: '/patients', Component: Patients },
  { path: '/appointments', Component: Appointments },
  { path: '/beds', Component: Beds },
  { path: '/waiting-room', Component: WaitingRoom },
  { path: '/discharge', Component: Discharge },
  { path: '/pharmacy', Component: Pharmacy },
  { path: '/lab', Component: Lab },
  { path: '/billing', Component: Billing },
  { path: '/revenue', Component: Revenue },
  { path: '/occupancy', Component: Occupancy },
  { path: '/portal', Component: Portal },
  { path: '/documents', Component: Documents },
  { path: '/audit', Component: Audit },
  { path: '/admin/public-services', Component: () => <PublicServices mode="manage" /> },
];


function DashboardRoute() {
  const { user } = useAuth();

  if (!canAccessRoute(user, '/dashboard')) {
    return (
      <Navigate
        to="/access-denied"
        replace
      />
    );
  }

  return <Dashboard />;
}


export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>

          {/* Public pages */}
          <Route path="/" element={<Home />} />
<Route path="/register" element={<PublicServices mode="register"/>}/>
<Route path="/public-booking" element={<PublicServices mode="book"/>}/>

          <Route
            path="/login"
            element={<Login />}
          />

          {/* Authenticated workstation */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >

            <Route
              path="/dashboard"
              element={<DashboardRoute />}
            />

            <Route
              path="/access-denied"
              element={<AccessDenied />}
            />

            {protectedPages.map(
              ({ path, Component }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    ROUTE_PERMISSIONS[path] ? (
                      <ProtectedRoute
                        permission={
                          ROUTE_PERMISSIONS[path]
                        }
                      >
                        <Component />
                      </ProtectedRoute>
                    ) : (
                      <Navigate
                        to="/access-denied"
                        replace
                      />
                    )
                  }
                />
              )
            )}

          </Route>

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
