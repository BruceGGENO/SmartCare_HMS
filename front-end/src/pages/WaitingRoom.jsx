import React from 'react';
import Workspace from '../components/ContractWorkspace';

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
    key: 'queue',
    title: 'Queue',
    permission: 'waiting.read',
    path: '/waiting/queue',
    query: 'station',
    queryLabel: 'Filter by station (e.g. Doctor)',
    id: 'appointmentId',
    columns: [
      'appointmentId',
      'patientName',
      'doctorName',
      'department',
      'status',
      'calledAtUtc',
    ],
    actions: [
      a(
        'Call patient',
        'waiting.manage',
        (r) => `/waiting/appointments/${r.appointmentId}/call`,
        [],
        (r) => ['CheckedIn', 'InQueue'].includes(r.status)
      ),
    ],
  },
];

export default function WaitingRoom() {
  return (
    <Workspace
      title="Waiting Room"
      description="Live checked-in patient queue — call patients by name"
      notice="Patients appear here after reception checks them in by phone number."
      sections={sections}
    />
  );
}
