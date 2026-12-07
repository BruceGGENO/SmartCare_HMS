import React from 'react';
import Workspace from '../components/ContractWorkspace';

const f = (key, type = 'text', optional = false, extra = {}) => ({ key, type, optional, ...extra });
const a = (label, permission, path, fields = [], when, body, method) => ({
  label,
  permission,
  path,
  fields,
  when,
  body,
  method,
});

const sections = [
  {
    key: 'wards',
    title: 'Wards',
    permission: 'beds.read',
    path: '/beds/wards',
    id: 'wardId',
    columns: ['wardId', 'name', 'code'],
  },
  {
    key: 'beds',
    title: 'Beds',
    permission: 'beds.read',
    path: '/beds',
    query: 'wardId',
    queryLabel: 'Filter by Ward ID (blank for all)',
    id: 'bedId',
    columns: ['bedId', 'wardName', 'code', 'status'],
    actions: [
      a(
        'Admit patient',
        'beds.assign',
        () => '/beds/admit',
        [
          f('patientId', 'number', false, {
            label: 'Patient',
            optionsUrl: '/patients',
            optionValue: 'patientId',
            optionLabel: (p) => `${p.fullName} (${p.mrn})`,
          }),
        ],
        (r) => r.status === 'Available',
        (b, r) => ({ patientId: Number(b.patientId), bedId: r.bedId })
      ),
    ],
  },
  {
    key: 'admissions',
    title: 'Admissions',
    permission: 'beds.read',
    path: '/beds/admissions',
    id: 'admissionId',
    columns: ['admissionId', 'patientId', 'patientName', 'bedCode', 'wardName', 'status'],
    actions: [
      a(
        'Transfer bed',
        'beds.assign',
        (r) => `/beds/admissions/${r.admissionId}/transfer`,
        [
          f('newBedId', 'number', false, {
            label: 'New Bed',
            optionsUrl: '/beds',
            optionValue: 'bedId',
            optionLabel: (b) => `${b.wardName} — ${b.code} (${b.status})`,
          }),
        ],
        (r) => r.status === 'Admitted',
        (b) => ({ newBedId: Number(b.newBedId) })
      ),
    ],
  },
  {
    key: 'visitorPasses',
    title: 'Visitor Passes',
    permission: 'beds.read',
    path: '/public-services/passes',
    id: 'passCode',
    columns: ['passCode', 'visitorName', 'patientName', 'wardName', 'bedCode', 'visitAtUtc', 'used'],
    actions: [
      a(
        'Verify & Admit Visitor',
        'beds.assign',
        (r) => `/public-services/verify-pass/${r.passCode}`,
        [],
        (r) => !r.used
      ),
    ],
  },
];

export default function Beds() {
  return (
    <Workspace
      title="Admission & Beds"
      description="Live ward inventory and patient bed admissions (Doctors & Nurses)"
      notice="Use Discharge Tracker to release beds after clearance."
      sections={sections}
    />
  );
}
