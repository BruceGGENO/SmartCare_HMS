import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import Workspace from '../components/ContractWorkspace';

const sections = [
  {
    key: 'appointments',
    title: 'Appointments',
    permission: 'portal.appointments.read',
    path: '/portal/appointments',
    id: 'id',
    columns: ['doctorName', 'department', 'scheduledAtUtc', 'status'],
    details: [
      {
        title: 'Appointment information',
        path: (r) => `/portal/appointments/${r.id}`,
        columns: ['doctorName', 'department', 'scheduledAtUtc', 'status'],
      },
    ],
  },
  {
    key: 'packages',
    title: 'Package balances',
    permission: 'portal.packages.read',
    path: '/portal/packages',
    id: 'packagePurchaseId',
    columns: ['name', 'sessionsPurchased', 'sessionsConsumed', 'sessionsRemaining'],
  },
  {
    key: 'history',
    title: 'History',
    permission: 'portal.history.read',
    path: '/portal/history',
    columns: [],
    details: [
      {
        title: 'Medications prescribed',
        path: () => '/portal/history',
        extract: (r) => r.prescriptions || [],
        columns: ['drugName', 'strength', 'dose', 'quantity', 'status', 'prescribedAtUtc', 'dispensedAtUtc'],
      },
      {
        title: 'Hospital visit timeline',
        path: () => '/portal/history',
        extract: (r) => r.appointments || [],
        columns: ['doctorName', 'department', 'scheduledAtUtc', 'checkedInAtUtc', 'calledAtUtc', 'completedAtUtc', 'status'],
      },
      {
        title: 'Released notes',
        path: () => '/portal/history',
        extract: (r) => r.notes || [],
        columns: ['authorName', 'createdAtUtc', 'body'],
      },
    ],
  },
];

export default function Portal() {
  const location = useLocation();
  const bookingConfirmed = Boolean(location.state?.bookingCode);
  return (
    <>
      {bookingConfirmed && (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          Appointment booked! Give your <strong>registered phone number</strong> at reception when you arrive to check in.
        </div>
      )}
      <Link
        to="/public-booking"
        className="inline-block bg-brand-600 text-white rounded-xl p-3 mb-4 font-semibold"
      >
        Book an appointment
      </Link>
      <Workspace
        title="Patient Self-Service Portal"
        description="Your appointments, packages and released notes"
        notice="When arriving at the hospital, give your registered phone number at reception to check in."
        sections={sections}
      />
    </>
  );
}
