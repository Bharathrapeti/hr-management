# MERIDIAN HR – PHASE 0: COMPLETE PROJECT AUDIT

**Audit Date:** December 17, 2026  
**Workspace:** `d:\Projects\employee-hr-system-complete-source`  
**Audit Scope:** Strictly read-only inspection across Frontend, Backend, Database/Migrations, Security/Permissions, Tests/Builds, and Enterprise Roadmap Gap Analysis. No application code, database tables, migrations, or dependencies were modified.

---

## Executive Summary

**Meridian HR** (`@workspace/employee-hr-system` / `employee-hr-auth`) currently operates as a **hybrid architecture**:

- **Production-backed in Spring Boot + MySQL:** Authentication, session cookies (`HttpOnly`, DB-backed `auth_sessions`), CSRF tokens, email OTP (`SIGNUP`, `PASSWORD_RESET`, `HR_INVITATION`), Employee & Manager signup with complete profile fields and base64 resume persistence (`LONGTEXT` in `users.resume_data`), dual Employee approval workflows (HR direct approval or Manager approval), Manager access requests/permissions/assignments, Personal Details read/self-update (with HR write blocked on `/personal-details`), Correction Requests, User Activation/Deactivation, and Permanent User Deletion.
- **Browser `localStorage`-only (not persisted to MySQL):** All Attendance workflows (Check-in/Check-out, Attendance History, HR Attendance view), all Leave workflows (Leave Application, Proof Attachments, Leave Balances, Manager Leave Recommendations, HR Leave Approvals), HR Reports (stubbed export button), HR "Add Employee" quick modal (`HREmployees.addEmployee`), Profile Photos, and Extended Profile Preferences (`about`, `displayName`, `country`, `language`, `timeZone`, `secondaryEmails`).
- **Missing Enterprise Capabilities:** Organization structure, skills matrix, career/learning, performance goals & reviews, 1:1s, recruitment/onboarding/offboarding, employee service centre/grievances, policy administration, payroll foundation, and workforce analytics are **not implemented** yet (aside from a UI navigation promo button `"Explore Skills"` linking to `/employee/profile`).

---

## 1. Project Architecture

### 1.1 Technology Stack

| Layer | Technologies & Versions (Verified) | Key Files |
|---|---|---|
| **Frontend** | React `19.0.0`, TypeScript `5.9.3`, Vite `6.1.0`, Tailwind CSS v4 (`@tailwindcss/vite` `4.1.7`), `wouter` `3.3.5`, `@tanstack/react-query` `5.66.8`, `lucide-react` `0.511.0`, Radix UI primitives | [`package.json`](package.json), [`vite.config.ts`](vite.config.ts), [`tsconfig.json`](tsconfig.json), [`index.html`](index.html), [`src/main.tsx`](src/main.tsx), [`src/App.tsx`](src/App.tsx), [`src/lib/auth-client.ts`](src/lib/auth-client.ts), [`src/index.css`](src/index.css) |
| **Frontend Assets** | Custom raster hero illustrations | [`public/login-team-hero.jpg`](public/login-team-hero.jpg), [`public/dashboard-hero-worker.jpg`](public/dashboard-hero-worker.jpg) |
| **Backend** | Java `21`, Spring Boot `3.5.6`, Spring Web, Spring Validation, Spring Security, Spring JDBC (`JdbcTemplate`), Spring Mail, Flyway (`flyway-core`, `flyway-mysql`), MySQL Connector/J | [`backend/pom.xml`](backend/pom.xml), [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml), [`EmployeeHrApplication.java`](backend/src/main/java/com/example/employeehr/EmployeeHrApplication.java) |
| **Database** | MySQL (`MySQL81` Windows service running; backup dumps reference MySQL `8.0.46`, InnoDB, `utf8mb4_unicode_ci`) | [`backend/src/main/resources/db/migration/V1__authentication.sql`](backend/src/main/resources/db/migration/V1__authentication.sql) – [`V5__signup_profile_details_and_resume.sql`](backend/src/main/resources/db/migration/V5__signup_profile_details_and_resume.sql), [`SchemaAutoMigrationRunner.java`](backend/src/main/java/com/example/employeehr/config/SchemaAutoMigrationRunner.java) |
| **Runtime Ports** | Frontend Vite dev server: `3000` (`http://localhost:3000`)<br>Backend Spring Boot server: `8080` (`http://localhost:8080`) | [`vite.config.ts`](vite.config.ts), [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml) |

### 1.2 Architectural Pattern Overview

1. **Monolithic Frontend (`src/App.tsx`, 8,529 lines):** Houses all state hooks, seed datasets (`seedEmployees`, `seedAttendance`, `seedLeaves`), `localStorage` persistence utilities, shared UI primitives, modals, and all Employee/Manager/HR views inside a single file.
2. **Backend (`JdbcTemplate` Layered Service Architecture):** Uses raw SQL via `JdbcTemplate` (no JPA/Hibernate entities or Spring Data repositories) inside service classes (`AuthService`, `HrManagementService`, `ManagerAccessService`, `OtpService`, `EmailService`, `HrBootstrapService`), backed by explicit Flyway scripts plus a startup `SchemaAutoMigrationRunner`.
3. **Dual State Split:** Authentication, directory user records, manager governance, correction requests, and resumes execute cross-origin (`credentials: 'include'`) JSON API calls against `http://localhost:8080`, while operational modules (attendance, leave, reports, profile photo/status) persist solely in browser `localStorage`.

---

## 2. Complete Frontend Inventory

### 2.1 Routes & Guards (`AppContent` in [`src/App.tsx`](src/App.tsx))

`App` mounts `<QueryClientProvider>` → `<TooltipProvider>` → `<WouterRouter>` → `<ErrorBoundary>` → `<AppContent />`.

| Route | Component | Route Guard | Navigation Role Visibility | Audit Finding |
|---|---|---|---|---|
| `/` | `BackendSignIn` | None | Public | Always renders Sign-In/Signup/Reset even if already logged in (no auto-redirect). |
| `/employee/dashboard` | `EmployeeDashboard` | `page(...)` (`authenticated`) | Employee nav | Any authenticated role (HR/Manager) can visit via URL. |
| `/employee/attendance` | `EmployeeAttendance` | `page(...)` (`authenticated`) | Employee nav | 100% `localStorage`-backed. |
| `/employee/leave` | `EmployeeLeave` | `page(...)` (`authenticated`) | Employee nav | 100% `localStorage`-backed. |
| `/employee/profile` | `EmployeeProfile` | `page(...)` (`authenticated`) | Shared (`Profile`, `My Profile`) | Hybrid MySQL (`/api/employee/*`) + `localStorage` extras. |
| `/manager/dashboard` | `ManagerDashboard` | `page(...)` (`authenticated`) | Manager nav | **Missing `isManager` route guard**; any signed-in user can open via URL. |
| `/manager/leave-review` | `ManagerLeaveReview` | `page(...)` (`authenticated`) | Manager nav | **Missing `isManager` route guard**; 100% `localStorage`-backed. |
| `/hr/dashboard` | `HRDashboard` | `hrPage(...)` (`role === 'HR_ADMIN'`) | HR nav | Non-HR receives "Access Restricted" inside `<Shell>` (missing `currentUser` prop there). |
| `/hr/registrations` | `HRRegistrationsPage` | `hrPage(...)` | HR nav | Backed by MySQL APIs. |
| `/hr/employees` | `HREmployees` | `hrPage(...)` | HR nav | Backed except `"Add Employee"` button (`localStorage`-only). |
| `/hr/managers` | `HRManagers` | `hrPage(...)` | HR nav | Backed with local cache & broken status-toggle error fallback. |
| `/hr/access` | `HRAccessPage` | `hrPage(...)` | HR nav | Backed by MySQL APIs. |
| `/hr/leave-requests` | `HRLeaveRequests` | `hrPage(...)` | HR nav | 100% `localStorage`-backed. |
| `/hr/attendance` | `HRAttendance` | `hrPage(...)` | HR nav | 100% `localStorage`-backed. |
| `/hr/reports` | `HRReports` | `hrPage(...)` | HR nav | 100% `localStorage`-backed / export stub. |
| `/settings` | `SettingsPage` | `page(...)` (`authenticated`) | Account section | Theme in `localStorage`; self-delete hits backend for `role === 'employee'`. |
| `<Route>` (fallback) | `BackendSignIn` | None | Catch-all | [`src/pages/not-found.tsx`](src/pages/not-found.tsx) (`NotFound`) exists but is never routed. |

### 2.2 API Client (`src/lib/auth-client.ts`)

All API calls target `authBaseUrl` (`VITE_API_BASE_URL || 'http://localhost:8080'`) with `credentials: 'include'`:

| Symbol | Responsibility |
|---|---|
| `ensureCsrf(force)` | Fetches `GET /api/auth/csrf`, caches in-memory token, deduplicates concurrent calls via `csrfInFlight`. |
| `getInMemoryCsrfToken`, `setInMemoryCsrfToken`, `resetCsrfState`, `csrfCookie` | Manages in-memory CSRF token and reads `document.cookie` `XSRF-TOKEN`. |
| `authRequest<T>(path, options, retryOnCsrf)` | Sends JSON requests, attaches `X-XSRF-TOKEN` header on mutations, auto-fetches CSRF if absent, optionally retries once on confirmed CSRF `403`, and normalizes `401`/`403`/`400`/`429`/`5xx`/network errors. |
| `mapBackendUsersToEmployees(users, prev, defaultDate)` | Filters backend `role === 'EMPLOYEE'`, clears unbacked local demo entries (`SEED_DEMO_EMAILS`), preserves local fallback metadata (`department`, `joiningDate`, `phone`). |
| `mapBackendManagersToSummaries(data, prev)` | Maps backend manager directory rows into UI summaries while removing deleted local cache entries. |
| `calculateAttendanceCheckout(checkInTime, workDate, checkInAt, nowMs)` | Computes formatted worked duration (`Xh YYm` / `Xm YYs` / `Xs`) and status (`Present` ≥ 6h, `Half day` ≥ 3h, else `Absent`). |

### 2.3 React Query, Auth State, Shared Components & UI State Patterns

- **React Query (`@tanstack/react-query`):** `queryClient` and `<QueryClientProvider>` are mounted in `src/App.tsx`, **but `useQuery` and `useMutation` are unused across the codebase**. Every API screen relies on manual `useState` + `useEffect` + `authRequest` / `fetch`.
- **Authentication State (`AppContent`):** Bootstraps via `ensureCsrf(true)` followed by `GET /api/auth/me`. Maps backend `role === 'HR_ADMIN'` → `'hr'`, `effectiveRoles.includes('MANAGER')` → `'manager'`, else `'employee'`. Stores `role` in `localStorage` (`meridian-role`). `signOut()` calls `POST /api/auth/logout` and clears `meridian-employees` and `meridian-managers` (leaves `meridian-attendance`, `meridian-leaves`, `meridian-role`, and `meridian_all_user_profiles` untouched).
- **Shared Components (`src/App.tsx`):** `Shell`, `LogoMark`, `UserAvatar`, `FixedModal` (`createPortal` with body scroll-lock), `DeleteConfirmationModal` (requires typing exact `"Delete"`), `DocumentViewerModal` (inline image, PDF `<iframe>`, or download fallback), `ManagerAccessCard`, `EmployeeResumeCard`, `Button`, `Badge`, `SectionTitle`, `StatCard`, `EmptyState`.
- **UI Primitives (`src/components/ui/*`):** ~40+ shadcn/Radix components are present in the repo, of which `App.tsx` uses only `Toaster` (`src/components/ui/toaster`) and `TooltipProvider` (`src/components/ui/tooltip`).
- **Validation, Loading & Error States:** Login/Signup/Password-reset/Profile/Delete modals use client-side validation + inline error banners + button `disabled`/spinner states. Some destructive actions (`HRManagers` deactivation, `HRRegistrationsPage` approve/deactivate, `ManagerDashboard` approve) still use browser `window.confirm()`, while `HRAccessPage` rejection uses `window.prompt()` and the `Shell` bell uses `window.alert('No new notifications.')`.

---

## 3. Complete Backend Inventory

### 3.1 REST Controllers & Endpoints

#### A. `AuthController` (`/api/auth`) — [`AuthController.java`](backend/src/main/java/com/example/employeehr/auth/controller/AuthController.java)

| Method & Path | Access | Request / Query | Response / Delegation |
|---|---|---|---|
| `GET /api/auth/csrf` | Public | — | Returns Spring `CsrfToken` & issues `XSRF-TOKEN` cookie. |
| `GET /api/auth/me` | Authenticated | — | Returns `LoginResponse` for `AuthUser` principal (`role`, `effectiveRoles`, `permissions`, profile metadata). |
| `POST /api/auth/signup` | Public (CSRF) | `SignupRequest` (name/first/last/email/password/confirmPassword/accountType/jobRole/age/gender/mobileNumber/resume*) | Checks password confirmation; delegates to `AuthService.signup`. Only invokes extended signup if at least one of 6 tracked profile fields is non-null. |
| `POST /api/auth/signup/verify` | Public (CSRF) | `OtpRequest(email, otp)` | Verifies `SIGNUP` OTP; moves user to `PENDING_APPROVAL` (and creates `manager_access_requests` row if `MANAGER_REGISTRATION`). |
| `POST /api/auth/invitation/activate` | Public (CSRF) | `InvitationActivationRequest(email, otp, password, confirmPassword)` | Verifies `HR_INVITATION` OTP for `INACTIVE` HR-invited user, sets BCrypt password, marks `ACTIVE`. |
| `POST /api/auth/login` | Public (CSRF) | `LoginRequest(email, password, loginType)` | Validates credentials + rate-limit + role vs `loginType` (`EMPLOYEE` \| `HR` \| `MANAGER`); sets `HttpOnly`, `SameSite=Lax` cookie `employee_hr_session`. |
| `POST /api/auth/logout` | Public (CSRF) | `@CookieValue("employee_hr_session")` | Revokes row in `auth_sessions` and clears cookie (`Max-Age=0`). |
| `POST /api/auth/password/forgot` | Public (CSRF) | `EmailRequest(email)` | Issues `PASSWORD_RESET` OTP if user exists; always returns generic 200 message. |
| `POST /api/auth/password/reset` | Public (CSRF) | `ResetPasswordRequest(email, otp, newPassword, confirmPassword)` | Validates OTP, updates password hash, revokes all active `auth_sessions`. |
| `GET /api/auth/users/{id}/resume` | Authenticated | `download` boolean | Checks `isHr \|\| isSelf \|\| (isApprovedManager && (isAssigned \|\| isAssignedRegistration))`; streams decoded bytes with `inline` or `attachment` `Content-Disposition`. |
| `GET /api/auth/users/{id}/resume-info` | Authenticated | — | Same authorization guard; returns `ResumeInfo(fileName, contentType, fileSize, hasResume)`. |

#### B. `EmployeeController` (`/api/employee`) — [`EmployeeController.java`](backend/src/main/java/com/example/employeehr/auth/controller/EmployeeController.java)

All routes require `.authenticated()` (no role restriction in `SecurityConfig`):

| Method & Path | Purpose | Status |
|---|---|---|
| `GET /api/employee/me` | Returns authenticated `AuthUser` identity. | Implemented |
| `GET /api/employee/personal-details` | Returns `PersonalDetailsView` (computes age from `date_of_birth` or `users.age`; auto-generates `EMP-xxxx` on `users` if missing). | Implemented (with GET write side-effect) |
| `PUT /api/employee/personal-details` | Updates own `name`, `gender`, `date_of_birth`, `residential_address`, `mobile_number`. | Implemented (`COALESCE` missing on `residential_address`) |
| `GET /api/employee/resume` | Downloads/views own resume (`?download=true\|false`). | Implemented |
| `POST /api/employee/resume`, `PUT /api/employee/resume` | Uploads base64 resume (`.pdf`/`.doc`/`.docx`, valid base64, ≤ 10 MB decoded). | Implemented |
| `POST /api/employee/correction-requests` | Submits text correction request (`employee_correction_requests`). | Implemented |
| `GET /api/employee/correction-requests` | Lists own correction requests. | Implemented |
| `POST /api/employee/account/delete`, `DELETE /api/employee/account` | Permanent self-deletion (requires exact `"Delete"` confirmation; blocks last active HR). | Implemented |

#### C. `HrManagementController` (`/api/hr`) — [`HrManagementController.java`](backend/src/main/java/com/example/employeehr/hr/controller/HrManagementController.java)

All routes require `hasRole("HR_ADMIN")` via `SecurityConfig`:

| Method & Path Group | Capability | Key Notes |
|---|---|---|
| `GET /api/hr/users`, `/users/{id}`, `/eligible-managers` | User directory & manager eligibility queries | Schema-fallback SQL retry if V3/V4/V5 columns absent. |
| `GET /api/hr/managers`, `POST /api/hr/managers` | List/create/promote managers | `createOrPromoteManager` ignores `department`; new managers inserted with `ACTIVE` + `password_hash = "INVITATION_PENDING"` and no OTP setup flow. |
| `GET /api/hr/users/{id}/resume`, `GET /api/hr/employees/{id}/resume` | Resume retrieval | Accepts numeric `user_id`, `manager_access_requests.request_id`, `employee_id`, or `email`. |
| `GET /api/hr/employee-registrations`, `POST .../assign-manager`, `POST .../approve`, `POST .../reject` | Pending employee registrations & workflow decisions | Assigning manager triggers async-safe SMTP email (`EmailService`). Rejecting revokes sessions. |
| `GET /api/hr/employees/{id}/personal-details`, `PUT /api/hr/employees/{id}/personal-details` | Read-only personal details inspection for HR | `PUT` always throws `AccessDeniedException` (`403`). |
| `GET /api/hr/correction-requests`, `POST .../resolve`, `POST .../dismiss` | Review employee correction requests | Updates status (`RESOLVED`/`DISMISSED`) + `resolution_note`. |
| `POST /api/hr/employees`, `PATCH /api/hr/employees/{id}` | Legacy HR employee invite (`HR_INVITATION` OTP) & patch (`name`, `employee_id`) | `createEmployee` lacks service-level `ensureHr` check; `PATCH` still mutates `users.name`/`employee_id`. |
| `GET /api/hr/manager-access/requests`, `/requests/{id}`, `POST .../approve\|reject`, `POST /api/hr/manager-access/users/{id}/revoke` | Manager access request lifecycle | Approving also activates a `PENDING_APPROVAL` user. Revoking leaves sessions, permissions & assignments active. |
| `GET/POST/DELETE /api/hr/managers/{id}/permissions*`, `/assignments*` | Manager permission grants & team assignments | Writes `manager_permission_audit` and `manager_assignment_audit`. |
| `POST /api/hr/employees/{id}/activate`, `/deactivate` | Account status toggle | `deactivate` prevents disabling last active `HR_ADMIN` and revokes sessions. |
| `POST/DELETE /api/hr/users/{id}[/delete]`, `/employees/{id}[/delete]` | Permanent cascading deletion | Requires exact `"Delete"`; idempotent on missing user. |

#### D. `ManagerAccessController` (`/api`) — [`ManagerAccessController.java`](backend/src/main/java/com/example/employeehr/manager/controller/ManagerAccessController.java)

| Method & Path | Access Rule | Functionality & Implementation Status |
|---|---|---|
| `POST /api/manager-access/requests` | `hasRole("EMPLOYEE")` | Requests manager access (creates `PENDING` row in `manager_access_requests`). |
| `GET /api/manager-access/me` | `.authenticated()` | Lists own manager access requests. |
| `GET /api/manager/employees`, `/{employeeId}` | `hasRole("MANAGER")` + `VIEW_ASSIGNED_EMPLOYEES` + `isAssigned` | **Implemented.** |
| `PATCH /api/manager/employees/{employeeId}` | `hasRole("MANAGER")` + `UPDATE_ASSIGNED_EMPLOYEE_PROFILE` + `isAssigned` | **Implemented** (updates `name`, `employee_id` only). |
| `GET /api/manager/pending-registrations`, `POST .../approve`, `POST .../reject` | `hasRole("MANAGER")` + `isAssignedRegistration` | **Implemented.** Approval activates employee & creates `manager_employee_assignments` row (without writing audit row). |
| `GET /api/manager/employees/{employeeId}/attendance` | `hasRole("MANAGER")` + `VIEW_ASSIGNED_ATTENDANCE` + `isAssigned` | **Stubbed:** Throws `501 NOT_IMPLEMENTED` (`"Attendance records are not persisted by the current backend."`). |
| `GET /api/manager/employees/{employeeId}/leave` | `hasRole("MANAGER")` + `REVIEW_ASSIGNED_LEAVE` + `isAssigned` | **Stubbed:** Throws `501 NOT_IMPLEMENTED` (`"Leave records are not persisted by the current backend."`). |

### 3.2 Backend Core Modules

- **Bootstrap ([`HrBootstrapService.java`](backend/src/main/java/com/example/employeehr/admin/HrBootstrapService.java)):** Disabled by default (`AUTH_BOOTSTRAP_HR_ENABLED=false`). When enabled, inserts one `ACTIVE`, verified `HR_ADMIN` transactionally.
- **OTP & Email ([`OtpService.java`](backend/src/main/java/com/example/employeehr/auth/service/OtpService.java), [`EmailService.java`](backend/src/main/java/com/example/employeehr/auth/service/EmailService.java)):** 6-digit `SecureRandom` OTP, SHA-256 hashed, 10m TTL, max 5 attempts, 60s resend cooldown, 5 requests/hr limit. SMTP timeouts configured at 5,000ms.
- **Exception Handling ([`ApiExceptionHandler.java`](backend/src/main/java/com/example/employeehr/exception/ApiExceptionHandler.java)):** Maps validation/arg errors → `400`, `AuthenticationException` → `401`, `AccessDeniedException` → `403`, `MailException` & `IllegalStateException` → `503` (note: **all** `IllegalStateException` errors map to `"Authentication email service is not configured."`), `DataAccessException` → `500`.

---

## 4. Database Schema Overview

### 4.1 Inspection Environment & Scope Notes

- **Migrations Inspected:** `V1__authentication.sql` through `V5__signup_profile_details_and_resume.sql`, `SchemaAutoMigrationRunner.java`, and historical MySQL dump [`db-backups/employee_hr_db_pre_v4_20261024.sql`](db-backups/employee_hr_db_pre_v4_20261024.sql).
- **Live MySQL Access Note:** Although the Windows service `MySQL81` is running and `mysql.exe` is installed, `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` are not configured in [`backend/.env`](backend/.env) or persistent Windows User/Machine environment variables, so live `INFORMATION_SCHEMA` / `flyway_schema_history` queries could not be executed in this read-only session.

### 4.2 Tables & Schema Evolution

| Table (Source Migration) | Primary Key | Key Columns & Types | Relationships & Constraints | Indexes |
|---|---|---|---|---|
| `users` (`V1`, altered `V3`, `V4`, `V5`) | `user_id` (`BIGINT AI`) | `employee_id VARCHAR(64) UNIQUE`, `name VARCHAR(160)`, `gender VARCHAR(32)`, `date_of_birth DATE`, `residential_address VARCHAR(500)`, `mobile_number VARCHAR(32)`, `email VARCHAR(320) UNIQUE`, `password_hash VARCHAR(255)`, `role ENUM('EMPLOYEE','HR_ADMIN')`, `status ENUM('ACTIVE','INACTIVE','PENDING_APPROVAL','REJECTED')`, `email_verified_at TIMESTAMP`, `created_at`, `updated_at`, `last_login_at`, `reviewed_by_hr_user_id BIGINT`, `reviewed_at TIMESTAMP`, `review_reason VARCHAR(500)`, `assigned_manager_user_id BIGINT`, `first_name VARCHAR(80)`, `last_name VARCHAR(80)`, `job_role VARCHAR(120)`, `age INT`, `resume_file_name VARCHAR(255)`, `resume_content_type VARCHAR(100)`, `resume_file_size BIGINT`, `resume_data LONGTEXT` | Self-FKs: `reviewed_by_hr_user_id` → `users(user_id)` (`V3`), `assigned_manager_user_id` → `users(user_id)` (`V4`); Unique on `email`, `employee_id` | `idx_users_status_created(status, created_at)`, `idx_users_assigned_manager_status(assigned_manager_user_id, status)` |
| `auth_otps` (`V1`, altered `V2`) | `otp_id` (`BIGINT AI`) | `user_id BIGINT`, `purpose ENUM('SIGNUP','PASSWORD_RESET','HR_INVITATION')`, `otp_hash CHAR(64)`, `expires_at TIMESTAMP`, `attempts INT`, `used_at TIMESTAMP` | FK `user_id` → `users(user_id)` | `idx_auth_otps_lookup`, `idx_auth_otps_expiry` |
| `auth_otp_requests` (`V1`, altered `V2`) | `request_id` (`BIGINT AI`) | `user_id BIGINT`, `purpose ENUM('SIGNUP','PASSWORD_RESET','HR_INVITATION')`, `requested_at TIMESTAMP` | FK `user_id` → `users(user_id)` | `idx_auth_otp_requests_rate` |
| `auth_sessions` (`V1`) | `session_id` (`BIGINT AI`) | `user_id BIGINT`, `token_hash CHAR(64) UNIQUE`, `expires_at TIMESTAMP`, `revoked_at TIMESTAMP` | FK `user_id` → `users(user_id)` | `idx_auth_sessions_active` |
| `auth_login_attempts` (`V1`) | `attempt_id` (`BIGINT AI`) | `email VARCHAR(320)`, `client_ip VARCHAR(64)`, `succeeded BOOLEAN`, `attempted_at TIMESTAMP` | — | `idx_auth_login_attempts` |
| `manager_access_requests` (`V2`) | `request_id` (`BIGINT AI`) | `requesting_user_id BIGINT`, `status ENUM('PENDING','APPROVED','REJECTED','REVOKED')`, `reviewed_by_hr_user_id BIGINT`, `review_reason VARCHAR(500)`, generated stored `pending_user_id` (`UNIQUE`) | FKs `requesting_user_id`, `reviewed_by_hr_user_id` → `users(user_id)` | `idx_manager_requests_status`, `idx_manager_requests_user` |
| `manager_permissions` (`V2`) | `permission_id` (`BIGINT AI`) | `manager_user_id BIGINT`, `permission_code VARCHAR(80)`, `granted_by_hr_user_id BIGINT`, `revoked_at TIMESTAMP`, `revoked_by_hr_user_id BIGINT`, `revoke_reason VARCHAR(500)`, generated `active_permission_key` | FKs to `users(user_id)`; Unique `uq_manager_active_permission` | `idx_manager_permissions_lookup` |
| `manager_employee_assignments` (`V2`) | `assignment_id` (`BIGINT AI`) | `manager_user_id BIGINT`, `employee_user_id BIGINT`, `assigned_by_hr_user_id BIGINT`, `revoked_at TIMESTAMP`, `revoked_by_hr_user_id BIGINT`, `revoke_reason VARCHAR(500)`, generated `active_assignment_key` | FKs to `users(user_id)`; Unique `uq_manager_active_assignment` | `idx_manager_assignments_manager`, `idx_manager_assignments_employee` |
| `manager_permission_audit` (`V2`) | `audit_id` (`BIGINT AI`) | `manager_user_id BIGINT`, `permission_code VARCHAR(80)`, `action ENUM('GRANTED','REVOKED')`, `changed_by_hr_user_id BIGINT`, `changed_at`, `reason` | FKs to `users(user_id)` | `idx_manager_permission_audit_manager` |
| `manager_assignment_audit` (`V2`) | `audit_id` (`BIGINT AI`) | `manager_user_id BIGINT`, `employee_user_id BIGINT`, `action ENUM('ASSIGNED','REVOKED')`, `changed_by_hr_user_id BIGINT`, `changed_at`, `reason` | FKs to `users(user_id)` | `idx_manager_assignment_audit_manager` |
| `employee_correction_requests` (`V4`) | `request_id` (`BIGINT AI`) | `employee_user_id BIGINT`, `requested_changes TEXT`, `status ENUM('PENDING','RESOLVED','DISMISSED')`, `resolved_by_hr_user_id BIGINT`, `resolution_note VARCHAR(500)` | FKs to `users(user_id)` | `idx_correction_status`, `idx_correction_employee` |

### 4.3 Missing Tables & Data-Integrity Concerns

- **Missing Operational Tables:** There are **zero** MySQL tables for `attendance_records`, `leave_requests`, `leave_balances`, `leave_attachments`, `departments`, `skills`, `performance_goals`, or `audit_logs` (beyond manager permission/assignment audits).
- **Flyway Disabled + Schema Drift Risk:** `application.yml` defaults `spring.flyway.enabled=false`, and `V4` still bears `-- Status: PROPOSED ONLY (NOT APPLIED)`. `SchemaAutoMigrationRunner` backfills missing columns and tables at runtime **without adding V3/V4 foreign key constraints or indexes**, and logs errors without failing startup—meaning schema state can diverge from `V1`–`V5`.
- **Inconsistent Migration Ordering:** In the pre-V4 backup dump (`db-backups/employee_hr_db_pre_v4_20261024.sql`), `flyway_schema_history` shows ranks `1`, `2`, `3` succeeded (`2026-10-23` to `2026-10-24`), while `V4` and `V5` were introduced after that dump alongside `SchemaAutoMigrationRunner`.
- **Historical Data on Hard Delete:** `deleteSelf` and `deleteUserByHr` execute hard cascading deletes across all 10 tables. Any future attendance, leave, approval, or audit table referencing `users(user_id)` will fail deletion or orphan history unless soft-delete/anonymization policies are introduced.
- **Unindexed / Heavy Payload Storage:** Storing full base64 resume documents directly in `users.resume_data` (`LONGTEXT`) bloats row pages and caused MySQL row-size error `1118` mitigations (`ROW_FORMAT=DYNAMIC`) in `SchemaAutoMigrationRunner`.

---

## 5. Employee Feature Audit

| Feature | Source | Current Behavior | API Dependencies | Status | Missing Capabilities / Limitations |
|---|---|---|---|---|---|
| **Employee Signup & OTP Verification** | `BackendSignIn` (`src/App.tsx`), `AuthController`, `AuthService`, `OtpService` | Collects `firstName`, `lastName`, `email`, `jobRole`, `age`, `mobileNumber`, `gender`, `password`, `confirmPassword`, `resume`; verifies 6-digit email OTP → sets `PENDING_APPROVAL`. | `POST /api/auth/signup`, `POST /api/auth/signup/verify` | **Partially Functional** | `AuthService.signup` lacks resume file-type/size/base64 validation (unlike `/api/employee/resume`), coerces unknown gender strings to `MALE`, and `AuthController.signup` drops fields unless 1 of 6 keys is sent. |
| **Overview Dashboard** | `EmployeeDashboard` (`src/App.tsx`) | Displays greeting banner, Check-in/out KPI card, Leave balance KPI, Profile completion bar, Activity timeline, Account Details, compact Resume card. | `GET /api/employee/personal-details`, `POST /api/employee/resume`, `GET /api/auth/users/{id}/resume` | **Partially Functional** | Check-in/out, Activity timeline, Leave balance (25 - local leaves), and Profile photo all read/write browser `localStorage` only. |
| **Check-In / Check-Out & Attendance History** | `EmployeeDashboard`, `EmployeeAttendance`, `calculateAttendanceCheckout` (`src/lib/auth-client.ts`) | Computes elapsed seconds/minutes/hours client-side (`Present` ≥ 6h, `Half day` ≥ 3h, `Absent` < 3h); displays History & Recent Leaves tabs. | None (uses `meridian-attendance` in `localStorage`) | **Incomplete (Frontend-only)** | No MySQL persistence; Filter button (`button-attendance-filter`) has no `onClick`; timestamps come from browser clock (`Date.now()`). |
| **Leave Application & Proof Attachments** | `EmployeeLeave` | Applies leave with date range, reason, and base64 proof upload (up to 10MB); displays history & proof viewer. | None (uses `meridian-leaves` in `localStorage`) | **Incomplete (Frontend-only)** | No backend persistence or overlap/balance enforcement; base64 proofs inflate `localStorage`; header hardcodes `"14d"`; random leave ID uses 90-value range (`LV-2209..2298`). |
| **Profile & Personal Details** | `EmployeeProfile`, `EmployeeController` | Views & self-updates `name`, `gender`, `mobileNumber`, `residentialAddress`; views/uploads/downloads resume; submits HR correction requests. | `GET/PUT /api/employee/personal-details`, `POST /api/employee/resume`, `GET/POST /api/employee/correction-requests` | **Partially Functional** | Profile photo, `about`, `displayName`, `country`, `language`, `timeZone`, `secondaryEmails` persist only in `localStorage`; `PUT` clears `residential_address` if omitted and lacks DOB/phone bean validation; UI hardcodes `"1 month ago"`. |
| **Manager Access Request** | `ManagerAccessCard`, `ManagerAccessController` | Employee can submit optional reason requesting Manager access and view request status. | `GET /api/manager-access/me`, `POST /api/manager-access/requests` | **Fully Functional** | — |
| **Account Self-Deletion & Theme** | `SettingsPage` | Confirmation modal (`"Delete"`) deletes user from MySQL & clears local directory keys; light/dark theme toggle. | `POST /api/employee/account/delete` | **Partially Functional** | Theme is `localStorage`-only; `signOut` / deletion leaves `meridian-role`, `meridian-attendance`, `meridian-leaves`, `meridian_all_user_profiles` behind on shared browsers; `deactivateSelf` exists in service with no endpoint. |

---

## 6. Manager Feature Audit

| Feature | Source | Current Behavior | API Dependencies | Status | Missing Capabilities / Limitations |
|---|---|---|---|---|---|
| **Manager Signup & Approval Flow** | `BackendSignIn` (`accountType='MANAGER'`), `AuthService`, `HrManagementController` | Creates user with `review_reason='MANAGER_REGISTRATION'`, inserts `PENDING` row in `manager_access_requests` after OTP verify; HR approves. | `POST /api/auth/signup`, `/signup/verify`, `GET /api/hr/manager-access/requests`, `POST .../approve` | **Fully Functional** | Manager-only accounts lose `ROLE_EMPLOYEE`; HR-promoted managers (`createOrPromoteManager`) retain `ROLE_EMPLOYEE`. |
| **Assigned Employee Directory** | `ManagerDashboard`, `ManagerAccessController` | Lists active employees assigned to the manager; views/downloads employee resumes. | `GET /api/manager/employees`, `GET /api/auth/users/{id}/resume` | **Fully Functional** | **Router missing `isManager` route guard**; `GET /api/manager/employees/{id}` and `PATCH` exist on backend (`UPDATE_ASSIGNED_EMPLOYEE_PROFILE`) without dedicated frontend edit UI. |
| **Assigned Pending Registration Review** | `ManagerDashboard`, `ManagerAccessService` | Lists pending registrations where `assigned_manager_user_id = managerId`; approves (activates + assigns employee) or rejects with reason; views/downloads applicant resume. | `GET /api/manager/pending-registrations`, `POST .../approve\|reject`, `GET /api/auth/users/{id}/resume` | **Partially Functional** | Uses `window.confirm` on approve; `approveRegistration` skips `manager_assignment_audit` log; stale `assigned_manager_user_id` allows permanent resume access if not cleared on decision. |
| **Team Leave Review & Attendance Monitoring** | `ManagerDashboard`, `ManagerLeaveReview`, `ManagerAccessController` | Inspects leave proofs & writes recommendation notes into `localStorage`; backend attendance/leave endpoints return `501 NOT_IMPLEMENTED`. | `GET /api/manager/employees/{id}/attendance\|leave` (both return `501`), UI reads `meridian-leaves` | **Incomplete (Backend 501 / Frontend-only)** | Shows **all** local leaves regardless of team assignment; hardcodes reviewer `'Jordan Reed (Manager)'`; missing `isManager` route guard on `/manager/leave-review`. |

---

## 7. HR Feature Audit

| Feature | Source | Current Behavior | API Dependencies | Status | Missing Capabilities / Limitations |
|---|---|---|---|---|---|
| **HR Dashboard Overview** | `HRDashboard` | Displays total employees, pending leaves, check-ins, and attendance rate cards. | Indirectly `GET /api/hr/users`; reads `localStorage` for attendance & leaves | **Incomplete** | Attendance/leave counts are browser-local; greeting (`"Good morning, Avery."`), `"+2 since last month"`, and `"94.6%"` are hardcoded strings. |
| **Registration Approvals & Correction Requests** | `HRRegistrationsPage`, `HrManagementController` | Reviews `PENDING_APPROVAL` users, assigns managers, approves/rejects, activates/deactivates, resolves/dismisses correction requests, views/downloads resumes, deletes users. | `GET /api/hr/employee-registrations`, `/eligible-managers`, `/correction-requests`, `POST .../assign-manager`, `/approve`, `/reject`, `/resolve`, `/dismiss` | **Fully Functional** | Approve/deactivate still rely on `window.confirm()`. |
| **Employee Directory & Details (Read-Only Personal Details)** | `HREmployees`, `HrManagementController` | Syncs directory with MySQL, views personal details read-only, views/downloads resumes, activates/deactivates, permanently deletes. | `GET /api/hr/users`, `GET /api/hr/employees/{id}/personal-details`, `GET /api/hr/users/{id}/resume`, `POST .../activate\|deactivate\|delete` | **Partially Functional** | **"Add Employee" modal writes ONLY to `localStorage`** (`department: 'Student Services'`) without calling `POST /api/hr/employees`; backend `PATCH /api/hr/employees/{id}` still mutates `name`/`employeeId`; `createEmployee` lacks service `ensureHr` check. |
| **Manager Portal Management** | `HRManagers`, `HRAccessPage`, `HrManagementController` | Lists managers, approves/rejects access requests, promotes/creates managers, grants/revokes explicit permissions, assigns/unassigns team members, toggles status, deletes managers. | `GET/POST /api/hr/managers`, `/assignments`, `/permissions`, `/manager-access/requests` | **Partially Functional** | Backend `createOrPromoteManager` inserts new managers with `"INVITATION_PENDING"` and `ACTIVE` status (cannot log in or activate OTP); ignores `department`; `"100%"` KPI hardcoded; `openTeamModal` synthesizes fake team on API catch; `toggleStatus` mutates local state even when backend returns error; revoking manager access doesn't revoke sessions/permissions/assignments. |
| **HR Leave Requests** | `HRLeaveRequests` | Approves/rejects leaves and views proofs in `localStorage`. | None (`meridian-leaves`) | **Incomplete (Frontend-only)** | No MySQL persistence; hardcodes `approvedBy: 'Avery Morgan (HR Admin)'`; hardcoded badge `"1"` on sidebar nav link. |
| **HR Attendance & Reports** | `HRAttendance`, `HRReports` | Views `localStorage` attendance; `HRReports` shows local counts + `"Prepare export"` banner. | None (`meridian-attendance`, `meridian-leaves`) | **Incomplete / Stub** | No real report generation, CSV/PDF download, or backend APIs; print uses `window.print()`. |

---

## 8. Security & Permission Assessment

| Control Area | Verified Enforcement | Identified Gaps / Risks |
|---|---|---|
| **Session Authentication (`AuthSessionFilter`)** | Validates SHA-256 cookie token in `auth_sessions` (`revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`) joined with `users.status = 'ACTIVE'`. Grants `ROLE_<role>`, plus `ROLE_MANAGER` + `PERM_*` for approved managers. | **Manager Revocation Gap:** `HrManagementService.revoke` sets `manager_access_requests.status='REVOKED'` only; it does **not** revoke active `auth_sessions`, `manager_permissions`, or `manager_employee_assignments`, leaving revoked manager-only sessions active with empty authorities. |
| **CSRF Protection (`SecurityConfig`)** | Uses `CookieCsrfTokenRepository.withHttpOnlyFalse()` (`SameSite=Lax`) across all state-changing routes; custom `AccessDeniedHandler` returns JSON `code: "CSRF_ERROR"`. | 1. Uses plain `CsrfTokenRequestAttributeHandler` with `setCsrfRequestAttributeName(null)` instead of `SpaCsrfTokenRequestHandler`.<br>2. CSRF cookie does not inherit `SESSION_COOKIE_SECURE`. |
| **Endpoint & Method Authorization (`SecurityConfig`, Controllers)** | `/api/hr/**` requires `ROLE_HR_ADMIN`; `/api/manager/**` checks `ROLE_MANAGER` + explicit `PERM_*` + active assignment; `PUT /api/hr/employees/{id}/personal-details` always rejects HR with `403`. | 1. `/api/employee/**` only requires `.authenticated()` (HR and manager-only users can hit employee self endpoints).<br>2. Frontend `/manager/*` routes lack an `isManager` route guard.<br>3. `AuthController` resume endpoints allow approved managers to fetch assigned employee resumes without checking `VIEW_ASSIGNED_EMPLOYEES`.<br>4. `ManagerAccessService.isAssignedRegistration` ignores `status = 'PENDING_APPROVAL'`, preserving manager resume access after decision if `assigned_manager_user_id` isn't cleared.<br>5. `HrManagementService.createEmployee` lacks service-level `ensureHr(actorId)`. |
| **Confidential Documents & Upload Safety** | Self-resume upload enforces `.pdf`/`.doc`/`.docx`, valid base64, and ≤ 10 MB decoded size. HR/Manager/Self download checks ownership or assignment. | 1. **Stored XSS / Content-Type Spoofing:** `inferResumeContentType` trusts client-supplied `resumeContentType` (e.g., `text/html` / `image/svg+xml`) and `toResumeResponseEntity` serves `Content-Disposition: inline` on `?download=false`.<br>2. `POST /api/auth/signup` omits extension, base64, and 10 MB size checks on resumes.<br>3. `getUserResume(String id)` / `deleteUserByHr(String id)` fall back to `manager_access_requests.request_id` if numeric `user_id` misses, creating potential ID collision risk.<br>4. No salary/payroll tables or fields currently exist. |
| **Throttling & Validation** | Login throttles after 10 failures per `(email, client_ip)` in 15 min (`auth_login_attempts`); OTP throttles resend cooldown & hourly cap; BCrypt strength `12`. | 1. Non-atomic check-then-insert on `auth_otp_requests`, last-HR admin checks (`COUNT` without `FOR UPDATE`), and `generateNextEmployeeId()` across concurrent requests.<br>2. `ApiExceptionHandler` masks all `IllegalStateException` instances as `"Authentication email service is not configured."`. |

---

## 9. Existing Test & Build Audit

All safe, non-destructive verification commands were executed on December 17, 2026:

### 9.1 Frontend Results

| Check Command | Status | Observed Output / Coverage |
|---|---|---|
| `npm run typecheck` (`tsc -p tsconfig.json --noEmit`) | **Passed** | Exited `0` with 0 errors (`tsconfig.json` excludes `**/*.test.ts`). |
| `npm test -- --run` (`node --test src/lib/auth-client.test.ts --run`) | **Passed (28/28)** | All 28 test cases passed (`0 failed`, `0 skipped`, `0 cancelled`) across CSRF lifecycle, retry logic, error classification, personal details, manager/HR approvals, resumes, deletion, directory sync, and checkout calculation. **All network calls mocked via `globalThis.fetch` stub; 0 React DOM/component tests.** |
| `npm run build` (`vite build --config vite.config.ts`) | **Passed** | Built 1,723 modules cleanly into `dist/public/` (`index.html`, `index-YY-3d_bp.css` 175.25 kB, `index-CtAedqZe.js` 654.50 kB; chunk > 500 kB warning noted). |

### 9.2 Backend Results

| Check Command | Status | Observed Output / Coverage |
|---|---|---|
| `mvn test` (executed in `backend/` via `C:\Users\rapet\.vscode\extensions\oracle.oracle-java-27.0.1\nbcode\java\maven\bin\mvn.cmd test`; default `mvn` not on `PATH`) | **Passed (76/76)** | All 76 JUnit tests passed (`0 failures`, `0 errors`, `0 skipped`) across 9 classes: `ApplicationYamlTest` (1), `EmailServiceTest` (3), `AuthControllerTest` (8), `SecurityConfigHandlersTest` (4), `ApiExceptionHandlerTest` (9), `HrManagementServiceSchemaFallbackTest` (8), `HrApprovalWorkflowTest` (15), `ManagerAccessPolicyTest` (1), `PersonalDetailsAndManagerApprovalTest` (27). Note: heavily mocked against `JdbcTemplate`/services via string SQL matching. |
| `AuthAuthenticationIntegrationTest` (8 `@Tag("integration")` tests, Testcontainers `mysql:8.4`) | **Not Executed / Excluded** | Excluded by `pom.xml` (`<skipIntegrationTests>integration</skipIntegrationTests>`). Static review shows these tests are **stale against current V3+ behavior** (expect immediate login after `verifySignup` instead of `PENDING_APPROVAL`, and `reset()` deletes only V1 tables). |

---

## 10. Enterprise Feature Gap Analysis

Classification key: **Already implemented** | **Partially implemented** | **Not implemented** | **Requires existing functionality improvements** | **Blocked by another dependency**

### 10.1 Employee Domain

| Capability | Classification | Evidence & Rationale |
|---|---|---|
| **Core Identity, Profile, Resume & Self-Service Requests** | **Partially implemented / Requires improvements** | Signup, OTP, personal details (`PUT /api/employee/personal-details`), resume upload/download, and correction requests exist in Spring Boot + MySQL; profile photos/status/preferences remain `localStorage`-only and XSS/validation hardening is needed. |
| **Attendance & Leave Self-Service** | **Not implemented (backend) / Requires replacement** | Frontend UI + `calculateAttendanceCheckout` exist only over `localStorage`; backend has `501 NOT_IMPLEMENTED` manager stubs and no database tables. |
| **Employee Service Centre** | **Partially implemented** | Only free-text profile correction requests (`employee_correction_requests`) exist; lacks structured ticket categories, SLA routing, HR queues, or general service requests. |
| **Document Vault** | **Partially implemented** | Supports a single base64 resume per user in `users.resume_data`; lacks multi-document categorized storage, expiry tracking, external object storage (S3/disk), and safe MIME enforcement. |
| **Career Development & Skills Management** | **Not implemented** | Only a cosmetic sidebar `"Explore Skills"` button navigating to `/employee/profile` exists. |
| **Work Journal, Performance Goals, Learning & Certifications, Policy Acknowledgements, Recognition** | **Not implemented** | Zero database schema, backend APIs, or frontend views exist. |

### 10.2 Manager Domain

| Capability | Classification | Evidence & Rationale |
|---|---|---|
| **Team Directory & Registration Approvals** | **Already implemented (with hardening needed)** | Assigned employee queries, permission checks, and registration approval/rejection exist in `ManagerAccessController` / `ManagerAccessService` (needs route guard & audit/cleanup fixes). |
| **Team Availability Planner** | **Blocked by another dependency** | Blocked until backend Attendance and Leave persistence (plus Holidays/Work Calendars) are migrated from `localStorage` to MySQL. |
| **Team Workload Management & Capacity Planning** | **Not implemented / Blocked** | No project/task/allocation model exists, and leave/availability data is absent on backend. |
| **Team Skills Matrix** | **Blocked by another dependency** | Blocked until Skills taxonomy and Employee Skills profile models are built. |
| **Performance Reviews & One-to-One Meetings** | **Not implemented** | No review cycles, ratings, templates, or 1:1 scheduling/notes entities exist. |

### 10.3 HR Domain

| Capability | Classification | Evidence & Rationale |
|---|---|---|
| **Employee & Manager Governance / Access Control** | **Already implemented (with improvements needed)** | Manager access workflow, granular permission grants/revocations, team assignments, status activation/deactivation, and deletion exist (fix `createOrPromoteManager`, `HRManagers.toggleStatus`, `revoke` session invalidation, `HREmployees.addEmployee`). |
| **Organization Structure (Departments, Reporting Lines, Locations)** | **Not implemented** | `department` is only an unused field in `CreateManagerRequest` and hardcoded strings (`'Student Services'`) in `localStorage`. Only flat 1-to-many `manager_employee_assignments` exist. |
| **Employee Lifecycle, Transfers & Promotion Management** | **Partially implemented / Not implemented** | Supports signup → verification → pending approval → active/inactive/rejected → permanent delete; lacks employment timeline history, structured transfers, promotions, role/compensation history, and retention-safe offboarding. |
| **Recruitment, Onboarding & Offboarding** | **Partially implemented (Registration only)** | Applicant-style signup with resume + approval exists, but no job requisitions, pipelines, onboarding checklists, IT/asset provisioning, or offboarding workflows exist. |
| **Grievance Management & Policy Administration** | **Not implemented** | No confidential case/grievance workflows or versioned policies/acknowledgements exist. |
| **Payroll Foundation** | **Not implemented / Blocked** | No compensation, salary structure, bank/tax details, or pay-run tables exist; depends on backend Attendance & Leave persistence. |
| **Advanced Employee Records** | **Partially implemented** | Stores basic identity, DOB, gender, phone, address, job role, resume; lacks emergency contacts, employment type, work location, ID documents, dependents, and effective-dated job history. |

### 10.4 Intelligence & Analytics Domain

| Capability | Classification | Evidence & Rationale |
|---|---|---|
| **Workforce Analytics & Attendance/Leave Trends** | **Blocked / Not implemented** | `HRDashboard` / `HRReports` currently read `localStorage` stubs and hardcode `"94.6%"`; real analytics are blocked until Attendance, Leave, and Organization schemas exist in MySQL. |
| **Skills Gap Analysis** | **Blocked by another dependency** | Requires Skills Catalog, Role Competency Profiles, and Employee Skills entities first. |
| **Workflow Efficiency, Operational Alerts & What-If Workforce Simulations** | **Not implemented** | Notification bell (`Shell`) is hardcoded `"2"` with `window.alert`; no SLA timestamps across all workflows, event stream, notification center, or capacity/attrition simulation engine exist. |

---

## 11. Technical Debt and Risks

1. **Monolithic Frontend File (`src/App.tsx`, 8,529 lines):** Extremely high coupling; makes modular feature expansion, code splitting (Vite already warns on > 500 kB JS bundle), React Query adoption, and component testing brittle.
2. **Illusion of Persistence (`localStorage` Fallbacks):** Attendance, Leave, Reports, HR Add Employee, and extended Profile attributes appear interactive in the browser but vanish or diverge across browsers/devices and conflict with backend `501` endpoints.
3. **Dual Schema Ownership (`Flyway disabled` vs `SchemaAutoMigrationRunner`):** Startup SQL backfills without FKs/indexes mask drift and hide migration failures; `V4` is marked `PROPOSED ONLY`.
4. **Security Hardening Deficits:**
   - Inline client-controlled `Content-Type` on resume previews (stored XSS vector).
   - Unrevoked sessions/permissions when revoking manager access.
   - Missing role guard on `/manager/*` routes and `/api/employee/**` endpoints.
   - Signup endpoint bypassing resume file validation.
5. **Broken Integration Tests & Mock-Heavy Unit Tests:** `AuthAuthenticationIntegrationTest` fails expectations under V3 rules; all unit tests mock SQL strings or `fetch`, providing zero verification of actual MySQL queries or Spring Security filter chains together.
6. **Legacy Code Clutter:** Unused `SignIn` component, unused `NotFound` page, unused shadcn/ui files, unused `@tanstack/react-query` client, hardcoded demo personas (`Avery Morgan`, `Jordan Reed`), and `window.confirm`/`prompt`/`alert` dialogs.

---

## 12. Recommended Implementation Dependencies

To avoid rework or duplicate storage models across phases:

1. **Foundation Hardening First:** Modularize `src/App.tsx` by domain/portal, adopt `@tanstack/react-query` cleanly, unify `Flyway` migrations (enable controlled forward-only migrations & retire ad-hoc runtime DDL), fix security/resume/revocation/route-guard gaps, and update `AuthAuthenticationIntegrationTest`.
2. **Core Organizational & Employment Spine Second:** Introduce `departments`, `job_titles`/`grades`, `locations`, `employee_profiles` (effective-dated employment status, manager reporting line, extended attributes, avatar metadata) **before** building Lifecycle, Transfers, Promotions, Org Charts, or Payroll.
3. **Unified Document Vault Before Multi-Module Attachments:** Replace inline base64 `LONGTEXT` in `users` with a dedicated `documents` metadata table + binary/object storage layer (with strict MIME allowlists & safe download headers) before adding Leave proofs, Policy PDFs, Grievance evidence, and Certifications.
4. **Core Workforce Transactions (Attendance & Leave) Before Analytics/Manager/Payroll:** Implement MySQL tables & REST APIs for Attendance (`attendance_records`), Holiday Calendars, Leave Types/Balances/Requests, replacing `localStorage` mocks and resolving the `501` Manager endpoints.
5. **Service Desk, Skills & Performance Modules After Org + Document Foundations:** Career/Skills Matrix, Work Journal, Goals/Reviews/1:1s, Service Requests/Grievances, and Policy Administration all rely on the Organization + Document + Employee foundations.
6. **Intelligence, Alerts & Simulations Last:** Workforce Analytics, Attendance/Leave Trends, Skills Gap Analysis, Workflow SLA Metrics, Notification Center, and What-If Simulations should aggregate verified backend data produced by Steps 2–5.

---

## 13. Proposed Development Sequence

- **Phase 1 — Foundation, Security & Schema Consolidation:** Enable clean Flyway migration state; fix resume XSS/validation, manager revocation, `createOrPromoteManager`, `/api/employee/**` & `/manager/*` guards, and `ErrorBoundary`/session cleanup; split `src/App.tsx` into feature modules and wire React Query hooks; repair integration tests.
- **Phase 2 — Organization Core, Extended Employee Records & Document Vault:** Departments, locations, reporting structure, extended MySQL employee profile fields (replacing `localStorage` profile extras & HR "Add Employee"), and secure multi-document vault.
- **Phase 3 — Workforce Operations (Attendance, Leave, Calendars & Real Manager/HR Workflows):** Persist Check-in/Check-out, working hours rules, holiday calendars, leave balances/requests/approvals, and real HR/Manager team endpoints (removing `localStorage` mocks & `501` stubs).
- **Phase 4 — Employee Service Centre, Lifecycle & Policy Administration:** Structured HR service requests, grievance handling, onboarding/offboarding checklists, transfers/promotions history, and versioned policy acknowledgements.
- **Phase 5 — Talent, Skills & Performance Management:** Skills catalog & proficiency matrix, learning/certifications, performance goals, review cycles, 1:1 notes, work journal, and recognition.
- **Phase 6 — Recruitment & Payroll Foundation:** Job requisitions, candidate pipeline integration into onboarding, compensation structures, and attendance/leave-linked payroll preparation.
- **Phase 7 — Workforce Intelligence & Workflow Automation:** Real notifications/operational alerts, attendance/leave/skills-gap dashboards, SLA efficiency tracking, CSV/PDF reporting engine, and what-if capacity simulations.

---

## 14. Files Likely to Require Modification in Future Phases

### Frontend
- [`src/App.tsx`](src/App.tsx) — Break monolith into modular pages, layouts (`Shell`), modals, and portal components; wire React Query; remove `localStorage` operational stores & hardcoded placeholders.
- [`src/lib/auth-client.ts`](src/lib/auth-client.ts) — Refactor into domain API client modules (auth, employee, attendance, leave, manager, hr, documents, org) with strict DTO typing.
- [`src/lib/auth-client.test.ts`](src/lib/auth-client.test.ts) — Expand alongside component/integration tests (e.g., Vitest / Testing Library if introduced cleanly later).
- [`src/index.css`](src/index.css) & `src/pages/*` / `src/components/*` — Reorganize routes and page components cleanly (`not-found.tsx` integration, reusable table/form/modal patterns).

### Backend
- [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml) & [`backend/pom.xml`](backend/pom.xml) — Re-enable disciplined Flyway execution once baseline drift is reconciled; add multipart/object storage properties if moving away from base64 JSON uploads.
- [`backend/src/main/resources/db/migration/`](backend/src/main/resources/db/migration/) — Forward-only `V6+` migrations for org core, document vault, attendance, leave, lifecycle, service requests, skills, performance, payroll, analytics; retire ad-hoc runtime DDL in [`SchemaAutoMigrationRunner.java`](backend/src/main/java/com/example/employeehr/config/SchemaAutoMigrationRunner.java).
- [`SecurityConfig.java`](backend/src/main/java/com/example/employeehr/config/SecurityConfig.java), [`AuthSessionFilter.java`](backend/src/main/java/com/example/employeehr/security/AuthSessionFilter.java), [`ApiExceptionHandler.java`](backend/src/main/java/com/example/employeehr/exception/ApiExceptionHandler.java) — Enforce stricter role scopes, CSRF cookie security/handler alignment, and accurate exception mapping.
- [`AuthController.java`](backend/src/main/java/com/example/employeehr/auth/controller/AuthController.java), [`EmployeeController.java`](backend/src/main/java/com/example/employeehr/auth/controller/EmployeeController.java), [`HrManagementController.java`](backend/src/main/java/com/example/employeehr/hr/controller/HrManagementController.java), [`ManagerAccessController.java`](backend/src/main/java/com/example/employeehr/manager/controller/ManagerAccessController.java) — Harden existing endpoints and add new domain controllers cleanly (`AttendanceController`, `LeaveController`, `OrganizationController`, `DocumentController`, `AnalyticsController`, etc.).
- [`AuthService.java`](backend/src/main/java/com/example/employeehr/auth/service/AuthService.java), [`HrManagementService.java`](backend/src/main/java/com/example/employeehr/hr/service/HrManagementService.java), [`ManagerAccessService.java`](backend/src/main/java/com/example/employeehr/manager/service/ManagerAccessService.java), [`EmailService.java`](backend/src/main/java/com/example/employeehr/auth/service/EmailService.java) — Fix existing concurrency/revocation/validation defects and decompose monolithic services by domain.
- [`backend/src/test/java/com/example/employeehr/`](backend/src/test/java/com/example/employeehr/) — Repair `AuthAuthenticationIntegrationTest` for V3+ semantics and expand end-to-end `MockMvc` + Testcontainers MySQL coverage.
