

export const PERMISSIONS = Object.freeze({
    AUDIT_READ: 'audit.read',
    OUTBOX_READ: 'outbox.read',
    DOCUMENTS_UPLOAD: 'documents.upload',
    DOCUMENTS_READ: 'documents.read',

    // Appointments
    APPOINTMENTS_READ: 'appointments.read',
    APPOINTMENTS_BOOK: 'appointments.book',
    APPOINTMENTS_RESCHEDULE: 'appointments.reschedule',
    APPOINTMENTS_CANCEL: 'appointments.cancel',
    APPOINTMENTS_CHECK_IN: 'appointments.checkin',
    APPOINTMENTS_PATIENTS_READ: 'appointments.patients.read',
    APPOINTMENTS_DOCTORS_READ: 'appointments.doctors.read',

    // Patient Portal
    PORTAL_APPOINTMENTS_READ: 'portal.appointments.read',
    PORTAL_HISTORY_READ: 'portal.history.read',
    PORTAL_PACKAGES_READ: 'portal.packages.read',
    PORTAL_OTP_LOGIN: 'portal.otp.login',

    // Patients and Electronic Health Records
    PATIENTS_READ: 'patients.read',
    PATIENTS_REGISTER: 'patients.register',
    PATIENTS_CLINICAL_READ: 'patients.clinical.read',
    PATIENTS_CLINICAL_WRITE: 'patients.clinical.write',
    PATIENTS_ICD_READ: 'patients.icd.read',

    // Billing
    BILLING_READ: 'billing.read',
    BILLING_CREATE: 'billing.create',
    BILLING_PAY: 'billing.pay',

    // Revenue
    REVENUE_READ: 'revenue.read',
    REVENUE_PURCHASE: 'revenue.purchase',
    REVENUE_CONSUME: 'revenue.consume',

    // Laboratory
    LAB_READ: 'lab.read',
    LAB_ORDER: 'lab.order',
    LAB_RESULT: 'lab.result',

    // Pharmacy
    PHARMACY_READ: 'pharmacy.read',
    PHARMACY_PRESCRIBE: 'pharmacy.prescribe',
    PHARMACY_DISPENSE: 'pharmacy.dispense',

    // Beds and Admissions
    BEDS_READ: 'beds.read',
    BEDS_ASSIGN: 'beds.assign',

    // Discharge
    DISCHARGE_READ: 'discharge.read',
    DISCHARGE_WRITE: 'discharge.write',

    // Waiting Room
    WAITING_READ: 'waiting.read',
    WAITING_MANAGE: 'waiting.manage',

    // Occupancy Forecasting
    FORECAST_READ: 'forecast.read',
});

export const ALL_PERMISSIONS = Object.freeze(
    Object.values(PERMISSIONS)
);
