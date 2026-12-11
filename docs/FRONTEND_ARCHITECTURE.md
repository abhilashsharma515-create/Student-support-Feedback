# Frontend Architecture

**Project:** ScholarFlow AI  
**Source of Truth:** `index.html`, `src/main.tsx`, `src/App.tsx`, `src/context/AuthContext.tsx`, `src/context/ThemeContext.tsx`, `src/lib/api.ts`, `src/components/*`, `src/utils/*`

---

## 1. Entry Point & Build Setup

- **HTML Entry (`index.html`):** Mounts the React SPA into `#root`, loads `src/main.tsx`, configures `DM Sans`, `Plus Jakarta Sans`, and `JetBrains Mono` from Google Fonts, and sets base light/dark body classes.
- **React Mount (`src/main.tsx`):** Calls `createRoot(...).render(<App />)` and imports `src/index.css` (Tailwind CSS 4).
- **Provider Hierarchy (`src/App.tsx`):**
  - `ThemeProvider` (`src/context/ThemeContext.tsx`) wraps `AuthProvider` (`src/context/AuthContext.tsx`), which wraps `AppRouter`.
- **Vite Configuration (`vite.config.ts`):**
  - Enables `@vitejs/plugin-react` and `@tailwindcss/vite`.
  - Resolves `@` to the repository root.
  - Copies `src/assets` into `dist/src/assets` after production builds via the `copy-unbundled-src-assets` plugin.
  - Respects `DISABLE_HMR=true` for agent/headless environments.

---

## 2. Client-Side Routing & Role Portals (`src/App.tsx`)

`AppRouter` manages SPA navigation using `window.location.pathname`, `window.history.pushState`, and a `popstate` listener rather than an external router library.

| Route | Access | View Component |
| --- | --- | --- |
| `/` | Public | `LandingPage` |
| `/login` | Public (redirects if signed in) | `AuthPage` (`portal="student"`) |
| `/admin-login` | Public (redirects if signed in) | `AuthPage` (`portal="admin"`) |
| `/student` | Authenticated (`student` or fallback for non-admin) | `StudentPortal` (`activeView="dashboard"`) |
| `/student/submit` | Authenticated | `StudentPortal` (`activeView="submit"`) |
| `/student/history` | Authenticated | `StudentPortal` (`activeView="history"`) |
| `/admin` | Authenticated (`role === 'admin'`) | `AdminDashboard` (`mode="dashboard"`) |
| `/admin/feedback` | Authenticated (`role === 'admin'`) | `FeedbackManagement` |
| `/admin/ai-summariser` | Authenticated (`role === 'admin'`) | `AiSummariserView` |
| `/admin/analytics` | Authenticated (`role === 'admin'`) | `AdminDashboard` (`mode="analytics"`) |
| `/settings` | Authenticated (`student` or `admin`) | `SettingsPage` |

Unauthenticated visitors to protected routes are shown `AuthPage` directly (`portal="admin"` for `/admin*` paths, otherwise `"student"`). Authenticated non-admin users navigating to `/admin*` fall through to the Student Portal shell.

---

## 3. State Providers

### 3.1 `ThemeContext` (`src/context/ThemeContext.tsx`)
- Persists `'light' | 'dark'` under `localStorage['scholarflow_theme']` (defaulting to `'light'`).
- Synchronizes the `dark` CSS class on `document.documentElement`.
- Exposes `theme`, `toggleTheme`, and `setTheme` via `useTheme()`.

### 3.2 `AuthContext` (`src/context/AuthContext.tsx`)
- Coordinates dual authentication (`sf.*` local session tokens and Firebase Google Sign-In):
  1. On mount, attempts `restoreLocalSession()` via `GET /api/auth/me` if a local token exists in `localStorage['scholarflow_session_token']` or memory.
  2. Subscribes to Firebase `onAuthStateChanged(auth, ...)` while preserving active local credential sessions (`getSessionToken()`).
- Exposes `profile`, `loading`, `geminiConfigured`, `loginWithGoogle`, `loginWithCredentials`, `registerStudent`, `claimFirstAdmin`, `refreshProfile`, `updateProfile`, and `logout`.
- On credential login or registration, logs out any active Firebase session and stores the returned `sf.*` token.

---

## 4. API Client & Utilities

### 4.1 Authenticated Fetch Client (`src/lib/api.ts`)
- `getAuthToken()`: Prefers the stored `sf.*` session token; otherwise awaits `auth.authStateReady()` and calls `auth.currentUser.getIdToken()`.
- `apiRequest<T>(url, init)`: Automatically attaches `Authorization: Bearer <token>` when `requireAuth !== false`, clears stale local session tokens on `401`, and throws typed `ApiError` instances containing `status`, field-level `errors`, and optional `code`.
- `downloadAuthenticatedCsv(url, filename)`: Fetches `/api/admin/feedback/export.csv` with Bearer authentication and triggers a browser file download via an object URL.

### 4.2 Analytics, Validation & Export (`src/utils/analytics.ts`, `src/utils/pdfReport.ts`)
- `validateFeedbackInput()`: Client/server shared form validation for draft and published feedback.
- `filterFeedbackItems()` and `computeAnalyticsSummary()`: Pure functions powering dashboard KPIs, sentiment/priority distributions, daily trends, department/category breakdowns, and the department-by-category heatmap (`useMemo` in `AppRouter`).
- `pdfReport.ts`: Generates downloadable PDF reports using `jspdf`.

---

## 5. UI Components (`src/components/`)

| Component | Responsibility |
| --- | --- |
| `LandingPage.tsx` | Public overview page consuming `/api/public/stats` and linking to student/admin portals |
| `AuthPages.tsx` | Student registration/login, Google Sign-In, passcode/first-time admin login/claim |
| `WorkspaceShell.tsx` | Shared authenticated sidebar, top search bar, theme toggle, notification popover, and logout control |
| `StudentPortal.tsx` | Student dashboard, campus AI summary card, submission host, and feedback history/draft management |
| `FeedbackForm.tsx` | Validated feedback creation and draft editing form with anonymity and language options |
| `AdminDashboard.tsx` | KPI cards, Recharts visualizations, department/category heatmap, and analytics mode |
| `FeedbackManagement.tsx` | Filterable admin triage table, status/department/remarks updates, single-item AI analysis, and CSV export |
| `AiSummariserView.tsx` | Batch Gemini report generation (`executive`, `weekly`, `monthly`), issue cluster view, and PDF export |
| `SettingsPage.tsx` | Profile preferences, password management, and admin account governance |
