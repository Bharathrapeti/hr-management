# Meridian HR — Phase 1A & 1A.2: Read-Only Database & Migration Audit

**Date:** December 17, 2026 (Updated with Phase 1A.2 Connectivity Verification)  
**Workspace:** `D:\Projects\employee-hr-system-complete-source`  
**Mode:** Strictly Read-Only Investigation & Documentation (no source code, configuration, migrations, dependencies, or database objects/data were modified).

---

## 0. Phase 1A.2 Connectivity Check Status (`[VERIFIED]` Blocker)

- **Live Connectivity Succeeded?** **No (`Blocked — Missing Datasource Credentials`)**.
- **Exhaustive Config Scan (`[VERIFIED]`):** Across the repository (excluding `node_modules/`, `target/`, `dist/`), the only environment/config files present are [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml), [`backend/.env`](backend/.env), [`backend/.env.example`](backend/.env.example), and [`backend/.gitignore`](backend/.gitignore). No `application-local.yml`, `application-local.properties`, `launch.json`, `.ps1`, `.bat`, or `.cmd` files supply database settings.
- **Expected Environment Variables (`[VERIFIED]` from `application.yml` & `EmployeeHrApplication.java`):**
  - `SPRING_DATASOURCE_URL` — currently **unset** in `backend/.env` and `Process`/`User`/`Machine` Windows scopes.
  - `SPRING_DATASOURCE_USERNAME` — currently **unset** in `backend/.env` and `Process`/`User`/`Machine` Windows scopes.
  - `SPRING_DATASOURCE_PASSWORD` — currently **unset** in `backend/.env` and `Process`/`User`/`Machine` Windows scopes.
  - (`SPRING_FLYWAY_ENABLED` is also unset and defaults to `false`.)
- **How `EmployeeHrApplication.loadLocalEnvIfPresent()` Loads Config (`[VERIFIED]`):** On application launch, Spring Boot checks `.env`, `backend/.env`, and `../backend/.env` and copies unset keys into Java system properties, with [`backend/.gitignore`](backend/.gitignore) ignoring `.env`, `.env.*` (except `.env.example`), `application-local.yml`, and `application-local.properties`.
- **Safe Local Setup / Read-Only Capture Options for the User (`[RECOMMENDATION]`):**
  - **Option A (Approved local `.env` — gitignored):** Add `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` directly to `backend/.env` on your machine (never paste passwords into chat), or
  - **Option B (Terminal-only read-only inspection):** Run the safe read-only SQL queries below inside your own PowerShell/MySQL session (with `-p` interactive prompt) and share the schema/table/history output (without credentials) to complete Section 3/4/6 live verification.

  ```powershell
  & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -h localhost -P 3306 -u <your-mysql-username> -p -D employee_hr_db -e "
    SELECT DATABASE() AS active_db, VERSION() AS mysql_version;
    SELECT TABLE_NAME, ENGINE, ROW_FORMAT, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME;
    SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION;
    SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, CONSTRAINT_NAME;
    SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SEQ_IN_INDEX FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;
    SELECT installed_rank, version, description, type, script, checksum, installed_by, installed_on, success FROM flyway_schema_history ORDER BY installed_rank;
  "
  ```

### Evidence Classification Legend
Throughout this report, findings are explicitly labeled using these categories:
- **[VERIFIED]** — Directly observed in repository source files, SQL migrations, system configuration, or non-destructive CLI outputs during this session.
- **[HISTORICAL]** — Observed in committed/local MySQL backup dumps ([`db-backups/employee_hr_db_pre_v4_20261024.sql`](db-backups/employee_hr_db_pre_v4_20261024.sql) and [`db-backups/employee_hr_scratch_v4_restore.sql`](db-backups/employee_hr_scratch_v4_restore.sql)) dated `2026-10-24`.
- **[UNAVAILABLE]** — Cannot be directly observed in this read-only session because database connection credentials (`SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`) are not present in [`backend/.env`](backend/.env) or persistent Windows environment variables.
- **[ASSUMPTION]** — Analytical inference or expected runtime behavior requiring live verification once credentials are supplied in the operator's shell.
- **[RECOMMENDATION]** — Suggested next engineering or migration step (not yet executed).

---

## 1. Executive Summary

- **[VERIFIED]** The MySQL Windows service (`MySQL81`) is `Running`, TCP port `127.0.0.1:3306` is listening, and `mysql.exe` (`Ver 8.0.46 for Win64`) is installed. However, **live read-only SQL introspection could not execute** because datasource credentials are not stored in [`backend/.env`](backend/.env) or persistent Windows `Process`/`User`/`Machine` environment variables.
- **[VERIFIED]** Flyway auto-migration is **disabled by default** in [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml) (`spring.flyway.enabled: ${SPRING_FLYWAY_ENABLED:false}`). Instead, [`SchemaAutoMigrationRunner.java`](backend/src/main/java/com/example/employeehr/config/SchemaAutoMigrationRunner.java) performs runtime `INFORMATION_SCHEMA` checks and executes `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS` statements on startup and lazily on `BadSqlGrammarException`.
- **[VERIFIED]** `V1__authentication.sql` through `V5__signup_profile_details_and_resume.sql` define **11 application tables** (`users`, `auth_otps`, `auth_otp_requests`, `auth_sessions`, `auth_login_attempts`, `manager_access_requests`, `manager_permissions`, `manager_employee_assignments`, `manager_permission_audit`, `manager_assignment_audit`, `employee_correction_requests`).
- **[HISTORICAL]** Local database dumps from `2026-10-24` show `flyway_schema_history` had only **V1, V2, and V3** applied cleanly (`installed_rank` 1–3). [`V4__employee_personal_details_and_manager_approval.sql`](backend/src/main/resources/db/migration/V4__employee_personal_details_and_manager_approval.sql) still carries `-- Status: PROPOSED ONLY (NOT APPLIED)`, and [`V5__signup_profile_details_and_resume.sql`](backend/src/main/resources/db/migration/V5__signup_profile_details_and_resume.sql) has no recorded Flyway entry in the historical dump.
- **[VERIFIED]** Significant schema drift risk exists: `SchemaAutoMigrationRunner` backfills V3/V4/V5 columns and V2/V4 tables **without creating V3/V4 foreign keys or indexes**, silently catches DDL exceptions, and skips initialization entirely if `users` (V1) does not exist. Meanwhile, **Attendance, Leave, Holiday, Department, Skill, Document Vault, and Reporting tables do not exist anywhere in the schema or migrations**, and Manager endpoints for attendance/leave explicitly return `501 NOT_IMPLEMENTED`.

---

## 2. Database Connectivity Status

### 2.1 Configuration Inspection (`[VERIFIED]`)
- **Application config ([`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml)):**
  - `spring.datasource.url: ${SPRING_DATASOURCE_URL}` (no fallback default)
  - `spring.datasource.username: ${SPRING_DATASOURCE_USERNAME}` (no fallback default)
  - `spring.datasource.password: ${SPRING_DATASOURCE_PASSWORD}` (no fallback default)
  - `spring.datasource.driver-class-name: com.mysql.cj.jdbc.Driver`
  - `spring.flyway.enabled: ${SPRING_FLYWAY_ENABLED:false}`
  - `spring.flyway.baseline-on-migrate: true`
- **Local `.env` loader ([`EmployeeHrApplication.java`](backend/src/main/java/com/example/employeehr/EmployeeHrApplication.java)):** Checks `.env`, `backend/.env`, and `../backend/.env` at startup and sets Java system properties if absent.
- **Actual files checked:**
  - Root `.env`: Not present (`none`).
  - [`backend/.env`](backend/.env): Contains only `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `AUTH_MAIL_FROM`, `APP_FRONTEND_ORIGIN=http://localhost:3000`, `SESSION_COOKIE_SECURE=false`. **No `SPRING_DATASOURCE_*` keys are defined here.**
  - [`backend/.env.example`](backend/.env.example): Documents placeholder format `SPRING_DATASOURCE_URL=jdbc:mysql://localhost:3306/employee_hr_db`.
  - Windows `Process`, `User`, and `Machine` environment variables: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, and `SPRING_FLYWAY_ENABLED` are all **unset** in this shell context.

### 2.2 Server & Network Reachability (`[VERIFIED]`)
- **MySQL Client Binary:** `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe` → `Ver 8.0.46 for Win64 on x86_64 (MySQL Community Server - GPL)`.
- **Windows Service:** `MySQL81` → `Running`.
- **TCP Reachability:** `127.0.0.1:3306` → `True` (listening).
- **Connection Attempt Status:** Could **not** connect in this session because datasource username/password/URL are not configured in `.env` or OS environment variables (must be passed transiently when launching the backend process).

### 2.3 Safe Local Configuration Instructions (Without Exposing Secrets) (`[RECOMMENDATION]`)
To run read-only checks or allow Spring Boot to connect in a local terminal session without committing secrets to Git:
1. Verify [`backend/.env`](backend/.env) is listed in `backend/.gitignore` before adding local variables, or inject them only in your active PowerShell session:
   ```powershell
   $env:SPRING_DATASOURCE_URL = "jdbc:mysql://localhost:3306/employee_hr_db"
   $env:SPRING_DATASOURCE_USERNAME = "<your-mysql-username>"
   $env:SPRING_DATASOURCE_PASSWORD = "<your-mysql-password>"
   ```
2. For a read-only `mysql` session without putting passwords in command history:
   ```powershell
   & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -h localhost -P 3306 -u <your-mysql-username> -p -D employee_hr_db
   ```
   (Enter the password interactively at the prompt; never store real credentials in `.env.example`, `application.yml`, or audit documents.)

---

## 3. Actual Database Identity

| Attribute | Value | Classification | Source |
|---|---|---|---|
| **Expected Database Name** | `employee_hr_db` | **[VERIFIED]** / **[HISTORICAL]** | [`backend/README.md`](backend/README.md), [`backend/.env.example`](backend/.env.example), [`db-backups/employee_hr_db_pre_v4_20261024.sql`](db-backups/employee_hr_db_pre_v4_20261024.sql) |
| **Installed MySQL Server / Client Version** | MySQL `8.0.46` (`MySQL81` service running on `127.0.0.1:3306`) | **[VERIFIED]** | `mysql.exe --version`, `Get-Service *mysql*`, `Test-NetConnection` |
| **Historical Charset / Engine** | `InnoDB`, `utf8mb4`, `utf8mb4_unicode_ci` | **[HISTORICAL]** | [`db-backups/employee_hr_db_pre_v4_20261024.sql`](db-backups/employee_hr_db_pre_v4_20261024.sql) |
| **Live Connected Schema, Server Version & Row Counts** | Not directly queried | **[UNAVAILABLE]** | Missing `SPRING_DATASOURCE_URL` / `USERNAME` / `PASSWORD` in shell & `.env` |

---

## 4. Complete Table Inventory (Migration-Defined & Runtime-Managed)

> **Live DB Note:** Exact live `SHOW TABLES`, `INFORMATION_SCHEMA.COLUMNS`, and live row counts are **[UNAVAILABLE]** until credentials are supplied. The complete inventory below reflects **[VERIFIED]** DDL from `V1`–`V5` SQL files and [`SchemaAutoMigrationRunner.java`](backend/src/main/java/com/example/employeehr/config/SchemaAutoMigrationRunner.java), paired with **[HISTORICAL]** table states from the `2026-10-24` backup dumps.

### 4.1 Expected Application Tables (11 Tables Across `V1`–`V5`)

| # | Table Name | Origin Migration | Auto-Created by `SchemaAutoMigrationRunner`? | Historical Dump (`2026-10-24`) | Primary Key | Expected Purpose |
|---|---|---|---|---|---|---|
| 1 | `users` | `V1` (altered `V3`, `V4`, `V5`) | **No** (columns/ENUMs backfilled only if table already exists) | Present (`AUTO_INCREMENT=7`, 2 users) | `user_id BIGINT AI` | User identity, auth credentials, role, lifecycle status, approval audit, personal details, resume payload |
| 2 | `auth_otps` | `V1` (altered `V2`) | **No** (only `purpose` ENUM altered) | Present (7 rows) | `otp_id BIGINT AI` | Single-use expiring SHA-256 OTP hashes |
| 3 | `auth_otp_requests` | `V1` (altered `V2`) | **No** (only `purpose` ENUM altered) | Present (7 rows) | `request_id BIGINT AI` | OTP issuance rate-limiting / resend cooldown log |
| 4 | `auth_sessions` | `V1` | **No** | Present (7 rows) | `session_id BIGINT AI` | Persistent `HttpOnly` cookie sessions (`token_hash`) |
| 5 | `auth_login_attempts` | `V1` | **No** | Present (9 rows) | `attempt_id BIGINT AI` | Per `(email, client_ip)` login failure/success log |
| 6 | `manager_access_requests` | `V2` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | Present (1 approved row) | `request_id BIGINT AI` | Employee/manager requests for Manager privileges |
| 7 | `manager_permissions` | `V2` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | Present (0 rows) | `permission_id BIGINT AI` | Explicit active/revoked permission codes per manager |
| 8 | `manager_employee_assignments` | `V2` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | Present (0 rows) | `assignment_id BIGINT AI` | Active/revoked manager-to-employee assignment mapping |
| 9 | `manager_permission_audit` | `V2` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | Present (0 rows) | `audit_id BIGINT AI` | Immutable audit trail for permission grants/revocations |
| 10 | `manager_assignment_audit` | `V2` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | Present (0 rows) | `audit_id BIGINT AI` | Immutable audit trail for team assignments/revocations |
| 11 | `employee_correction_requests` | `V4` | **Yes** (`CREATE TABLE IF NOT EXISTS`) | **Absent** (created after `pre_v4` dump) | `request_id BIGINT AI` | Free-text employee profile correction requests to HR |
| — | `flyway_schema_history` | Flyway metadata | No | Present (ranks 1–3) | `installed_rank INT` | Flyway migration ledger (when Flyway runs) |

---

## 5. Important Columns, Constraints, ENUMs & Relationships (`[VERIFIED]`)

### 5.1 `users` Table Full Column Matrix (`V1` + `V3` + `V4` + `V5`)

| Column | Data Type & Nullability | Default / Extra | Source Migration / Runner | Constraints / Notes |
|---|---|---|---|---|
| `user_id` | `BIGINT NOT NULL` | `AUTO_INCREMENT` | `V1` | **PK** |
| `employee_id` | `VARCHAR(64) NULL` | `NULL` | `V1` | `UNIQUE`; auto-populated lazily by `HrManagementService.getPersonalDetails` (`EMP-0001`…) |
| `name` | `VARCHAR(160) NOT NULL` | — | `V1` | Display full name |
| `first_name` | `VARCHAR(80) NULL` | `NULL` | `V5` + Runner | Separated first name collected on signup |
| `last_name` | `VARCHAR(80) NULL` | `NULL` | `V5` + Runner | Separated last name collected on signup |
| `job_role` | `VARCHAR(120) NULL` | `NULL` | `V5` + Runner | Job designation collected on signup |
| `age` | `INT NULL` | `NULL` | `V5` + Runner | Stored on signup; overridden dynamically in DTO if `date_of_birth` is present |
| `gender` | `VARCHAR(32) NULL` | `NULL` | `V4` + Runner | Normalized uppercase (`MALE`, `FEMALE`, etc.; signup fallback coerces unrecognized non-blank strings to `MALE`) |
| `date_of_birth` | `DATE NULL` | `NULL` | `V4` + Runner | Optional DOB updated via `/api/employee/personal-details` |
| `residential_address` | `VARCHAR(500) NULL` | `NULL` | `V4` + Runner | Optional residential address |
| `mobile_number` | `VARCHAR(32) NULL` | `NULL` | `V4` + Runner | Collected on signup & editable by employee |
| `email` | `VARCHAR(320) NOT NULL` | — | `V1` | `UNIQUE` |
| `password_hash` | `VARCHAR(255) NOT NULL` | — | `V1` | BCrypt strength `12` (note: HR `createOrPromoteManager` writes sentinel `"INVITATION_PENDING"` for new managers) |
| `role` | `ENUM('EMPLOYEE', 'HR_ADMIN') NOT NULL` | — | `V1` | Persisted primary role (`MANAGER` is derived via `manager_access_requests`, not stored in `role`) |
| `status` | `ENUM('ACTIVE', 'INACTIVE', 'PENDING_APPROVAL', 'REJECTED') NOT NULL` | `'INACTIVE'` | `V1` (`ACTIVE`,`INACTIVE`) → `V3` + Runner | Controls login (`AuthService.login`) & session filter (`AuthSessionFilter`) |
| `email_verified_at` | `TIMESTAMP NULL` | `NULL` | `V1` | Populated on `verifySignup`, `activateInvitation`, or HR bootstrap |
| `created_at` | `TIMESTAMP NOT NULL` | `CURRENT_TIMESTAMP` | `V1` | — |
| `updated_at` | `TIMESTAMP NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | `V1` | — |
| `last_login_at` | `TIMESTAMP NULL` | `NULL` | `V1` | Updated on successful password login |
| `reviewed_by_hr_user_id` | `BIGINT NULL` | `NULL` | `V3` + Runner | Self-FK `fk_users_reviewer -> users(user_id)` in `V3` (**omitted by Runner**) |
| `reviewed_at` | `TIMESTAMP NULL` | `NULL` | `V3` + Runner | Decision timestamp |
| `review_reason` | `VARCHAR(500) NULL` | `NULL` | `V3` + Runner | Overloaded: also stores `"MANAGER_REGISTRATION"` / `"Manager Registration"` sentinel used by `AuthSessionFilter` & `AuthService` |
| `assigned_manager_user_id` | `BIGINT NULL` | `NULL` | `V4` + Runner | Self-FK `fk_users_assigned_manager -> users(user_id)` in `V4` (**omitted by Runner**) |
| `resume_file_name` | `VARCHAR(255) NULL` | `NULL` | `V5` + Runner | Original uploaded filename |
| `resume_content_type` | `VARCHAR(100) NULL` | `NULL` | `V5` + Runner | Client/inferred MIME type |
| `resume_file_size` | `BIGINT NULL` | `NULL` | `V5` + Runner | Size in bytes |
| `resume_data` | `LONGTEXT NULL` | `NULL` | `V5` + Runner | Base64 or data-URI encoded resume document inside row |

### 5.2 Remaining Tables — Columns, ENUMs, Generated Keys & Constraints (`[VERIFIED]`)

- **`auth_otps`**: `otp_id (PK)`, `user_id (FK -> users)`, `purpose ENUM('SIGNUP','PASSWORD_RESET','HR_INVITATION')` (`V2`), `otp_hash CHAR(64)`, `expires_at TIMESTAMP`, `attempts INT DEFAULT 0`, `used_at TIMESTAMP NULL`, `created_at TIMESTAMP`. Indexes: `idx_auth_otps_lookup(user_id, purpose, created_at)`, `idx_auth_otps_expiry(expires_at)`.
- **`auth_otp_requests`**: `request_id (PK)`, `user_id (FK -> users)`, `purpose ENUM('SIGNUP','PASSWORD_RESET','HR_INVITATION')` (`V2`), `requested_at TIMESTAMP`. Index: `idx_auth_otp_requests_rate(user_id, purpose, requested_at)`.
- **`auth_sessions`**: `session_id (PK)`, `user_id (FK -> users)`, `token_hash CHAR(64) UNIQUE`, `expires_at TIMESTAMP`, `created_at TIMESTAMP`, `revoked_at TIMESTAMP NULL`. Index: `idx_auth_sessions_active(token_hash, expires_at, revoked_at)`.
- **`auth_login_attempts`**: `attempt_id (PK)`, `email VARCHAR(320)`, `client_ip VARCHAR(64)`, `succeeded BOOLEAN DEFAULT FALSE`, `attempted_at TIMESTAMP`. No FK. Index: `idx_auth_login_attempts(email, client_ip, attempted_at)`.
- **`manager_access_requests`**: `request_id (PK)`, `requesting_user_id (FK -> users)`, `status ENUM('PENDING','APPROVED','REJECTED','REVOKED')`, `submitted_at`, `reviewed_by_hr_user_id (FK -> users)`, `reviewed_at`, `review_reason VARCHAR(500)`, generated stored column `pending_user_id` (`CASE WHEN status = 'PENDING' THEN requesting_user_id ELSE NULL END`, `UNIQUE` — guarantees at most one `PENDING` request per user). Indexes: `idx_manager_requests_status`, `idx_manager_requests_user`.
- **`manager_permissions`**: `permission_id (PK)`, `manager_user_id (FK -> users)`, `permission_code VARCHAR(80)`, `granted_by_hr_user_id (FK -> users)`, `granted_at`, `revoked_at`, `revoked_by_hr_user_id (FK -> users)`, `revoke_reason VARCHAR(500)`, generated stored column `active_permission_key` (`CASE WHEN revoked_at IS NULL THEN 1 ELSE NULL END`) with `UNIQUE KEY uq_manager_active_permission(manager_user_id, permission_code, active_permission_key)`. Index: `idx_manager_permissions_lookup`.
- **`manager_employee_assignments`**: `assignment_id (PK)`, `manager_user_id (FK -> users)`, `employee_user_id (FK -> users)`, `assigned_by_hr_user_id (FK -> users)`, `assigned_at`, `revoked_at`, `revoked_by_hr_user_id (FK -> users)`, `revoke_reason VARCHAR(500)`, generated stored column `active_assignment_key` (`CASE WHEN revoked_at IS NULL THEN 1 ELSE NULL END`) with `UNIQUE KEY uq_manager_active_assignment(manager_user_id, employee_user_id, active_assignment_key)`. Indexes: `idx_manager_assignments_manager`, `idx_manager_assignments_employee`.
- **`manager_permission_audit`**: `audit_id (PK)`, `manager_user_id (FK -> users)`, `permission_code VARCHAR(80)`, `action ENUM('GRANTED','REVOKED')`, `changed_by_hr_user_id (FK -> users)`, `changed_at`, `reason VARCHAR(500)`. Index: `idx_manager_permission_audit_manager`.
- **`manager_assignment_audit`**: `audit_id (PK)`, `manager_user_id (FK -> users)`, `employee_user_id (FK -> users)`, `action ENUM('ASSIGNED','REVOKED')`, `changed_by_hr_user_id (FK -> users)`, `changed_at`, `reason VARCHAR(500)`. Index: `idx_manager_assignment_audit_manager`.
- **`employee_correction_requests`**: `request_id (PK)`, `employee_user_id (FK -> users)`, `requested_changes TEXT`, `status ENUM('PENDING','RESOLVED','DISMISSED') DEFAULT 'PENDING'`, `created_at`, `resolved_by_hr_user_id (FK -> users)`, `resolved_at`, `resolution_note VARCHAR(500)`. Indexes: `idx_correction_status`, `idx_correction_employee`.

### 5.3 Entity Relationship Summary (`[VERIFIED]`)

```text
users (1) ───────< (0..*) auth_otps / auth_otp_requests / auth_sessions
users (1) ──(self)──< (0..*) users.reviewed_by_hr_user_id (V3)
users (1) ──(self)──< (0..*) users.assigned_manager_user_id (V4)
users (1) ───────< (0..*) employee_correction_requests (employee_user_id, resolved_by_hr_user_id)
users (1) ───────< (0..*) manager_access_requests (requesting_user_id, reviewed_by_hr_user_id)
users (1) ───────< (0..*) manager_permissions / manager_permission_audit
users (1) ───────< (0..*) manager_employee_assignments / manager_assignment_audit
```

---

## 6. Flyway Migration History

### 6.1 Flyway Configuration Status (`[VERIFIED]`)
- `spring.flyway.enabled` defaults to **`false`** in [`application.yml`](backend/src/main/resources/application.yml) (`baseline-on-migrate: true`).
- Flyway scripts on disk:
  1. [`V1__authentication.sql`](backend/src/main/resources/db/migration/V1__authentication.sql)
  2. [`V2__manager_access.sql`](backend/src/main/resources/db/migration/V2__manager_access.sql)
  3. [`V3__employee_approval.sql`](backend/src/main/resources/db/migration/V3__employee_approval.sql)
  4. [`V4__employee_personal_details_and_manager_approval.sql`](backend/src/main/resources/db/migration/V4__employee_personal_details_and_manager_approval.sql) (annotated `-- Status: PROPOSED ONLY (NOT APPLIED)`)
  5. [`V5__signup_profile_details_and_resume.sql`](backend/src/main/resources/db/migration/V5__signup_profile_details_and_resume.sql)

### 6.2 Recorded History vs Live Ledger

- **Live `flyway_schema_history`:** **[UNAVAILABLE]** (no DB credentials configured in shell/`.env`).
- **Historical Backup Ledger (`[HISTORICAL]` from [`db-backups/employee_hr_db_pre_v4_20261024.sql`](db-backups/employee_hr_db_pre_v4_20261024.sql) and [`employee_hr_scratch_v4_restore.sql`](db-backups/employee_hr_scratch_v4_restore.sql)):**

| `installed_rank` | `version` | `description` | `type` | `script` | `checksum` | `installed_by` | `installed_on` | `success` |
|---|---|---|---|---|---:|---|---|---|
| 1 | `1` | `authentication` | `SQL` | `V1__authentication.sql` | `1881988468` | `root` | `2026-10-23 16:11:38` | `1` |
| 2 | `2` | `manager access` | `SQL` | `V2__manager_access.sql` | `-746448293` | `root` | `2026-10-23 16:11:39` | `1` |
| 3 | `3` | `employee approval` | `SQL` | `V3__employee_approval.sql` | `-995515416` | `root` | `2026-10-24 10:03:04` | `1` |

- **[ASSUMPTION]** Because Flyway is disabled by default (`false`) and `SchemaAutoMigrationRunner` runs unconditionally on startup, the active local `employee_hr_db` instance likely contains V4/V5 columns added by `SchemaAutoMigrationRunner` (or manual scratch SQL like [`db-backups/V4_scratch_test.sql`](db-backups/V4_scratch_test.sql)) **without** corresponding `V4` and `V5` rows in `flyway_schema_history`.

---

## 7. Migration-versus-Live-Schema Comparison

| Comparison Dimension | Observed / Code-Verified Findings | Classification |
|---|---|---|
| **1. Tables in DB missing from migrations** | Only `flyway_schema_history` (Flyway-managed) appears in backup dumps alongside V1–V3 tables; live non-migration tables are unconfirmed without DB credentials. | **[HISTORICAL]** / **[UNAVAILABLE]** |
| **2. Tables expected by application missing from DB** | Backend `ManagerAccessController` exposes `/attendance` and `/leave` endpoints returning `501 NOT_IMPLEMENTED`; frontend implements local Attendance, Leave, Reports, and Photo/Profile extras via `localStorage`. **Zero** backend SQL migrations or tables exist for `attendance`, `leave_requests`, `leave_balances`, `departments`, `skills`, `documents`, or `reports`. | **[VERIFIED]** |
| **3. Missing columns, indexes, FKs (`Runner` vs `V3`–`V5`)** | `SchemaAutoMigrationRunner` adds V3/V4/V5 column definitions on `users` **without** `fk_users_reviewer`, `fk_users_assigned_manager`, `idx_users_status_created`, or `idx_users_assigned_manager_status`, and ignores `AFTER ...` column ordering. | **[VERIFIED]** |
| **4. Differences between migration history & actual schema** | Historical dump records only V1–V3 in `flyway_schema_history`; `V4` and `V5` changes are applied out-of-band by `SchemaAutoMigrationRunner` while Flyway remains off. Enabling Flyway now without reconciliation would collide on `Duplicate column name` / `Table already exists` if V4/V5 were executed directly. | **[VERIFIED]** / **[ASSUMPTION]** |
| **5. Duplicate or conflicting DDL** | `V4` + `V5` + `SchemaAutoMigrationRunner` define identical column names, **not idempotently**: Flyway `ALTER TABLE users ADD COLUMN ...` fails if `SchemaAutoMigrationRunner` already added those columns (unless guarded or baselined). Meanwhile, `V5` (`ALTER TABLE users ADD ...`) has no `ROW_FORMAT=DYNAMIC` handling on large tables, whereas `SchemaAutoMigrationRunner` dynamically converts `ROW_FORMAT=DYNAMIC` on MySQL error `1118`. | **[VERIFIED]** |
| **6. Runtime DDL causing schema drift** | `SchemaAutoMigrationRunner` runs DDL against live DB silently, converts `users` row format opportunistically, omits FKs/indexes, and catches exceptions (`log.warn` / `ignored`). Different environments (fresh Flyway DB vs upgraded runtime DB) end up with **different foreign keys, indexes, column positions, and row formats**. | **[VERIFIED]** |
| **7. Can Flyway safely be considered for future migrations?** | **Yes — after baseline/reconciliation.** Because `V1`–`V3` were originally tracked by Flyway and `baseline-on-migrate: true` is configured, Flyway can cleanly manage `V6+` **only after** verifying live `flyway_schema_history`, reconciling/making idempotent or baselining `V4` & `V5` state, adding missing `V3`/`V4` indexes & FKs safely, and retiring runtime DDL from `SchemaAutoMigrationRunner`. | **[RECOMMENDATION]** |

---

## 8. `SchemaAutoMigrationRunner` Audit ([`SchemaAutoMigrationRunner.java`](backend/src/main/java/com/example/employeehr/config/SchemaAutoMigrationRunner.java))

Verified behaviors, capabilities, and hazards:

1. **Startup Early Exit (`run`, lines 70–72):** If `users` table does not exist (e.g., empty database), `SchemaAutoMigrationRunner` immediately returns without creating V1 tables (`users`, `auth_otps`, `auth_otp_requests`, `auth_sessions`, `auth_login_attempts`).
2. **Column Additions (`REQUIRED_USER_COLUMNS`, lines 26–46, 130–159):** Iterates 16 columns from V3 (`reviewed_*`), V4 (`gender`, `date_of_birth`, `residential_address`, `mobile_number`, `assigned_manager_user_id`), and V5 (`first_name`, `last_name`, `job_role`, `age`, `resume_*`) and executes plain `ALTER TABLE users ADD COLUMN <col> <type>`.
   - Catches `1060` (`duplicate column`) to skip conflicts.
   - Catches `1118` (`row size too large`) and runs `ALTER TABLE users ROW_FORMAT=DYNAMIC` once before retrying.
   - On any other error, logs `log.error` and continues silently (does **not** fail fast).
3. **Missing Foreign Keys & Indexes (`[VERIFIED]`):** Never creates `V3` FK `fk_users_reviewer` or index `idx_users_status_created`, and never creates `V4` FK `fk_users_assigned_manager` or index `idx_users_assigned_manager_status`.
4. **Silent Failure Swallowing (`lines 127, 202, 225, 251, 276, 303, 322, 342, 360`):** `ensureResumeDataLongText`, `ensureMysqlEnumColumns`, `ensureCorrectionRequestsTable`, and all five `ensureManagerTables` blocks wrap DDL inside empty `catch (Exception ignored) {}` blocks—meaning failed `ENUM` updates or table creation errors are completely invisible at runtime.
5. **Lazy Runtime Invocation (`ensureUserSchemaReady`, line 83):** Called synchronously by `AuthService` and `HrManagementService` inside `catch (BadSqlGrammarException)` blocks on user requests, meaning HTTP request threads can block on metadata inspection and `ALTER TABLE` locks (`Metadata Lock` contention on MySQL).
6. **Table Creation Order Hazard (`lines 206–345`):** Creates `employee_correction_requests` and all 5 V2 manager tables via `CREATE TABLE IF NOT EXISTS` when `users` exists, enforcing FKs to `users(user_id)`.

---

## 9. Data-Integrity Risks (`[VERIFIED]`)

1. **Missing Self-FKs & Missing Indexes on Auto-Migrated `users`:** On databases upgraded via `SchemaAutoMigrationRunner` rather than Flyway `V3`/`V4`, `users.reviewed_by_hr_user_id` and `users.assigned_manager_user_id` have no FK constraints or indexes—allowing dangling IDs and unindexed scans on `/api/manager/pending-registrations` (`WHERE assigned_manager_user_id = ?`).
2. **Stale `assigned_manager_user_id` Lifecycle Bug (`ManagerAccessService` lines 161, 218, 259; `HrManagementService` lines 879, 904, 936):**
   - `assigned_manager_user_id` is set when HR assigns a manager to a `PENDING_APPROVAL` registration, and is **not cleared** when approved, rejected, or when the assignment row in `manager_employee_assignments` is revoked.
   - `ManagerAccessService.isAssignedRegistration` queries `SELECT user_id FROM users WHERE user_id = ? AND assigned_manager_user_id = ?` without filtering `status = 'PENDING_APPROVAL'`, allowing a former registration manager to retain resume view access indefinitely via `AuthController`.
3. **Permanent Hard Account Deletion Integrity & Silent Catch (`HrManagementService.executePermanentUserDeletion`, lines 1276–1326):**
   - Nullifies or deletes rows across 10 tables in fixed SQL steps before `DELETE FROM users WHERE user_id = ?`.
   - Steps 1–6 catch `BadSqlGrammarException` and swallow it; no FK verification or archival occurs. Once any future historical HR table (`attendance`, `leave`, `payroll`, `grievances`) links `user_id`, permanent deletion will either break historical auditability or fail with FK constraint errors (`1451`).
   - Also deletes `auth_login_attempts` rows by email, destroying security audit trails upon self-deletion.
4. **Manager Revocation Consistency Gap (`HrManagementService.revoke`, lines 1082–1090):** Revoking manager access only updates `manager_access_requests.status = 'REVOKED'`. It leaves:
   - Active rows in `manager_permissions` (`revoked_at IS NULL`) intact.
   - Active rows in `manager_employee_assignments` (`revoked_at IS NULL`) intact.
   - Active rows in `auth_sessions` (`revoked_at IS NULL`) unrevoked.
   - Sentinel `"MANAGER_REGISTRATION"` in `users.review_reason` unchanged.
5. **Manager Registration Audit Trail Omission (`ManagerAccessService.approveRegistration`, lines 227–228):** Approving an assigned registration inserts into `manager_employee_assignments` directly (`assigned_by_hr_user_id = managerId`, reusing an HR column for a Manager actor ID) **without** writing a corresponding row to `manager_assignment_audit`.
6. **Identifier Resolution Ambiguity (`HrManagementService` lines 383–405, 1219–1255):** `getUserResume(String id)` and `deleteUserByHr(String id)` attempt `users.user_id = ?`, then fall back to `manager_access_requests.request_id = ?` before checking `employee_id` or `email`. If a numeric `user_id` was previously deleted and happens to match an existing `request_id`, operations target the requester from `manager_access_requests` instead of reporting not found.
7. **Concurrent Races Without Database Locking:**
   - `HrManagementService.generateNextEmployeeId()` (`synchronized` only per JVM) scans all `employee_id` rows in memory (`MAX + 1`) and falls back to `"EMP-" + System.currentTimeMillis()`. Moreover, `GET /api/employee/personal-details` (`getPersonalDetails`, read operation!) issues `UPDATE users SET employee_id = ?` when missing.
   - `OtpService.issue` checks `auth_otp_requests` limits via non-locked `SELECT COUNT(*)` before `INSERT`, allowing parallel requests to bypass resend cooldowns and hourly limits.
   - Last-active `HR_ADMIN` checks (`SELECT COUNT(*) FROM users WHERE role = 'HR_ADMIN' AND status = 'ACTIVE' AND user_id <> ?`) execute without `FOR UPDATE` locking in `deactivate`, `deleteSelf`, and `deleteUserByHr`.
8. **Manager Credential Integrity Defect (`HrManagementService.createOrPromoteManager`, lines 208–225):** When HR creates a brand-new manager, it inserts `status = 'ACTIVE'` and `password_hash = 'INVITATION_PENDING'` without creating any `HR_INVITATION` OTP row (and `activateInvitation` rejects `ACTIVE` users), producing an account that cannot sign in unless password-reset OTP is used.
9. **Overloaded Columns & Unvalidated Base64 Blob Storage:**
   - `users.review_reason` doubles as rejection feedback and account-type marker (`"MANAGER_REGISTRATION"` / `"Manager Registration"`), checked by `AuthSessionFilter` via `.toUpperCase().startsWith("MANAGER")`.
   - `users.resume_data` stores multi-megabyte base64 strings inline in `users`, forcing MySQL `ROW_FORMAT=DYNAMIC`, inflating all `SELECT *` / row scans, and bypassing file-type/size/base64 checks in `AuthService.signup` (validated only in `updateOwnResume`).
   - `AuthService.signup` silently converts any unknown non-blank `gender` string into `"MALE"`.

---

## 10. Missing Tables & Constraints Needed for Enterprise Evolution (`[VERIFIED]`)

Comparing current database entities against [`docs/phase-1-system-design.md`](docs/phase-1-system-design.md) and the Phase 0 enterprise roadmap:

1. **Missing Core HR Entities (0 database tables today):**
   - `departments`, `locations`, `job_roles` / grades, `employee_profiles` / effective-dated employment history (currently `department` in `CreateManagerRequest` is ignored).
   - `attendance_records` (daily check-in/out UTC instants, business work date, server-computed working seconds, status; plus unique `(employee_user_id, work_date)` constraint).
   - `holiday_calendars` / `work_schedules`.
   - `leave_types`, `leave_balances`, `leave_requests`, `leave_attachments` (replacing `localStorage` arrays and base64 proofs).
   - `documents` vault (metadata, category, owner, retention/expiry, validated MIME type, object key/external storage reference instead of inline `users.resume_data`).
   - `service_requests` / `grievances` / `policies` & `policy_acknowledgements`.
   - `skills`, `employee_skills`, `goals`, `performance_reviews`, `one_on_one_meetings`.
   - `compensation_structures` / `payroll_runs` (when payroll phase begins).
2. **Missing Constraints in Current Schema:**
   - `CHECK` constraints or normalized lookup references for `gender`, `permission_code`, and `review_reason` account-type markers (separating account subtype from free-text `review_reason`).
   - Explicit `employee_type` / account subtype column on `users` (replacing `review_reason` sentinel overload).
   - Non-destructive archival / soft-delete (`deleted_at`, anonymized PII fields) instead of cascading hard `DELETE` once attendance/leave/audit tables exist.

---

## 11. Recommended Safe Migration Strategy (`[RECOMMENDATION]`)

Do **not** toggle `spring.flyway.enabled=true` blindly while `V4` and `V5` columns already exist from `SchemaAutoMigrationRunner`. Recommended step-by-step sequence:

1. **Read-Only Live Schema Capture (Next Check Step):** Supply datasource env vars in a local shell and inspect `SHOW TABLES`, `SHOW CREATE TABLE` for all tables, `flyway_schema_history`, and `INFORMATION_SCHEMA` constraints/indexes on the live `employee_hr_db`.
2. **Snapshot Backup Before Any Migration Work:** Take a fresh logical backup (`mysqldump`) prior to any Flyway reconciliation.
3. **Reconcile `V4` & `V5` with Live Reality:**
   - Compare live `users` columns/indexes/FKs and `employee_correction_requests` against [`V4`](backend/src/main/resources/db/migration/V4__employee_personal_details_and_manager_approval.sql) and [`V5`](backend/src/main/resources/db/migration/V5__signup_profile_details_and_resume.sql).
   - If the live schema already received V4/V5 columns via `SchemaAutoMigrationRunner` without `flyway_schema_history` rows for versions `4` and `5`, execute a clean, audited migration alignment plan (e.g., conditional/idempotent reconciliation script `V6` + Flyway baseline/repair strategy verified against a scratch restore DB first, as already patterned in `db-backups/employee_hr_scratch_v4_restore.sql`), including restoring missing `V3`/`V4` indexes and FKs (`fk_users_reviewer`, `fk_users_assigned_manager`, `idx_users_status_created`, `idx_users_assigned_manager_status`) after checking for orphan references.
4. **Update `AuthAuthenticationIntegrationTest`:** Update its Testcontainers MySQL suite for V3+ (`PENDING_APPROVAL`) semantics and V2/V4 cleanup order so CI verifies **every** Flyway migration `V1..Vn` automatically against clean `mysql:8.4`.
5. **Enable Flyway Discipline & Retire `SchemaAutoMigrationRunner` DDL:** Once live + test schemas match Flyway `V1..Vn`, enable `spring.flyway.enabled=true` (environment-controlled), convert `SchemaAutoMigrationRunner` to read-only verification/fail-fast check (or remove runtime `ALTER TABLE`), and author all Phase 2+ enterprise tables strictly via forward-only Flyway SQL migrations (`V6+`).

---

## 12. Outstanding Questions & Limitations (`[UNAVAILABLE]`)

1. **Live Schema Verification Pending:** Actual tables, column ordering, `ROW_FORMAT`, FK presence (`fk_users_reviewer`, `fk_users_assigned_manager`), active `users` count, orphan count in `assigned_manager_user_id`/`reviewed_by_hr_user_id`, and live `flyway_schema_history` rows in the running `MySQL81` database remain **[UNAVAILABLE]** because `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` were absent from `.env` and persistent Windows environment variables.
2. **Testcontainers Integration Run:** Docker/Testcontainers MySQL verification (`mvn -DskipIntegrationTests= test`) was not run during Phase 1A (and is currently incompatible with V3 `PENDING_APPROVAL` signup rules in `AuthAuthenticationIntegrationTest`).
3. **Storage Preference Decision Needed:** Confirm before Phase 2/Document Vault implementation whether uploaded files/resumes should move to local filesystem / private S3 object storage (with DB storing metadata/keys per `docs/phase-1-system-design.md`) or remain in MySQL `LONGBLOB`/`documents` table for local development.

---

## 13. Explicit Recommendation for Next Development Phase

Proceed to **Phase 1B (Live DB Verification + Foundation Hardening Plan)** before building new enterprise features:
1. Run read-only `SHOW TABLES`, `SHOW CREATE TABLE`, orphan checks, and `SELECT * FROM flyway_schema_history` locally with your MySQL credentials to close the **[UNAVAILABLE]** gap in Section 3/6/7.
2. Execute **Foundation & Security Hardening**: reconcile Flyway state cleanly, add missing indexes/FKs, fix manager revocation cleanup (`auth_sessions` / permissions / assignments), clear `assigned_manager_user_id` & enforce `PENDING_APPROVAL` on registration resume checks, fix stored-XSS inline `Content-Type` headers + signup resume validation, repair `createOrPromoteManager` invitation credentials, add `/manager/*` and `/api/employee/**` authorization guards, and repair `AuthAuthenticationIntegrationTest` against clean MySQL.
