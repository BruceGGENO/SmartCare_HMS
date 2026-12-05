# SmartCare Hospital Management System (HMS)

**SmartCare HMS** is a full-stack, role-based Hospital Management System designed for end-to-end clinical, operational, and patient workflows—from public appointment booking and phone-number check-in to laboratory orders, pharmacy dispensing, inpatient bed admissions, and multi-department discharge clearance.

---

## Table of Contents
- [Technology Stack](#technology-stack)
- [Architecture Overview](#architecture-overview)
- [How the System Works (End-to-End Flow)](#how-the-system-works-end-to-end-flow)
- [Security & Access Control](#security--access-control)
- [UX & Accessibility Highlights](#ux--accessibility-highlights)
- [Project Structure](#project-structure)
- [Getting Started (Local Setup)](#getting-started-local-setup)
- [Documentation & Resources](#documentation--resources)
- [Development Team](#development-team)

---

## Technology Stack

- **Front-end:** React 18, Vite, Tailwind CSS, Axios, Lucide Icons
- **Back-end:** ASP.NET Core Web API (.NET 10), C#, FluentValidation, Scalar / OpenAPI
- **Database:** Microsoft SQL Server (`SmartCareHMS`), ADO.NET Stored Procedures (`SqlExecutor`)
- **Security:** JWT (15-min memory-only access tokens), `HttpOnly` Refresh Token cookies (7-day rotation + reuse detection), PBKDF2-SHA256 password hashing, RFC 6238 TOTP MFA (Microsoft/Google Authenticator), AES-GCM file encryption at rest, Rate Limiting, Security Headers
- **Deployment:** Docker & Docker Compose (`db`, `api`, `web` Nginx reverse proxy)

---

## Architecture Overview

The backend follows a 4-layer **Clean Architecture** (`back-end/`):

1. **`SmartCare.Domain`** — Core role (`AppRoles`) and 56 granular permission (`AppPermissions`) constants.
2. **`SmartCare.Application`** — Request/Response DTOs, FluentValidation validators, and service/repository interfaces (`IPatientService`, `IAppointmentService`, `IPublicServicesService`, `ITotpService`, `ISqlExecutor`, etc.).
3. **`SmartCare.Infrastructure`** — Stored-procedure data access (`SqlExecutor`), PBKDF2 hashing, JWT & TOTP MFA services, AES-GCM local document storage, and business services.
4. **`SmartCare.API`** — Thin REST controllers protected by `[Authorize(Policy = ...)]`, rate limiting (`auth`, `public-services`), security headers middleware, CORS, and audit logging.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the **System Architecture Diagram**, **Use Case Diagram**, and **Client-Centered UX Design** notes.

---

## How the System Works (End-to-End Flow)

```mermaid
flowchart LR
    A["1. Public / Reception Booking"] -->|"Phone-number Check-In"| B["2. Waiting Room Queue"]
    B -->|"Call Patient by Name"| C["3. Doctor Consultation"]
    C -->|"Allergy / ICD-10 Diagnosis"| C
    C -->|"Needs Tests"| D["4. Laboratory & Results"]
    D -->|"Result Ready"| C
    C -->|"Light Case / Post-Lab"| E["5. Pharmacy & Dispensing"]
    C -->|"Inpatient Care"| F["6. Beds & Discharge Clearance"]
    E --> G["7. Audit Trail & Complete"]
    F -->|"Lab + Pharmacy + Nurse Sign-off"| G
```

1. **Public Portal & Patient Registration (`/`, `/register`, `/public-booking`)**
   - Visitors immediately see **Quick Access** actions (*Book Appointment*, *Find a Doctor*, *Visit a Patient*).
   - Booking requires a Patient Account (linking the appointment to their Medical Record Number and registered phone number).
   - **Business Rules:** Maximum **2 active appointments per patient per day**, at least **1 hour apart**, within a 180-day window.
2. **Reception Check-In (`/appointments`)**
   - Patients give their **registered phone number** at reception (no raw tokens or codes exposed).
   - Receptionists use **Quick Reception Check-In by Phone Number** (`sp_CheckInAppointment`), moving the appointment from `Booked` to `CheckedIn`.
3. **Waiting Room Queue (`/waiting-room`)**
   - Checked-in patients appear directly in the live queue; Doctors and Nurses call patients by name (`Call patient`).
4. **3-Stage Clinical Care Pipeline (`/patients`)**
   - **Active Consultation:** Record Allergies (with Severity dropdown) and ICD-10 Diagnoses, **Send to Lab**, **Send to Pharmacy**, or **Admit to Bed**.
   - **In Lab / Results:** Separate table tracking `In Lab` (`Ordered`) and `Result Ready` (`Completed`) lab tests, with one-click **Send to Pharmacy**.
   - **All Patients & ICD-10 Lookup:** Permanent searchable EHR registry.
5. **Laboratory (`/lab`) & Pharmacy (`/pharmacy`)**
   - Lab technicians file test results (`File result`).
   - Prescriptions enforce live stock availability (`StockQty`), quantity limits (`1–500`), and duplicate active prescription prevention; Pharmacists dispense medications with atomic stock deduction.
6. **Inpatient Beds & Discharge Clearance (`/beds`, `/discharge`)**
   - Doctors and Nurses admit/transfer patients to available ward beds.
   - Discharge enforces cross-department clearance (**Pharmacy clearance**, **Lab clearance**, **Ward nurse sign-off**) — blocking clearance if pending lab orders or undispensed prescriptions exist — and releases the bed upon completion.
7. **One-Step Administration (`/admin/staff`, `/admin/departments`, `/admin/users`, `/admin/roles`)**
   - **Super Admin** can onboard staff (creating login, assigning role matching `Job Title`, linking staff profile, and publishing Doctors to online booking) in one modal, and manage Roles & Permissions.
   - **Hospital Admin** manages Staff and Departments; **User Management** displays Patient accounts without duplicating Staff.

---

## Security & Access Control

- **Memory-Only Access Tokens + `HttpOnly` Refresh Cookies:** JWTs are never stored in `localStorage`; page reloads silently refresh via the `HttpOnly`, `SameSite=Lax` refresh cookie (`smartcare_refresh`).
- **TOTP Multi-Factor Authentication (MFA):** Privileged accounts (`Hospital Admin`, `Super Admin`) use RFC 6238 TOTP compatible with **Microsoft Authenticator** and **Google Authenticator**.
- **SQL Injection Prevention:** All database calls use `CommandType.StoredProcedure` with parameterized inputs via `SqlExecutor`.
- **Audit Trail (`/audit`):** Write operations log `ActorUserId` (`sub`) and token `jti` to `dbo.AuditLog`.
- **HTTP Hardening:** CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS, and per-IP rate limiting.

---

## UX & Accessibility Highlights

- **Accessibility:** `rem`-based font scaling (`100%`, `112.5%`, `125%`), Light/Dark/System theme (`prefers-color-scheme`), keyboard focus trapping in drawers/dialogs, `prefers-reduced-motion`, and semantic `StatusBadge` indicators (color + icon + text).
- **Performance:** In-flight `GET` deduplication, `sessionStorage` response caching with mutation invalidation (`skipCache: true` on explicit **Refresh**), idle-paused health polling (`Standby` after 60s inactivity), and SQL performance indexes.
- **Responsive Design:** Collapsible navigation menus, mobile card views, and date-grouped tables.

---

## Project Structure

- `back-end/` — ASP.NET Core Web API (`Domain`, `Application`, `Infrastructure`, `API`) and `Dockerfile`
- `front-end/` — React + Vite SPA (`src/pages`, `src/components`, `src/services`, `src/utils`) and `Dockerfile`
- `database/` — Ordered SQL Server scripts (`000`–`220`), `Reset-Database.ps1`, and `Apply-Migrations.ps1`
- `docs/` — [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [DEPLOYMENT.md](docs/DEPLOYMENT.md)
- `postman/` — `SmartCare_Auth.postman_collection.json`
- `docker-compose.yml` — Multi-container setup (`db`, `api`, `web`)

---

## Getting Started (Local Setup)

### 1. Database (SQL Server)
Run the scripts in `database/scripts/` (or use `database/Reset-Database.ps1` for a fresh database, and `database/Apply-Migrations.ps1` for incremental updates `160`–`220`).

### 2. Back-end (`.NET 10`)
```bash
cd back-end
dotnet restore
dotnet run --project SmartCare.API
```
OpenAPI / Scalar UI (Development): `http://localhost:5284/scalar`

### 3. Front-end (`React + Vite`)
```bash
cd front-end
npm install
npm run dev
```
App runs at `http://localhost:5173`.

### 4. Docker Compose (Optional)
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for containerized and cloud deployment instructions.

---

## Documentation & Resources

- [System Architecture, Use Cases & Client-Centered UX](docs/ARCHITECTURE.md)
- [Deployment Guide (Docker & Cloud PaaS)](docs/DEPLOYMENT.md)
- [Database Setup & Migration Scripts](database/README.md)

---

## Development Team

| Team Member | Responsibility |
| :--- | :--- |
| Mukunzi Jonathan | Team Leader and Back-end Lead |
| Mugeni Raissa | Database Developer and QA Lead |
| Geno Bruce | Front-end Lead |
| Cyitatire Uwonizeye Arthur | Front-end Developer |
| Ntarindwa Mugisha Elvin | Database Developer |

---

## Recent Fixes & Testing (`update_develop`)

### Fixes & Enhancements
- **Database Administration & Migrations (`SmartCareHMS_Elv`):**
  - Applied `database/scripts/095_admin_operations.sql` (`sp_AdminCreateUser`, `sp_AdminSetUserRole`, `sp_AdminCreateStaff`, and related admin stored procedures) to resolve `500 Internal Server Error` on `POST /api/admin/users`.
  - Applied incremental migrations `160`–`220` via `database/Apply-Migrations.ps1` (TOTP MFA, Hospital Admin permissions, 10 standard hospital departments, appointment business rules, phone-number check-in `sp_CheckInAppointment`, bed admissions, discharge clearance rules, and pharmacy prescription validation).
- **Staff Onboarding (14 Rwandan-Named Accounts):**
  - Created 2 Rwandan-named user accounts, role assignments, and linked staff profiles per role for `Super Admin`, `Hospital Admin`, `Nurse`, `Receptionist`, `Lab Technician`, `Pharmacist`, and `Billing Staff` via `POST /api/admin/users`, `PUT /api/admin/users/{id}/roles`, and `POST /api/admin/staff`.
- **Public Homepage, Modals, Dark Mode & Kinyarwanda (`RW`) Localization:**
  - Added **Contact Us** (`Twandikire` / `Contactez-nous`) after **Visiting Hours** in desktop and mobile navigation (`front-end/src/pages/Home.jsx`), opening a popup modal with clickable `tel:+250788725001` links for **Hospital contact** and **Ambulance Dispatch**.
  - Redesigned the **Hospital Visiting Hours** and **Contact Us** modals to align with the SmartCare `brand-*` theme.
  - Removed the **"Quick Access"** title and **"Self-Service"** badge from the hero sidecard for a cleaner final-product presentation.
  - Fixed **Dark Mode** surface, border, and text contrast in `front-end/src/index.css` across the hero section (`#hero`), sidecard action buttons (`.bg-slate-50\/60`), and pastel specialty cards (including `Emergency Care` `.bg-red-50`).
  - Added **Kinyarwanda (`RW`)** translations to `front-end/src/utils/homeTranslations.js` (including the 3 hero sidecard action buttons) and updated the language toggle to cycle `EN` → `FR` → `RW`.

### Verification & Testing
- **Authentication & Role Workflows (`http://localhost:5173/api`):**
  - Verified `superadmin` password + TOTP MFA login (`POST /api/auth/login` and `POST /api/auth/login/mfa`).
  - Verified login, `/api/auth/me`, and role-specific endpoints for all 14 newly created staff accounts (`Super Admin` and `Hospital Admin` MFA first-time setup challenges, `Nurse` `/waiting/queue`, `Receptionist` `/appointments`, `Lab Technician` `/lab/orders`, `Pharmacist` `/pharmacy/prescriptions`, and `Billing Staff` `/billing/invoices/pending`).
- **Front-end Production Build:**
  - Verified `npm run build` (`vite build`) in `front-end/` passes cleanly with exit code `0`.
