# API Request & Response Examples

**Project:** ScholarFlow AI  
**Contributor:** Bhavesh Kumar (R25EA044) — Backend Developer  
**Source of Truth:** `src/server/app.ts`, `src/server/auth.ts`, `src/utils/analytics.ts`

---

## 1. Authentication & Header Requirements

All protected endpoints require:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

Supported Bearer tokens:
1. **Local Session Token (`sf.*`):** Returned by `POST /api/auth/register`, `POST /api/auth/login`, and `POST /api/auth/claim-admin` (12-hour expiration).
2. **Firebase ID Token:** Obtained on the client via Firebase Google Sign-In and verified server-side via `firebase-admin`.

---

## 2. Health & Public Endpoints

### `GET /api/health`
- **Auth:** None

**Response (`200 OK`):**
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
- **Auth:** None

**Response (`200 OK`):**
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

---

## 3. Authentication & Profile Flows

### `POST /api/auth/register`
- **Auth:** None (rate-limited: 10 requests / 15 min per IP)

**Request:**
```json
{
  "fullName": "Bhavesh Kumar",
  "email": "bhavesh@university.edu",
  "password": "StrongPassword123",
  "department": "CSE",
  "academicYear": "Year 3 (Junior)"
}
```

**Response (`201 Created`):**
```json
{
  "token": "sf.eyJwaWQiOjYsInVpZCI6ImxvY2FsLWM1Li4uIiwicm9sZSI6InN0dWRlbnQiLCJleHAiOjE3NjU0OTAwMDB9.hmac_sig",
  "profile": {
    "id": 6,
    "uid": "local-c5a7f6d2-...",
    "fullName": "Bhavesh Kumar",
    "email": "bhavesh@university.edu",
    "role": "student",
    "department": "CSE",
    "academicYear": "Year 3 (Junior)",
    "preferredLanguage": "en",
    "emailNotifications": true,
    "hasPassword": true,
    "createdAt": "2026-12-11T05:30:00.000Z"
  },
  "geminiConfigured": true
}
```

**Error (`409 Conflict` — duplicate email):**
```json
{
  "error": "An account with this email already exists. Please sign in."
}
```

**Error (`429 Too Many Requests` — rate limit exceeded):**
```http
HTTP/1.1 429 Too Many Requests
Retry-After: 842
```
```json
{
  "error": "Too many authentication attempts. Please try again in 842 seconds."
}
```

---

### `POST /api/auth/login`
- **Auth:** None (rate-limited: 20 requests / 15 min per IP)

**Request:**
```json
{
  "email": "bhavesh@university.edu",
  "password": "StrongPassword123",
  "portal": "student"
}
```

**Response (`200 OK`):**
```json
{
  "token": "sf.eyJwaWQiOjYsInVpZCI6ImxvY2FsLWM1Li4uIiwicm9sZSI6InN0dWRlbnQiLCJleHAiOjE3NjU0OTAwMDB9.hmac_sig",
  "profile": {
    "id": 6,
    "uid": "local-c5a7f6d2-...",
    "fullName": "Bhavesh Kumar",
    "email": "bhavesh@university.edu",
    "role": "student",
    "department": "CSE",
    "academicYear": "Year 3 (Junior)",
    "preferredLanguage": "en",
    "emailNotifications": true,
    "hasPassword": true,
    "createdAt": "2026-12-11T05:30:00.000Z"
  },
  "geminiConfigured": true
}
```

**Error (`401 Unauthorized` — wrong credentials):**
```json
{
  "error": "Invalid email or password."
}
```

**Error (`403 Forbidden` — student on admin portal):**
```json
{
  "error": "This account does not have administrator access."
}
```

---

### `GET /api/auth/me`
- **Auth:** `Bearer <sf.* or Firebase ID token>`

**Response (`200 OK`):**
```json
{
  "profile": {
    "id": 6,
    "uid": "local-c5a7f6d2-...",
    "fullName": "Bhavesh Kumar",
    "email": "bhavesh@university.edu",
    "role": "student",
    "department": "CSE",
    "academicYear": "Year 3 (Junior)",
    "preferredLanguage": "en",
    "emailNotifications": true,
    "hasPassword": true,
    "createdAt": "2026-12-11T05:30:00.000Z"
  },
  "geminiConfigured": true
}
```

**Error (`401 Unauthorized` — missing/invalid/expired token):**
```json
{
  "error": "Authentication required. Please sign in."
}
```

---

## 4. Student Portal Endpoints

### `POST /api/student/feedback` (Anonymous Submission)
- **Auth:** `Bearer <student or admin token>`

**Request:**
```json
{
  "title": "Streetlights out near Hostel Block B",
  "description": "Three pathway lights between the library and Hostel Block B have been non-functional since Monday.",
  "category": "Hostel",
  "department": "General Administration",
  "academicYear": "Year 3 (Junior)",
  "priority": "Urgent",
  "isAnonymous": true,
  "isDraft": false,
  "language": "en"
}
```

**Response (`201 Created`):**
```json
{
  "feedback": {
    "id": 15,
    "feedbackCode": "SF-4821KW",
    "title": "Streetlights out near Hostel Block B",
    "description": "Three pathway lights between the library and Hostel Block B have been non-functional since Monday.",
    "category": "Hostel",
    "department": "General Administration",
    "assignedDepartment": "General Administration",
    "academicYear": "Year 3 (Junior)",
    "priority": "Urgent",
    "isAnonymous": true,
    "status": "Pending",
    "language": "en",
    "attachmentName": null,
    "attachmentSize": null,
    "createdAt": "2026-12-11T05:35:00.000Z",
    "updatedAt": "2026-12-11T05:35:00.000Z",
    "authorName": "Anonymous Student",
    "authorEmail": null,
    "analysis": {
      "id": 15,
      "feedbackId": 15,
      "sentiment": "Negative",
      "sentimentConfidence": 0.96,
      "detectedCategory": "Hostel",
      "summary": "Broken pathway streetlights near Hostel Block B pose an evening safety hazard.",
      "urgencyLevel": "Critical",
      "requiresHumanReview": true,
      "aiRecommendation": "Dispatch electrical maintenance immediately for same-day lamp replacement.",
      "createdAt": "2026-12-11T05:35:02.000Z"
    },
    "actions": []
  },
  "aiStatus": "analyzed"
}
```

**Error (`400 Bad Request` — payload validation failed):**
```json
{
  "error": "Validation failed.",
  "errors": {
    "title": "Title must be at least 4 characters.",
    "description": "Description must be at least 12 characters for accurate AI analysis.",
    "category": "Please select a valid category."
  }
}
```

---

### `PATCH /api/student/feedback/:id` (Publish Draft)
- **Auth:** `Bearer <owner token>` (only allowed when `status === "Draft"`)

**Request:**
```json
{
  "title": "Lab 2 projector calibration",
  "description": "Projector image in CSE Lab 2 is blurry for students seated in the back rows.",
  "category": "Infrastructure",
  "department": "CSE",
  "academicYear": "Year 3 (Junior)",
  "priority": "Medium",
  "isAnonymous": false,
  "publish": true
}
```

**Response (`200 OK`):**
```json
{
  "feedback": {
    "id": 16,
    "feedbackCode": "SF-9032MN",
    "status": "Pending",
    "isAnonymous": false,
    "authorName": null,
    "authorEmail": null
  },
  "aiStatus": "unconfigured",
  "aiMessage": "Gemini API key is not configured on the server; feedback saved without AI analysis."
}
```

**Error (`403 Forbidden` — editing non-draft feedback):**
```json
{
  "error": "Submitted feedback can no longer be edited. Only drafts may be modified."
}
```

---

## 5. Administrator Endpoints

All `/api/admin/*` endpoints require an authenticated user with `role === "admin"`. A student token receives:

**Error (`403 Forbidden`):**
```json
{
  "error": "Administrator privileges are required for this action."
}
```

### `PATCH /api/admin/feedback/:id`
- **Auth:** `Bearer <admin token>`

**Request:**
```json
{
  "status": "In Progress",
  "assignedDepartment": "General Administration",
  "remarks": "Electrical maintenance team dispatched for same-day replacement."
}
```

**Response (`200 OK`):**
```json
{
  "feedback": {
    "id": 15,
    "feedbackCode": "SF-4821KW",
    "status": "In Progress",
    "assignedDepartment": "General Administration",
    "isAnonymous": true,
    "authorName": "Anonymous Student",
    "authorEmail": null,
    "actions": [
      {
        "id": 3,
        "feedbackId": 15,
        "adminId": 1,
        "adminName": "Dr. Meera Kulkarni",
        "action": "Status changed from Pending to In Progress",
        "remarks": "Electrical maintenance team dispatched for same-day replacement.",
        "previousStatus": "Pending",
        "newStatus": "In Progress",
        "createdAt": "2026-12-11T05:40:00.000Z"
      }
    ]
  }
}
```

---

### `POST /api/admin/ai/summarize`
- **Auth:** `Bearer <admin token>`

**Request:**
```json
{
  "reportType": "executive",
  "language": "en",
  "department": "All"
}
```

**Response (`201 Created`):**
```json
{
  "report": {
    "id": 2,
    "reportType": "executive",
    "language": "en",
    "departmentFilter": "All",
    "executiveSummary": "Student satisfaction remains strong around library hours...",
    "departmentSummaries": [
      {
        "department": "CSE",
        "summary": "Wi-Fi stability in Block C remains the top operational bottleneck.",
        "topIssues": ["Block C Wi-Fi disconnects"],
        "recommendedAction": "Upgrade Block C access points.",
        "feedbackCount": 4
      }
    ],
    "topIssues": [
      {
        "title": "Classroom & Lab Wi-Fi Instability",
        "category": "Internet / Wi-Fi",
        "department": "CSE",
        "reportCount": 3,
        "priority": "High",
        "recommendation": "Deploy Wi-Fi 6 access points."
      }
    ],
    "recommendations": [
      "Restore Hostel Block B pathway lighting immediately."
    ],
    "improvementTrends": "Resolution rate is 29% across 14 submitted reports.",
    "unresolvedProblems": [
      "Broken streetlights near Girls Hostel Block B"
    ],
    "feedbackCount": 14,
    "createdAt": "2026-12-11T05:45:00.000Z"
  },
  "clusters": []
}
```

**Error (`503 Service Unavailable` — `GEMINI_API_KEY` missing):**
```json
{
  "error": "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live Gemini AI summarisation.",
  "code": "unconfigured"
}
```

---

### `GET /api/admin/feedback/export.csv`
- **Auth:** `Bearer <admin token>`

**Response (`200 OK`):**
```http
HTTP/1.1 200 OK
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="scholarflow-feedback-export.csv"

Feedback ID,Title,Category,Department,Assigned Department,Academic Year,Priority,Status,Anonymous,Sentiment,Urgency,AI Summary,Submitted At
SF-4821KW,Streetlights out near Hostel Block B,Hostel,General Administration,General Administration,Year 3 (Junior),Urgent,In Progress,Yes,Negative,Critical,Broken pathway streetlights...,2026-12-11T05:35:00.000Z
```

---

## 6. Notifications Endpoints

### `GET /api/notifications`
- **Auth:** `Bearer <token>`

**Response (`200 OK`):**
```json
{
  "notifications": [
    {
      "id": 4,
      "recipientId": 6,
      "recipientRole": "student",
      "feedbackId": 15,
      "type": "admin_response",
      "title": "Status Updated: In Progress (SF-4821KW)",
      "message": "Admin response on \"Streetlights out near Hostel Block B\": Electrical maintenance team dispatched for same-day replacement.",
      "isRead": false,
      "createdAt": "2026-12-11T05:40:00.000Z"
    }
  ]
}
```

### `PATCH /api/notifications/:id/read` & `POST /api/notifications/read-all`
- **Auth:** `Bearer <token>`

**Response (`200 OK`):**
```json
{
  "ok": true
}
```
