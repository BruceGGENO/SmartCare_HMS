import React from 'react';
import Workspace from '../components/ContractWorkspace';

const f = (key, type = 'text', optional = false, extra = {}) => ({ key, type, optional, ...extra });
const a = (label, permission, path, fields = [], when, body, method) => ({ label, permission, path, fields, when, body, method });

const sections = [
  {
    key: 'drugs',
    title: 'Drug catalogue',
    permission: 'pharmacy.read',
    path: '/pharmacy/drugs',
    id: 'drugId',
    columns: ['drugId', 'code', 'name', 'strength', 'stockQty'],
    actions: [
      a(
        'Create prescription',
        'pharmacy.prescribe',
        () => '/pharmacy/prescriptions',
        [
          f('patientId', 'number', false, {
            label: 'Patient (In Consultation)',
            optionsUrl: '/waiting/queue',
            optionFilter: (w) => w.status === 'Called',
            optionValue: 'patientId',
            optionLabel: (w) => `${w.patientName} (${w.patientMrn})`,
          }),
          f('dose'),
          f('quantity', 'number'),
        ],
        (r) => r.stockQty > 0,
        (b, r) => ({ ...b, patientId: Number(b.patientId), quantity: Number(b.quantity), drugId: r.drugId })
      ),
    ],
  },
  {
    key: 'prescriptions',
    title: 'Prescriptions',
    permission: 'pharmacy.read',
    path: '/pharmacy/prescriptions',
    query: 'patientId',
    id: 'prescriptionId',
    columns: ['prescriptionId', 'patientName', 'drugName', 'dose', 'quantity', 'status'],
    actions: [
      a(
        'Dispense prescription',
        'pharmacy.dispense',
        (r) => `/pharmacy/prescriptions/${r.prescriptionId}/dispense`,
        [],
        (r) => r.status === 'Active'
      ),
    ],
  },
];

export default function Pharmacy() {
  return (
    <Workspace
      title="Pharmacy"
      description="Drug stock, prescriptions and dispensing"
      notice="Dispensing uses the existing prescription and stock checks. Stock quantities are live. Review stock before dispensing; concurrent dispensing is guarded by the database."
      sections={sections}
    />
  );
}
