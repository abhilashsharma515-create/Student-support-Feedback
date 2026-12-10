# Database Schema Documentation

**Project:** ScholarFlow AI  
**Contributor:** Bhavesh Kumar (R25EA044) — Backend Developer  
**Source of Truth:** `src/db/schema.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`, `src/db/seed.ts`

---

## 1. Overview & Persistence Stack

ScholarFlow AI uses **PostgreSQL** (`public` schema) managed through **Drizzle ORM** (`drizzle-orm/node-postgres`) and the `pg` connection pool (`src/db/index.ts`).

> **Implementation Note:** Although `.env.example` notes that `DATABASE_URL` can point to Neon, Supabase Postgres, Vercel Postgres, or Cloud SQL, the codebase does **not** use the Supabase client SDK or Supabase-specific tables. All database access goes directly through Drizzle ORM over PostgreSQL.

### Connection Pooling & Migration Configuration

- **ORM Config (`src/db/drizzle.config.ts`):**
  - Dialect: `postgresql`
  - Schema path: `./src/db/schema.ts`
  - Migration output directory: `./drizzle`
  - Schema filter: `['public']`
  - Credentials: `DATABASE_URL` or `POSTGRES_URL`, or discrete `SQL_HOST`, `SQL_DB_NAME`, `SQL_ADMIN_USER`/`SQL_USER`, `SQL_ADMIN_PASSWORD`/`SQL_PASSWORD`
- **Pool Behavior (`src/db/index.ts`):**
  - Uses a singleton `global._postgresPool`.
  - Standard server mode: `max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 15000`.
  - Vercel serverless mode (`VERCEL=1`): `max: 5`, `idleTimeoutMillis: 10000`, `connectionTimeoutMillis: 15000`.
  - SSL: Controlled by `SQL_SSL` (`true` -> `{ rejectUnauthorized: false }`, `false` -> disabled), or enabled automatically when `connectionString` includes `sslmode=require` or when `VERCEL=1` with a non-localhost host.

---

## 2. Entity Relationship Overview

```text
profiles (1) ────────< (N) feedback (user_id, ON DELETE SET NULL)
   │                        │
   │                        ├── (1:1) anonymous_ownership (feedback_id UNIQUE, ON DELETE CASCADE)
   │                        ├── (1:1) ai_analysis (feedback_id UNIQUE, ON DELETE CASCADE)
   │                        ├── (1:N) admin_actions (feedback_id, ON DELETE CASCADE)
   │                        └── (1:N) notifications (feedback_id, ON DELETE CASCADE)
   │
   ├── (1:N) anonymous_ownership (profile_id, ON DELETE CASCADE)
   ├── (1:N) admin_actions (admin_id, ON DELETE CASCADE)
   └── (1:N) notifications (recipient_id, ON DELETE CASCADE)

Standalone Analytical Tables:
- issue_groups
- ai_reports
```

---

## 3. Tables, Fields, Constraints & Indexes

### 3.1 `profiles`

Stores student and administrator accounts synced from Firebase Authentication or created via local email/password registration.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Internal surrogate user ID |
| `uid` | `text` | `NOT NULL`, `UNIQUE` | — | Firebase UID, `local-<uuid>`, `admin-<uuid>`, or `seed-*` |
| `full_name` | `text` | `NOT NULL` | — | Display name (2–100 chars enforced by API) |
| `email` | `text` | `NOT NULL`, `UNIQUE` | — | Normalized lowercase email address |
| `password_hash` | `text` | Nullable | `NULL` | `scrypt` hash (`<salt>:<hex>`); `NULL` for OAuth/seed accounts |
| `role` | `text` | `NOT NULL` | `'student'` | Role (`'student'` or `'admin'`) |
| `department` | `text` | `NOT NULL` | `'CSE'` | Academic/admin department |
| `academic_year` | `text` | `NOT NULL` | `'Year 3 (Junior)'` | Student academic standing |
| `preferred_language` | `text` | `NOT NULL` | `'en'` | UI/AI language (`'en'`, `'kn'`, or `'hi'`) |
| `email_notifications` | `boolean` | `NOT NULL` | `true` | Notification preference flag |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Account creation timestamp |

**Indexes:** `idx_profiles_role` (`role`), `idx_profiles_department` (`department`).

---

### 3.2 `feedback`

Stores student feedback submissions and drafts.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Internal feedback ID |
| `feedback_code` | `text` | `NOT NULL`, `UNIQUE` | — | Human-readable tracking code (`SF-XXXXYY`) |
| `user_id` | `integer` | `FK -> profiles.id` (`ON DELETE SET NULL`) | `NULL` | Author ID; strictly `NULL` when `is_anonymous = true` |
| `title` | `text` | `NOT NULL` | — | Feedback title (4–160 chars in API validation) |
| `description` | `text` | `NOT NULL` | — | Detailed description (12–4000 chars when published) |
| `category` | `text` | `NOT NULL` | — | Feedback category (e.g., `Academics`, `Hostel`, `Internet / Wi-Fi`) |
| `department` | `text` | `NOT NULL` | — | Originating department |
| `assigned_department` | `text` | Nullable | `NULL` | Department assigned for resolution |
| `academic_year` | `text` | `NOT NULL` | — | Submitter's academic year |
| `priority` | `text` | `NOT NULL` | `'Medium'` | `Low`, `Medium`, `High`, or `Urgent` |
| `is_anonymous` | `boolean` | `NOT NULL` | `false` | Masks author identity in `feedback` and API responses |
| `status` | `text` | `NOT NULL` | `'Pending'` | `Draft`, `Pending`, `Under Review`, `In Progress`, `Resolved`, or `Rejected` |
| `language` | `text` | `NOT NULL` | `'en'` | Submission language (`'en'`, `'kn'`, `'hi'`) |
| `attachment_name` | `text` | Nullable | `NULL` | Optional attachment filename (truncated to 160 chars) |
| `attachment_size` | `integer` | Nullable | `NULL` | Optional attachment size in bytes (0 to 25,000,000) |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Submission/draft creation timestamp |
| `updated_at` | `timestamp` | `NOT NULL` | `now()` | Last modification timestamp |

**Indexes:** `idx_feedback_department` (`department`), `idx_feedback_category` (`category`), `idx_feedback_status` (`status`), `idx_feedback_priority` (`priority`), `idx_feedback_created_at` (`created_at`), `idx_feedback_user_id` (`user_id`).

---

### 3.3 `anonymous_ownership`

Private mapping table that associates anonymous feedback records with their submitting student profile so students can view their history and edit/delete their own anonymous drafts while keeping `feedback.user_id` strictly `NULL`.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Record ID |
| `feedback_id` | `integer` | `NOT NULL`, `UNIQUE`, `FK -> feedback.id` (`ON DELETE CASCADE`) | — | Linked anonymous feedback record |
| `profile_id` | `integer` | `NOT NULL`, `FK -> profiles.id` (`ON DELETE CASCADE`) | — | Submitting student profile |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Link creation timestamp |

**Indexes:** `idx_anon_ownership_profile` (`profile_id`).

---

### 3.4 `ai_analysis`

Stores per-feedback Gemini AI classification and triage metadata (1:1 with `feedback`).

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Analysis record ID |
| `feedback_id` | `integer` | `NOT NULL`, `UNIQUE`, `FK -> feedback.id` (`ON DELETE CASCADE`) | — | Target feedback item |
| `sentiment` | `text` | `NOT NULL` | — | `Positive`, `Negative`, or `Neutral` |
| `sentiment_confidence` | `real` | `NOT NULL` | `0.85` | Confidence score clamped to `[0, 1]` |
| `detected_category` | `text` | `NOT NULL` | — | AI-classified category from `FEEDBACK_CATEGORIES` |
| `summary` | `text` | `NOT NULL` | — | Concise 1–2 sentence summary |
| `urgency_level` | `text` | `NOT NULL` | `'Normal'` | `Normal`, `Elevated`, or `Critical` |
| `requires_human_review` | `boolean` | `NOT NULL` | `false` | Escalation flag (forced `true` when `urgency_level = 'Critical'`) |
| `ai_recommendation` | `text` | `NOT NULL` | — | Suggested administrative action |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Analysis timestamp |

**Indexes:** `idx_ai_analysis_sentiment` (`sentiment`), `idx_ai_analysis_urgency` (`urgency_level`).

---

### 3.5 `issue_groups`

Stores recurring campus issue clusters generated during batch AI summarisation (`POST /api/admin/ai/summarize`) or initial seeding.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Cluster ID |
| `issue_title` | `text` | `NOT NULL` | — | Short cluster title |
| `issue_description` | `text` | `NOT NULL` | — | Consolidated problem description |
| `category` | `text` | `NOT NULL` | — | Feedback category |
| `department` | `text` | `NOT NULL` | — | Affected department |
| `report_count` | `integer` | `NOT NULL` | `1` | Number of grouped reports |
| `priority` | `text` | `NOT NULL` | `'Medium'` | `Low`, `Medium`, `High`, or `Urgent` |
| `status` | `text` | `NOT NULL` | `'Open'` | Cluster status |
| `ai_recommendation` | `text` | `NOT NULL` | `''` | AI mitigation recommendation |
| `language` | `text` | `NOT NULL` | `'en'` | Language code (`'en'`, `'kn'`, `'hi'`) |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Creation timestamp |
| `updated_at` | `timestamp` | `NOT NULL` | `now()` | Update timestamp |

**Indexes:** `idx_issue_groups_department` (`department`), `idx_issue_groups_priority` (`priority`).

---

### 3.6 `ai_reports`

Persists generated executive, weekly, and monthly Gemini batch intelligence reports.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Report ID |
| `report_type` | `text` | `NOT NULL` | — | `'executive'`, `'weekly'`, or `'monthly'` |
| `language` | `text` | `NOT NULL` | `'en'` | Report language (`'en'`, `'kn'`, `'hi'`) |
| `department_filter` | `text` | `NOT NULL` | `'All'` | Department scope used for generation |
| `executive_summary` | `text` | `NOT NULL` | — | Narrative executive summary |
| `department_summaries_json` | `text` | `NOT NULL` | — | JSON-serialized array of per-department summaries |
| `top_issues_json` | `text` | `NOT NULL` | — | JSON-serialized array of top issue clusters |
| `recommendations_json` | `text` | `NOT NULL` | — | JSON-serialized array of action recommendations |
| `improvement_trends` | `text` | `NOT NULL` | — | Narrative summary of resolution/sentiment trends |
| `unresolved_problems_json` | `text` | `NOT NULL` | — | JSON-serialized array of unresolved issues |
| `feedback_count` | `integer` | `NOT NULL` | `0` | Number of feedback records analyzed |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Report generation timestamp |

**Indexes:** `idx_ai_reports_type_lang` (`report_type`, `language`).

---

### 3.7 `admin_actions`

Audit trail recording status transitions, department reassignments, and administrative remarks on feedback items.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Audit record ID |
| `feedback_id` | `integer` | `NOT NULL`, `FK -> feedback.id` (`ON DELETE CASCADE`) | — | Target feedback item |
| `admin_id` | `integer` | `NOT NULL`, `FK -> profiles.id` (`ON DELETE CASCADE`) | — | Acting administrator's profile ID |
| `action` | `text` | `NOT NULL` | — | Action label (e.g., status change or assignment) |
| `remarks` | `text` | `NOT NULL` | `''` | Administrative remarks (max 1000 chars in API) |
| `previous_status` | `text` | `NOT NULL` | — | Status prior to update |
| `new_status` | `text` | `NOT NULL` | — | Status after update |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Action timestamp |

**Indexes:** `idx_admin_actions_feedback` (`feedback_id`), `idx_admin_actions_admin` (`admin_id`).

---

### 3.8 `notifications`

Stores role-targeted and user-targeted in-app notifications for submission events, urgent alerts, repeated issues, and status updates.

| Column | SQL Type | Constraints | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `serial` | `PRIMARY KEY` | Auto-increment | Notification ID |
| `recipient_id` | `integer` | Nullable, `FK -> profiles.id` (`ON DELETE CASCADE`) | `NULL` | Specific target user (`NULL` for role-wide admin alerts) |
| `recipient_role` | `text` | `NOT NULL` | `'student'` | `'student'` or `'admin'` |
| `feedback_id` | `integer` | Nullable, `FK -> feedback.id` (`ON DELETE CASCADE`) | `NULL` | Related feedback item (if applicable) |
| `type` | `text` | `NOT NULL` | — | `submitted`, `urgent_alert`, `repeated_issue`, `pending_attention`, `resolved`, `admin_response`, or `status_updated` |
| `title` | `text` | `NOT NULL` | — | Notification headline |
| `message` | `text` | `NOT NULL` | — | Notification body text |
| `is_read` | `boolean` | `NOT NULL` | `false` | Read status flag |
| `created_at` | `timestamp` | `NOT NULL` | `now()` | Notification timestamp |

**Indexes:** `idx_notifications_recipient` (`recipient_id`), `idx_notifications_role` (`recipient_role`).

---

## 4. Drizzle Relations & Automatic Seeding

- **Drizzle Application Relations (`src/db/schema.ts`):**
  - `profilesRelations`: `many(feedback)`, `many(adminActions)`, `many(notifications)`.
  - `feedbackRelations`: `one(profiles)` (author), `one(aiAnalysis)`, `many(adminActions)`.
  - `aiAnalysisRelations`: `one(feedback)`.
  - `adminActionsRelations`: `one(feedback)`, `one(profiles)` (admin).
- **Idempotent Seeding (`ensureSeedData()` in `src/db/seed.ts`):**
  - Invoked lazily by API endpoints and guarded by a singleton `seedPromise`.
  - Runs only when `SELECT count(*) FROM feedback` equals `0`, inserting 5 sample profiles, 14 feedback items (including anonymous and Kannada/Hindi entries), 14 `ai_analysis` rows, `anonymous_ownership` links, 2 `admin_actions`, 3 `issue_groups`, 1 `ai_reports` entry, and 3 `notifications`.
