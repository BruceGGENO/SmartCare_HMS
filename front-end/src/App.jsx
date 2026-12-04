
import React, { Suspense, lazy } from 'react';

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
import { AccessibilityProvider } from './contexts/AccessibilityContext';

import {
  ROUTE_PERMISSIONS,
  canAccessRoute,
} from './config/routePermissions';

import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import Home from './pages/Home';
import Login from './pages/Login';
import AccessDenied from './pages/AccessDenied';

const Patients = lazy(() => import('./pages/Patients'));
const Appointments = lazy(() => import('./pages/Appointments'));
const Beds = lazy(() => import('./pages/Beds'));
const WaitingRoom = lazy(() => import('./pages/WaitingRoom'));
const Discharge = lazy(() => import('./pages/Discharge'));
const Pharmacy = lazy(() => import('./pages/Pharmacy'));
const Lab = lazy(() => import('./pages/Lab'));
const Billing = lazy(() => import('./pages/Billing'));
const Revenue = lazy(() => import('./pages/Revenue'));
const Occupancy = lazy(() => import('./pages/Occupancy'));
const Portal = lazy(() => import('./pages/Portal'));
const Documents = lazy(() => import('./pages/Documents'));
const Audit = lazy(() => import('./pages/Audit'));
const PublicServices = lazy(() => import('./pages/PublicServices'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const AdminDirectory = lazy(() => import('./pages/admin/AdminDirectory'));

const protectedPages = [
  { path: '/admin/staff', Component: () => <AdminDirectory module="staff" /> },
  { path: '/admin/departments', Component: () => <AdminDirectory module="departments" /> },
  { path: '/admin/users', Component: () => <AdminDirectory module="users" /> },
  { path: '/admin/roles', Component: () => <AdminDirectory module="roles" /> },
  { path: '/admin/permissions', Component: () => <AdminDirectory module="roles" /> },

  { path: '/patients', Component: Patients },
  { path: '/appointments', Component: Appointments },
  { path: '/beds', Component: Beds },
  { path: '/waiting-room', Component: WaitingRoom },
  { path: '/discharge', Component: Discharge },
  { path: '/pharmacy', Component: Pharmacy },
  { path: '/lab', Component: Lab },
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
    <AccessibilityProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading module...</div>}>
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
          </Suspense>
        </BrowserRouter>
    </AuthProvider>
    </AccessibilityProvider>
  );
}
