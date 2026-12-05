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
    key: 'cases',
    title: 'Discharge cases',
    permission: 'discharge.read',
    path: '/discharge',
    id: 'dischargeId',
    detailsLabel: 'Clearance Steps',
    columns: ['dischargeId', 'admissionId', 'patientName', 'status', 'createdAtUtc'],
    filterRows: (r, { user }) =>
      r.status !== 'Completed' || (user?.roles || []).includes('Super Admin'),
    create: [
      a(
        'Initiate discharge',
        'discharge.write',
        () => '/discharge',
        [
          f('admissionId', 'number', false, {
            label: 'Admitted Patient',
            optionsUrl: '/beds/admissions?status=Admitted',
            optionValue: 'admissionId',
            optionLabel: (ad) =>
              `${ad.patientName} — ${ad.wardName} / ${ad.bedCode} (#${ad.admissionId})`,
          }),
        ],
        undefined,
        (b) => ({ admissionId: Number(b.admissionId) })
      ),
    ],
    actions: [
      a(
        'Complete discharge',
        'discharge.write',
        (r) => `/discharge/${r.dischargeId}/complete`,
        [],
        (r) => r.status === 'InProgress'
      ),
    ],
    details: [
      {
        title: 'Clearance steps',
        path: (r) => `/discharge/${r.dischargeId}`,
        extract: (r) => r.steps || [],
        columns: ['stepName', 'isComplete', 'completedAtUtc'],
        actions: [
          a(
            'Complete step',
            'discharge.write',
            (r) => `/discharge/steps/${r.dischargeStepId}/complete`,
            [],
            (r) => !r.isComplete
          ),
        ],
      },
    ],
  },
];

export default function Discharge() {
  return (
    <Workspace
      title="Discharge Management"
      description="Admission clearance and bed release"
      notice="How to discharge: 1) Click 'Initiate discharge' and select the admitted patient. 2) Click 'Clearance Steps' and complete every step. 3) Click 'Complete discharge' to release their bed."
      sections={sections}
    />
  );
}
