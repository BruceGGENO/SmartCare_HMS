import React from 'react';
import Workspace from '../components/ContractWorkspace';

const f = (key, type = 'text', optional = false, extra = {}) => ({ key, type, optional, ...extra });
const a = (label, permission, path, fields = [], when, body, method) => ({ label, permission, path, fields, when, body, method });

const sections = [
  {
    key: 'tests',
    title: 'Test catalogue',
    permission: 'lab.read',
    path: '/lab/tests',
    id: 'labTestId',
    columns: ['labTestId', 'code', 'name', 'specimen'],
    actions: [
      a(
        'Order test',
        'lab.order',
        () => '/lab/orders',
        [
          f('patientId', 'number', false, {
            label: 'Patient (In Consultation)',
            optionsUrl: '/waiting/queue',
            optionFilter: (w) => w.status === 'Called',
            optionValue: 'patientId',
            optionLabel: (w) => `${w.patientName} (${w.patientMrn})`,
          }),
        ],
        undefined,
        (b, r) => ({ ...b, patientId: Number(b.patientId), labTestId: r.labTestId })
      ),
    ],
  },
  {
    key: 'orders',
    title: 'Lab orders',
    permission: 'lab.read',
    path: '/lab/orders',
    query: 'patientId',
    id: 'labOrderId',
    columns: ['labOrderId', 'patientName', 'testName', 'status', 'resultValue', 'resultNotes', 'orderedAtUtc'],
    actions: [
      a(
        'File result',
        'lab.result',
        (r) => `/lab/orders/${r.labOrderId}/result`,
        [f('resultValue'), f('resultNotes', 'text', true)],
        (r) => r.status === 'Ordered'
      ),
    ],
  },
];

export default function Lab() {
  return (
    <Workspace
      title="Laboratory & Radiology"
      description="Test catalogue, orders and filed results"
      notice="Sample-stage tracking and independent result verification are not implemented by the current API."
      sections={sections}
    />
  );
}
