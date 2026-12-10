# ScholarFlow AI

ScholarFlow AI is a full-stack college student feedback and support platform for collecting campus concerns, analyzing them with AI, and helping administrators turn feedback into actionable improvements.

It provides separate student and administrator experiences, role-based access, anonymous feedback support, real-time status updates, analytics, notifications, CSV/PDF reports, and Gemini-powered sentiment and issue analysis.

## Features

### Student portal

- Register and sign in with email/password or Google
- Submit feedback for academics, faculty, infrastructure, hostel, library, transport, canteen, internet, administration, and other categories
- Choose a department and academic year
- Submit reports anonymously or with identity
- Track submission status and resolution history
- View campus-wide feedback summaries
- Receive notifications when feedback status changes
- Set preferred language and notification preferences

### Administrator console

- Review and filter feedback by department, category, sentiment, priority, status, date, and search text
- Assign departments and update feedback priorities and statuses
- Record administrative remarks and audit actions
- Manage multiple administrator accounts
- Export feedback data as CSV
- Generate PDF reports
- Monitor KPI cards, trends, sentiment distribution, department performance, category breakdowns, and issue heatmaps
- Cluster recurring issues and review AI recommendations

### AI and analytics

- Gemini-powered sentiment analysis
- Sentiment confidence scores
- Automatic category detection
- Urgency classification: Normal, Elevated, or Critical
- Human-review flags for sensitive or safety-related reports
- Structured executive summaries
- Department summaries, top issues, recommendations, improvement trends, and unresolved problems
- English, Kannada, and Hindi support
- PII redaction before sending feedback content to Gemini

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS 4, Lucide React |
| Charts | Recharts |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Authentication | Firebase Authentication and server-signed sessions |
| AI | Google Gemini through `@google/genai` |
| PDF export | jsPDF |

## Project structure

```text
Student-support-Feedback/
├── api/
│   └── index.ts                 # Vercel serverless API entry point
├── public/
│   └── assets/                  # Static public assets
├── src/
│   ├── components/              # Landing page, portals, dashboards, and UI views
│   ├── context/                 # Authentication and theme providers
│   ├── db/
│   │   ├── index.ts             # PostgreSQL/Drizzle connection
│   │   ├── schema.ts            # Database tables and relations
│   │   └── seed.ts              # Initial sample data
│   ├── lib/
│   │   ├── api.ts               # Authenticated frontend API client
│   │   ├── firebase.ts          # Firebase client configuration
│   │   └── firebase-admin.ts    # Firebase server verification
│   ├── server/
│   │   ├── auth.ts              # Session and authentication helpers
│   │   └── gemini.ts            # Gemini AI integration
│   ├── shared/
│   │   └── types.ts             # Shared TypeScript types and constants
│   └── utils/
│       ├── analytics.ts         # Filtering, KPIs, validation, and CSV helpers
│       └── pdfReport.ts         # PDF report generation
├── server.ts                    # Express server and API routes
├── vite.config.ts               # Vite configuration
├── vercel.json                  # Vercel build and routing configuration
├── package.json
└── bun.lock
```

## Prerequisites

- Node.js 20 or newer
- npm or Bun
- PostgreSQL 14 or newer
- A Firebase project for Google Authentication
- A Google Gemini API key for AI features

## Local setup

### 1. Clone the repository

```bash
git clone https://github.com/abhilashsharma515-create/Student-support-Feedback.git
cd Student-support-Feedback
```

### 2. Install dependencies

```bash
npm install
```

Or, if you use Bun:

```bash
bun install
```

### 3. Create the environment file

Create `.env` in the project root:

```env
# PostgreSQL
DATABASE_URL=postgresql://username:password@localhost:5432/scholarflow
SQL_SSL=false

# Authentication
SESSION_SECRET=replace-with-a-random-string-at-least-16-characters

# Optional administrator bootstrap
INITIAL_ADMIN_EMAIL=your-admin@example.com
ADMIN_PASSCODE=choose-a-strong-admin-passcode

# Optional Gemini integration
GEMINI_API_KEY=your-gemini-api-key

# Optional Firebase project override
FIREBASE_PROJECT_ID=your-firebase-project-id
```

Instead of `DATABASE_URL`, you can configure the individual PostgreSQL variables:

```env
SQL_HOST=localhost
SQL_PORT=5432
SQL_USER=postgres
SQL_PASSWORD=your-password
SQL_DB_NAME=scholarflow
SQL_SSL=false
```

For Drizzle migrations, set `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD` if the migration account differs from the application database account.

### 4. Configure PostgreSQL

Create the database:

```sql
CREATE DATABASE scholarflow;
```

Push the Drizzle schema:

```bash
npx drizzle-kit push
```

The application also seeds sample feedback and profiles automatically when the database has no feedback records.

### 5. Configure Firebase

The repository includes a public Firebase web configuration in `firebase-applet-config.json`.

For a fresh deployment:

1. Create or select a Firebase project.
2. Enable Google Authentication.
3. Add your local and deployed domains to Firebase Authorized Domains.
4. Replace `firebase-applet-config.json` with the web app configuration from Firebase Console.
5. Set `FIREBASE_PROJECT_ID` to the Firebase project ID if it differs from the checked-in project.

Firebase web configuration values are public client settings. Do not place private service-account keys in this JSON file or in frontend code.

### 6. Run the development server

```bash
npm run dev
```

Open `http://localhost:3000`.

The Express server also hosts the Vite development middleware, so frontend and API requests use the same origin.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express server with Vite middleware |
| `npm run build` | Create a production frontend build in `dist/` |
| `npm run start` | Start the application with `server.ts` |
| `npm run lint` | Run TypeScript type checking |
| `npm run preview` | Preview the Vite build |
| `npx drizzle-kit push` | Push the Drizzle schema to PostgreSQL |

Run the test files directly with:

```bash
npx tsx --test src/server/auth.test.ts src/utils/analytics.test.ts
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Preferred | Complete PostgreSQL connection string |
| `POSTGRES_URL` | Alternative | Alternative PostgreSQL connection string |
| `SQL_HOST` | Alternative | PostgreSQL host |
| `SQL_PORT` | Optional | PostgreSQL port; defaults to the PostgreSQL default |
| `SQL_USER` | Alternative | Application database user |
| `SQL_PASSWORD` | Alternative | Application database password |
| `SQL_DB_NAME` | Alternative | PostgreSQL database name |
| `SQL_ADMIN_USER` | Optional | Migration-only database user |
| `SQL_ADMIN_PASSWORD` | Optional | Migration-only database password |
| `SQL_SSL` | Optional | Set to `true` or `false` to control TLS |
| `SESSION_SECRET` | Recommended | Signs server-side local sessions; use at least 16 characters |
| `GEMINI_API_KEY` | Optional | Enables Gemini analysis and report generation |
| `INITIAL_ADMIN_EMAIL` | Optional | Initial email allowed for passcode-based admin setup |
| `ADMIN_PASSCODE` | Optional | Enables passcode-based administrator login |
| `FIREBASE_PROJECT_ID` | Optional | Overrides the Firebase project ID |
| `NODE_ENV` | Optional | Set to `production` for production mode |

If `GEMINI_API_KEY` is not configured, the application continues to run, but AI analysis and generated summaries are unavailable.

## Administrator setup

There are two administrator setup paths:

- Set `ADMIN_PASSCODE` and `INITIAL_ADMIN_EMAIL`, then sign in through the administrator login page using that email and passcode.
- If no passcode is configured and no administrator has claimed setup, use the administrator setup flow to create the first account.

After setup, additional administrator accounts can be added and managed from the Settings page.

## Deployment

### Vercel

The included `vercel.json` configures:

- `npm run build` as the build command
- `dist/` as the frontend output
- `/api/*` requests to the Express serverless API
- SPA fallback routing to `index.html`

Deployment steps:

1. Import the repository in Vercel.
2. Add the required environment variables in Project Settings.
3. Configure a hosted PostgreSQL database and set `DATABASE_URL`.
4. Set a persistent `SESSION_SECRET`.
5. Set `GEMINI_API_KEY` if AI features should be enabled.
6. Set `FIREBASE_PROJECT_ID` and configure Firebase authorized domains.
7. Run `npx drizzle-kit push` against the hosted database before or during initial deployment.
8. Deploy the project.

For serverless deployments, prefer a PostgreSQL provider that supports pooled connections and set TLS appropriately through `SQL_SSL`.

## API overview

The Express API includes routes for:

- Public platform statistics
- Student and administrator registration/login
- Local sessions and Firebase ID-token authentication
- Profile and password management
- Student feedback submission and history
- Anonymous feedback ownership
- Administrator feedback review and status changes
- CSV export
- Gemini single-feedback analysis
- Gemini batch summarisation and reports
- Recurring issue clusters
- Notifications

Protected routes require a `Bearer` session token or Firebase ID token.

## Database model

Main tables:

- `profiles`
- `feedback`
- `anonymous_ownership`
- `ai_analysis`
- `issue_groups`
- `ai_reports`
- `admin_actions`
- `notifications`

Anonymous submissions keep their author hidden from ordinary views. Internal ownership records allow the submitting student to manage their own feedback while keeping public and administrator display identities masked.

## Security considerations

- Passwords are hashed with Node.js `scrypt`.
- Local sessions are signed and expire; configure `SESSION_SECRET` explicitly in production.
- Authentication and registration endpoints include rate limiting.
- Administrator routes enforce server-side role checks.
- Anonymous feedback identity is masked in feedback responses.
- PII is redacted before sending AI prompts to Gemini.
- Keep database credentials, Gemini keys, Firebase private credentials, and session secrets outside source control.
- Review and restrict Firebase Authentication domains and API-key usage before public deployment.

## Contributing

1. Fork the repository.
2. Create a feature branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. Make your changes and run type checking.
4. Run the focused test files.
5. Submit a pull request with a clear description and testing notes.

## License

No license file is included yet. Add a `LICENSE` file before using or distributing this project under an explicit open-source license.

