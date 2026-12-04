# SmartCare HMS — System Architecture & Use Case Documentation

## 1. System Architecture Diagram

SmartCare HMS follows a **Clean / Layered Architecture** with strict separation of concerns across the Presentation, API/Security Boundary, Application, Domain, Infrastructure, and Data layers.

```mermaid
flowchart TB
    subgraph Client["Presentation Layer (React + Vite)"]
        UI["Pages & Components (Tailwind CSS)"]
        AuthCtx["AuthContext & Session Storage"]
        Axios["Axios Client (JWT + Auto Refresh)"]
        UI --> AuthCtx --> Axios
    end

    subgraph API["API & Security Boundary (SmartCare.API)"]
        MW["Middleware Pipeline: CorrelationId -> HTTPS -> CORS -> RateLimiter -> JWT Auth -> Policy AuthZ"]
        Ctrl["REST Controllers (Auth, Patients, Appointments, Billing, Lab, Pharmacy, Beds, Admin, PublicServices)"]
        MW --> Ctrl
    end

    subgraph App["Business Logic Layer (SmartCare.Application)"]
        Interfaces["Service & Security Interfaces (IAuthService, IAppointmentService, IBillingService, ...)"]
        DTOs["Request / Response DTOs & FluentValidation"]
    end

    subgraph Domain["Core Domain Layer (SmartCare.Domain)"]
        Entities["Domain Models, AppRoles, AppPermissions"]
    end

    subgraph Infra["Infrastructure & Data Access Layer (SmartCare.Infrastructure)"]
        Services["ADO.NET Services & JwtTokenService"]
        SqlExec["ISqlExecutor (Parameterized Stored Procedure Calls)"]
        Files["LocalFileStorage (App_Data/uploads)"]
        Services --> SqlExec
    end

    subgraph Data["Data Layer (SQL Server)"]
        DB[("SmartCareHMS Database: 38 Tables + Stored Procedures")]
    end

    Axios -- "HTTPS / JSON (Bearer JWT)" --> MW
    Ctrl --> Interfaces
    Ctrl --> DTOs
    Interfaces --> Entities
    Services -. implements .-> Interfaces
    SqlExec -- "ADO.NET EXEC dbo.sp_*" --> DB
```

---

## 2. Separation of Concerns by Layer

| Layer | Project / Folder | Responsibility |
|-------|------------------|----------------|
| **Presentation** | `front-end/` | React SPA, role/permission-aware UI, passive API health check, client-side token refresh. Contains no SQL or business rules. |
| **API & Security** | `back-end/SmartCare.API` | HTTP routing, middleware pipeline (`CorrelationIdMiddleware`, HTTPS redirection, CORS, rate limiting, JWT validation, `[Authorize(Policy = ...)]`), request validation. |
| **Application** | `back-end/SmartCare.Application` | Use-case contracts (`Interfaces/`), DTOs (`Requests/` & `Responses/`), and `FluentValidation` rules. Independent of SQL Server or HTTP. |
| **Domain** | `back-end/SmartCare.Domain` | Core business constants (`AppRoles`, `AppPermissions`) and domain entities with zero external dependencies. |
| **Infrastructure** | `back-end/SmartCare.Infrastructure` | Implements `Application` interfaces using `ISqlExecutor` (ADO.NET stored procedures), `JwtTokenService`, password hashing, and local file storage. |
| **Database** | `database/` | Versioned SQL migration scripts (`000`–`140`), `SchemaMigration` tracking, constraints/indexes, and stored procedures. |

---

## 3. Use Case Diagram

```mermaid
flowchart LR
    Patient(["Patient"])
    Receptionist(["Receptionist"])
    Doctor(["Doctor"])
    Nurse(["Nurse"])
    LabTech(["Lab Technician"])
    Pharmacist(["Pharmacist"])
    Billing(["Billing Staff"])
    Admin(["Hospital / Super Admin"])

    subgraph HMS["SmartCare HMS System Boundary"]
        UC1["Register & Book Public Appointment"]
        UC2["View Portal Notes & Packages"]
        UC3["Register Patient & Check-In"]
        UC4["Manage Waiting Queue & Beds"]
        UC5["Diagnose, Allergies & Prescribe"]
        UC6["Process Lab Orders & Results"]
        UC7["Dispense Medications & Stock"]
        UC8["Create Invoices & Record Payments"]
        UC9["Manage Staff, Roles, Audit & Reports"]
    end

    Patient --> UC1
    Patient --> UC2
    Receptionist --> UC3
    Nurse --> UC4
    Doctor --> UC5
    LabTech --> UC6
    Pharmacist --> UC7
    Billing --> UC8
    Admin --> UC9
```

---

## 4. Architectural Impact

- **Security:** Authentication, authorization policies, CORS, HTTPS, and rate limiting are enforced in the `SmartCare.API` middleware/filter pipeline before requests reach business logic. Database access goes through parameterized stored procedures (`ISqlExecutor`) rather than ad-hoc SQL.
- **Scalability:** Stateless JWT access tokens (`15 min`) + rotated refresh tokens allow the API tier to scale horizontally behind a load balancer, while indexed SQL tables and stored procedures keep database queries fast.
- **Maintainability:** Each layer communicates through interfaces in `SmartCare.Application`. Storage, token providers, or UI components can be swapped or updated without rewriting core domain logic.

---

## 5. Client-Centered Development & UX Perspective

SmartCare HMS was designed by stepping into each user's daily workflow to minimize friction, cognitive load, and errors:

- **Patients (First-Time & Returning):**
  - The landing page provides immediate **Quick Access** actions (*Book Appointment*, *Find a Doctor*, *Visit a Patient*, *Pay Bill*) without forcing login first.
  - Booking pre-selects the first available doctor, today's date, and the next open time slot so a patient can book in minimal steps. If unauthenticated, their selection is preserved across sign-in.
  - Instead of exposing raw UUIDs or JWTs, patients receive a short **Check-In Code** and **MRN** for reception, with clear explanations of *why* each detail (phone, date of birth, activation code) is requested.
- **Clinical & Front-Desk Staff (Reception, Doctors, Nurses, Lab, Pharmacy, Billing):**
  - Role-scoped workspaces show only the tools and permissions relevant to each staff member, with a collapsible sidebar on smaller screens and grouped, mobile-friendly tables that hide secondary columns and avoid repeating dates on every row.
  - Accessibility controls (font scaling in `rem`, dark/light/system theme, keyboard focus trapping, ARIA status announcements) support varied lighting, devices, and visual needs.
