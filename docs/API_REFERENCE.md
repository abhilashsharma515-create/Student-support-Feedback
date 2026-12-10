# API Reference

**Project:** ScholarFlow AI  
**Contributor:** Bhavesh Kumar (R25EA044) — Backend Developer  
**Source of Truth:** `src/server/app.ts`, `src/server/auth.ts`, `src/server/gemini.ts`, `src/utils/analytics.ts`, `src/shared/types.ts`

---

## 1. Base Conventions

- **Runtime Entry Points:**
  - Express server (`server.ts`, default port `3000`, serves Vite middleware in dev and `dist/` in production).
  - Vercel serverless wrapper (`api/index.mjs` -> bundled `api/_app.mjs` with `/api/(.*)` rewrite in `vercel.json`).
- **Content Type:** `application/json` (request body limit: `1mb`), except CSV export (`text/csv; charset=utf-8`).
- **Authentication Header:** Protected endpoints require `Authorization: Bearer <token>`, accepting either a server-signed `sf.*` session token or a Firebase Authentication ID token.
- **Standard Error Format:**
  ```json
  {
    "error": "Human-readable error message",
    "errors": { "field": "Optional field-level validation message" },
    "code": "optional_machine_code"
  }
  ```

---

## 2. Health & Public Endpoints

### `GET /api/health`
Returns server readiness and boolean configuration flags (no secret values).
- **Auth:** Public
- **Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "vercel": false,
    "hasDatabaseUrl": true,
    "hasSessionSecret": true,
    "hasAdminPasscode": false,
    "geminiConfigured": true
  }
  ```

### `GET /api/public/stats`
Returns aggregated non-draft campus feedback metrics for the landing page.
- **Auth:** Public
- **Response (`200 OK`):**
  ```json
  {
    "totalFeedback": 14,
    "resolvedCount": 4,
    "resolutionRate": 29,
    "positiveRate": 21,
    "departmentCount": 5,
    "geminiConfigured": true
  }
  ```
- **Errors:** `500` if database query fails.

---

## 3. Authentication & Profile Endpoints

### `GET /api/auth/admin-status`
Indicates whether first-time administrator account claiming is available.
- **Auth:** Public
- **Response (`200 OK`):** `{ "needsClaim": boolean, "hasEnvPasscode": boolean }`
- **Errors:** `500`

### `POST /api/auth/register`
Registers a new student account (`role` is always forced to `'student'`). Rate-limited to **10 requests / 15 min per IP**.
- **Auth:** Public
- **Request Body:**
  - `fullName` (`string`, 2–100 chars)
  - `email` (`string`, valid email format)
  - `password` (`string`, 8–128 chars)
  - `department` (`string`, must be in `DEPARTMENTS`, default `'CSE'`)
  - `academicYear` (`string`, must be in `ACADEMIC_YEARS`, default `'Year 3 (Junior)'`)
- **Response (`201 Created`):** `{ "token": "sf....", "profile": UserProfile, "geminiConfigured": boolean }`
- **Errors:** `400` (validation), `409` (email already exists), `429` (rate limit), `500`

### `POST /api/auth/claim-admin`
One-time setup to claim initial administrator credentials when `ADMIN_PASSCODE` is not set and no admin has been claimed yet. Rate-limited to **20 requests / 15 min per IP**.
- **Auth:** Public
- **Request Body:** `{ "fullName"?: string (2–100, default "Campus Administrator"), "email": string, "password": string (8–128) }`
- **Response (`201 Created`):** `{ "token": "sf....", "profile": UserProfile, "geminiConfigured": boolean }`
- **Errors:** `400` (validation), `403` (`ADMIN_PASSCODE` configured or already claimed), `409` (email belongs to a student), `429` (rate limit), `500`

### `POST /api/auth/login`
Authenticates a student or administrator using email/password (`scrypt`) or `ADMIN_PASSCODE` (when `portal: 'admin'`). Rate-limited to **20 requests / 15 min per IP**.
- **Auth:** Public
- **Request Body:** `{ "email": string, "password": string, "portal"?: "student" | "admin" }`
- **Response (`200 OK`):** `{ "token": "sf....", "profile": UserProfile, "geminiConfigured": boolean }`
- **Errors:** `400` (missing/invalid email or password), `401` (invalid credentials), `403` (non-admin on admin portal or unauthorized email for passcode login), `429` (rate limit), `500`

### `GET /api/auth/me`
Returns the authenticated user's profile (syncing Firebase users on first call).
- **Auth:** `requireAuth`
- **Response (`200 OK`):** `{ "profile": UserProfile, "geminiConfigured": boolean }`
- **Errors:** `401`, `403`, `500`

### `PATCH /api/auth/profile`
Updates the authenticated user's profile settings.
- **Auth:** `requireAuth`
- **Request Body (all optional, defaults to current profile values):**
  - `fullName` (`string`, 2–100 chars)
  - `department` (`string`, must be in `DEPARTMENTS`)
  - `academicYear` (`string`, must be in `ACADEMIC_YEARS`)
  - `preferredLanguage` (`'en' | 'kn' | 'hi'`, defaults to `'en'` if other)
  - `emailNotifications` (`boolean`)
- **Response (`200 OK`):** `{ "profile": UserProfile }`
- **Errors:** `400` (validation), `401`, `500`

### `PATCH /api/auth/password`
Updates or sets a local password (`scrypt`) for the authenticated account.
- **Auth:** `requireAuth`
- **Request Body:** `{ "currentPassword"?: string (required if account already has a password), "newPassword": string (8–128 chars) }`
- **Response (`200 OK`):** `{ "profile": UserProfile, "message": string }`
- **Errors:** `400` (validation or missing `currentPassword`), `401` (incorrect current password), `404`, `500`

---

## 4. Student Portal Endpoints

### `GET /api/student/campus-summary`
Returns the latest saved AI executive summary alongside aggregate non-draft campus KPIs.
- **Auth:** `requireAuth`
- **Response (`200 OK`):**
  ```json
  {
    "executiveSummary": "...",
    "updatedAt": "2026-...",
    "totalCampusReports": 14,
    "positivePercentage": 21,
    "resolvedCount": 4,
    "resolutionRate": 29
  }
  ```
- **Errors:** `401`, `500`

### `GET /api/student/feedback`
Returns the authenticated student's own feedback and drafts, including anonymous submissions linked via `anonymous_ownership`.
- **Auth:** `requireAuth`
- **Response (`200 OK`):** `{ "feedback": FeedbackItem[] }` (ordered by `createdAt DESC`; `authorName` masked as `'Anonymous Student'` and `authorEmail` `null` for anonymous items)
- **Errors:** `401`, `500`

### `POST /api/student/feedback`
Creates a feedback draft or publishes a new feedback submission (triggering notifications and single-item Gemini analysis when `isDraft` is `false`).
- **Auth:** `requireAuth`
- **Request Body:**
  - `title` (`string`, required, 4–160 chars)
  - `description` (`string`, 12–4000 chars when `isDraft=false`; max 4000 chars for drafts)
  - `category` (`string`, must be in `FEEDBACK_CATEGORIES`)
  - `department` (`string`, must be in `DEPARTMENTS`)
  - `academicYear` (`string`, min length 2)
  - `priority` (`string`, `'Low' | 'Medium' | 'High' | 'Urgent'`)
  - `isDraft` (`boolean`, optional, default `false`)
  - `isAnonymous` (`boolean`, optional, default `false`)
  - `language` (`'en' | 'kn' | 'hi'`, optional, default `'en'`)
  - `attachmentName` (`string`, optional, truncated to 160 chars)
  - `attachmentSize` (`number`, optional, clamped `0..25000000`)
- **Response (`201 Created`):**
  ```json
  {
    "feedback": FeedbackItem,
    "aiStatus": "analyzed" | "unconfigured" | "failed" | "skipped",
    "aiMessage": "Optional status note"
  }
  ```
- **Errors:** `400` (`{ error: "Validation failed.", errors: { ... } }`), `401`, `500`

### `PATCH /api/student/feedback/:id`
Updates an owned draft feedback item and optionally publishes it (`publish: true`).
- **Auth:** `requireAuth` + ownership check (`verifyStudentOwnership`) + draft-only guard (`status === 'Draft'`)
- **Request Body:** Same validation fields as `POST /api/student/feedback`, plus `publish?: boolean`.
- **Response (`200 OK`):** `{ "feedback": FeedbackItem, "aiStatus": ..., "aiMessage"?: string }`
- **Errors:** `400` (invalid ID or validation), `401`, `403` (not a draft), `404` (not found or not owned), `500`

### `DELETE /api/student/feedback/:id`
Deletes an owned draft feedback item.
- **Auth:** `requireAuth` + ownership check + draft-only guard (`status === 'Draft'`)
- **Response (`200 OK`):** `{ "deleted": true, "id": number }`
- **Errors:** `400` (invalid ID), `401`, `403` (not a draft), `404` (not found or not owned), `500`

---

## 5. Administrator Endpoints

All `/api/admin/*` routes require both `requireAuth` and `requireAdmin`.

### 5.1 Feedback Management & Export

#### `GET /api/admin/feedback`
Returns all non-draft feedback records (hydrated with `ai_analysis` and `admin_actions`) and computed `AnalyticsSummary`.
- **Response (`200 OK`):** `{ "feedback": FeedbackItem[], "analytics": AnalyticsSummary, "geminiConfigured": boolean }`
  - Author identity (`authorName`, `authorEmail`) is included only when `isAnonymous === false`; anonymous items always return `'Anonymous Student'` and `null`.
- **Errors:** `401`, `403`, `500`

#### `PATCH /api/admin/feedback/:id`
Updates status, assigned department, and remarks on a non-draft feedback item; inserts an `admin_actions` audit log and notifies the student owner (resolving anonymous owners internally without exposing identity).
- **Request Body:**
  - `status` (`string`, must be in `ADMIN_STATUS_OPTIONS`: `'Pending' | 'Under Review' | 'In Progress' | 'Resolved' | 'Rejected'`)
  - `assignedDepartment` (`string`, optional)
  - `remarks` (`string`, optional, trimmed and capped at 1000 chars)
- **Response (`200 OK`):** `{ "feedback": FeedbackItem }`
- **Errors:** `400` (invalid ID or status), `401`, `403`, `404` (missing or draft), `500`

#### `GET /api/admin/feedback/export.csv`
Streams all non-draft feedback records as a formula-injection-safe CSV download (`scholarflow-feedback-export.csv`) with masked author identities.
- **Response (`200 OK`):** `text/csv; charset=utf-8` attachment.
- **Errors:** `401`, `403`, `500`

### 5.2 Gemini AI Analysis & Reporting

#### `POST /api/admin/ai/analyze/:id`
Runs or refreshes single-feedback Gemini AI analysis for a feedback item and triggers `urgent_alert` or `repeated_issue` admin notifications when thresholds are met.
- **Response (`200 OK`):** `{ "feedback": FeedbackItem }`
- **Errors:** `400` (invalid ID), `401`, `403`, `404`, `502` (AI failure), `503` (`GEMINI_API_KEY` unconfigured), `500`

#### `GET /api/admin/ai/reports`
Returns the latest 12 saved `ai_reports` and all `issue_groups` clusters ordered by report count and update timestamp.
- **Response (`200 OK`):** `{ "reports": AiReportRecord[], "clusters": IssueGroupRecord[], "geminiConfigured": boolean }`
- **Errors:** `401`, `403`, `500`

#### `POST /api/admin/ai/summarize`
Generates a batch Gemini intelligence report (`executive`, `weekly` [last 7 days if non-empty], or `monthly` [last 30 days if non-empty]), saves it to `ai_reports`, and refreshes `issue_groups` for the selected `language`.
- **Request Body:** `{ "reportType"?: "executive" | "weekly" | "monthly", "language"?: "en" | "kn" | "hi", "department"?: string (default "All") }`
- **Response (`201 Created`):** `{ "report": AiReportRecord, "clusters": IssueGroupRecord[] }`
- **Errors:** `400` (no matching submitted feedback), `401`, `403`, `429`/`502`/`503` (Gemini quota/API/config errors), `500`

### 5.3 Administrator Account Governance

#### `GET /api/admin/admins`
Lists all administrator profiles and configuration state.
- **Response (`200 OK`):** `{ "admins": AdminAccountSummary[], "envPasscodeActive": boolean, "primaryOwnerEmail": string }`
- **Errors:** `401`, `403`, `500`

#### `POST /api/admin/admins`
Creates a new administrator account or promotes an existing account by email to `'admin'`.
- **Request Body:** `{ "fullName"?: string (2–100, required for new accounts), "email": string, "password"?: string (8–128, required for new accounts), "department"?: string (valid `DEPARTMENTS`, default `'General Administration'`) }`
- **Response:** `200 OK` (promoted/updated) or `201 Created` (new admin) with `{ "admin": AdminAccountSummary, "message": string }`
- **Errors:** `400` (validation), `401`, `403`, `500`

#### `PATCH /api/admin/admins/:id/credentials`
Updates an administrator's name, email (except `INITIAL_ADMIN_EMAIL`), or password.
- **Request Body:** `{ "fullName"?: string (2–100), "email"?: string, "password"?: string (8–128) }`
- **Response (`200 OK`):** `{ "admin": AdminAccountSummary, "updatedSelf"?: UserProfile, "message": string }`
- **Errors:** `400` (invalid ID, validation, or renaming primary owner email), `401`, `403`, `404`, `409` (email conflict), `500`

#### `DELETE /api/admin/admins/:id`
Demotes an administrator account back to `'student'`.
- **Response (`200 OK`):** `{ "ok": true, "message": string }`
- **Errors:** `400` (invalid ID, self-revocation, or last active admin), `401`, `403` (not admin or revoking primary owner), `404`, `500`

---

## 6. Notifications Endpoints

### `GET /api/notifications`
Returns up to 30 most recent notifications scoped to the authenticated user (`recipient_id = profile.id`, plus `recipient_role = 'admin'` for admins).
- **Auth:** `requireAuth`
- **Response (`200 OK`):** `{ "notifications": NotificationItem[] }`
- **Errors:** `401`, `500`

### `PATCH /api/notifications/:id/read`
Marks a single scoped notification as read (`isRead: true`).
- **Auth:** `requireAuth`
- **Response (`200 OK`):** `{ "ok": true }`
- **Errors:** `400` (invalid ID), `401`, `500`

### `POST /api/notifications/read-all`
Marks all notifications visible to the authenticated user as read.
- **Auth:** `requireAuth`
- **Response (`200 OK`):** `{ "ok": true }`
- **Errors:** `401`, `500`

---

## 7. Global Error Handling & Validation Summary

- **Input Validation:**
  - Feedback payloads use `validateFeedbackInput(body, isDraft)` (`src/utils/analytics.ts`), returning `{ error: 'Validation failed.', errors: Record<string, string> }` with HTTP `400`.
  - Numeric route `:id` parameters are validated with `Number.isInteger(id) && id > 0` (`400` on failure).
- **AI Error Mapping (`classifyGeminiError` in `src/server/gemini.ts`):**
  - Missing/placeholder `GEMINI_API_KEY` -> `503` (`code: 'unconfigured'`).
  - Upstream Gemini `401`/`403` -> `403`.
  - Upstream Gemini `429`/quota -> `429`.
  - Upstream Gemini `500`/`503`/timeout -> `503`.
  - Other parse/API errors -> `502` (single-item submission still succeeds with `201` and `aiStatus: 'failed'`).
- **Express Fallback Handler:** Any uncaught error reaches the terminal Express error middleware and returns `500 { "error": "Internal server error." }` if headers have not yet been sent.
