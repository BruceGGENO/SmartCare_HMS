# SmartCare Hospital Management System (HMS)

SmartCare HMS is a full-stack, role-based Hospital Management System that brings a hospital's patient, clinical and administrative services together on one secure platform.

**Live system:** [https://smartcare-hms-7vek.onrender.com/](https://smartcare-hms-7vek.onrender.com/)

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Features by Module](#2-features-by-module)
4. [Users, Roles and Permissions](#4-users-roles-and-permissions)
5. [System Architecture](#5-system-architecture)
6. [Data Flow and Process Diagrams](#6-data-flow-and-process-diagrams)
   - [6.1 End-to-end patient journey](#61-end-to-end-patient-journey)
   - [6.2 Login with optional MFA and token refresh](#62-login-with-optional-mfa-and-token-refresh)
   - [6.3 Booking and check-in](#63-booking-and-check-in)
   - [6.4 Prescribe and dispense](#64-prescribe-and-dispense)
   - [6.5 Appointment status lifecycle](#65-appointment-status-lifecycle)
   - [6.6 Inpatient stay and discharge](#66-inpatient-stay-and-discharge)
   - [6.7 Use cases](#67-use-cases)
7. [Database Design](#7-database-design)
8. [API Reference](#8-api-reference)
9. [Front-End Structure](#9-front-end-structure)
10. [Security Design](#10-security-design)
11. [Getting Started](#11-getting-started)
12. [Configuration Reference](#12-configuration-reference)
13. [Deployment](#13-deployment)
14. [Testing and Quality Audit](#14-testing-and-quality-audit)
    - [14.1 Testing tools](#141-testing-tools)
    - [14.2 End-to-end test scenario](#142-end-to-end-test-scenario)
    - [14.3 Lighthouse audit](#143-lighthouse-audit)
15. [How SmartCare Differs from Typical Hospital Management Systems](#15-how-smartcare-differs-from-typical-hospital-management-systems)
16. [Contribution Summary](#16-contribution-summary)
17. [Future Enhancements](#17-future-enhancements)
    - [17.1 Billing and payments (highest priority)](#171-billing-and-payments-highest-priority)
    - [17.2 Communication and notifications](#172-communication-and-notifications)
    - [17.3 Clinical depth](#173-clinical-depth)
    - [17.4 Pharmacy and inventory](#174-pharmacy-and-inventory)
    - [17.5 Analytics and planning](#175-analytics-and-planning)
    - [17.6 Patient experience](#176-patient-experience)
    - [17.7 Security and reliability](#177-security-and-reliability)
    - [17.8 Quality and integration](#178-quality-and-integration)

---

## 1. Project Overview

### The problem

Many hospitals in the region still run on paper records or on disconnected tools: one for appointments, another for the lab, another for pharmacy stock. This causes long waiting times, lost information between departments, stock-outs, and no clear record of who did what.

### What SmartCare does

SmartCare puts every department on one platform with one patient record. Each staff member signs in and sees only the tools their role allows. Every important action is written to an audit log.

### Technology stack

| Layer | Technology |
| :--- | :--- |
| Front-end | React 18, Vite 6, Tailwind CSS 4, React Router 7, Axios, Lucide icons, `qrcode.react` |
| Back-end | ASP.NET Core Web API on .NET 10 (C#), Entity Framework Core 10, Scalar / OpenAPI |
| Database | Microsoft SQL Server (schema in `database/scripts/01_schema.sql`) |
| Authentication | JWT bearer access tokens, rotating `HttpOnly` refresh cookie, TOTP multi-factor authentication for admins |
| Deployment | Docker and Docker Compose (`db`, `api`, `web` with an Nginx reverse proxy) |

### Repository layout

```text
SmartCare_HMS/
├── back-end/
│   ├── SmartCareHMS.slnx            Solution file (new .slnx format)
│   ├── Dockerfile
│   ├── Database/003_Totp.sql        TOTP table script
│   └── SmartCare.API/
│       ├── Controllers/             REST controllers (one per module)
│       ├── Data/ApiContext.cs       EF Core DbContext
│       ├── Models/
│       │   ├── Entities.cs          All database entities
│       │   ├── Requests/            Incoming request models
│       │   ├── Responses/           Outgoing response models
│       │   └── Constants/           AppRoles, AppPermissions
│       ├── Helpers/                 SecurityHelper, ControllerHelper, AppPermissions
│       ├── App_Data/uploads/        Uploaded documents (git-ignored contents)
│       └── Program.cs               Startup, auth, CORS, rate limiting
├── front-end/
│   ├── src/
│   │   ├── pages/                   One page per module (plus pages/admin)
│   │   ├── components/              Layout, ProtectedRoute, ui/, dashboard/
│   │   ├── services/                api.js, AuthContext, session, cache
│   │   ├── config/                  api, permissions, route permissions, dashboard
│   │   ├── contexts/                Accessibility and toast providers
│   │   ├── hooks/                   useApiHealth, useDashboardData
│   │   └── utils/                   formatters, token helpers, translations
│   ├── Dockerfile, nginx.conf, vite.config.js, .env.example
├── database/
│   ├── scripts/01_schema.sql        Full database schema
│   └── scripts/02_seed.sql          Reference data seed
├── docs/                            Project documentation and screenshots (docs/images)
├── postman/                         Postman collection
└── docker-compose.yml
```

---

## 2. Features by Module

| Module | What it does | Main roles |
| :--- | :--- | :--- |
| **Public portal** | Home page with quick actions, patient self-registration, public doctor listing, online appointment booking, visitor pass request | Visitors, Patients |
| **Authentication** | Username and password sign-in, account lockout, TOTP MFA for admins, silent session refresh, sign-out | Everyone |
| **Patients** | Register patients (MRN), search the patient list, record allergies (with severity), record ICD-10 diagnoses, ICD-10 lookup | Reception, Doctors, Nurses |
| **Appointments** | Book, reschedule and cancel appointments, doctor and slot conflict checks, 8-character check-in code, check-in by phone number or code | Reception, Doctors, Patients |
| **Waiting room** | Live queue of checked-in patients, move to a station, call a patient; doctors and nurses see their own department's queue | Nurses, Doctors, Reception |
| **Laboratory** | Test catalogue, order tests, file results, order status tracking (`Ordered` to `Completed`) | Doctors, Lab Technicians |
| **Pharmacy** | Drug catalogue with stock, prescribe (stock checked), dispense (stock deducted in one transaction) | Doctors, Pharmacists |
| **Beds and admissions** | Wards and beds, admit a patient to an available bed, transfer, free a bed, visitor codes and passes | Doctors, Nurses |
| **Discharge** | Start a discharge case with default steps, tick off steps, complete discharge, bed released automatically | Doctors, Nurses |
| **Occupancy forecast** | Projected bed occupancy for 1 to 30 days | Admins, Nurses |
| **Revenue and packages** | Prepaid treatment packages, session consumption, revenue summary and export | Admins |
| **Documents** | Upload (5 MB limit), metadata, download, activity report | Staff with document permissions |
| **Audit log** | Read-only list of recorded actions with actor, entity and outcome | Admins |
| **Administration** | Users, roles, role-permission mapping, departments, staff, doctor booking schedule | Super Admin, Hospital Admin |
| **Dashboard** | Role-aware summary cards, bed occupancy, appointment activity, recent activity | Any staff role |

> **Billing:** invoicing and payments are not part of the current version. They are the first planned enhancement (see [17.1](#171-billing-and-payments-highest-priority)).


---

## 4. Users, Roles and Permissions

Access is controlled by **permissions**, not by role names. A role is a bundle of permissions. The JWT carries one `permission` claim per permission the user holds, and every protected endpoint uses `[Authorize(Policy = "<permission>")]`.

### Roles

| Role | Typical responsibility |
| :--- | :--- |
| Super Admin | Full control, including roles and permissions. MFA required |
| Hospital Admin | Staff, departments, reports. MFA required |
| Doctor | Consultation, diagnoses, lab and pharmacy orders, admissions |
| Nurse | Queue, beds, discharge steps (scoped to own department) |
| Receptionist | Registration, appointments, check-in |
| Lab Technician | Lab orders and results |
| Pharmacist | Stock and dispensing |
| Billing Staff | Reserved for the planned billing module (no billing pages in the current version) |
| Patient | Own appointments, history and packages via the portal |

### Permission groups

| Group | Permission codes |
| :--- | :--- |
| Appointments | `appointments.read`, `.book`, `.reschedule`, `.cancel`, `.checkin`, `.patients.read`, `.doctors.read` |
| Patients | `patients.read`, `.register`, `.clinical.read`, `.clinical.write`, `.icd.read` |
| Portal | `portal.appointments.read`, `.history.read`, `.packages.read`, `.otp.login` |
| Lab | `lab.read`, `lab.order`, `lab.result` |
| Pharmacy | `pharmacy.read`, `.prescribe`, `.dispense` |
| Beds and discharge | `beds.read`, `beds.assign`, `discharge.read`, `discharge.write` |
| Waiting room and forecast | `waiting.read`, `waiting.manage`, `forecast.read` |
| Revenue | `revenue.read`, `revenue.manage` |
| Documents, audit, outbox | `documents.read`, `.upload`, `audit.read`, `outbox.read` |
| Administration | `users.*`, `roles.*`, `permissions.read`, `departments.*`, `staff.*` |

### How the front end uses permissions

`front-end/src/config/routePermissions.js` maps each route to the permission needed to open it. `ProtectedRoute` and `PermissionGate` hide pages and buttons the user may not use. The server still enforces every rule, so hiding a button is a convenience, not the security boundary.

---

## 5. System Architecture

SmartCare is a classic three-tier web application: a React single-page app, a single ASP.NET Core Web API project, and a SQL Server database. The API uses Entity Framework Core directly from its controllers.

```mermaid
flowchart TB
    subgraph Client["Browser: React + Vite SPA"]
        UI["Pages and components (Tailwind CSS)"]
        Ctx["AuthContext, in-memory session, route permissions"]
        Ax["Axios client: bearer token, auto refresh, GET cache"]
        UI --> Ctx --> Ax
    end

    subgraph Proxy["Nginx (Docker) or Vite dev proxy"]
        P["/api reverse proxy"]
    end

    subgraph Api["SmartCare.API (ASP.NET Core, .NET 10)"]
        MW["Pipeline: HTTPS redirect, CORS, rate limiter, JWT authentication, policy authorization"]
        Ctl["Controllers: Auth, Patients, Appointments, Waiting, Lab, Pharmacy, Beds, Discharge, Forecast, Revenue, Documents, Audit, Portal, PublicServices, Administration, Health"]
        Help["Helpers: SecurityHelper, ControllerHelper"]
        Ef["ApiContext (EF Core)"]
        MW --> Ctl
        Ctl --> Help
        Ctl --> Ef
    end

    subgraph Store["Storage"]
        Db[("SQL Server database")]
        Files["App_Data/uploads (documents)"]
    end

    Ax -- "HTTPS / JSON" --> P --> MW
    Ef --> Db
    Ctl --> Files
```

### Request pipeline (order in `Program.cs`)

1. HTTPS redirection (and HSTS outside Development)
2. CORS policy `SmartCareCors` (allowed origins from configuration, credentials allowed)
3. Rate limiter (`auth`: 10 requests/minute per IP; `public-services`: 30 requests/minute per IP)
4. JWT authentication
5. Authorization policies (one per permission code)
6. Controllers

### Design decisions

| Decision | Reason |
| :--- | :--- |
| Permission-based policies instead of role checks | Roles can be changed from the admin screen without redeploying |
| Short-lived access token kept in memory, refresh token in an `HttpOnly` cookie | Reduces the damage of script injection (XSS) |
| One audit helper called by every write endpoint | Every important action is traceable |
| Status columns as text (`Booked`, `Admitted`, ...) | Easy to read in the database and in reports |
| Transactions for dispensing and discharge completion | Stock and bed state never end up half-updated |

---

## 6. Data Flow and Process Diagrams

### 6.1 End-to-end patient journey

```mermaid
flowchart LR
    A["1. Register / Book online or at reception"] --> B["2. Check-in by phone number or code"]
    B --> C["3. Waiting-room queue"]
    C -->|"Patient called"| D["4. Doctor consultation"]
    D -->|"Allergies, ICD-10 diagnosis"| D
    D -->|"Tests needed"| E["5. Laboratory: order, then result"]
    E -->|"Result recorded"| D
    D -->|"Medication needed"| F["6. Pharmacy: prescribe, then dispense"]
    D -->|"Inpatient care"| G["7. Bed admission"]
    G --> H["8. Discharge case and steps"]
    F -->|"Last active prescription dispensed"| I["Appointment Completed"]
    H -->|"All steps done"| J["Bed released, admission Discharged"]
    A -.-> L[("Audit log: every write action")]
    D -.-> L
    F -.-> L
    H -.-> L
```

### 6.2 Login with optional MFA and token refresh

```mermaid
sequenceDiagram
    actor U as User
    participant W as React app
    participant A as AuthController
    participant D as SQL Server

    U->>W: Enter username and password
    W->>A: POST /api/auth/login
    A->>D: Load user, check lockout, verify PBKDF2 hash
    alt Super Admin or Hospital Admin
        A-->>W: mfaRequired (plus setup key on first use)
        U->>W: Enter 6-digit authenticator code
        W->>A: POST /api/auth/login/mfa
        A->>D: Decrypt TOTP secret, verify code
    end
    A->>D: Load roles and permissions, store hashed refresh token
    A-->>W: Access token (JSON) and refresh token (HttpOnly cookie)
    Note over W: Access token kept in memory only
    W->>A: Later: POST /api/auth/refresh (cookie sent automatically)
    A->>D: Revoke old refresh token, issue new pair (rotation)
    A-->>W: New access token and new cookie
```

### 6.3 Booking and check-in

```mermaid
sequenceDiagram
    actor P as Patient
    actor R as Receptionist
    participant W as React app
    participant A as API
    participant D as SQL Server

    P->>W: Choose doctor, date and time slot
    W->>A: POST /api/public-services/book (signed-in patient)
    A->>D: Check doctor is bookable and slot is free
    A->>D: Insert Appointment (Booked) with 8-character check-in code
    A-->>W: Appointment id and check-in code
    Note over P,R: On the day, the patient arrives at reception
    R->>W: Enter patient's phone number or code
    W->>A: POST /api/appointments/check-in
    A->>D: Find earliest Booked appointment, set CheckedIn, set queue entry time
    A-->>W: Appointment shown in waiting room
```

### 6.4 Prescribe and dispense

```mermaid
sequenceDiagram
    actor Dr as Doctor
    actor Ph as Pharmacist
    participant A as PharmacyController
    participant D as SQL Server

    Dr->>A: POST /api/pharmacy/prescriptions
    A->>D: Check patient and drug exist, check stock is enough
    A->>D: Insert Prescription (Active)
    Ph->>A: POST /api/pharmacy/prescriptions/{id}/dispense
    A->>D: BEGIN TRANSACTION
    A->>D: Re-check stock, subtract quantity, mark Dispensed
    A->>D: If no other Active prescription, mark patient's appointment Completed
    A->>D: COMMIT, then write audit entry
```

### 6.5 Appointment status lifecycle

```mermaid
stateDiagram-v2
    [*] --> Booked: Book (online or reception)
    Booked --> CheckedIn: Check-in by phone or code
    Booked --> Cancelled: Cancel (slot freed)
    CheckedIn --> InQueue: Enter waiting queue (station)
    CheckedIn --> Called: Call patient
    InQueue --> Called: Call patient
    Called --> Completed: Last active prescription dispensed
    Cancelled --> [*]
    Completed --> [*]
```

### 6.6 Inpatient stay and discharge

```mermaid
stateDiagram-v2
    [*] --> Admitted: Admit to an Available bed (bed becomes Occupied)
    Admitted --> Admitted: Transfer to another Available bed
    Admitted --> DischargeInProgress: Start discharge case with 3 default steps
    DischargeInProgress --> DischargeInProgress: Complete a step
    DischargeInProgress --> Discharged: Complete case (all steps done), bed set to Available
    Admitted --> Discharged: Free bed directly
    Discharged --> [*]
```

Default discharge steps created by the API: *Clinical clearance*, *Medication reconciliation*, *Patient education and follow-up*.

### 6.7 Use cases

```mermaid
flowchart LR
    Patient(["Patient"])
    Reception(["Receptionist"])
    Doctor(["Doctor"])
    Nurse(["Nurse"])
    Lab(["Lab Technician"])
    Pharm(["Pharmacist"])
    Admin(["Hospital / Super Admin"])

    subgraph HMS["SmartCare HMS"]
        U1["Register and book appointment"]
        U2["View own appointments, history, packages"]
        U3["Register patient and check in"]
        U4["Manage queue, beds and discharge"]
        U5["Diagnose, record allergies, order tests, prescribe"]
        U6["Record lab results"]
        U7["Dispense medication and track stock"]
        U8["Manage staff, roles, permissions, revenue and audit"]
    end

    Patient --> U1
    Patient --> U2
    Reception --> U3
    Nurse --> U4
    Doctor --> U5
    Doctor --> U4
    Lab --> U6
    Pharm --> U7
    Admin --> U8
```

---

## 7. Database Design

The schema is in `database/scripts/01_schema.sql`. The EF Core model is defined in `Models/Entities.cs` and `Data/ApiContext.cs`.

### Table groups

| Group | Tables |
| :--- | :--- |
| Security and identity | `User`, `Role`, `Permission`, `RolePermission`, `UserRole`, `UserTotp`, `RefreshToken`, `OtpChallenge` |
| Organisation | `Department`, `Staff`, `DoctorProfile` |
| Patients and clinical | `Patient`, `PatientActivation`, `PatientAllergy`, `IcdCode`, `PatientDiagnosis`, `ReleasedClinicalNote` |
| Scheduling | `Appointment` (includes queue columns) |
| Laboratory | `LabTest`, `LabOrder` |
| Pharmacy | `Drug`, `Prescription` |
| Inpatient | `Ward`, `Bed`, `Admission`, `DischargeCase`, `DischargeStep`, `VisitAuthorization`, `VisitorPass` |
| Revenue | `PrepaidPackage`, `PackageUsage`, `TreatmentPackage` |
| Platform | `Document`, `AuditLog`, `Outbox` |

### Entity relationship diagram (core tables)

```mermaid
erDiagram
    USER ||--o{ USERROLE : "has"
    ROLE ||--o{ USERROLE : "assigned in"
    ROLE ||--o{ ROLEPERMISSION : "grants"
    PERMISSION ||--o{ ROLEPERMISSION : "granted by"
    USER ||--o| USERTOTP : "has MFA secret"
    USER ||--o{ REFRESHTOKEN : "owns"
    DEPARTMENT ||--o{ STAFF : "employs"
    USER ||--o| STAFF : "linked to"
    USER ||--o| DOCTORPROFILE : "has schedule"
    USER ||--o| PATIENT : "portal account"
    PATIENT ||--o{ APPOINTMENT : "books"
    USER ||--o{ APPOINTMENT : "doctor for"
    PATIENT ||--o{ PATIENTALLERGY : "has"
    PATIENT ||--o{ PATIENTDIAGNOSIS : "diagnosed with"
    ICDCODE ||--o{ PATIENTDIAGNOSIS : "coded as"
    PATIENT ||--o{ LABORDER : "has"
    LABTEST ||--o{ LABORDER : "ordered as"
    PATIENT ||--o{ PRESCRIPTION : "receives"
    DRUG ||--o{ PRESCRIPTION : "prescribed as"
    WARD ||--o{ BED : "contains"
    PATIENT ||--o{ ADMISSION : "admitted as"
    BED ||--o{ ADMISSION : "occupied by"
    ADMISSION ||--o{ DISCHARGECASE : "ends with"
    DISCHARGECASE ||--o{ DISCHARGESTEP : "has steps"
    ADMISSION ||--o{ VISITORPASS : "visited via"
    ADMISSION ||--o{ VISITAUTHORIZATION : "authorises"
    PATIENT ||--o{ PREPAIDPACKAGE : "buys"
    PREPAIDPACKAGE ||--o{ PACKAGEUSAGE : "consumed by"
```

### Reference data loaded by `02_seed.sql`

| Data | Content |
| :--- | :--- |
| Roles | The nine roles listed in section 4 |
| Permissions | All permission codes; Super Admin receives all of them |
| Departments | General Medicine, Cardiology, Pediatrics, Neurology, Orthopedics, Dermatology, Emergency and Trauma, Laboratory and Diagnostics, Pharmacy, Administration and Reception |
| Lab tests | CBC, CMP, CRP, UA, CXR |
| Drugs | Amoxicillin, Paracetamol, Ibuprofen, Metformin, Omeprazole (with starting stock) |
| Wards and beds | General Ward A (3 beds), ICU (2 beds), Maternity (2 beds) |
| ICD-10 codes | 10 common diagnosis codes |

---

## 8. API Reference

Base path: `/api`. Interactive documentation (Scalar) is available in Development at `/scalar`.

| Controller | Route | Endpoints (method and path) | Permission |
| :--- | :--- | :--- | :--- |
| Health | `/api/health` | `GET /` | Anonymous |
| Auth | `/api/auth` | `POST login`, `POST login/mfa`, `POST refresh` (anonymous, rate limited); `GET me`, `POST logout` (signed in) | none / signed in |
| Patients | `/api/patients` | `GET /`, `GET /{id}`, `GET icd`, `POST /`, `GET/POST /{id}/allergies`, `GET/POST /{id}/diagnoses` | `patients.*` |
| Appointments | `/api/appointments` | `GET /`, `GET /{id}`, `GET patients`, `GET doctors`, `POST /`, `PUT /{id}/reschedule`, `POST /{id}/cancel`, `POST check-in` | `appointments.*` |
| Waiting | `/api/waiting` | `GET queue`, `POST appointments/{id}/enter`, `POST appointments/{id}/call` | `waiting.read`, `waiting.manage` |
| Lab | `/api/lab` | `GET tests`, `GET orders`, `GET orders/{id}`, `POST orders`, `POST orders/{id}/result` | `lab.read`, `lab.order`, `lab.result` |
| Pharmacy | `/api/pharmacy` | `GET drugs`, `GET prescriptions`, `GET prescriptions/{id}`, `POST prescriptions`, `POST prescriptions/{id}/dispense` | `pharmacy.*` |
| Beds | `/api/beds` | `GET /`, `GET wards`, `GET admissions`, `GET admissions/{id}`, `POST admit`, `POST admissions/{id}/transfer`, `POST admissions/{id}/free` | `beds.read`, `beds.assign` |
| Discharge | `/api/discharge` | `GET /`, `GET /{id}`, `POST /`, `POST steps/{stepId}/complete`, `POST /{id}/complete` | `discharge.read`, `discharge.write` |
| Forecast | `/api/forecast` | `GET occupancy?days=1..30` | `forecast.read` |
| Revenue | `/api/revenue` | `GET summary`, `GET packages`, `GET packages/{id}`, `GET usages`, `GET export`, `POST packages`, `POST packages/{id}/consume` | `revenue.read`, `revenue.manage` |
| Documents | `/api/documents` | `GET report`, `POST /` (upload), `GET /{id}`, `GET /{id}/download` | `documents.*` |
| Audit | `/api/audit` | `GET /` | `audit.read` |
| Portal | `/api/portal` | `GET appointments`, `GET appointments/{id}`, `GET history`, `GET packages` | `portal.*` |
| Public services | `/api/public-services` | `GET doctors`, `POST register`, `POST visit` (anonymous); `POST doctors`, `POST activation/{id}`, `POST book`, `POST visit-code/{id}`, `GET passes`, `POST verify-pass/{id}` (permission based) | mixed, rate limited |
| Administration | `/api/admin` | Users, roles, role-permissions, departments and staff: list, create, update, status, password reset, role assignment | `users.*`, `roles.*`, `departments.*`, `staff.*` |

Common responses: `400` validation problem, `401` not signed in, `403` missing permission, `409` business-rule conflict (for example a taken slot or insufficient stock), `423` account locked, `429` rate limit exceeded.

---

## 9. Front-End Structure

### Pages and routes

| Route | Page | Permission required |
| :--- | :--- | :--- |
| `/`, `/register`, `/public-booking` | Home, patient registration, public booking | Public |
| `/login` | Sign-in (with MFA step) | Public |
| `/dashboard` | Dashboard | Any dashboard source permission |
| `/patients` | Patients and clinical care | `patients.read` |
| `/appointments` | Appointments and check-in | `appointments.read` |
| `/waiting-room` | Waiting room queue | `waiting.read` |
| `/lab` | Laboratory | `lab.read` |
| `/pharmacy` | Pharmacy | `pharmacy.read` |
| `/beds` | Beds and admissions | `beds.read` |
| `/discharge` | Discharge | `discharge.read` |
| `/occupancy` | Occupancy forecast | `forecast.read` |
| `/portal` | Patient portal | `portal.appointments.read` |
| `/documents` | Documents | `documents.read` |
| `/audit` | Audit log | `audit.read` |
| `/admin/staff`, `/admin/departments`, `/admin/users`, `/admin/roles`, `/admin/permissions` | Administration | matching `*.read` permission |
| `/admin/public-services` | Doctor online-booking schedule | `staff.update` |

### How the front end talks to the API (`src/services/api.js`)

- All requests go through one Axios instance with `withCredentials` so the refresh cookie is sent.
- Before each call the token expiry is checked; an expired token triggers one shared refresh request.
- A `401` response triggers one refresh and retry; if refresh fails the session is cleared and a `smartcare:session-expired` event is fired.
- Identical in-flight `GET` requests are shared; successful `GET` responses are cached and the cache is cleared for a path after any `POST`, `PUT`, `PATCH` or `DELETE` to it. Pass `skipCache: true` to force fresh data.
- Public endpoints (login, register, doctor list, visit) never send the bearer token.

### Other front-end features

- Dashboard configured for the Kigali time zone, `en-RW` (`dashboard.config.js`).
- Accessibility controls and theme handling (`AccessibilityContext`, `AccessibilityControls`).
- Reusable UI parts: `StatusBadge`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `PageLoader`, `ErrorBoundary`, toast notifications.
- Home-page text translations in `utils/homeTranslations.js`.
- API health indicator that pauses when idle (`useApiHealth`, `ApiConnectionStatus`).

---

## 10. Security Design

| Control | Detail |
| :--- | :--- |
| Password storage | PBKDF2-SHA256, 100,000 iterations, 16-byte random salt, constant-time comparison |
| Account lockout | 5 failed attempts lock the account for 15 minutes (HTTP 423) |
| Multi-factor authentication | RFC 6238 TOTP (30-second steps, one step of drift allowed) required for Super Admin and Hospital Admin; secrets are encrypted with AES-GCM before storage |
| Access token | JWT signed with HMAC-SHA256, validated for issuer, audience, signature and lifetime (15 minutes by default through configuration) |
| Refresh token | 32 random bytes, only the SHA-256 hash is stored, rotated on every refresh, `HttpOnly`, `SameSite=Lax`, `Secure` outside Development, 7-day lifetime |
| Authorization | One policy per permission; every protected endpoint declares its policy |
| Department scoping | Nurses and doctors see only their own department's waiting queue |
| Rate limiting | Per IP: login endpoints 10/minute, public-services endpoints 30/minute |
| CORS | Allowed origins from configuration only |
| SQL injection | EF Core parameterised queries |
| Audit trail | `AuditLog` records action, entity, actor and outcome for writes and for login outcomes |
| One-time codes | Activation and visit codes are stored as SHA-256 hashes with expiry (3 days and 2 days) |

---

## 11. Getting Started

### Prerequisites

| Tool | Version |
| :--- | :--- |
| Visual Studio 2022 (17.13 or newer) or Visual Studio 2026, with the ASP.NET workload | needed to open the `.slnx` file |
| .NET SDK | 10.0 |
| Node.js | 18 or newer (20 or 22 recommended) |
| SQL Server | Express, Developer or a Docker container |
| SQL Server Management Studio or `sqlcmd` | to run the scripts |

### Step 1: Get the code

```bash
git clone https://github.com/BruceGGENO/SmartCare_HMS.git
cd SmartCare_HMS
git checkout -b feature/your-branch-name
```

### Step 2: Create the database

1. In SSMS, create an empty database, for example `SmartCareHMS`.
2. Open `database/scripts/01_schema.sql`, make sure the correct database is selected, and run it.
3. Open `database/scripts/02_seed.sql`. **The first line is `USE [SmartCareHMS_Arthur];`; change it to your database name**, then run it.

### Step 3: Configure the API

1. In `back-end/SmartCare.API`, copy `appsettings.Development.json.example` to `appsettings.Development.json`.
2. Set `ConnectionStrings:DefaultConnection` to your server and database.
3. Set `Jwt:SigningKey` to a random string of at least 32 characters.
4. Do not commit real secrets. `appsettings.Development.json` should stay local.

### Step 4: Run the API

In Visual Studio: open `back-end/SmartCareHMS.slnx`, set `SmartCare.API` as the start-up project and press **F5**. Or from a terminal:

```bash
cd back-end
dotnet restore
dotnet run --project SmartCare.API
```

Open `/scalar` on the API's address to try the endpoints. Check `Properties/launchSettings.json` for the exact port.

### Step 5: Run the front end

```bash
cd front-end
cp .env.example .env
npm install
npm run dev
```

The app opens at `http://localhost:5173`. In development Vite forwards `/api` to the target set in `vite.config.js` (`https://localhost:7051`). If your API runs on a different port, change that target.

### Step 6: Create the first administrator

Insert a Super Admin user in the `User` table (password hash and salt generated with `SecurityHelper.HashPassword`) and add a matching row in `UserRole` with the role `Super Admin`. On first sign-in the administrator is shown an authenticator setup key: add it to Microsoft Authenticator or Google Authenticator, then enter the 6-digit code.

### Step 7: Assign permissions to roles

Sign in as Super Admin and use **Admin, Roles** to map permissions to Doctor, Nurse, Receptionist and the other roles.

---

## 12. Configuration Reference

| Setting | Where | Meaning |
| :--- | :--- | :--- |
| `ConnectionStrings:DefaultConnection` | `appsettings*.json` / environment | SQL Server connection string (required) |
| `Jwt:SigningKey` | `appsettings*.json` / environment | Secret for tokens and TOTP secret encryption (required, 32+ characters) |
| `Jwt:Issuer`, `Jwt:Audience` | same | Defaults `SmartCare.API` and `SmartCare.Clients` |
| `Jwt:AccessTokenMinutes` | same | Access token lifetime in minutes (15 in `appsettings.json`) |
| `Jwt:RefreshTokenDays` | same | Refresh token lifetime (default 7) |
| `Cors:AllowedOrigins` | same | Allowed front-end origins |
| `FileStorage:RootPath` | same | Upload folder (default `App_Data/uploads`) |
| `FileStorage:MaxFileBytes` | same | Upload limit (default 5 MB) |
| `VITE_API_URL` | `front-end/.env` | API base URL (default `/api`) |
| `MSSQL_SA_PASSWORD`, `JWT_SIGNING_KEY`, `FRONTEND_ORIGIN` | root `.env` for Docker | Docker Compose secrets |

---

## 13. Deployment

SmartCare is hosted on Render and available at [https://smartcare-hms-7vek.onrender.com/](https://smartcare-hms-7vek.onrender.com/).

### Docker Compose

```bash
# create .env in the repository root (never commit it)
# MSSQL_SA_PASSWORD=<strong password>
# JWT_SIGNING_KEY=<random 32+ characters>
# FRONTEND_ORIGIN=http://localhost:8088
docker compose up -d --build
```

| Service | Image or build | Port |
| :--- | :--- | :--- |
| `db` | SQL Server 2022 | 1433 |
| `api` | `back-end/Dockerfile` (.NET 10) | 8080 |
| `web` | `front-end/Dockerfile` (Vite build served by Nginx, `/api/` proxied to `api`) | 8088 |

The database container starts empty. Run `01_schema.sql` and `02_seed.sql` against it before first use, and create the first administrator as in Step 6.

### PaaS (Render, Railway, Azure, etc.)

- API: deploy `back-end/Dockerfile` with `ASPNETCORE_ENVIRONMENT=Production`, `ConnectionStrings__DefaultConnection`, `Jwt__SigningKey` and `Cors__AllowedOrigins__0`.
- Front end: deploy the static build (`npm run build`) with `VITE_API_URL=https://<api-host>/api`.

---

## 14. Testing and Quality Audit

### 14.1 Testing tools

- `postman/SmartCare_Auth.postman_collection.json`: health, login, current user, OTP and outbox requests.
- `back-end/SmartCare.API/SmartCare.API.http`: requests runnable from Visual Studio.
- Scalar UI at `/scalar` in Development.
- `npm run build` in `front-end/` to confirm the front end compiles.

### 14.2 End-to-end test scenario

1. Sign in as Super Admin with the authenticator code.
2. Register a patient, then book an appointment.
3. Check the patient in by phone number and call them from the waiting room.
4. Add an allergy and an ICD-10 diagnosis; order a lab test and file the result.
5. Prescribe a drug and dispense it; confirm the stock decreased.
6. Admit the patient to a bed, start a discharge case, complete all steps, confirm the bed becomes available.
7. Open the audit log and confirm every step was recorded.

### 14.3 Lighthouse audit

Results for the live sign-in page, [https://smartcare-hms-7vek.onrender.com/login](https://smartcare-hms-7vek.onrender.com/login):

| Category | Score |
| :--- | :--- |
| Performance | 100 |
| Accessibility | 93 |
| Best Practices | 100 |
| SEO | 91 |

| Metric | Result |
| :--- | :--- |
| First Contentful Paint | 0.4 s |
| Largest Contentful Paint | 0.4 s |
| Total Blocking Time | 0 ms |
| Cumulative Layout Shift | 0 |
| Speed Index | 0.6 s |

<img width="1600" height="909" alt="Lighthouse report for the sign-in page" src="https://github.com/user-attachments/assets/835c7100-8676-4ac6-b94e-12368ed442f2" />

---

## 15. How SmartCare Differs from Typical Hospital Management Systems

Well-known open-source systems such as OpenMRS, OpenEMR and Bahmni are powerful, but they are large, take specialist effort to install and customise, and are often built around a clinic or national programme rather than a single hospital's day-to-day flow. SmartCare makes the following design choices.

| Common gap in typical systems | SmartCare approach |
| :--- | :--- |
| Heavy installation and many moving parts | One API, one SPA, one database, Docker Compose |
| Permissions fixed in code | Permission-based policies; roles and mappings editable by Super Admin in the app |
| Weak patient-facing access | Public registration, online booking, patient portal, visitor passes |
| Reception check-in needs scanning or IDs | Check-in by registered phone number or short 8-character code |
| Queue invisible to staff | Live waiting-room queue by department and station |
| Capacity planning done by guesswork | Occupancy forecast from current beds and booked appointments |
| Departments hand off informally | Statuses link every step: check-in, queue, consultation, lab, pharmacy, admission, discharge |
| Unclear who changed what | Central audit log with actor, entity and outcome |
| Privileged accounts protected by password only | TOTP multi-factor authentication for Super Admin and Hospital Admin |
| Local context ignored | Kigali time zone, RWF currency, locale and translated home page |

---

## 16. Contribution Summary

### Team and responsibilities

| Team member | Role |
| :--- | :--- |
| Mukunzi Jonathan | Team Leader and Back-end Lead |
| Mugeni Raissa | Database Developer and QA Lead |
| Geno Bruce | Front-end Lead |
| Cyitatire Uwonizeye Arthur | Front-end Developer |
| Ntarindwa Mugisha Elvin | Database Developer |

### What each area delivered

| Area | Delivered | Owner(s) |
| :--- | :--- | :--- |
| Back-end | Authentication with MFA and refresh tokens, 16 controllers, permission policies, rate limiting, audit helper, business rules for booking, queue, pharmacy, beds and discharge | Back-end Lead |
| Database | SQL Server relational schema, reference data seed, keys and constraints | Database Developers |
| Front end | React SPA with role-aware navigation, all module pages, session handling with automatic refresh, response caching, dashboard, admin screens, accessible UI components | Front-end Lead and Developer |
| QA | Postman collection, manual smoke testing | QA Lead |
| Data access | Entity Framework Core model and context (`ApiContext`, `Entities.cs`) used by all controllers | Team |

---

## 17. Future Enhancements

The items below are planned or proposed improvements, ordered by priority. They are not committed to a delivery date.

### 17.1 Billing and payments (highest priority)

SmartCare tracks the whole clinical journey but does not yet charge for it. A billing module would close that gap.

| Capability | Description |
| :--- | :--- |
| Itemised invoices | Automatically gather charges from consultations, lab orders, dispensed drugs and bed days into one invoice per visit or admission |
| Payments | Record payments in RWF by cash, mobile money or card, with partial payments and a running balance |
| Insurance | Split an invoice between the insurer (for example Mutuelle de Santé or RSSB) and the patient's co-payment |
| Receipts | Printable and downloadable receipts and statements |
| Workflow links | Optionally require a settled balance before pharmacy dispensing, and add billing clearance as a discharge step |
| Reporting | Feed paid invoices into the existing Revenue summary and export |
| Access control | New permissions such as `billing.read`, `billing.create` and `billing.pay`, assigned to the existing Billing Staff role |

### 17.2 Communication and notifications

| Enhancement | Benefit |
| :--- | :--- |
| Email and SMS through the `Outbox` queue | Appointment confirmations, reminders and visit codes reach patients automatically |
| "Your turn is near" messages from the waiting room | Shorter waits at the reception desk |
| Password reset and account notifications | Less admin work and safer account recovery |

### 17.3 Clinical depth

| Enhancement | Benefit |
| :--- | :--- |
| Vital signs and nursing notes | A more complete patient record |
| Treatment plans and printable prescriptions | Continuity of care and clearer hand-over |
| Lab sample tracking, result verification and reference ranges | Safer, auditable lab results |
| Emergency triage with priority levels | Urgent patients are seen first |
| Telemedicine (video or chat consultations) | Follow-up visits without travel |

### 17.4 Pharmacy and inventory

| Enhancement | Benefit |
| :--- | :--- |
| Low-stock alerts and reorder suggestions | Fewer stock-outs |
| Batch numbers and expiry-date tracking | Expired drugs are never dispensed |
| Stock for medical supplies, not only drugs | Whole-hospital inventory control |

### 17.5 Analytics and planning

| Enhancement | Benefit |
| :--- | :--- |
| Occupancy forecasting from historical admission data | More accurate bed planning than today's projection |
| Waiting-time analytics and bottleneck reports | Shows where patients wait longest |
| Exportable PDF and Excel reports for each module | Ready for management and regulators |
| Staff shift scheduling | Rosters matched to expected demand |

### 17.6 Patient experience

| Enhancement | Benefit |
| :--- | :--- |
| Full French and Kinyarwanda interface (today only the home page is translated) | Usable by more patients and staff |
| Document search and browsing in the Documents module | Staff can find uploaded files without an ID |
| QR visit pass and downloadable records in the patient portal | Faster check-in and self-service |
| Online payment of invoices in the portal | Less queuing at the cashier |
| Installable mobile web app (PWA) with limited offline support | Works on weak connections |

### 17.7 Security and reliability

| Enhancement | Benefit |
| :--- | :--- |
| HTTP security headers (content security policy, frame protection) | Stronger protection against injected scripts |
| Avoid caching patient data in the browser's session storage | Less patient data left in the browser |
| Server-side pagination on large lists | Stays fast as data grows |
| Database backup and restore plan, and health monitoring | Recovery from failures |
| Audit-log retention and export | Compliance and investigations |

### 17.8 Quality and integration

| Enhancement | Benefit |
| :--- | :--- |
| Automated unit and integration tests | Catch regressions before release |
| Continuous integration (build and test on every pull request) | Safer collaboration |
| HL7 FHIR-compatible API | Data exchange with other health information systems |
