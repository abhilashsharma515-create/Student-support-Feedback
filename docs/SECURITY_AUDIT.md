# Backend Security Audit

**Project:** ScholarFlow AI  
**Auditor:** Bhavesh Kumar (R25EA044) — Backend Developer  
**Audit Date:** 2026-12-11  
**Scope:** `src/server/auth.ts`, `src/server/app.ts`, `src/server/gemini.ts`, `src/lib/firebase-admin.ts`, `src/db/schema.ts`, `src/db/index.ts`, `src/utils/analytics.ts`, `api/index.mjs`, `.env.example`, `.gitignore`

---

## 1. Executive Summary

The ScholarFlow AI Express backend implements strong foundational security controls across authentication, role-based access control (RBAC), anonymous submission isolation, PII redaction, and parameterized database access via Drizzle ORM. No critical or high-severity vulnerabilities (such as SQL injection, plaintext password storage, client-controlled role escalation, or secret leakage in health/client bundles) were found in the inspected code.

This audit identifies **9 concrete hardening observations** (Medium, Low, and Informational) where existing controls rely on deployment assumptions, lack secondary allow-list checks, or omit defense-in-depth safeguards.

---

## 2. Controls Verified (Implemented Strengths)

| Security Domain | Implemented Control | Source Reference |
| :--- | :--- | :--- |
| **Password Storage** | Per-user 16-byte random salt + 64-byte `crypto.scrypt` digest; `crypto.timingSafeEqual` verification | `src/server/auth.ts:102-126` |
| **Session Tokens** | HMAC-SHA256 signed `sf.*` tokens with 12h expiry; constant-time signature check + live `profiles` lookup | `src/server/auth.ts:135-173`, `313-333` |
| **Firebase Token Linking** | Requires `decoded.email_verified === true` before linking an existing email account to a Firebase UID | `src/server/auth.ts:241-243` |
| **Registration Hardcoding** | `POST /api/auth/register` unconditionally sets `role: 'student'` and ignores client-supplied role fields | `src/server/app.ts:276-277` |
| **RBAC Enforcement** | `requireAuth` + `requireAdmin` protect all `/api/admin/*` endpoints; self-demotion, owner revocation, and last-admin removal are blocked | `src/server/auth.ts:299-360`, `src/server/app.ts:713-777` |
| **Anonymous Identity Masking** | `feedback.user_id` is stored as `NULL`; ownership is isolated in `anonymous_ownership`; `hydrateFeedbackRows()` forces `'Anonymous Student'` / `null` | `src/server/app.ts:132-133`, `970-992` |
| **SQL Injection Prevention** | All queries use Drizzle ORM parameterized builders over `node-postgres` | `src/server/app.ts`, `src/server/auth.ts` |
| **AI PII Redaction** | `redactPiiForAi()` masks emails, phone numbers, and `USN`/`Roll No`/`Student ID` strings before Gemini calls | `src/utils/analytics.ts:78-83`, `src/server/gemini.ts:155-156` |
| **CSV Formula Injection** | `escapeCsvCell()` prepends `'` to values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` | `src/utils/analytics.ts:270-278` |
| **Secret Isolation** | `.gitignore` ignores `.env*` (`!.env.example`); `/api/health` exposes only boolean flags | `.gitignore:7-8`, `src/server/app.ts:166-175` |

---

## 3. Audit Findings & Recommendations

### Finding 1 — Missing `SESSION_SECRET` Falls Back Instead of Failing Fast in Production
- **Severity:** Medium  
- **Location:** `src/server/auth.ts:11-25` (`resolveSessionSigningKey`)  
- **Observation:** When `SESSION_SECRET` is missing or shorter than 16 characters, non-production mode derives a deterministic key from `SQL_PASSWORD`, `ADMIN_PASSCODE`, or `'scholarflow-local-dev-secret'`. In `NODE_ENV === 'production'`, it logs a warning and generates an ephemeral 32-byte random key (`crypto.randomBytes(32)`).
- **Risk:** In serverless or multi-instance production deployments (such as Vercel), an ephemeral key causes each cold start or worker instance to sign/verify with a different key, breaking `sf.*` sessions unpredictably.
- **Recommendation:** Require a persistent `SESSION_SECRET` (`>= 16` chars, ideally 32+ random bytes) in production and fail startup if missing.

### Finding 2 — In-Memory Auth Rate Limiter Does Not Persist Across Serverless Instances
- **Severity:** Medium  
- **Location:** `src/server/auth.ts:35-82`, `src/server/app.ts:56`, `203-204`  
- **Observation:** `createAuthRateLimiter` stores hit timestamps in a process-local `Map<string, number[]>` keyed by `req.ip` with `app.set('trust proxy', 1)`.
- **Risk:** In Vercel serverless functions (`api/index.mjs`) or horizontally scaled servers, rate-limit counters (20 attempts/15m on login/claim, 10 attempts/15m on register) reset on cold starts and are not shared across concurrent instances. Additionally, trusting `X-Forwarded-For` assumes the upstream reverse proxy overwrites client-supplied forwarding headers.
- **Recommendation:** Back authentication rate limiting with a shared store (e.g., Redis/Upstash or PostgreSQL) in production serverless environments.

### Finding 3 — `assignedDepartment` Lacks Allow-List Validation on Admin Feedback Update
- **Severity:** Low  
- **Location:** `src/server/app.ts:1220` (`PATCH /api/admin/feedback/:id`)  
- **Observation:** While registration, profile updates, student feedback submission, and new admin creation validate `department` against `DEPARTMENTS.includes(...)`, `PATCH /api/admin/feedback/:id` accepts any `req.body?.assignedDepartment` string without checking `DEPARTMENTS` or bounding string length.
- **Risk:** Arbitrary or oversized strings could be persisted in `feedback.assigned_department` and echoed into `admin_actions.action` and `notifications.message`.
- **Recommendation:** Validate `assignedDepartment` against `DEPARTMENTS` before updating.

### Finding 4 — Incomplete Allow-List Validation on `academicYear` and Admin Promotion `department`
- **Severity:** Low  
- **Location:** `src/utils/analytics.ts:53-55` (`validateFeedbackInput`), `src/server/app.ts:625-652` (`POST /api/admin/admins`)  
- **Observation:**
  1. `validateFeedbackInput()` checks `input.academicYear.trim().length < 2` rather than `ACADEMIC_YEARS.includes(...)`, unlike `POST /api/auth/register` and `PATCH /api/auth/profile`.
  2. In `POST /api/admin/admins`, the branch that promotes an existing user (`if (existing[0])`) writes `department` directly without running the `DEPARTMENTS.includes(department)` check present later at line 649 for newly created admins.
- **Recommendation:** Enforce `ACADEMIC_YEARS.includes(...)` in `validateFeedbackInput()` and validate `department` before the `if (existing[0])` branch in `POST /api/admin/admins`.

### Finding 5 — No Database-Level Row-Level Security (RLS) Policies
- **Severity:** Low (Defense-in-Depth)  
- **Location:** `src/db/schema.ts`, `src/db/index.ts`  
- **Observation:** Row-level data isolation (draft privacy, `anonymous_ownership` isolation, notification scoping) is implemented entirely in Express route handlers (`src/server/app.ts`), with no PostgreSQL RLS policies defined in the schema or migrations.
- **Risk:** If the application database role or `DATABASE_URL` is ever exposed to an auxiliary tool or direct SQL client, database-level isolation will not independently protect `anonymous_ownership` or `profiles.password_hash`.
- **Recommendation:** Restrict direct database access strictly to the backend service role; if direct client DB access is ever introduced, enable PostgreSQL RLS policies first.

### Finding 6 — Free-Text Feedback Content Is Not PII-Redacted in Storage or Admin Views
- **Severity:** Low (Privacy)  
- **Location:** `src/server/app.ts:972-973`, `src/utils/analytics.ts:78-83`  
- **Observation:** `redactPiiForAi()` scrubs emails, phone numbers, and student IDs before sending text to Gemini, but raw `title` and `description` are stored verbatim in `feedback` and returned to admins.
- **Risk:** A student submitting an anonymous report who inadvertently includes their email, phone number, or USN inside the description can still self-identify to administrators.
- **Recommendation:** Display a UI reminder against self-identifying details in anonymous submissions, or optionally apply `redactPiiForAi()` on `isAnonymous` payloads if strict anonymization is required.

### Finding 7 — Hardcoded Fallback for `INITIAL_ADMIN_EMAIL`
- **Severity:** Informational  
- **Location:** `src/server/auth.ts:8-9`, `222`  
- **Observation:** When `INITIAL_ADMIN_EMAIL` is unset, it defaults to `'abhilashsharma515@gmail.com'`. Any Firebase login with a verified token for that email is automatically granted `'admin'` privileges.
- **Recommendation:** Always configure `INITIAL_ADMIN_EMAIL` explicitly in deployment secrets and review admin roster assignments via `GET /api/admin/admins`.

### Finding 8 — Stateless `sf.*` Tokens Remain Valid Until 12-Hour Expiry After Password Change
- **Severity:** Informational  
- **Location:** `src/server/auth.ts:135-173`, `313-333`, `src/server/app.ts:524-570`  
- **Observation:** `sf.*` tokens carry `{ pid, uid, role, exp }` (12-hour TTL) without a token version or revocation list. Because `requireAuth` reloads the `profiles` row on every request, role demotions take effect immediately, but tokens issued prior to a password change (`PATCH /api/auth/password`) remain valid until `exp`.
- **Recommendation:** Consider storing a `tokenVersion` integer on `profiles` and embedding it in `sf.*` payloads so password changes invalidate older sessions.

### Finding 9 — Client `localStorage` Session Storage & Missing Express Security Headers
- **Severity:** Informational  
- **Location:** `src/lib/api.ts:3-37`, `src/server/app.ts:54-58`, `api/index.mjs:20-25`  
- **Observation:**
  1. `sf.*` tokens are persisted in `window.localStorage` (`scholarflow_session_token`), making XSS prevention critical.
  2. `src/server/app.ts` does not attach defensive HTTP response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`).
  3. `api/index.mjs` returns `err.message` in JSON if loading `api/_app.mjs` fails before Express handles the request.
- **Recommendation:** Add standard security headers (`helmet` or equivalent header middleware) and return a generic error message in `api/index.mjs` in production.
