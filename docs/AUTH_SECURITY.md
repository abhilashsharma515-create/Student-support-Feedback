# Authentication & Security Architecture

**Project:** ScholarFlow AI  
**Contributor:** Bhavesh Kumar (R25EA044) — Backend Developer  
**Source of Truth:** `src/server/auth.ts`, `src/server/app.ts`, `src/server/gemini.ts`, `src/lib/firebase-admin.ts`, `src/utils/analytics.ts`, `.env.example`, `.gitignore`

---

## 1. Dual Authentication Mechanism

Protected backend endpoints require an HTTP `Authorization: Bearer <token>` header validated by `requireAuth` (`src/server/auth.ts`). Two authentication paths are supported:

### 1.1 Server-Signed Local Session Tokens (`sf.*`)
Issued upon successful local registration (`POST /api/auth/register`), credential login (`POST /api/auth/login`), or initial admin claim (`POST /api/auth/claim-admin`).

- **Token Format:** `sf.<base64url(payload)>.<base64url(hmac)>`
- **Payload Fields:** `{ pid: number, uid: string, role: 'student' | 'admin', exp: number }`
- **Expiration:** 12 hours (`1000 * 60 * 60 * 12` ms) from issuance.
- **Signing & Verification:** Signed with HMAC-SHA256 using `SESSION_SIGNING_KEY` and verified with `crypto.timingSafeEqual`. After cryptographic verification, `requireAuth` queries `profiles` by `id = session.pid` and verifies `uid === session.uid`, attaching the fresh `AuthenticatedProfile` to `req.profile`.

### 1.2 Firebase Authentication ID Tokens (Google Sign-In)
Any Bearer token not prefixed with `sf.` is verified as a Firebase ID token via `verifyFirebaseIdToken(token)` (`src/lib/firebase-admin.ts`), which initializes `firebase-admin/app` with `resolveFirebaseProjectId()` and calls `getAuth(adminApp).verifyIdToken(token)`.

`syncFirebaseUser(decoded)` (`src/server/auth.ts`) synchronizes the Firebase identity with `profiles`:
- Requires a non-empty normalized `email` (otherwise throws `AuthPolicyError` 403).
- Looks up an existing profile by `uid`; if found, returns it (and promotes to `admin` if `email_verified === true` and email matches `INITIAL_ADMIN_EMAIL`).
- Otherwise looks up by `email`; requires `decoded.email_verified === true` before linking the Firebase `uid` to an existing email record (preventing unverified account takeover).
- Otherwise inserts a new `profiles` row with role `'admin'` if verified `INITIAL_ADMIN_EMAIL`, or `'student'` for all other users.

---

## 2. Password Hashing & Timing-Safe Comparisons

- **Password Hashing (`hashPassword`):** Generates a 16-byte random salt (`crypto.randomBytes(16).toString('hex')`) and derives a 64-byte key using Node.js `crypto.scrypt`, stored as `<salt>:<derivedKeyHex>`.
- **Password Verification (`verifyPassword`):** Re-computes the 64-byte `scrypt` digest using the stored salt and compares buffers using `crypto.timingSafeEqual`.
- **Passcode Comparison (`timingSafeEqualStrings`):** Hashes both inputs with SHA-256 into fixed-length 32-byte digests before calling `crypto.timingSafeEqual`, preventing length-based timing side channels when comparing `ADMIN_PASSCODE`.

---

## 3. Role-Based Access Control (RBAC) & Access Enforcement

### 3.1 Middleware Guards
- `requireAuth`: Verifies the Bearer token (`sf.*` or Firebase ID token), resolves the user profile from PostgreSQL, and rejects unauthenticated or invalid requests with HTTP `401` (or `403` for `AuthPolicyError`).
- `requireAdmin`: Runs after `requireAuth` and checks `req.profile.role === 'admin'`, returning HTTP `403` otherwise.

### 3.2 Student vs. Admin Privileges
- **Public (`no auth`):** `GET /api/health`, `GET /api/public/stats`, `GET /api/auth/admin-status`, `POST /api/auth/register`, `POST /api/auth/claim-admin`, `POST /api/auth/login`.
- **Authenticated (`student` or `admin`):** `GET /api/auth/me`, `PATCH /api/auth/profile`, `PATCH /api/auth/password`, `GET /api/student/campus-summary`, `GET/POST/PATCH/DELETE /api/student/feedback`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`.
- **Administrator-only (`requireAdmin`):**
  - Admin account management: `GET/POST /api/admin/admins`, `PATCH /api/admin/admins/:id/credentials`, `DELETE /api/admin/admins/:id`
  - Feedback triage & export: `GET /api/admin/feedback`, `PATCH /api/admin/feedback/:id`, `GET /api/admin/feedback/export.csv`
  - Gemini AI analysis & synthesis: `POST /api/admin/ai/analyze/:id`, `GET /api/admin/ai/reports`, `POST /api/admin/ai/summarize`

### 3.3 Privilege Escalation & Admin Bootstrap Safeguards
- **Registration Hardcoding:** `POST /api/auth/register` always assigns `role: 'student'` and never reads `role` from the request body.
- **One-Time Admin Claim:** `POST /api/auth/claim-admin` is permitted only when `ADMIN_PASSCODE` is unset and `isAdminSetupClaimed()` returns `false` (no existing admin profile has a `passwordHash` or non-`seed-` `uid`). Student accounts cannot be overwritten during claim (returns `409`).
- **Admin Governance Protections:**
  - An administrator cannot revoke their own admin role (`DELETE /api/admin/admins/:id` returns `400`).
  - The primary owner (`INITIAL_ADMIN_EMAIL`) cannot have their email renamed via credentials update (`400`) or admin access revoked (`403`).
  - At least one administrator account must remain active (`400` if attempting to revoke the last admin).

### 3.4 Row-Level Access Control (API Layer vs. PostgreSQL RLS)

> **Implementation Note on RLS Policies:** This repository does **not** define PostgreSQL or Supabase Row-Level Security (RLS) SQL policies. All database queries run through the backend server's PostgreSQL pool, and row-level isolation is enforced deterministically in the Express API and Drizzle queries:

- **Student Feedback Ownership (`GET /api/student/feedback`, `verifyStudentOwnership`):**
  - Lists only rows where `feedback.user_id = req.profile.id` or `feedback.id` appears in `anonymous_ownership` for `profile_id = req.profile.id`.
  - `PATCH` and `DELETE /api/student/feedback/:id` verify ownership via `verifyStudentOwnership()` and restrict modifications to `Draft` status (`canStudentModifyFeedback()`).
- **Draft Isolation:** Admin views (`GET /api/admin/feedback`, `PATCH /api/admin/feedback/:id`, `GET /api/admin/feedback/export.csv`, `POST /api/admin/ai/summarize`) and public/campus summaries explicitly exclude `Draft` records (`ne(feedback.status, 'Draft')`).
- **Notification Scoping:**
  - Students can read and mark as read only notifications where `recipient_id = req.profile.id`.
  - Admins can read and mark as read notifications where `recipient_role = 'admin'` or `recipient_id = req.profile.id`.

---

## 4. Anonymous Identity Masking

Anonymous submissions preserve student privacy across storage, administrative views, exports, and notifications:

1. **Decoupled Storage:** When `isAnonymous = true`, `POST /api/student/feedback` (and draft updates) stores `feedback.user_id = NULL` and inserts the link `(feedback_id, profile_id)` into the separate `anonymous_ownership` table. Converting a draft from anonymous to identified deletes the `anonymous_ownership` row and restores `feedback.user_id`.
2. **Response Masking (`hydrateFeedbackRows`):** Whenever `row.isAnonymous === true`, serialization forces `authorName: 'Anonymous Student'` and `authorEmail: null`, and skips author lookup in `profiles`—even when `includeAuthorForNonAnonymous: true` is passed by admin endpoints (`GET /api/admin/feedback`, `PATCH /api/admin/feedback/:id`, `POST /api/admin/ai/analyze/:id`).
3. **CSV Export Masking:** `GET /api/admin/feedback/export.csv` hydrates rows with `includeAuthorForNonAnonymous: false` and exports only an `Anonymous` (`Yes`/`No`) flag without author identity columns.
4. **Private Status Notifications:** When an admin updates an anonymous submission (`PATCH /api/admin/feedback/:id`), the server internally queries `anonymous_ownership` solely to route the student's `notifications` row, without returning `studentRecipientId` in the admin HTTP response.

---

## 5. Abuse Prevention, PII Redaction & Export Hardening

- **Authentication Rate Limiting (`createAuthRateLimiter`):**
  - Uses an in-memory sliding window keyed by client IP (`app.set('trust proxy', 1)`).
  - `POST /api/auth/login` and `POST /api/auth/claim-admin`: max **20 requests per 15 minutes**.
  - `POST /api/auth/register`: max **10 requests per 15 minutes**.
  - Exceeding the limit returns HTTP `429` with a `Retry-After` header (in seconds).
- **AI Prompt PII Redaction (`redactPiiForAi` in `src/utils/analytics.ts`):**
  - Before sending feedback titles or descriptions to the Gemini API (`src/server/gemini.ts`), `redactPiiForAi()` strips email addresses (`[REDACTED_EMAIL]`), phone numbers (`[REDACTED_PHONE]`), and institutional ID patterns (`USN`, `Roll No`, `Student ID` -> `[REDACTED_ID]`).
- **CSV Formula Injection Neutralization (`escapeCsvCell`):**
  - Any CSV cell beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with a single quote (`'`) before RFC-4180 quoting.
- **Request Payload Limit:** `express.json({ limit: '1mb' })` caps JSON request body size.

---

## 6. Environment Variable & Secret Management

- **Source Control Exclusion (`.gitignore`):** `.env*` files are ignored while `!.env.example` is tracked as a template.
- **Server-Only Secret Isolation:**
  - `DATABASE_URL` / `POSTGRES_URL` / `SQL_HOST` / `SQL_USER` / `SQL_PASSWORD` / `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`: Used only in `src/db/index.ts` and `src/db/drizzle.config.ts`.
  - `SESSION_SECRET`: Used only in `src/server/auth.ts` to sign/verify `sf.*` tokens (minimum 16 characters). In non-production, missing `SESSION_SECRET` falls back to a deterministic SHA-256-derived dev key; in production, it generates a random 32-byte ephemeral key (warning logged).
  - `GEMINI_API_KEY`: Used only in `src/server/gemini.ts` (never exposed to Vite client bundles; `/api/health` only reports a boolean `geminiConfigured`).
  - `ADMIN_PASSCODE` and `INITIAL_ADMIN_EMAIL`: Used only on the server for admin login/bootstrap and primary owner protection (`INITIAL_ADMIN_EMAIL` defaults to `'abhilashsharma515@gmail.com'` if unset).
  - `FIREBASE_PROJECT_ID`: Optional server override for `firebase-admin` token verification (`src/lib/firebase-admin.ts`).
- **Public Client Config:** `firebase-applet-config.json` contains only public Firebase web SDK configuration for client-side Google Sign-In; no Firebase Admin service-account private keys are stored in the repository.
