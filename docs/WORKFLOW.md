# SmartCare HMS — System Workflow

This document describes the end-to-end operational, clinical, and administrative workflow of **SmartCare HMS** (single-project ASP.NET Core Web API with EF Core `ApiContext` + React frontend).

---

## 1. Hospital Setup (`Super Admin` & `Hospital Admin`)

1. **Super Admin** signs in (with Authenticator 6-digit TOTP MFA):
   - Creates user accounts in **User Management** (`/admin/users`).
   - Assigns roles and permissions in **Role & Permission Management** (`/admin/roles`).
   - Reviews security events in **Security Audit Trail** (`/audit`).
2. **Hospital Admin** signs in (with Authenticator 6-digit TOTP MFA):
   - Creates clinical and operational departments in **Departments** (`/admin/departments`, e.g., `Dermatology`, `Cardiology`, `General Medicine`).
   - Creates staff records linked to user accounts and departments in **Staff Management** (`/admin/staff`).
   - Publishes doctor consultation hours and specialties in **Public Services** (`/admin/public-services`).

---

## 2. Patient Registration & Appointment Booking

- **Public Self-Service:**
  - A new patient opens **Create Patient Account** from the home page, creates a login, and receives a Medical Record Number (**MRN**).
  - Patients with an existing hospital record can link their account using a reception-issued activation code.
  - Patients can browse specialists by specialty/department (e.g., `Cardiology`, `Dermatology`, `Orthopedics`) and book an appointment slot.
- **Walk-In Registration (`Receptionist`):**
  - Registers the patient in **Patients & EHR** (`/patients`) and books an appointment in **Appointments** (`/appointments`) with status `Booked`.

---

## 3. Reception Check-In → Waiting Room → Consultation

1. **Receptionist Check-In:**
   - On patient arrival, **Receptionist** enters the patient's **phone number** (or 8-character check-in code) in **Waiting Room Queue** (`/waiting-room`) or **Appointments** (`/appointments`) and clicks **Check In by Phone**.
   - Appointment status changes from `Booked` → `CheckedIn`, and the patient appears in **Waiting Room Queue**.
   - Dashboard updates **Waiting patients**.
2. **Doctor or Nurse Calls Patient:**
   - **Department Isolation:** **Doctors** and **Nurses** only see appointments, waiting queue items, and active patients belonging to **their own assigned department** (e.g., a `Dermatology` nurse sees `Dermatology` patients and assists `Dermatology` doctors, never `Cardiology`).
   - **Doctor** or **Nurse** opens **Waiting Room Queue** and clicks **Call patient** → status changes from `CheckedIn`/`InQueue` → `Called`.
   - Dashboard updates **Waiting patients** → **In consultation**.
   - The patient now appears in **Patients & EHR → Active Consultation** with clinical action buttons.

---

## 4. Clinical Care: Laboratory, Pharmacy, Beds & Discharge

### Clinical Consultation (`Doctor` & `Nurse`)
From **Patients & EHR → Active Consultation**, the Doctor or assisting Nurse can:
- Record **Allergy**
- Record **Diagnosis (ICD-10)**
- **Send to Lab** (creates a lab order)
- **Send to Pharmacy** (creates a prescription)
- **Admit to Bed** (assigns an available bed)
- View **History** (allergies and diagnoses)

### Laboratory (`Lab Technician`)
1. Opens **Laboratory & Radiology** (`/lab`).
2. Views pending orders (`Ordered`) and clicks **File result** to record result values and notes (`Ordered` → `Completed`).
3. Doctor/Nurse sees the patient under **In Lab / Results** in **Patients & EHR** and can proceed to prescribe medication.

### Pharmacy (`Pharmacist`)
1. Opens **Pharmacy & Stock** (`/pharmacy`).
2. Views active prescriptions (`Active`) and clicks **Dispense prescription** (atomically deducts drug stock).
3. When all active prescriptions for the patient are dispensed, their active appointment is automatically marked **`Completed`** (`CompletedAtUtc` recorded), and the patient is removed from the Doctor's and Nurse's active consultation/patient lists.

### Inpatient Admission & Discharge (`Doctor` & `Nurse`)
1. **Admit / Transfer:** In **Bed Orchestrator** (`/beds`), admit patients to available beds (`Available` → `Occupied`) or transfer between beds.
2. **Initiate Discharge:** In **Discharge Tracker** (`/discharge`), click **Initiate discharge** and select the admitted patient.
3. **Clearance Steps:** Complete all 3 steps:
   - `Clinical clearance`
   - `Medication reconciliation`
   - `Patient education & follow-up`
4. **Complete Discharge:** Click **Complete discharge** — marks the discharge case `Completed`, marks the admission `Discharged`, and frees the bed back to `Available`.

---

## 5. Patient Self-Service Portal (`Patient`)

Patients sign in to **Patient Micro-Portal** (`/portal`) to view:
- **Appointments:** Current appointment status (`Booked`, `CheckedIn`, `Called`, `Completed`).
- **History:**
  - **Medications prescribed** (drug name, strength, dose, quantity, status, prescribed & dispensed timestamps)
  - **Hospital visit timeline** (scheduled time, checked-in time, called-in time, completed/exit time, status)
  - **Released notes**
- **Package balances:** Remaining sessions on prepaid treatment packages.

---

## 6. Inpatient Visiting Flow (`Public Visitor` → `Ward Nurse`)

1. On the hospital home page, a friend/family member clicks **Visit a Patient**.
2. They enter:
   - **Patient full name** (plus optional **phone number** or **date of birth** to disambiguate if multiple admitted patients share the same name)
   - **Visitor full name**, **Visit date**, and **Visiting session** (`06:00–08:00`, `12:00–14:00`, `17:00–19:00`)
3. **Privacy & Capacity Rules:**
   - Only currently `Admitted` patients can be visited.
   - Maximum **2 active visitor passes per patient per day**.
   - Returns **only** the digital **Visit Pass reference** (`passCode`) and **Ward name** — never exposing patient diagnoses, MRN, or bed number.
4. **Ward Verification:** On arrival, the **Nurse** (or Doctor/Admin) opens **Bed Orchestrator → Visitor Passes** and clicks **Verify & Admit Visitor** (`Used` becomes `Yes`).

---

## 7. Activity & Work Reporting (`All Staff` & `Admins`)

- All staff roles can open **Activity & Reports** (`/documents`) to view:
  - Hospital-wide summary KPIs (Patients Registered, Consultations Completed, Lab Orders, Prescriptions Dispensed, Discharges Completed)
  - Searchable log of completed actions (Admins can toggle between **All Hospital** and **My Actions**; staff see **My Completed Activity Log**)
  - **Export CSV** and **Print Report** options.
