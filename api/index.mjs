var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import "dotenv/config";
import crypto2 from "node:crypto";
import path2 from "node:path";
import express from "express";
import { and, desc, eq as eq2, inArray, ne, or } from "drizzle-orm";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  adminActions: () => adminActions,
  adminActionsRelations: () => adminActionsRelations,
  aiAnalysis: () => aiAnalysis,
  aiAnalysisRelations: () => aiAnalysisRelations,
  aiReports: () => aiReports,
  anonymousOwnership: () => anonymousOwnership,
  feedback: () => feedback,
  feedbackRelations: () => feedbackRelations,
  issueGroups: () => issueGroups,
  notifications: () => notifications,
  profiles: () => profiles,
  profilesRelations: () => profilesRelations
});
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp
} from "drizzle-orm/pg-core";
var profiles = pgTable(
  "profiles",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash"),
    role: text("role").notNull().default("student"),
    department: text("department").notNull().default("CSE"),
    academicYear: text("academic_year").notNull().default("Year 3 (Junior)"),
    preferredLanguage: text("preferred_language").notNull().default("en"),
    emailNotifications: boolean("email_notifications").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_profiles_role").on(table.role),
    index("idx_profiles_department").on(table.department)
  ]
);
var feedback = pgTable(
  "feedback",
  {
    id: serial("id").primaryKey(),
    feedbackCode: text("feedback_code").notNull().unique(),
    userId: integer("user_id").references(() => profiles.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    department: text("department").notNull(),
    assignedDepartment: text("assigned_department"),
    academicYear: text("academic_year").notNull(),
    priority: text("priority").notNull().default("Medium"),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    status: text("status").notNull().default("Pending"),
    language: text("language").notNull().default("en"),
    attachmentName: text("attachment_name"),
    attachmentSize: integer("attachment_size"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_feedback_department").on(table.department),
    index("idx_feedback_category").on(table.category),
    index("idx_feedback_status").on(table.status),
    index("idx_feedback_priority").on(table.priority),
    index("idx_feedback_created_at").on(table.createdAt),
    index("idx_feedback_user_id").on(table.userId)
  ]
);
var anonymousOwnership = pgTable(
  "anonymous_ownership",
  {
    id: serial("id").primaryKey(),
    feedbackId: integer("feedback_id").notNull().unique().references(() => feedback.id, { onDelete: "cascade" }),
    profileId: integer("profile_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_anon_ownership_profile").on(table.profileId)]
);
var aiAnalysis = pgTable(
  "ai_analysis",
  {
    id: serial("id").primaryKey(),
    feedbackId: integer("feedback_id").notNull().unique().references(() => feedback.id, { onDelete: "cascade" }),
    sentiment: text("sentiment").notNull(),
    sentimentConfidence: real("sentiment_confidence").notNull().default(0.85),
    detectedCategory: text("detected_category").notNull(),
    summary: text("summary").notNull(),
    urgencyLevel: text("urgency_level").notNull().default("Normal"),
    requiresHumanReview: boolean("requires_human_review").notNull().default(false),
    aiRecommendation: text("ai_recommendation").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_ai_analysis_sentiment").on(table.sentiment),
    index("idx_ai_analysis_urgency").on(table.urgencyLevel)
  ]
);
var issueGroups = pgTable(
  "issue_groups",
  {
    id: serial("id").primaryKey(),
    issueTitle: text("issue_title").notNull(),
    issueDescription: text("issue_description").notNull(),
    category: text("category").notNull(),
    department: text("department").notNull(),
    reportCount: integer("report_count").notNull().default(1),
    priority: text("priority").notNull().default("Medium"),
    status: text("status").notNull().default("Open"),
    aiRecommendation: text("ai_recommendation").notNull().default(""),
    language: text("language").notNull().default("en"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_issue_groups_department").on(table.department),
    index("idx_issue_groups_priority").on(table.priority)
  ]
);
var aiReports = pgTable(
  "ai_reports",
  {
    id: serial("id").primaryKey(),
    reportType: text("report_type").notNull(),
    language: text("language").notNull().default("en"),
    departmentFilter: text("department_filter").notNull().default("All"),
    executiveSummary: text("executive_summary").notNull(),
    departmentSummariesJson: text("department_summaries_json").notNull(),
    topIssuesJson: text("top_issues_json").notNull(),
    recommendationsJson: text("recommendations_json").notNull(),
    improvementTrends: text("improvement_trends").notNull(),
    unresolvedProblemsJson: text("unresolved_problems_json").notNull(),
    feedbackCount: integer("feedback_count").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("idx_ai_reports_type_lang").on(table.reportType, table.language)]
);
var adminActions = pgTable(
  "admin_actions",
  {
    id: serial("id").primaryKey(),
    feedbackId: integer("feedback_id").notNull().references(() => feedback.id, { onDelete: "cascade" }),
    adminId: integer("admin_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    remarks: text("remarks").notNull().default(""),
    previousStatus: text("previous_status").notNull(),
    newStatus: text("new_status").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_admin_actions_feedback").on(table.feedbackId),
    index("idx_admin_actions_admin").on(table.adminId)
  ]
);
var notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    recipientId: integer("recipient_id").references(() => profiles.id, { onDelete: "cascade" }),
    recipientRole: text("recipient_role").notNull().default("student"),
    feedbackId: integer("feedback_id").references(() => feedback.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [
    index("idx_notifications_recipient").on(table.recipientId),
    index("idx_notifications_role").on(table.recipientRole)
  ]
);
var profilesRelations = relations(profiles, ({ many }) => ({
  feedback: many(feedback),
  adminActions: many(adminActions),
  notifications: many(notifications)
}));
var feedbackRelations = relations(feedback, ({ one, many }) => ({
  author: one(profiles, {
    fields: [feedback.userId],
    references: [profiles.id]
  }),
  analysis: one(aiAnalysis, {
    fields: [feedback.id],
    references: [aiAnalysis.feedbackId]
  }),
  actions: many(adminActions)
}));
var aiAnalysisRelations = relations(aiAnalysis, ({ one }) => ({
  feedbackItem: one(feedback, {
    fields: [aiAnalysis.feedbackId],
    references: [feedback.id]
  })
}));
var adminActionsRelations = relations(adminActions, ({ one }) => ({
  feedbackItem: one(feedback, {
    fields: [adminActions.feedbackId],
    references: [feedback.id]
  }),
  admin: one(profiles, {
    fields: [adminActions.adminId],
    references: [profiles.id]
  })
}));

// src/db/index.ts
function resolveSslConfig(connectionString, host) {
  if (process.env["SQL_SSL"] === "false") {
    return false;
  }
  if (process.env["SQL_SSL"] === "true") {
    return { rejectUnauthorized: false };
  }
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  if (connectionString?.includes("sslmode=require") || process.env["VERCEL"] === "1" && !isLocalHost) {
    return { rejectUnauthorized: false };
  }
  return void 0;
}
var createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env["DATABASE_URL"] || process.env["POSTGRES_URL"];
    const host = process.env["SQL_HOST"];
    const ssl = resolveSslConfig(connectionString, host);
    const isServerless = process.env["VERCEL"] === "1";
    const config = connectionString ? {
      connectionString,
      ssl,
      max: isServerless ? 5 : 10,
      idleTimeoutMillis: isServerless ? 1e4 : 3e4,
      connectionTimeoutMillis: 15e3
    } : {
      host,
      port: process.env["SQL_PORT"] ? Number(process.env["SQL_PORT"]) : void 0,
      user: process.env["SQL_USER"],
      password: process.env["SQL_PASSWORD"],
      database: process.env["SQL_DB_NAME"],
      ssl,
      max: isServerless ? 5 : 10,
      idleTimeoutMillis: isServerless ? 1e4 : 3e4,
      connectionTimeoutMillis: 15e3
    };
    global._postgresPool = new Pool(config);
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/seed.ts
import { count } from "drizzle-orm";
var seedPromise = null;
async function ensureSeedData() {
  if (seedPromise) return seedPromise;
  seedPromise = runSeedIfEmpty().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}
async function runSeedIfEmpty() {
  const [{ value }] = await db.select({ value: count() }).from(feedback);
  if (Number(value) > 0) return;
  const sampleProfiles = await db.insert(profiles).values([
    {
      uid: "seed-admin-coordinator",
      fullName: "Dr. Meera Kulkarni",
      email: "dean.support@scholarflow.edu",
      role: "admin",
      department: "General Administration",
      academicYear: "Postgraduate / PhD"
    },
    {
      uid: "seed-student-aarav",
      fullName: "Aarav Nair",
      email: "aarav.nair@scholarflow.edu",
      role: "student",
      department: "CSE",
      academicYear: "Year 3 (Junior)"
    },
    {
      uid: "seed-student-diya",
      fullName: "Diya Deshmukh",
      email: "diya.deshmukh@scholarflow.edu",
      role: "student",
      department: "ECE",
      academicYear: "Year 2 (Sophomore)"
    },
    {
      uid: "seed-student-rohan",
      fullName: "Rohan Gowda",
      email: "rohan.gowda@scholarflow.edu",
      role: "student",
      department: "Mechanical",
      academicYear: "Year 4 (Senior)"
    },
    {
      uid: "seed-student-ananya",
      fullName: "Ananya Verma",
      email: "ananya.verma@scholarflow.edu",
      role: "student",
      department: "Civil",
      academicYear: "Year 1 (Freshman)"
    }
  ]).onConflictDoNothing().returning();
  const allProfiles = sampleProfiles.length > 0 ? sampleProfiles : await db.select().from(profiles);
  const adminUser = allProfiles.find((p) => p.role === "admin") ?? allProfiles[0];
  const studentA = allProfiles.find((p) => p.email === "aarav.nair@scholarflow.edu") ?? allProfiles[0];
  const studentB = allProfiles.find((p) => p.email === "diya.deshmukh@scholarflow.edu") ?? allProfiles[0];
  const studentC = allProfiles.find((p) => p.email === "rohan.gowda@scholarflow.edu") ?? allProfiles[0];
  const studentD = allProfiles.find((p) => p.email === "ananya.verma@scholarflow.edu") ?? allProfiles[0];
  const daysAgo = (days) => new Date(Date.now() - days * 864e5);
  const seedEntries = [
    {
      code: "SF-8401CS",
      owner: studentA,
      title: "Wi-Fi disconnects repeatedly in Block C classrooms",
      description: "During morning data structures lectures in Block C rooms 301-304, the campus Wi-Fi drops every 10 minutes. Students cannot load online lab sheets or submit attendance quizzes.",
      category: "Internet / Wi-Fi",
      department: "CSE",
      assignedDepartment: "CSE",
      academicYear: "Year 3 (Junior)",
      priority: "High",
      isAnonymous: false,
      status: "Under Review",
      language: "en",
      createdAt: daysAgo(1),
      analysis: {
        sentiment: "Negative",
        confidence: 0.94,
        detectedCategory: "Internet / Wi-Fi",
        summary: "Frequent Wi-Fi disconnections in Block C classrooms are disrupting quizzes and access to course material.",
        urgencyLevel: "Elevated",
        requiresHumanReview: false,
        recommendation: "Audit Block C access point capacity, rebalance DHCP leases, and upgrade dual-band routers before exam week."
      }
    },
    {
      code: "SF-8402CS",
      owner: studentA,
      title: "Very slow internet speed in CSE Lab 2",
      description: "Downloading Docker images and accessing GitHub repositories takes over 15 minutes because Lab 2 internet bandwidth is heavily throttled during peak hours.",
      category: "Internet / Wi-Fi",
      department: "CSE",
      assignedDepartment: "CSE",
      academicYear: "Year 3 (Junior)",
      priority: "High",
      isAnonymous: false,
      status: "In Progress",
      language: "en",
      createdAt: daysAgo(2),
      analysis: {
        sentiment: "Negative",
        confidence: 0.91,
        detectedCategory: "Internet / Wi-Fi",
        summary: "Severe internet throttling in CSE Lab 2 slows down software downloads and practical coding assignments.",
        urgencyLevel: "Elevated",
        requiresHumanReview: false,
        recommendation: "Set up a local package/container mirror and allocate dedicated VLAN bandwidth for CSE programming labs."
      }
    },
    {
      code: "SF-8403CS",
      owner: studentA,
      title: "Cannot open LMS study materials on classroom Wi-Fi",
      description: "Whenever 60 students connect to the classroom Wi-Fi at once in CSE Block, the LMS portal times out and PDFs fail to download.",
      category: "Internet / Wi-Fi",
      department: "CSE",
      assignedDepartment: "CSE",
      academicYear: "Year 2 (Sophomore)",
      priority: "High",
      isAnonymous: true,
      status: "Pending",
      language: "en",
      createdAt: daysAgo(2),
      analysis: {
        sentiment: "Negative",
        confidence: 0.9,
        detectedCategory: "Internet / Wi-Fi",
        summary: "High concurrent load causes classroom Wi-Fi timeouts when accessing LMS study materials.",
        urgencyLevel: "Elevated",
        requiresHumanReview: false,
        recommendation: "Deploy high-density Wi-Fi 6 access points in high-capacity lecture halls and enable local LMS caching."
      }
    },
    {
      code: "SF-8404HS",
      owner: studentD,
      title: "Broken streetlights and unsafe walkway near Girls Hostel Block B",
      description: "Three pathway streetlights between the central library and Hostel Block B have been completely out for five nights, making the walk back after 8 PM feel unsafe.",
      category: "Hostel",
      department: "General Administration",
      assignedDepartment: "General Administration",
      academicYear: "Year 1 (Freshman)",
      priority: "Urgent",
      isAnonymous: true,
      status: "Under Review",
      language: "en",
      createdAt: daysAgo(1),
      analysis: {
        sentiment: "Negative",
        confidence: 0.97,
        detectedCategory: "Hostel",
        summary: "Non-functional streetlights along the library-to-hostel pathway create a critical evening student safety hazard.",
        urgencyLevel: "Critical",
        requiresHumanReview: true,
        recommendation: "Dispatch campus electrical maintenance immediately for same-day lamp replacement and increase night security patrols."
      }
    },
    {
      code: "SF-8405EC",
      owner: studentB,
      title: "Digital oscilloscopes in ECE Signal Lab need calibration",
      description: "Four out of ten oscilloscopes in the ECE Signal Processing Lab show unstable waveforms and faulty probes, forcing groups of six students to share one bench.",
      category: "Infrastructure",
      department: "ECE",
      assignedDepartment: "ECE",
      academicYear: "Year 2 (Sophomore)",
      priority: "High",
      isAnonymous: false,
      status: "In Progress",
      language: "en",
      createdAt: daysAgo(3),
      analysis: {
        sentiment: "Negative",
        confidence: 0.89,
        detectedCategory: "Infrastructure",
        summary: "Uncalibrated oscilloscopes and faulty probes in the ECE Signal Lab are causing equipment bottlenecks.",
        urgencyLevel: "Elevated",
        requiresHumanReview: false,
        recommendation: "Schedule preventive calibration with the lab technician and order replacement BNC probe kits."
      }
    },
    {
      code: "SF-8406LB",
      owner: studentB,
      title: "Extended midnight library hours during exams are very helpful",
      description: "Keeping the central library open until midnight with quiet study pods and reliable charging sockets significantly improved exam preparation this month.",
      category: "Library",
      department: "General Administration",
      assignedDepartment: "General Administration",
      academicYear: "Year 2 (Sophomore)",
      priority: "Low",
      isAnonymous: false,
      status: "Resolved",
      language: "en",
      createdAt: daysAgo(4),
      analysis: {
        sentiment: "Positive",
        confidence: 0.96,
        detectedCategory: "Library",
        summary: "Students strongly appreciate extended midnight library hours and well-equipped quiet study pods during exam season.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Institutionalize extended library hours for all midterm and semester examination periods."
      }
    },
    {
      code: "SF-8407ME",
      owner: studentC,
      title: "Classroom projectors in Mechanical Block 202 and 205 are dim",
      description: "CAD diagrams and thermodynamics charts are barely readable from the back rows because projector lamps in rooms 202 and 205 are faded.",
      category: "Infrastructure",
      department: "Mechanical",
      assignedDepartment: "Mechanical",
      academicYear: "Year 4 (Senior)",
      priority: "Medium",
      isAnonymous: false,
      status: "Resolved",
      language: "en",
      createdAt: daysAgo(5),
      analysis: {
        sentiment: "Negative",
        confidence: 0.86,
        detectedCategory: "Infrastructure",
        summary: "Faded projector lamps in Mechanical classrooms impair visibility of CAD drawings from rear seating.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Replace aging projector bulbs and establish a semesterly lumen brightness inspection schedule."
      }
    },
    {
      code: "SF-8408AC",
      owner: studentA,
      title: "Hands-on cloud workshop by CSE faculty was excellent",
      description: "The weekend distributed systems lab led by Prof. Rao gave clear real-world deployment examples and helpful one-on-one debugging.",
      category: "Faculty",
      department: "CSE",
      assignedDepartment: "CSE",
      academicYear: "Year 3 (Junior)",
      priority: "Low",
      isAnonymous: false,
      status: "Resolved",
      language: "en",
      createdAt: daysAgo(6),
      analysis: {
        sentiment: "Positive",
        confidence: 0.98,
        detectedCategory: "Faculty",
        summary: "Students praised the practical distributed systems workshop for clear instruction and individual debugging support.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Replicate this hands-on workshop model across other core engineering electives."
      }
    },
    {
      code: "SF-8409TR",
      owner: studentC,
      title: "Route 4 morning college bus frequently arrives 20 minutes late",
      description: "Students commuting from the South Junction stop miss the first 8:30 AM lecture at least twice a week due to Route 4 bus delays.",
      category: "Transportation",
      department: "General Administration",
      assignedDepartment: "General Administration",
      academicYear: "Year 4 (Senior)",
      priority: "Medium",
      isAnonymous: false,
      status: "Pending",
      language: "en",
      createdAt: daysAgo(4),
      analysis: {
        sentiment: "Negative",
        confidence: 0.88,
        detectedCategory: "Transportation",
        summary: "Recurring 20-minute delays on Bus Route 4 cause commuters to miss early morning lectures.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Adjust Route 4 departure 15 minutes earlier and publish live GPS bus arrival updates."
      }
    },
    {
      code: "SF-8410CN",
      owner: studentD,
      title: "Long queues and limited healthy options at North Canteen",
      description: "Between 12:30 PM and 1:15 PM the single billing counter at North Canteen creates a 25-minute wait, leaving almost no time to eat before lab.",
      category: "Canteen",
      department: "General Administration",
      assignedDepartment: "General Administration",
      academicYear: "Year 1 (Freshman)",
      priority: "Medium",
      isAnonymous: true,
      status: "Pending",
      language: "en",
      createdAt: daysAgo(3),
      analysis: {
        sentiment: "Negative",
        confidence: 0.85,
        detectedCategory: "Canteen",
        summary: "Peak lunch congestion at the single North Canteen counter causes 25-minute waits between classes.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Open an express UPI pre-order counter during 12:15\u20131:30 PM and expand fresh meal options."
      }
    },
    {
      code: "SF-8411KN",
      owner: studentC,
      title: "\u0C95\u0CCD\u0CAF\u0CBE\u0C82\u0CAA\u0CB8\u0CCD \u0C97\u0CCD\u0CB0\u0C82\u0CA5\u0CBE\u0CB2\u0CAF\u0CA6\u0CB2\u0CCD\u0CB2\u0CBF \u0C95\u0CA8\u0CCD\u0CA8\u0CA1 \u0CA4\u0CBE\u0C82\u0CA4\u0CCD\u0CB0\u0CBF\u0C95 \u0CAA\u0CC1\u0CB8\u0CCD\u0CA4\u0C95\u0C97\u0CB3 \u0C95\u0CCA\u0CB0\u0CA4\u0CC6",
      description: "\u0C97\u0CCD\u0CB0\u0C82\u0CA5\u0CBE\u0CB2\u0CAF\u0CA6\u0CB2\u0CCD\u0CB2\u0CBF \u0C87\u0C82\u0C9C\u0CBF\u0CA8\u0CBF\u0CAF\u0CB0\u0CBF\u0C82\u0C97\u0CCD \u0CAE\u0CC2\u0CB2\u0CAD\u0CC2\u0CA4 \u0CB5\u0CBF\u0CB7\u0CAF\u0C97\u0CB3 \u0CB9\u0CC6\u0C9A\u0CCD\u0C9A\u0CBF\u0CA8 \u0CB0\u0CC6\u0CAB\u0CB0\u0CC6\u0CA8\u0CCD\u0CB8\u0CCD \u0CAA\u0CC1\u0CB8\u0CCD\u0CA4\u0C95\u0C97\u0CB3\u0CC1 \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0CB6\u0CBE\u0C82\u0CA4 \u0C93\u0CA6\u0CC1\u0CB5 \u0CB8\u0CCD\u0CA5\u0CB3\u0CBE\u0CB5\u0C95\u0CBE\u0CB6 \u0CAC\u0CC7\u0C95\u0CBE\u0C97\u0CBF\u0CA6\u0CC6.",
      category: "Library",
      department: "Civil",
      assignedDepartment: "General Administration",
      academicYear: "Year 1 (Freshman)",
      priority: "Low",
      isAnonymous: false,
      status: "Under Review",
      language: "kn",
      createdAt: daysAgo(5),
      analysis: {
        sentiment: "Neutral",
        confidence: 0.82,
        detectedCategory: "Library",
        summary: "Student requested additional engineering reference titles and quiet reading space in the campus library (submitted in Kannada).",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Add requested foundational engineering reference editions to the next library procurement cycle."
      }
    },
    {
      code: "SF-8412HI",
      owner: studentD,
      title: "\u091B\u093E\u0924\u094D\u0930\u0935\u0943\u0924\u094D\u0924\u093F \u0915\u093E\u0930\u094D\u092F\u093E\u0932\u092F \u092E\u0947\u0902 \u0926\u0938\u094D\u0924\u093E\u0935\u0947\u091C\u093C \u0938\u0924\u094D\u092F\u093E\u092A\u0928 \u092A\u094D\u0930\u0915\u094D\u0930\u093F\u092F\u093E \u0927\u0940\u092E\u0940 \u0939\u0948",
      description: "\u091B\u093E\u0924\u094D\u0930\u0935\u0943\u0924\u094D\u0924\u093F \u092B\u0949\u0930\u094D\u092E \u0915\u0947 \u0938\u0924\u094D\u092F\u093E\u092A\u0928 \u0915\u0947 \u0932\u093F\u090F \u091B\u093E\u0924\u094D\u0930\u094B\u0902 \u0915\u094B \u0924\u0940\u0928 \u0926\u093F\u0928 \u0924\u0915 \u0915\u0924\u093E\u0930 \u092E\u0947\u0902 \u0932\u0917\u0928\u093E \u092A\u0921\u093C\u0924\u093E \u0939\u0948\u0964 \u0911\u0928\u0932\u093E\u0907\u0928 \u091F\u094B\u0915\u0928 \u092A\u094D\u0930\u0923\u093E\u0932\u0940 \u0936\u0941\u0930\u0942 \u0915\u0940 \u091C\u093E\u0928\u0940 \u091A\u093E\u0939\u093F\u090F\u0964",
      category: "Administration",
      department: "Civil",
      assignedDepartment: "General Administration",
      academicYear: "Year 1 (Freshman)",
      priority: "Medium",
      isAnonymous: false,
      status: "Pending",
      language: "hi",
      createdAt: daysAgo(2),
      analysis: {
        sentiment: "Negative",
        confidence: 0.87,
        detectedCategory: "Administration",
        summary: "Manual scholarship document verification causes multi-day queues; student suggests an online appointment token system (submitted in Hindi).",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Introduce online slot booking and digital document pre-checks for the scholarship desk."
      }
    },
    {
      code: "SF-8413SS",
      owner: studentB,
      title: "Career counseling mock interviews boosted placement readiness",
      description: "The Student Support cell organized alumni mock interviews and resume reviews that directly helped final-year and pre-final students prepare.",
      category: "Student Support",
      department: "ECE",
      assignedDepartment: "ECE",
      academicYear: "Year 3 (Junior)",
      priority: "Low",
      isAnonymous: false,
      status: "Resolved",
      language: "en",
      createdAt: daysAgo(7),
      analysis: {
        sentiment: "Positive",
        confidence: 0.95,
        detectedCategory: "Student Support",
        summary: "Alumni-led mock interviews and resume reviews organized by Student Support were highly valued by students.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Expand alumni mock interview sessions to bi-monthly cohorts across all engineering branches."
      }
    },
    {
      code: "SF-8414EL",
      owner: studentC,
      title: "Request for standardized internal assessment rubric timeline",
      description: "Publishing internal test rubrics and assignment deadlines at least two weeks in advance would help students balance lab submissions across courses.",
      category: "Academics",
      department: "Electrical",
      assignedDepartment: "Electrical",
      academicYear: "Year 3 (Junior)",
      priority: "Medium",
      isAnonymous: false,
      status: "Under Review",
      language: "en",
      createdAt: daysAgo(6),
      analysis: {
        sentiment: "Neutral",
        confidence: 0.84,
        detectedCategory: "Academics",
        summary: "Students request two-week advance publication of internal assessment rubrics to better balance lab workloads.",
        urgencyLevel: "Normal",
        requiresHumanReview: false,
        recommendation: "Adopt a department-wide calendar policy requiring rubric publication 14 days prior to assessments."
      }
    }
  ];
  const insertedFeedback = [];
  for (const entry of seedEntries) {
    const [row] = await db.insert(feedback).values({
      feedbackCode: entry.code,
      userId: entry.isAnonymous ? null : entry.owner.id,
      title: entry.title,
      description: entry.description,
      category: entry.category,
      department: entry.department,
      assignedDepartment: entry.assignedDepartment,
      academicYear: entry.academicYear,
      priority: entry.priority,
      isAnonymous: entry.isAnonymous,
      status: entry.status,
      language: entry.language,
      createdAt: entry.createdAt,
      updatedAt: entry.createdAt
    }).returning();
    if (entry.isAnonymous) {
      await db.insert(anonymousOwnership).values({
        feedbackId: row.id,
        profileId: entry.owner.id
      });
    }
    await db.insert(aiAnalysis).values({
      feedbackId: row.id,
      sentiment: entry.analysis.sentiment,
      sentimentConfidence: entry.analysis.confidence,
      detectedCategory: entry.analysis.detectedCategory,
      summary: entry.analysis.summary,
      urgencyLevel: entry.analysis.urgencyLevel,
      requiresHumanReview: entry.analysis.requiresHumanReview,
      aiRecommendation: entry.analysis.recommendation,
      createdAt: entry.createdAt
    });
    insertedFeedback.push({ id: row.id, code: row.feedbackCode, status: row.status, ownerId: entry.owner.id });
  }
  const resolvedItem = insertedFeedback.find((f) => f.code === "SF-8407ME");
  const inProgressItem = insertedFeedback.find((f) => f.code === "SF-8402CS");
  const urgentItem = insertedFeedback.find((f) => f.code === "SF-8404HS");
  if (resolvedItem) {
    await db.insert(adminActions).values({
      feedbackId: resolvedItem.id,
      adminId: adminUser.id,
      action: "Status Updated to Resolved",
      remarks: "Replaced projector bulbs in Mechanical rooms 202 and 205; brightness verified.",
      previousStatus: "In Progress",
      newStatus: "Resolved",
      createdAt: daysAgo(2)
    });
  }
  if (inProgressItem) {
    await db.insert(adminActions).values({
      feedbackId: inProgressItem.id,
      adminId: adminUser.id,
      action: "Assigned to Network Engineering",
      remarks: "IT infrastructure team scheduled VLAN bandwidth expansion and access point upgrade.",
      previousStatus: "Pending",
      newStatus: "In Progress",
      createdAt: daysAgo(1)
    });
  }
  await db.insert(issueGroups).values([
    {
      issueTitle: "Classroom & Lab Wi-Fi Connectivity Instability",
      issueDescription: "Multiple CSE students report repeated Wi-Fi drops in Block C classrooms and throttled speeds in Lab 2, disrupting LMS access and online assessments.",
      category: "Internet / Wi-Fi",
      department: "CSE",
      reportCount: 3,
      priority: "High",
      status: "In Progress",
      aiRecommendation: "Conduct a Block C RF survey, deploy high-density Wi-Fi 6 access points, and provision dedicated lab bandwidth.",
      language: "en"
    },
    {
      issueTitle: "Evening Campus Walkway Lighting & Hostel Safety",
      issueDescription: "Broken pathway streetlights between the Central Library and Girls Hostel Block B create an urgent safety concern after 8 PM.",
      category: "Hostel",
      department: "General Administration",
      reportCount: 1,
      priority: "Urgent",
      status: "Open",
      aiRecommendation: "Dispatch same-day electrical repair for all dark lamps and assign evening campus patrol coverage.",
      language: "en"
    },
    {
      issueTitle: "Laboratory Instrumentation Maintenance",
      issueDescription: "Uncalibrated oscilloscopes and aging classroom projectors reduce instructional clarity in ECE and Mechanical departments.",
      category: "Infrastructure",
      department: "ECE",
      reportCount: 2,
      priority: "High",
      status: "In Progress",
      aiRecommendation: "Institute a pre-semester calibration audit for ECE lab benches and replace worn probe sets.",
      language: "en"
    }
  ]);
  await db.insert(aiReports).values({
    reportType: "executive",
    language: "en",
    departmentFilter: "All",
    executiveSummary: "Across 14 active campus submissions, student satisfaction is strong around extended exam-week library hours, practical faculty workshops, and placement mock interviews. However, three recurring operational bottlenecks require prompt intervention: unstable classroom and lab Wi-Fi in the CSE block, evening pathway lighting near Girls Hostel Block B (flagged Urgent for human review), and lab oscilloscope calibration in ECE.",
    departmentSummariesJson: JSON.stringify([
      {
        department: "CSE",
        summary: "High appreciation for hands-on cloud faculty workshops, offset by repeated Wi-Fi disconnections in Block C classrooms and throttled Lab 2 internet.",
        topIssues: ["Block C Wi-Fi disconnects", "Lab 2 bandwidth throttling", "LMS portal timeouts"],
        recommendedAction: "Upgrade Block C access points and provision local package mirroring in Lab 2.",
        feedbackCount: 4
      },
      {
        department: "ECE",
        summary: "Strong positive feedback for career mock interviews, alongside an operational request to calibrate digital oscilloscopes in the Signal Processing Lab.",
        topIssues: ["Oscilloscope calibration & probe replacement"],
        recommendedAction: "Complete technician calibration and stock spare BNC probe kits.",
        feedbackCount: 2
      },
      {
        department: "General Administration",
        summary: "Extended midnight library hours earned high praise, while hostel walkway lighting requires immediate safety remediation and Bus Route 4 / North Canteen need peak-hour scheduling improvements.",
        topIssues: ["Hostel Block B broken streetlights", "Bus Route 4 delays", "North Canteen lunch queues"],
        recommendedAction: "Prioritize same-day streetlight repairs and introduce express lunch counters.",
        feedbackCount: 4
      },
      {
        department: "Mechanical",
        summary: "Classroom projector brightness concerns in rooms 202 and 205 have already been resolved via bulb replacements.",
        topIssues: ["Projector lamp maintenance (Resolved)"],
        recommendedAction: "Maintain periodic classroom AV brightness checks.",
        feedbackCount: 1
      },
      {
        department: "Civil",
        summary: "Multilingual feedback in Kannada and Hindi highlights demand for additional library engineering references and faster digital scholarship document verification.",
        topIssues: ["Scholarship office queue delays", "Engineering reference books"],
        recommendedAction: "Launch online slot booking for scholarship verification.",
        feedbackCount: 2
      }
    ]),
    topIssuesJson: JSON.stringify([
      {
        title: "Classroom & Lab Wi-Fi Connectivity Instability",
        category: "Internet / Wi-Fi",
        department: "CSE",
        reportCount: 3,
        priority: "High",
        recommendation: "Audit Block C access points and upgrade to high-density Wi-Fi 6 routers."
      },
      {
        title: "Broken Streetlights Near Girls Hostel Block B",
        category: "Hostel",
        department: "General Administration",
        reportCount: 1,
        priority: "Urgent",
        recommendation: "Same-day electrical replacement and temporary evening security escort."
      },
      {
        title: "ECE Signal Lab Oscilloscope Calibration",
        category: "Infrastructure",
        department: "ECE",
        reportCount: 2,
        priority: "High",
        recommendation: "Calibrate all 10 benches and replace faulty probes."
      }
    ]),
    recommendationsJson: JSON.stringify([
      "Dispatch immediate electrical maintenance to restore streetlights on the Girls Hostel Block B walkway.",
      "Conduct a network load test in CSE Block C classrooms and install high-density Wi-Fi 6 access points.",
      "Calibrate ECE Signal Lab oscilloscopes and replace damaged probes ahead of practical exams.",
      "Introduce online appointment tokens at the Scholarship Office to eliminate multi-day queues.",
      "Institutionalize midnight library hours during exam periods and expand alumni mock interview cohorts."
    ]),
    improvementTrends: "Resolution rate currently stands at 29% (4 resolved, 5 under review/in progress). Academic workshops and library hours drive 100% of positive sentiment, while infrastructure & Wi-Fi account for 60% of negative sentiment.",
    unresolvedProblemsJson: JSON.stringify([
      "Broken streetlights near Girls Hostel Block B (Urgent \u2014 flagged for immediate review)",
      "Recurring CSE Block C Wi-Fi disconnections (3 related reports)",
      "Scholarship office multi-day document verification queues",
      "Bus Route 4 morning 20-minute arrival delays"
    ]),
    feedbackCount: 14
  });
  await db.insert(notifications).values([
    {
      recipientRole: "admin",
      feedbackId: urgentItem?.id ?? null,
      type: "urgent_alert",
      title: "Urgent Safety Report Flagged for Human Review",
      message: "Anonymous report SF-8404HS reports broken streetlights near Girls Hostel Block B. Immediate inspection recommended.",
      isRead: false
    },
    {
      recipientRole: "admin",
      feedbackId: inProgressItem?.id ?? null,
      type: "repeated_issue",
      title: "Recurring Issue Detected: CSE Wi-Fi Instability",
      message: "3 separate student reports cite Wi-Fi drops and slow LMS loading in CSE Block C and Lab 2.",
      isRead: false
    },
    {
      recipientRole: "admin",
      feedbackId: null,
      type: "pending_attention",
      title: "Pending Issues Requiring Review",
      message: "4 newly submitted reports across Transportation, Canteen, and Administration await triage.",
      isRead: false
    }
  ]);
}

// src/server/auth.ts
import crypto from "node:crypto";
import { eq } from "drizzle-orm";

// src/lib/firebase-admin.ts
import fs from "node:fs";
import path from "node:path";
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
function resolveFirebaseProjectId() {
  const fromEnv = process.env["FIREBASE_PROJECT_ID"]?.trim();
  if (fromEnv) return fromEnv;
  const candidates = [
    path.resolve(process.cwd(), "firebase-applet-config.json"),
    new URL("../../firebase-applet-config.json", import.meta.url)
  ];
  for (const candidate of candidates) {
    try {
      const raw = fs.readFileSync(candidate, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed.projectId) return parsed.projectId;
    } catch {
    }
  }
  return "optimistic-acolyte-r6gf7";
}
var adminApp = getApps().length ? getApp() : initializeApp({
  projectId: resolveFirebaseProjectId()
});
var adminAuth = getAuth(adminApp);

// src/server/auth.ts
var INITIAL_ADMIN_EMAIL = process.env["INITIAL_ADMIN_EMAIL"]?.trim().toLowerCase() || "abhilashsharma515@gmail.com";
function resolveSessionSigningKey() {
  const configured = process.env["SESSION_SECRET"]?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env["NODE_ENV"] !== "production") {
    console.warn(
      "[auth] SESSION_SECRET is not set (min 16 chars). Using a deterministic local development key; set SESSION_SECRET in .env before production deployment."
    );
    const seed = process.env["SQL_PASSWORD"] || process.env["ADMIN_PASSCODE"] || "scholarflow-local-dev-secret";
    return crypto.createHash("sha256").update(`scholarflow-session:${seed}`).digest("hex");
  }
  console.warn("[auth] SESSION_SECRET is missing in production; generating an ephemeral key.");
  return crypto.randomBytes(32).toString("hex");
}
var SESSION_SIGNING_KEY = resolveSessionSigningKey();
function timingSafeEqualStrings(a, b) {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}
function createAuthRateLimiter(options) {
  const hits = /* @__PURE__ */ new Map();
  const nowFn = options.now ?? (() => Date.now());
  return {
    consume(key) {
      const now = nowFn();
      const cutoff = now - options.windowMs;
      const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);
      if (recent.length >= options.maxAttempts) {
        hits.set(key, recent);
        const oldest = recent[0] ?? now;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1e3));
        return { allowed: false, retryAfterSeconds };
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > 1e3) {
        for (const [k, timestamps] of hits) {
          if (timestamps.every((ts) => ts <= cutoff)) {
            hits.delete(k);
          }
        }
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
    middleware(req, res, next) {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const result = this.consume(ip);
      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        res.status(429).json({
          error: `Too many authentication attempts. Please try again in ${result.retryAfterSeconds} seconds.`
        });
        return;
      }
      next();
    }
  };
}
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString("hex")}`;
}
async function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
function createSessionToken(profile) {
  const payload = {
    pid: profile.id,
    uid: profile.uid,
    role: profile.role === "admin" ? "admin" : "student",
    exp: Date.now() + 1e3 * 60 * 60 * 12
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SIGNING_KEY).update(encoded).digest("base64url");
  return `sf.${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token.startsWith("sf.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SIGNING_KEY).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.pid || !parsed.uid || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function serializeProfile(row) {
  return {
    id: row.id,
    uid: row.uid,
    fullName: row.fullName,
    email: row.email,
    role: row.role === "admin" ? "admin" : "student",
    department: row.department,
    academicYear: row.academicYear,
    preferredLanguage: row.preferredLanguage === "kn" || row.preferredLanguage === "hi" ? row.preferredLanguage : "en",
    emailNotifications: row.emailNotifications,
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt.toISOString()
  };
}
var AuthPolicyError = class extends Error {
  constructor(message, statusCode = 403) {
    super(message);
    this.name = "AuthPolicyError";
    this.statusCode = statusCode;
  }
};
function isAdminSetupClaimed(adminRows) {
  return adminRows.some((a) => Boolean(a.passwordHash) || !a.uid.startsWith("seed-"));
}
async function syncFirebaseUser(decoded) {
  const rawEmail = decoded.email?.trim().toLowerCase();
  if (!rawEmail) {
    throw new AuthPolicyError("A verified email address is required to sign in.", 403);
  }
  const email = rawEmail;
  const fullName = decoded.name?.trim() || email.split("@")[0];
  const isVerifiedEmail = decoded.email_verified === true;
  const isInitialAdmin = isVerifiedEmail && email === INITIAL_ADMIN_EMAIL.toLowerCase();
  try {
    const existingByUid = await db.select().from(profiles).where(eq(profiles.uid, decoded.uid)).limit(1);
    if (existingByUid[0]) {
      const current = existingByUid[0];
      if (isInitialAdmin && current.role !== "admin") {
        const updated = await db.update(profiles).set({ role: "admin", fullName }).where(eq(profiles.id, current.id)).returning();
        return toAuthenticatedProfile(updated[0]);
      }
      return toAuthenticatedProfile(current);
    }
    const existingByEmail = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    if (existingByEmail[0]) {
      if (!isVerifiedEmail) {
        throw new AuthPolicyError("Please verify your email address before linking your account.", 403);
      }
      const updated = await db.update(profiles).set({
        uid: decoded.uid,
        fullName: existingByEmail[0].fullName || fullName,
        role: isInitialAdmin ? "admin" : existingByEmail[0].role
      }).where(eq(profiles.id, existingByEmail[0].id)).returning();
      return toAuthenticatedProfile(updated[0]);
    }
    const inserted = await db.insert(profiles).values({
      uid: decoded.uid,
      fullName,
      email,
      role: isInitialAdmin ? "admin" : "student",
      department: isInitialAdmin ? "General Administration" : "CSE",
      academicYear: isInitialAdmin ? "Postgraduate / PhD" : "Year 3 (Junior)"
    }).onConflictDoUpdate({
      target: profiles.uid,
      set: { email, fullName }
    }).returning();
    return toAuthenticatedProfile(inserted[0]);
  } catch (error) {
    if (error instanceof AuthPolicyError) {
      throw error;
    }
    console.error("Database user sync failed:", error);
    throw new Error("Authentication profile sync failed.", { cause: error });
  }
}
function toAuthenticatedProfile(row) {
  return {
    id: row.id,
    uid: row.uid,
    fullName: row.fullName,
    email: row.email,
    role: row.role === "admin" ? "admin" : "student",
    department: row.department,
    academicYear: row.academicYear,
    preferredLanguage: row.preferredLanguage === "kn" || row.preferredLanguage === "hi" ? row.preferredLanguage : "en",
    emailNotifications: row.emailNotifications,
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt
  };
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Authentication token is empty." });
    return;
  }
  if (token.startsWith("sf.")) {
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
      return;
    }
    try {
      const rows = await db.select().from(profiles).where(eq(profiles.id, session.pid)).limit(1);
      if (!rows[0] || rows[0].uid !== session.uid) {
        res.status(401).json({ error: "Account not found. Please sign in again." });
        return;
      }
      req.profile = toAuthenticatedProfile(rows[0]);
      next();
      return;
    } catch (error) {
      console.error("Session lookup failed:", error);
      res.status(500).json({ error: "Could not verify account session." });
      return;
    }
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.profile = await syncFirebaseUser(decoded);
    next();
  } catch (error) {
    if (error instanceof AuthPolicyError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    console.error("Firebase token verification failed:", error);
    res.status(401).json({ error: "Invalid or expired authentication token." });
  }
};
var requireAdmin = (req, res, next) => {
  if (!req.profile) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  if (req.profile.role !== "admin") {
    res.status(403).json({ error: "Administrator privileges are required for this action." });
    return;
  }
  next();
};

// src/server/gemini.ts
import { GoogleGenAI, Type } from "@google/genai";

// src/shared/types.ts
var FEEDBACK_CATEGORIES = [
  "Academics",
  "Faculty",
  "Infrastructure",
  "Library",
  "Hostel",
  "Transportation",
  "Canteen",
  "Internet / Wi-Fi",
  "Administration",
  "Student Support",
  "Other"
];
var DEPARTMENTS = [
  "CSE",
  "ECE",
  "Mechanical",
  "Civil",
  "Electrical",
  "Chemical",
  "Biotech",
  "General Administration"
];
var ACADEMIC_YEARS = [
  "Year 1 (Freshman)",
  "Year 2 (Sophomore)",
  "Year 3 (Junior)",
  "Year 4 (Senior)",
  "Postgraduate / PhD"
];
var PRIORITIES = ["Low", "Medium", "High", "Urgent"];
var ADMIN_STATUS_OPTIONS = [
  "Pending",
  "Under Review",
  "In Progress",
  "Resolved",
  "Rejected"
];

// src/utils/analytics.ts
function validateFeedbackInput(input, isDraft = false) {
  const errors = {};
  const title = (input.title ?? "").trim();
  const description = (input.description ?? "").trim();
  if (!title) {
    errors.title = "Feedback title is required.";
  } else if (title.length < 4) {
    errors.title = "Title must be at least 4 characters.";
  } else if (title.length > 160) {
    errors.title = "Title must be under 160 characters.";
  }
  if (!isDraft) {
    if (!description) {
      errors.description = "Please describe the issue or feedback in detail.";
    } else if (description.length < 12) {
      errors.description = "Description must be at least 12 characters for accurate AI analysis.";
    } else if (description.length > 4e3) {
      errors.description = "Description must be under 4000 characters.";
    }
  } else if (description.length > 4e3) {
    errors.description = "Description must be under 4000 characters.";
  }
  if (!input.category || !FEEDBACK_CATEGORIES.includes(input.category)) {
    errors.category = "Please select a valid category.";
  }
  if (!input.department || !DEPARTMENTS.includes(input.department)) {
    errors.department = "Please select a valid department.";
  }
  if (!input.academicYear || input.academicYear.trim().length < 2) {
    errors.academicYear = "Please select an academic year.";
  }
  if (!input.priority || !PRIORITIES.includes(input.priority)) {
    errors.priority = "Please select a valid priority.";
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}
function canStudentModifyFeedback(status) {
  return status === "Draft";
}
function generateFeedbackCode(randomSource = Math.random) {
  const num = Math.floor(1e3 + randomSource() * 9e3);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const suffix = chars[Math.floor(randomSource() * chars.length)] + chars[Math.floor(randomSource() * chars.length)];
  return `SF-${num}${suffix}`;
}
function redactPiiForAi(text2) {
  return text2.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]").replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)?\d{3}[\s-]?\d{4}/g, "[REDACTED_PHONE]").replace(/\b(?:USN|Roll\s*No\.?|Student\s*ID)\s*[:#-]?\s*[A-Z0-9-]{4,16}\b/gi, "[REDACTED_ID]");
}
function computeAnalyticsSummary(items) {
  const submitted = items.filter((i) => i.status !== "Draft");
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  let pending = 0;
  let resolved = 0;
  let urgent = 0;
  const trendMap = /* @__PURE__ */ new Map();
  const deptMap = /* @__PURE__ */ new Map();
  const catMap = /* @__PURE__ */ new Map();
  const prioMap = /* @__PURE__ */ new Map([
    ["Low", 0],
    ["Medium", 0],
    ["High", 0],
    ["Urgent", 0]
  ]);
  const heatmapCells = {};
  let maxHeat = 0;
  for (const item of submitted) {
    const sentiment = item.analysis?.sentiment ?? "Neutral";
    if (sentiment === "Positive") positive++;
    else if (sentiment === "Negative") negative++;
    else neutral++;
    if (item.status === "Pending" || item.status === "Under Review" || item.status === "In Progress") {
      pending++;
    }
    if (item.status === "Resolved") {
      resolved++;
    }
    if (item.priority === "Urgent" || item.analysis?.urgencyLevel === "Critical") {
      urgent++;
    }
    const dayKey = new Date(item.createdAt).toISOString().slice(0, 10);
    const existingTrend = trendMap.get(dayKey) ?? {
      date: dayKey,
      total: 0,
      positive: 0,
      negative: 0,
      neutral: 0
    };
    existingTrend.total++;
    if (sentiment === "Positive") existingTrend.positive++;
    else if (sentiment === "Negative") existingTrend.negative++;
    else existingTrend.neutral++;
    trendMap.set(dayKey, existingTrend);
    const existingDept = deptMap.get(item.department) ?? {
      department: item.department,
      count: 0,
      negative: 0,
      resolved: 0
    };
    existingDept.count++;
    if (sentiment === "Negative") existingDept.negative++;
    if (item.status === "Resolved") existingDept.resolved++;
    deptMap.set(item.department, existingDept);
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
    prioMap.set(item.priority, (prioMap.get(item.priority) ?? 0) + 1);
    const heatKey = `${item.department}::${item.category}`;
    const nextHeat = (heatmapCells[heatKey] ?? 0) + 1;
    heatmapCells[heatKey] = nextHeat;
    if (nextHeat > maxHeat) maxHeat = nextHeat;
  }
  const total = submitted.length;
  const resolutionRate = total > 0 ? Math.round(resolved / total * 100) : 0;
  const feedbackTrends = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const departmentBreakdown = Array.from(deptMap.values()).sort((a, b) => b.count - a.count);
  const categoryBreakdown = Array.from(catMap.entries()).map(([category, count2]) => ({ category, count: count2 })).sort((a, b) => b.count - a.count);
  const usedDepartments = Array.from(new Set(submitted.map((i) => i.department))).sort();
  const usedCategories = Array.from(new Set(submitted.map((i) => i.category))).sort();
  return {
    kpis: {
      total,
      positive,
      negative,
      neutral,
      pending,
      resolved,
      urgent,
      resolutionRate
    },
    sentimentDistribution: [
      { name: "Positive", value: positive, color: "#16a34a" },
      { name: "Negative", value: negative, color: "#dc2626" },
      { name: "Neutral", value: neutral, color: "#6366f1" }
    ],
    feedbackTrends,
    departmentBreakdown,
    categoryBreakdown,
    priorityDistribution: [
      { name: "Low", value: prioMap.get("Low") ?? 0, color: "#64748b" },
      { name: "Medium", value: prioMap.get("Medium") ?? 0, color: "#4f46e5" },
      { name: "High", value: prioMap.get("High") ?? 0, color: "#d97706" },
      { name: "Urgent", value: prioMap.get("Urgent") ?? 0, color: "#dc2626" }
    ],
    heatmap: {
      departments: usedDepartments,
      categories: usedCategories,
      cells: heatmapCells,
      maxCount: maxHeat
    }
  };
}
function escapeCsvCell(value) {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
function serializeFeedbackToCsv(items) {
  const headers = [
    "Feedback ID",
    "Title",
    "Category",
    "Department",
    "Assigned Department",
    "Academic Year",
    "Priority",
    "Status",
    "Anonymous",
    "Sentiment",
    "Urgency",
    "AI Summary",
    "Submitted At"
  ];
  const rows = items.map((item) => [
    item.feedbackCode,
    item.title,
    item.category,
    item.department,
    item.assignedDepartment ?? item.department,
    item.academicYear,
    item.priority,
    item.status,
    item.isAnonymous ? "Yes" : "No",
    item.analysis?.sentiment ?? "Unanalyzed",
    item.analysis?.urgencyLevel ?? "Normal",
    item.analysis?.summary ?? "",
    new Date(item.createdAt).toISOString()
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

// src/server/gemini.ts
var GEMINI_MODEL = "gemini-4-hydrogen";
function getGeminiClient() {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new GeminiConfigError(
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI feedback analysis."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var GeminiConfigError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "GeminiConfigError";
  }
};
var GeminiApiError = class extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "GeminiApiError";
    this.statusCode = statusCode;
  }
};
function parseJsonResponse(rawText) {
  const trimmed = (rawText ?? "").trim();
  if (!trimmed) {
    throw new SyntaxError("Empty response from Gemini API.");
  }
  const withoutFences = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(withoutFences);
  } catch {
    const firstBrace = withoutFences.indexOf("{");
    const lastBrace = withoutFences.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1));
    }
    throw new SyntaxError("Gemini returned non-JSON structured output.");
  }
}
function classifyGeminiError(error) {
  if (error instanceof GeminiConfigError || error instanceof GeminiApiError) {
    return error;
  }
  const errObj = error;
  const status = Number(errObj?.status ?? errObj?.code ?? 0);
  const rawMessage = typeof errObj?.message === "string" ? errObj.message : "";
  if (status === 401 || status === 403 || /api key not valid|permission_denied|unauthenticated/i.test(rawMessage)) {
    return new GeminiApiError(
      "Gemini API authentication failed. Please check that GEMINI_API_KEY in Settings > Secrets is valid.",
      403
    );
  }
  if (status === 429 || /resource_exhausted|quota|rate limit/i.test(rawMessage)) {
    return new GeminiApiError(
      "Gemini API rate limit or quota reached. Please wait a moment and try again.",
      429
    );
  }
  if (status === 503 || status === 500 || /unavailable|overloaded|deadline|timeout/i.test(rawMessage)) {
    return new GeminiApiError(
      "Gemini AI service is temporarily busy. Please try again in a few seconds.",
      503
    );
  }
  return new GeminiApiError(
    "Gemini AI summarisation could not complete right now. Please try again shortly.",
    502
  );
}
async function withGeminiRetry(fn) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (error instanceof GeminiConfigError) throw error;
      const errObj = error;
      const status = Number(errObj?.status ?? errObj?.code ?? 0);
      const isRetryable = attempt === 0 && (status === 503 || status === 500 || status === 429 || errObj?.name === "SyntaxError" || /fetch failed|network|timeout|unavailable|overloaded/i.test(errObj?.message ?? ""));
      if (!isRetryable) {
        throw classifyGeminiError(error);
      }
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }
  throw classifyGeminiError(lastError);
}
function isGeminiConfigured() {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  return Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY");
}
var LANGUAGE_NAMES = {
  en: "English",
  kn: "Kannada (\u0C95\u0CA8\u0CCD\u0CA8\u0CA1)",
  hi: "Hindi (\u0939\u093F\u0928\u094D\u0926\u0940)"
};
async function analyzeSingleFeedbackWithGemini(input) {
  const ai = getGeminiClient();
  const sanitizedTitle = redactPiiForAi(input.title);
  const sanitizedDescription = redactPiiForAi(input.description);
  const targetLang = LANGUAGE_NAMES[input.language] ?? "English";
  const prompt = `Analyze the following college student feedback. Do NOT invent personally identifiable details.
Output the summary and recommendation in ${targetLang}.
Allowed categories: ${FEEDBACK_CATEGORIES.join(", ")}.

Feedback Title: ${sanitizedTitle}
Reported Category: ${input.category}
Department: ${input.department}
Student Priority: ${input.priority}
Description: ${sanitizedDescription}

Rules:
- sentiment must be one of: Positive, Negative, Neutral.
- sentimentConfidence must be a number between 0 and 1.
- detectedCategory must be one of the allowed categories.
- urgencyLevel must be Critical if the report mentions safety hazards, harassment, bullying, mental health crisis, fire/electrical danger, water contamination, or emergency support; Elevated for major academic/Wi-Fi/infrastructure disruption; Normal otherwise.
- requiresHumanReview must be true whenever urgencyLevel is Critical or the complaint involves sensitive safety/harassment concerns. Never suggest dismissing serious reports.
- summary must be 1-2 crisp sentences.
- aiRecommendation must be a concrete, practical action for college administrators.`;
  const parsed = await withGeminiRetry(async () => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: "You are an institutional student support analyst for a university. Return strictly valid JSON matching the schema.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentiment: { type: Type.STRING, description: "Positive, Negative, or Neutral" },
            sentimentConfidence: { type: Type.NUMBER, description: "Confidence score from 0 to 1" },
            detectedCategory: { type: Type.STRING, description: "Best matching category from the allowed list" },
            summary: { type: Type.STRING, description: "Concise 1-2 sentence summary in the requested language" },
            urgencyLevel: { type: Type.STRING, description: "Normal, Elevated, or Critical" },
            requiresHumanReview: { type: Type.BOOLEAN, description: "Whether immediate human review is required" },
            aiRecommendation: { type: Type.STRING, description: "Practical actionable recommendation for administrators" }
          },
          required: [
            "sentiment",
            "sentimentConfidence",
            "detectedCategory",
            "summary",
            "urgencyLevel",
            "requiresHumanReview",
            "aiRecommendation"
          ]
        }
      }
    });
    return parseJsonResponse(response.text);
  });
  const sentiment = parsed.sentiment === "Positive" || parsed.sentiment === "Negative" || parsed.sentiment === "Neutral" ? parsed.sentiment : "Neutral";
  const confidence = typeof parsed.sentimentConfidence === "number" && Number.isFinite(parsed.sentimentConfidence) ? Math.max(0, Math.min(1, parsed.sentimentConfidence)) : 0.85;
  const detectedCategory = FEEDBACK_CATEGORIES.includes(
    parsed.detectedCategory
  ) ? parsed.detectedCategory : input.category;
  const urgencyLevel = parsed.urgencyLevel === "Critical" || parsed.urgencyLevel === "Elevated" ? parsed.urgencyLevel : "Normal";
  const requiresHumanReview = Boolean(parsed.requiresHumanReview) || urgencyLevel === "Critical";
  return {
    sentiment,
    sentimentConfidence: Number(confidence.toFixed(2)),
    detectedCategory,
    summary: (parsed.summary ?? sanitizedTitle).trim().slice(0, 600),
    urgencyLevel,
    requiresHumanReview,
    aiRecommendation: (parsed.aiRecommendation ?? "Review this student report with the relevant department coordinator and schedule a follow-up.").trim().slice(0, 800)
  };
}
async function generateBatchSummaryWithGemini(input) {
  const ai = getGeminiClient();
  const targetLang = LANGUAGE_NAMES[input.language] ?? "English";
  const compactRecords = input.records.slice(0, 60).map((r) => ({
    code: r.feedbackCode,
    dept: r.department,
    cat: r.category,
    prio: r.priority,
    status: r.status,
    sentiment: r.sentiment ?? "Unknown",
    date: r.createdAt.slice(0, 10),
    title: redactPiiForAi(r.title),
    desc: redactPiiForAi(r.description).slice(0, 260)
  }));
  const prompt = `You are generating a ${input.reportType.toUpperCase()} campus feedback intelligence report for college administrators.
Department Scope: ${input.departmentFilter}
Output Language: ${targetLang} (write all narrative summaries, cluster titles/descriptions, recommendations, trends, and unresolved problems in ${targetLang}; keep department codes like CSE, ECE and priority tokens Low/Medium/High/Urgent in standard English).

Student Feedback Records (${compactRecords.length} items):
${JSON.stringify(compactRecords)}

Instructions:
1. Write a concise, executive-grade summary capturing overall student mood, key wins, and systemic bottlenecks.
2. Cluster repeated or semantically similar complaints into issueClusters with accurate integer reportCount based on the provided records.
3. Generate departmentSummaries for each department present in the records.
4. Provide 4-6 prioritized, practical recommendations for college leadership.
5. Summarize improvementTrends (comparing resolved vs open issues and positive vs negative signals) and list concrete unresolvedProblems.`;
  const parsed = await withGeminiRetry(async () => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: "You are a university student affairs analytics engine. Output strictly valid JSON matching the requested schema.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            improvementTrends: { type: Type.STRING },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            unresolvedProblems: { type: Type.ARRAY, items: { type: Type.STRING } },
            issueClusters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  issueTitle: { type: Type.STRING },
                  issueDescription: { type: Type.STRING },
                  category: { type: Type.STRING },
                  department: { type: Type.STRING },
                  reportCount: { type: Type.INTEGER },
                  priority: { type: Type.STRING },
                  aiRecommendation: { type: Type.STRING }
                },
                required: [
                  "issueTitle",
                  "issueDescription",
                  "category",
                  "department",
                  "reportCount",
                  "priority",
                  "aiRecommendation"
                ]
              }
            },
            departmentSummaries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  department: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  topIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendedAction: { type: Type.STRING },
                  feedbackCount: { type: Type.INTEGER }
                },
                required: ["department", "summary", "topIssues", "recommendedAction", "feedbackCount"]
              }
            }
          },
          required: [
            "executiveSummary",
            "improvementTrends",
            "recommendations",
            "unresolvedProblems",
            "issueClusters",
            "departmentSummaries"
          ]
        }
      }
    });
    return parseJsonResponse(response.text);
  });
  const validPriorities = /* @__PURE__ */ new Set(["Low", "Medium", "High", "Urgent"]);
  return {
    executiveSummary: (parsed.executiveSummary ?? "Feedback summary generated.").trim(),
    improvementTrends: (parsed.improvementTrends ?? "Trends calculated from active submissions.").trim(),
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.slice(0, 8) : [],
    unresolvedProblems: Array.isArray(parsed.unresolvedProblems) ? parsed.unresolvedProblems.slice(0, 8) : [],
    issueClusters: Array.isArray(parsed.issueClusters) ? parsed.issueClusters.map((c) => ({
      issueTitle: String(c.issueTitle ?? "Recurring Campus Issue").trim(),
      issueDescription: String(c.issueDescription ?? "").trim(),
      category: String(c.category ?? "Other").trim(),
      department: String(c.department ?? "General Administration").trim(),
      reportCount: Math.max(1, Math.round(Number(c.reportCount) || 1)),
      priority: validPriorities.has(c.priority) ? c.priority : "Medium",
      aiRecommendation: String(c.aiRecommendation ?? "").trim()
    })) : [],
    departmentSummaries: Array.isArray(parsed.departmentSummaries) ? parsed.departmentSummaries.map((d) => ({
      department: String(d.department ?? "General Administration").trim(),
      summary: String(d.summary ?? "").trim(),
      topIssues: Array.isArray(d.topIssues) ? d.topIssues.map(String) : [],
      recommendedAction: String(d.recommendedAction ?? "").trim(),
      feedbackCount: Math.max(1, Math.round(Number(d.feedbackCount) || 1))
    })) : []
  };
}

// server.ts
var PORT = 3e3;
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
async function hydrateFeedbackRows(rows, options) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [analyses, actions] = await Promise.all([
    db.select().from(aiAnalysis).where(inArray(aiAnalysis.feedbackId, ids)),
    db.select({
      id: adminActions.id,
      feedbackId: adminActions.feedbackId,
      adminId: adminActions.adminId,
      adminName: profiles.fullName,
      action: adminActions.action,
      remarks: adminActions.remarks,
      previousStatus: adminActions.previousStatus,
      newStatus: adminActions.newStatus,
      createdAt: adminActions.createdAt
    }).from(adminActions).leftJoin(profiles, eq2(adminActions.adminId, profiles.id)).where(inArray(adminActions.feedbackId, ids)).orderBy(desc(adminActions.createdAt))
  ]);
  const analysisByFeedback = new Map(analyses.map((a) => [a.feedbackId, a]));
  const actionsByFeedback = /* @__PURE__ */ new Map();
  for (const act of actions) {
    const list = actionsByFeedback.get(act.feedbackId) ?? [];
    list.push(act);
    actionsByFeedback.set(act.feedbackId, list);
  }
  let authorById = /* @__PURE__ */ new Map();
  if (options.includeAuthorForNonAnonymous) {
    const userIds = Array.from(
      new Set(rows.filter((r) => !r.isAnonymous && r.userId !== null).map((r) => r.userId))
    );
    if (userIds.length > 0) {
      const authorRows = await db.select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email }).from(profiles).where(inArray(profiles.id, userIds));
      authorById = new Map(authorRows.map((u) => [u.id, { fullName: u.fullName, email: u.email }]));
    }
  }
  return rows.map((row) => {
    const analysisRow = analysisByFeedback.get(row.id);
    const rowActions = actionsByFeedback.get(row.id) ?? [];
    const author = !row.isAnonymous && row.userId ? authorById.get(row.userId) : void 0;
    return {
      id: row.id,
      feedbackCode: row.feedbackCode,
      title: row.title,
      description: row.description,
      category: row.category,
      department: row.department,
      assignedDepartment: row.assignedDepartment,
      academicYear: row.academicYear,
      priority: row.priority,
      isAnonymous: row.isAnonymous,
      status: row.status,
      language: row.language === "kn" || row.language === "hi" ? row.language : "en",
      attachmentName: row.attachmentName,
      attachmentSize: row.attachmentSize,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      // Strictly mask student identity on anonymous feedback in ordinary admin views
      authorName: row.isAnonymous ? "Anonymous Student" : author?.fullName ?? null,
      authorEmail: row.isAnonymous ? null : author?.email ?? null,
      analysis: analysisRow ? {
        id: analysisRow.id,
        feedbackId: analysisRow.feedbackId,
        sentiment: analysisRow.sentiment,
        sentimentConfidence: analysisRow.sentimentConfidence,
        detectedCategory: analysisRow.detectedCategory,
        summary: analysisRow.summary,
        urgencyLevel: analysisRow.urgencyLevel,
        requiresHumanReview: analysisRow.requiresHumanReview,
        aiRecommendation: analysisRow.aiRecommendation,
        createdAt: analysisRow.createdAt.toISOString()
      } : null,
      actions: rowActions.map((a) => ({
        id: a.id,
        feedbackId: a.feedbackId,
        adminId: a.adminId,
        adminName: a.adminName ?? "Campus Administrator",
        action: a.action,
        remarks: a.remarks,
        previousStatus: a.previousStatus,
        newStatus: a.newStatus,
        createdAt: a.createdAt.toISOString()
      }))
    };
  });
}
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    vercel: Boolean(process.env["VERCEL"]),
    hasDatabaseUrl: Boolean(process.env["DATABASE_URL"] || process.env["POSTGRES_URL"] || process.env["SQL_HOST"]),
    hasSessionSecret: Boolean(process.env["SESSION_SECRET"] && process.env["SESSION_SECRET"].length >= 16),
    hasAdminPasscode: Boolean(process.env["ADMIN_PASSCODE"]?.trim()),
    geminiConfigured: isGeminiConfigured()
  });
});
app.get("/api/public/stats", async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(feedback).where(ne(feedback.status, "Draft"));
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    const summary = computeAnalyticsSummary(hydrated);
    const positiveRate = summary.kpis.total > 0 ? Math.round(summary.kpis.positive / summary.kpis.total * 100) : 0;
    res.json({
      totalFeedback: summary.kpis.total,
      resolvedCount: summary.kpis.resolved,
      resolutionRate: summary.kpis.resolutionRate,
      positiveRate,
      departmentCount: summary.departmentBreakdown.length,
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Failed to load public stats:", error);
    res.status(500).json({ error: "Unable to load platform statistics right now." });
  }
});
var loginRateLimiter = createAuthRateLimiter({ windowMs: 15 * 60 * 1e3, maxAttempts: 20 });
var registerRateLimiter = createAuthRateLimiter({ windowMs: 15 * 60 * 1e3, maxAttempts: 10 });
var applyLoginRateLimit = (req, res, next) => {
  loginRateLimiter.middleware(req, res, next);
};
var applyRegisterRateLimit = (req, res, next) => {
  registerRateLimiter.middleware(req, res, next);
};
app.get("/api/auth/admin-status", async (_req, res) => {
  try {
    await ensureSeedData();
    const hasEnvPasscode = Boolean(process.env["ADMIN_PASSCODE"]?.trim());
    const admins = await db.select().from(profiles).where(eq2(profiles.role, "admin"));
    const hasClaimedAdmin = isAdminSetupClaimed(admins);
    res.json({
      needsClaim: !hasEnvPasscode && !hasClaimedAdmin,
      hasEnvPasscode
    });
  } catch (error) {
    console.error("Failed to check admin status:", error);
    res.status(500).json({ error: "Unable to check administrator setup status." });
  }
});
app.post("/api/auth/register", applyRegisterRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const fullName = String(req.body?.fullName ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const department = String(req.body?.department ?? "CSE").trim();
    const academicYear = String(req.body?.academicYear ?? "Year 3 (Junior)").trim();
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: "Please enter your full name (2\u2013100 characters)." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please enter a valid university email address." });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "Password must be at least 8 characters long." });
      return;
    }
    if (!DEPARTMENTS.includes(department)) {
      res.status(400).json({ error: "Please select a valid academic department." });
      return;
    }
    if (!ACADEMIC_YEARS.includes(academicYear)) {
      res.status(400).json({ error: "Please select a valid academic year." });
      return;
    }
    const existing = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }
    const passwordHash = await hashPassword(password);
    const uid = `local-${crypto2.randomUUID()}`;
    const [created] = await db.insert(profiles).values({
      uid,
      fullName,
      email,
      passwordHash,
      // Never accept role from client registration payload
      role: "student",
      department,
      academicYear
    }).returning();
    const token = createSessionToken(created);
    res.status(201).json({
      token,
      profile: serializeProfile(created),
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Student registration error:", error);
    res.status(500).json({ error: "Could not complete registration. Please try again." });
  }
});
app.post("/api/auth/claim-admin", applyLoginRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const hasEnvPasscode = Boolean(process.env["ADMIN_PASSCODE"]?.trim());
    if (hasEnvPasscode) {
      res.status(403).json({ error: "Admin access is managed by server environment configuration." });
      return;
    }
    const existingAdmins = await db.select().from(profiles).where(eq2(profiles.role, "admin"));
    if (isAdminSetupClaimed(existingAdmins)) {
      res.status(403).json({ error: "Administrator credentials have already been claimed. Please sign in." });
      return;
    }
    const fullName = String(req.body?.fullName ?? "").trim() || "Campus Administrator";
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: "Administrator name must be between 2 and 100 characters." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please provide a valid administrator email address." });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "Admin password must be at least 8 characters long." });
      return;
    }
    const passwordHash = await hashPassword(password);
    const existingByEmail = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
    let adminProfile;
    if (existingByEmail[0]) {
      if (existingByEmail[0].role !== "admin") {
        res.status(409).json({
          error: "An account with this email already exists as a student. Use a different administrator email."
        });
        return;
      }
      const [updated] = await db.update(profiles).set({
        uid: existingByEmail[0].uid.startsWith("seed-") ? `admin-${crypto2.randomUUID()}` : existingByEmail[0].uid,
        fullName,
        passwordHash,
        role: "admin",
        department: "General Administration"
      }).where(eq2(profiles.id, existingByEmail[0].id)).returning();
      adminProfile = updated;
    } else {
      const [created] = await db.insert(profiles).values({
        uid: `admin-${crypto2.randomUUID()}`,
        fullName,
        email,
        passwordHash,
        role: "admin",
        department: "General Administration",
        academicYear: "Postgraduate / PhD"
      }).returning();
      adminProfile = created;
    }
    const token = createSessionToken(adminProfile);
    res.status(201).json({
      token,
      profile: serializeProfile(adminProfile),
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Admin claim failed:", error);
    res.status(500).json({ error: "Failed to set up administrator account." });
  }
});
app.post("/api/auth/login", applyLoginRateLimit, async (req, res) => {
  try {
    await ensureSeedData();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const portal = req.body?.portal === "admin" ? "admin" : "student";
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    const envAdminPasscode = process.env["ADMIN_PASSCODE"]?.trim();
    if (portal === "admin" && envAdminPasscode && timingSafeEqualStrings(password, envAdminPasscode)) {
      const existing = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
      let adminProfile = existing[0];
      if (!adminProfile) {
        if (email !== INITIAL_ADMIN_EMAIL.toLowerCase()) {
          res.status(403).json({
            error: "No administrator account exists for this email. Ask an existing administrator to add your email in Settings."
          });
          return;
        }
        const [created] = await db.insert(profiles).values({
          uid: `admin-${crypto2.randomUUID()}`,
          fullName: email.split("@")[0],
          email,
          role: "admin",
          department: "General Administration",
          academicYear: "Postgraduate / PhD"
        }).returning();
        adminProfile = created;
      } else if (adminProfile.role !== "admin") {
        res.status(403).json({ error: "This email does not hold administrator privileges." });
        return;
      }
      const token2 = createSessionToken(adminProfile);
      res.json({
        token: token2,
        profile: serializeProfile(adminProfile),
        geminiConfigured: isGeminiConfigured()
      });
      return;
    }
    const rows = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    if (portal === "admin" && user.role !== "admin") {
      res.status(403).json({ error: "This account does not have administrator access." });
      return;
    }
    const token = createSessionToken(user);
    res.json({
      token,
      profile: serializeProfile(user),
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Authentication failed. Please try again." });
  }
});
app.get("/api/auth/me", requireAuth, async (req, res) => {
  try {
    await ensureSeedData();
    res.json({
      profile: {
        ...req.profile,
        createdAt: req.profile.createdAt.toISOString()
      },
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Auth me error:", error);
    res.status(500).json({ error: "Failed to load profile." });
  }
});
app.patch("/api/auth/profile", requireAuth, async (req, res) => {
  try {
    const fullName = String(req.body?.fullName ?? req.profile.fullName).trim();
    const department = String(req.body?.department ?? req.profile.department).trim();
    const academicYear = String(req.body?.academicYear ?? req.profile.academicYear).trim();
    const preferredLanguage = req.body?.preferredLanguage === "kn" || req.body?.preferredLanguage === "hi" ? req.body.preferredLanguage : "en";
    const emailNotifications = typeof req.body?.emailNotifications === "boolean" ? req.body.emailNotifications : req.profile.emailNotifications;
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: "Full name must be between 2 and 100 characters." });
      return;
    }
    if (!DEPARTMENTS.includes(department)) {
      res.status(400).json({ error: "Please select a valid academic department." });
      return;
    }
    if (!ACADEMIC_YEARS.includes(academicYear)) {
      res.status(400).json({ error: "Please select a valid academic year." });
      return;
    }
    const [updated] = await db.update(profiles).set({
      fullName,
      department,
      academicYear,
      preferredLanguage,
      emailNotifications
    }).where(eq2(profiles.id, req.profile.id)).returning();
    res.json({ profile: serializeProfile(updated) });
  } catch (error) {
    console.error("Profile update failed:", error);
    res.status(500).json({ error: "Failed to update profile settings." });
  }
});
app.patch("/api/auth/password", requireAuth, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? "");
    const newPassword = String(req.body?.newPassword ?? "");
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: "New password must be between 8 and 128 characters." });
      return;
    }
    const rows = await db.select().from(profiles).where(eq2(profiles.id, req.profile.id)).limit(1);
    const user = rows[0];
    if (!user) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    if (user.passwordHash) {
      if (!currentPassword) {
        res.status(400).json({ error: "Please enter your current password to confirm this change." });
        return;
      }
      const matches = await verifyPassword(currentPassword, user.passwordHash);
      if (!matches) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
    }
    const nextHash = await hashPassword(newPassword);
    const [updated] = await db.update(profiles).set({ passwordHash: nextHash }).where(eq2(profiles.id, user.id)).returning();
    res.json({
      profile: serializeProfile(updated),
      message: user.passwordHash ? "Your password has been updated." : "Password login has been enabled for your account."
    });
  } catch (error) {
    console.error("Password update failed:", error);
    res.status(500).json({ error: "Unable to update password right now." });
  }
});
function serializeAdminSummary(row) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    department: row.department,
    hasPassword: Boolean(row.passwordHash),
    isPrimaryOwner: row.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase(),
    createdAt: row.createdAt.toISOString()
  };
}
app.get("/api/admin/admins", requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(profiles).where(eq2(profiles.role, "admin")).orderBy(profiles.createdAt);
    res.json({
      admins: rows.map(serializeAdminSummary),
      envPasscodeActive: Boolean(process.env["ADMIN_PASSCODE"]?.trim()),
      primaryOwnerEmail: INITIAL_ADMIN_EMAIL
    });
  } catch (error) {
    console.error("Failed to list admins:", error);
    res.status(500).json({ error: "Unable to load administrator accounts." });
  }
});
app.post("/api/admin/admins", requireAuth, requireAdmin, async (req, res) => {
  try {
    await ensureSeedData();
    const fullName = String(req.body?.fullName ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const department = String(req.body?.department ?? "General Administration").trim() || "General Administration";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Please provide a valid email address." });
      return;
    }
    if (password && (password.length < 8 || password.length > 128)) {
      res.status(400).json({ error: "Password must be between 8 and 128 characters." });
      return;
    }
    const existing = await db.select().from(profiles).where(eq2(profiles.email, email)).limit(1);
    const passwordHash = password ? await hashPassword(password) : void 0;
    if (existing[0]) {
      const target = existing[0];
      const [updated] = await db.update(profiles).set({
        fullName: fullName.length >= 2 ? fullName.slice(0, 100) : target.fullName,
        role: "admin",
        department,
        ...passwordHash ? { passwordHash } : {}
      }).where(eq2(profiles.id, target.id)).returning();
      res.status(200).json({
        admin: serializeAdminSummary(updated),
        message: target.role === "admin" ? "Administrator details updated." : "Existing account promoted to Administrator."
      });
      return;
    }
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: "Full name must be between 2 and 100 characters." });
      return;
    }
    if (!DEPARTMENTS.includes(department)) {
      res.status(400).json({ error: "Please select a valid academic department." });
      return;
    }
    if (!passwordHash) {
      res.status(400).json({ error: "Please set an initial password (at least 8 characters) for a new admin account." });
      return;
    }
    const [created] = await db.insert(profiles).values({
      uid: `admin-${crypto2.randomUUID()}`,
      fullName,
      email,
      passwordHash,
      role: "admin",
      department,
      academicYear: "Postgraduate / PhD"
    }).returning();
    res.status(201).json({
      admin: serializeAdminSummary(created),
      message: "New administrator account created."
    });
  } catch (error) {
    console.error("Failed to add admin:", error);
    res.status(500).json({ error: "Unable to add administrator account." });
  }
});
app.patch("/api/admin/admins/:id/credentials", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid administrator ID." });
      return;
    }
    const rows = await db.select().from(profiles).where(eq2(profiles.id, id)).limit(1);
    const target = rows[0];
    if (!target || target.role !== "admin") {
      res.status(404).json({ error: "Administrator account not found." });
      return;
    }
    const nextEmailRaw = req.body?.email !== void 0 ? String(req.body.email).trim().toLowerCase() : target.email;
    const nextPassword = String(req.body?.password ?? "");
    const nextNameRaw = req.body?.fullName !== void 0 ? String(req.body.fullName).trim() : target.fullName;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmailRaw)) {
      res.status(400).json({ error: "Please provide a valid email address." });
      return;
    }
    if (nextNameRaw.length < 2 || nextNameRaw.length > 100) {
      res.status(400).json({ error: "Full name must be between 2 and 100 characters." });
      return;
    }
    if (nextPassword && (nextPassword.length < 8 || nextPassword.length > 128)) {
      res.status(400).json({ error: "New password must be between 8 and 128 characters." });
      return;
    }
    if (nextEmailRaw !== target.email) {
      if (target.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
        res.status(400).json({
          error: "The primary Google owner email cannot be renamed here. You can still set or change its password, or add a new admin email."
        });
        return;
      }
      const conflict = await db.select().from(profiles).where(eq2(profiles.email, nextEmailRaw)).limit(1);
      if (conflict[0] && conflict[0].id !== target.id) {
        res.status(409).json({ error: "That email address is already used by another account." });
        return;
      }
    }
    const passwordHash = nextPassword ? await hashPassword(nextPassword) : void 0;
    const [updated] = await db.update(profiles).set({
      fullName: nextNameRaw,
      email: nextEmailRaw,
      ...passwordHash ? { passwordHash } : {}
    }).where(eq2(profiles.id, target.id)).returning();
    res.json({
      admin: serializeAdminSummary(updated),
      updatedSelf: updated.id === req.profile.id ? serializeProfile(updated) : void 0,
      message: "Administrator login credentials updated."
    });
  } catch (error) {
    console.error("Failed to update admin credentials:", error);
    res.status(500).json({ error: "Unable to update administrator credentials." });
  }
});
app.delete("/api/admin/admins/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid administrator ID." });
      return;
    }
    if (id === req.profile.id) {
      res.status(400).json({ error: "You cannot revoke your own administrator access while signed in." });
      return;
    }
    const allAdmins = await db.select().from(profiles).where(eq2(profiles.role, "admin"));
    const target = allAdmins.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: "Administrator account not found." });
      return;
    }
    if (target.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
      res.status(403).json({ error: "The primary owner account cannot have administrator access revoked." });
      return;
    }
    if (allAdmins.length <= 1) {
      res.status(400).json({ error: "At least one administrator account must remain active." });
      return;
    }
    await db.update(profiles).set({ role: "student" }).where(eq2(profiles.id, target.id));
    res.json({ ok: true, message: `Administrator access revoked for ${target.email}.` });
  } catch (error) {
    console.error("Failed to revoke admin:", error);
    res.status(500).json({ error: "Unable to revoke administrator access." });
  }
});
app.get("/api/student/campus-summary", requireAuth, async (_req, res) => {
  try {
    await ensureSeedData();
    const [latestReport] = await db.select().from(aiReports).orderBy(desc(aiReports.createdAt)).limit(1);
    const allSubmitted = await db.select().from(feedback).where(ne(feedback.status, "Draft"));
    const hydrated = await hydrateFeedbackRows(allSubmitted, { includeAuthorForNonAnonymous: false });
    const summary = computeAnalyticsSummary(hydrated);
    res.json({
      executiveSummary: latestReport?.executiveSummary ?? "No campus AI synthesis has been generated yet. Submit feedback to contribute to campus insights.",
      updatedAt: latestReport?.createdAt.toISOString() ?? null,
      totalCampusReports: summary.kpis.total,
      positivePercentage: summary.kpis.total > 0 ? Math.round(summary.kpis.positive / summary.kpis.total * 100) : 0,
      resolvedCount: summary.kpis.resolved,
      resolutionRate: summary.kpis.resolutionRate
    });
  } catch (error) {
    console.error("Failed to load campus summary:", error);
    res.status(500).json({ error: "Failed to load campus summary." });
  }
});
app.get("/api/student/feedback", requireAuth, async (req, res) => {
  try {
    await ensureSeedData();
    const profileId = req.profile.id;
    const anonLinks = await db.select({ feedbackId: anonymousOwnership.feedbackId }).from(anonymousOwnership).where(eq2(anonymousOwnership.profileId, profileId));
    const anonIds = anonLinks.map((a) => a.feedbackId);
    const rows = anonIds.length > 0 ? await db.select().from(feedback).where(or(eq2(feedback.userId, profileId), inArray(feedback.id, anonIds))).orderBy(desc(feedback.createdAt)) : await db.select().from(feedback).where(eq2(feedback.userId, profileId)).orderBy(desc(feedback.createdAt));
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error("Failed to fetch student feedback:", error);
    res.status(500).json({ error: "Unable to load your feedback history." });
  }
});
async function runSingleAiAnalysisAndNotify(row) {
  if (!isGeminiConfigured()) {
    return {
      aiStatus: "unconfigured",
      aiMessage: "Gemini API key is not configured on the server; feedback saved without AI analysis."
    };
  }
  try {
    const result = await analyzeSingleFeedbackWithGemini({
      title: row.title,
      description: row.description,
      category: row.category,
      department: row.department,
      priority: row.priority,
      language: row.language === "kn" || row.language === "hi" ? row.language : "en"
    });
    await db.insert(aiAnalysis).values({
      feedbackId: row.id,
      sentiment: result.sentiment,
      sentimentConfidence: result.sentimentConfidence,
      detectedCategory: result.detectedCategory,
      summary: result.summary,
      urgencyLevel: result.urgencyLevel,
      requiresHumanReview: result.requiresHumanReview,
      aiRecommendation: result.aiRecommendation
    }).onConflictDoUpdate({
      target: aiAnalysis.feedbackId,
      set: {
        sentiment: result.sentiment,
        sentimentConfidence: result.sentimentConfidence,
        detectedCategory: result.detectedCategory,
        summary: result.summary,
        urgencyLevel: result.urgencyLevel,
        requiresHumanReview: result.requiresHumanReview,
        aiRecommendation: result.aiRecommendation
      }
    });
    if (result.urgencyLevel === "Critical" || result.requiresHumanReview || row.priority === "Urgent") {
      await db.insert(notifications).values({
        recipientRole: "admin",
        feedbackId: row.id,
        type: "urgent_alert",
        title: `Urgent Feedback Flagged: ${row.feedbackCode}`,
        message: `${row.department} \xB7 ${result.detectedCategory} \u2014 flagged for immediate human review.`
      });
    }
    const similarRows = await db.select({ id: feedback.id }).from(feedback).where(
      and(
        eq2(feedback.department, row.department),
        eq2(feedback.category, row.category),
        ne(feedback.status, "Draft"),
        ne(feedback.status, "Resolved")
      )
    );
    if (similarRows.length >= 3) {
      await db.insert(notifications).values({
        recipientRole: "admin",
        feedbackId: row.id,
        type: "repeated_issue",
        title: `Repeated Issue Alert: ${row.category} (${row.department})`,
        message: `${similarRows.length} open reports now cite ${row.category} issues in ${row.department}.`
      });
    }
    return { aiStatus: "analyzed" };
  } catch (error) {
    console.error("Gemini single feedback analysis failed:", error);
    const msg = error instanceof GeminiConfigError ? error.message : "AI analysis temporarily failed; your feedback was safely saved and can be analyzed later.";
    return { aiStatus: error instanceof GeminiConfigError ? "unconfigured" : "failed", aiMessage: msg };
  }
}
app.post("/api/student/feedback", requireAuth, async (req, res) => {
  try {
    await ensureSeedData();
    const isDraft = Boolean(req.body?.isDraft);
    const validation = validateFeedbackInput(req.body, isDraft);
    if (!validation.valid) {
      res.status(400).json({ error: "Validation failed.", errors: validation.errors });
      return;
    }
    const isAnonymous = Boolean(req.body?.isAnonymous);
    const language = req.body?.language === "kn" || req.body?.language === "hi" ? req.body.language : "en";
    const attachmentName = req.body?.attachmentName ? String(req.body.attachmentName).slice(0, 160) : null;
    const attachmentSize = typeof req.body?.attachmentSize === "number" && Number.isFinite(req.body.attachmentSize) ? Math.max(0, Math.min(25e6, Math.round(req.body.attachmentSize))) : null;
    const feedbackCode = generateFeedbackCode();
    const status = isDraft ? "Draft" : "Pending";
    const [created] = await db.insert(feedback).values({
      feedbackCode,
      // Keep feedback.user_id strictly NULL for anonymous submissions
      userId: isAnonymous ? null : req.profile.id,
      title: String(req.body.title).trim(),
      description: String(req.body.description ?? "").trim(),
      category: String(req.body.category),
      department: String(req.body.department),
      assignedDepartment: String(req.body.department),
      academicYear: String(req.body.academicYear),
      priority: String(req.body.priority),
      isAnonymous,
      status,
      language,
      attachmentName,
      attachmentSize
    }).returning();
    if (isAnonymous) {
      await db.insert(anonymousOwnership).values({
        feedbackId: created.id,
        profileId: req.profile.id
      });
    }
    let aiResult = {
      aiStatus: "skipped"
    };
    if (!isDraft) {
      await db.insert(notifications).values([
        {
          recipientId: req.profile.id,
          recipientRole: "student",
          feedbackId: created.id,
          type: "submitted",
          title: `Feedback Submitted (${created.feedbackCode})`,
          message: `Your ${created.isAnonymous ? "anonymous " : ""}report "${created.title}" has been received.`
        },
        {
          recipientRole: "admin",
          feedbackId: created.id,
          type: created.priority === "Urgent" ? "urgent_alert" : "submitted",
          title: created.priority === "Urgent" ? `Urgent Report Received (${created.feedbackCode})` : `New Feedback Submitted (${created.feedbackCode})`,
          message: `${created.department} \xB7 ${created.category} \u2014 "${created.title}"`
        }
      ]);
      aiResult = await runSingleAiAnalysisAndNotify(created);
    }
    const [hydrated] = await hydrateFeedbackRows([created], { includeAuthorForNonAnonymous: false });
    res.status(201).json({
      feedback: hydrated,
      ...aiResult
    });
  } catch (error) {
    console.error("Failed to create feedback:", error);
    res.status(500).json({ error: "Unable to save feedback right now." });
  }
});
async function verifyStudentOwnership(feedbackId, profileId) {
  const rows = await db.select().from(feedback).where(eq2(feedback.id, feedbackId)).limit(1);
  const item = rows[0];
  if (!item) return { item: null, owned: false };
  if (item.userId === profileId) {
    return { item, owned: true };
  }
  if (item.isAnonymous) {
    const anon = await db.select().from(anonymousOwnership).where(and(eq2(anonymousOwnership.feedbackId, feedbackId), eq2(anonymousOwnership.profileId, profileId))).limit(1);
    return { item, owned: Boolean(anon[0]) };
  }
  return { item, owned: false };
}
app.patch("/api/student/feedback/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid feedback ID." });
      return;
    }
    const { item, owned } = await verifyStudentOwnership(id, req.profile.id);
    if (!item || !owned) {
      res.status(404).json({ error: "Feedback not found." });
      return;
    }
    if (!canStudentModifyFeedback(item.status)) {
      res.status(403).json({ error: "Submitted feedback can no longer be edited. Only drafts may be modified." });
      return;
    }
    const publish = Boolean(req.body?.publish);
    const validation = validateFeedbackInput(req.body, !publish);
    if (!validation.valid) {
      res.status(400).json({ error: "Validation failed.", errors: validation.errors });
      return;
    }
    const isAnonymous = Boolean(req.body?.isAnonymous);
    const language = req.body?.language === "kn" || req.body?.language === "hi" ? req.body.language : "en";
    const [updated] = await db.update(feedback).set({
      userId: isAnonymous ? null : req.profile.id,
      title: String(req.body.title).trim(),
      description: String(req.body.description ?? "").trim(),
      category: String(req.body.category),
      department: String(req.body.department),
      assignedDepartment: String(req.body.department),
      academicYear: String(req.body.academicYear),
      priority: String(req.body.priority),
      isAnonymous,
      language,
      status: publish ? "Pending" : "Draft",
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq2(feedback.id, id)).returning();
    if (isAnonymous) {
      await db.insert(anonymousOwnership).values({ feedbackId: id, profileId: req.profile.id }).onConflictDoNothing();
    } else {
      await db.delete(anonymousOwnership).where(eq2(anonymousOwnership.feedbackId, id));
    }
    let aiResult = {
      aiStatus: "skipped"
    };
    if (publish) {
      await db.insert(notifications).values([
        {
          recipientId: req.profile.id,
          recipientRole: "student",
          feedbackId: updated.id,
          type: "submitted",
          title: `Draft Submitted (${updated.feedbackCode})`,
          message: `Your report "${updated.title}" has been submitted for review.`
        },
        {
          recipientRole: "admin",
          feedbackId: updated.id,
          type: updated.priority === "Urgent" ? "urgent_alert" : "submitted",
          title: `New Feedback Submitted (${updated.feedbackCode})`,
          message: `${updated.department} \xB7 ${updated.category} \u2014 "${updated.title}"`
        }
      ]);
      aiResult = await runSingleAiAnalysisAndNotify(updated);
    }
    const [hydrated] = await hydrateFeedbackRows([updated], { includeAuthorForNonAnonymous: false });
    res.json({ feedback: hydrated, ...aiResult });
  } catch (error) {
    console.error("Failed to update student draft:", error);
    res.status(500).json({ error: "Unable to update draft." });
  }
});
app.delete("/api/student/feedback/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid feedback ID." });
      return;
    }
    const { item, owned } = await verifyStudentOwnership(id, req.profile.id);
    if (!item || !owned) {
      res.status(404).json({ error: "Feedback not found." });
      return;
    }
    if (!canStudentModifyFeedback(item.status)) {
      res.status(403).json({ error: "Only draft feedback can be deleted." });
      return;
    }
    await db.delete(feedback).where(eq2(feedback.id, id));
    res.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete student draft:", error);
    res.status(500).json({ error: "Unable to delete draft." });
  }
});
app.get("/api/admin/feedback", requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(feedback).where(ne(feedback.status, "Draft")).orderBy(desc(feedback.createdAt));
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: true });
    const analytics = computeAnalyticsSummary(hydrated);
    res.json({
      feedback: hydrated,
      analytics,
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Failed to load admin feedback:", error);
    res.status(500).json({ error: "Unable to load feedback records." });
  }
});
app.patch("/api/admin/feedback/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid feedback ID." });
      return;
    }
    const existingRows = await db.select().from(feedback).where(eq2(feedback.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing || existing.status === "Draft") {
      res.status(404).json({ error: "Feedback record not found." });
      return;
    }
    const newStatus = String(req.body?.status ?? existing.status);
    if (!ADMIN_STATUS_OPTIONS.includes(newStatus)) {
      res.status(400).json({ error: "Invalid resolution status." });
      return;
    }
    const assignedDepartment = String(req.body?.assignedDepartment ?? existing.assignedDepartment ?? existing.department);
    const remarks = String(req.body?.remarks ?? "").trim().slice(0, 1e3);
    const actionLabel = newStatus !== existing.status ? `Status changed from ${existing.status} to ${newStatus}` : assignedDepartment !== existing.assignedDepartment ? `Assigned to ${assignedDepartment}` : "Administrative remark added";
    const [updated] = await db.update(feedback).set({
      status: newStatus,
      assignedDepartment,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq2(feedback.id, id)).returning();
    await db.insert(adminActions).values({
      feedbackId: id,
      adminId: req.profile.id,
      action: actionLabel,
      remarks,
      previousStatus: existing.status,
      newStatus
    });
    let studentRecipientId = existing.userId;
    if (!studentRecipientId && existing.isAnonymous) {
      const anonRow = await db.select({ profileId: anonymousOwnership.profileId }).from(anonymousOwnership).where(eq2(anonymousOwnership.feedbackId, id)).limit(1);
      studentRecipientId = anonRow[0]?.profileId ?? null;
    }
    if (studentRecipientId) {
      const notifType = newStatus === "Resolved" ? "resolved" : remarks ? "admin_response" : "status_updated";
      await db.insert(notifications).values({
        recipientId: studentRecipientId,
        recipientRole: "student",
        feedbackId: id,
        type: notifType,
        title: newStatus === "Resolved" ? `Feedback Resolved (${existing.feedbackCode})` : `Status Updated: ${newStatus} (${existing.feedbackCode})`,
        message: remarks ? `Admin response on "${existing.title}": ${remarks}` : `Your report "${existing.title}" is now marked ${newStatus} (${assignedDepartment}).`
      });
    }
    const [hydrated] = await hydrateFeedbackRows([updated], { includeAuthorForNonAnonymous: true });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error("Admin feedback update failed:", error);
    res.status(500).json({ error: "Unable to update feedback status." });
  }
});
app.get("/api/admin/feedback/export.csv", requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(feedback).where(ne(feedback.status, "Draft")).orderBy(desc(feedback.createdAt));
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    const csv = serializeFeedbackToCsv(hydrated);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="scholarflow-feedback-export.csv"');
    res.send(csv);
  } catch (error) {
    console.error("CSV export failed:", error);
    res.status(500).json({ error: "Unable to export feedback CSV." });
  }
});
app.post("/api/admin/ai/analyze/:id", requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid feedback ID." });
      return;
    }
    const rows = await db.select().from(feedback).where(eq2(feedback.id, id)).limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "Feedback not found." });
      return;
    }
    const result = await runSingleAiAnalysisAndNotify(row);
    if (result.aiStatus !== "analyzed") {
      res.status(result.aiStatus === "unconfigured" ? 503 : 502).json({
        error: result.aiMessage ?? "AI analysis failed.",
        code: result.aiStatus
      });
      return;
    }
    const [hydrated] = await hydrateFeedbackRows([row], { includeAuthorForNonAnonymous: true });
    res.json({ feedback: hydrated });
  } catch (error) {
    console.error("Single AI analysis route failed:", error);
    res.status(500).json({ error: "Failed to analyze feedback with Gemini AI." });
  }
});
app.get("/api/admin/ai/reports", requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeedData();
    const [reportRows, clusterRows] = await Promise.all([
      db.select().from(aiReports).orderBy(desc(aiReports.createdAt)).limit(12),
      db.select().from(issueGroups).orderBy(desc(issueGroups.reportCount), desc(issueGroups.updatedAt))
    ]);
    const reports = reportRows.map((r) => ({
      id: r.id,
      reportType: r.reportType,
      language: r.language,
      departmentFilter: r.departmentFilter,
      executiveSummary: r.executiveSummary,
      departmentSummaries: JSON.parse(r.departmentSummariesJson),
      topIssues: JSON.parse(r.topIssuesJson),
      recommendations: JSON.parse(r.recommendationsJson),
      improvementTrends: r.improvementTrends,
      unresolvedProblems: JSON.parse(r.unresolvedProblemsJson),
      feedbackCount: r.feedbackCount,
      createdAt: r.createdAt.toISOString()
    }));
    const clusters = clusterRows.map((c) => ({
      id: c.id,
      issueTitle: c.issueTitle,
      issueDescription: c.issueDescription,
      category: c.category,
      department: c.department,
      reportCount: c.reportCount,
      priority: c.priority,
      status: c.status,
      aiRecommendation: c.aiRecommendation,
      language: c.language,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString()
    }));
    res.json({
      reports,
      clusters,
      geminiConfigured: isGeminiConfigured()
    });
  } catch (error) {
    console.error("Failed to load AI reports:", error);
    res.status(500).json({ error: "Unable to load saved AI reports." });
  }
});
app.post("/api/admin/ai/summarize", requireAuth, requireAdmin, async (req, res) => {
  try {
    await ensureSeedData();
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live Gemini AI summarisation.",
        code: "unconfigured"
      });
      return;
    }
    const reportType = req.body?.reportType === "weekly" || req.body?.reportType === "monthly" ? req.body.reportType : "executive";
    const language = req.body?.language === "kn" || req.body?.language === "hi" ? req.body.language : "en";
    const departmentFilter = String(req.body?.department ?? "All");
    let rows = await db.select().from(feedback).where(ne(feedback.status, "Draft")).orderBy(desc(feedback.createdAt));
    if (departmentFilter !== "All") {
      rows = rows.filter((r) => r.department === departmentFilter);
    }
    if (reportType === "weekly") {
      const cutoff = Date.now() - 7 * 864e5;
      const recent = rows.filter((r) => r.createdAt.getTime() >= cutoff);
      if (recent.length > 0) rows = recent;
    } else if (reportType === "monthly") {
      const cutoff = Date.now() - 30 * 864e5;
      const recent = rows.filter((r) => r.createdAt.getTime() >= cutoff);
      if (recent.length > 0) rows = recent;
    }
    if (rows.length === 0) {
      res.status(400).json({ error: "No submitted feedback matches the selected filters to summarize." });
      return;
    }
    const hydrated = await hydrateFeedbackRows(rows, { includeAuthorForNonAnonymous: false });
    const synthesis = await generateBatchSummaryWithGemini({
      reportType,
      language,
      departmentFilter,
      records: hydrated.map((item) => ({
        feedbackCode: item.feedbackCode,
        title: item.title,
        description: item.description,
        category: item.category,
        department: item.department,
        priority: item.priority,
        status: item.status,
        sentiment: item.analysis?.sentiment,
        createdAt: item.createdAt
      }))
    });
    const [savedReport] = await db.insert(aiReports).values({
      reportType,
      language,
      departmentFilter,
      executiveSummary: synthesis.executiveSummary,
      departmentSummariesJson: JSON.stringify(synthesis.departmentSummaries),
      topIssuesJson: JSON.stringify(
        synthesis.issueClusters.map((c) => ({
          title: c.issueTitle,
          category: c.category,
          department: c.department,
          reportCount: c.reportCount,
          priority: c.priority,
          recommendation: c.aiRecommendation
        }))
      ),
      recommendationsJson: JSON.stringify(synthesis.recommendations),
      improvementTrends: synthesis.improvementTrends,
      unresolvedProblemsJson: JSON.stringify(synthesis.unresolvedProblems),
      feedbackCount: hydrated.length
    }).returning();
    if (synthesis.issueClusters.length > 0) {
      await db.delete(issueGroups).where(eq2(issueGroups.language, language));
      await db.insert(issueGroups).values(
        synthesis.issueClusters.map((c) => ({
          issueTitle: c.issueTitle,
          issueDescription: c.issueDescription,
          category: c.category,
          department: c.department,
          reportCount: c.reportCount,
          priority: c.priority,
          status: "Open",
          aiRecommendation: c.aiRecommendation,
          language
        }))
      );
    }
    const clusters = await db.select().from(issueGroups).orderBy(desc(issueGroups.reportCount), desc(issueGroups.updatedAt));
    res.status(201).json({
      report: {
        id: savedReport.id,
        reportType: savedReport.reportType,
        language: savedReport.language,
        departmentFilter: savedReport.departmentFilter,
        executiveSummary: savedReport.executiveSummary,
        departmentSummaries: synthesis.departmentSummaries,
        topIssues: synthesis.issueClusters.map((c) => ({
          title: c.issueTitle,
          category: c.category,
          department: c.department,
          reportCount: c.reportCount,
          priority: c.priority,
          recommendation: c.aiRecommendation
        })),
        recommendations: synthesis.recommendations,
        improvementTrends: synthesis.improvementTrends,
        unresolvedProblems: synthesis.unresolvedProblems,
        feedbackCount: savedReport.feedbackCount,
        createdAt: savedReport.createdAt.toISOString()
      },
      clusters: clusters.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString()
      }))
    });
  } catch (error) {
    console.error("Batch AI summarisation failed:", error);
    if (error instanceof GeminiConfigError) {
      res.status(503).json({ error: error.message, code: "unconfigured" });
      return;
    }
    if (error instanceof GeminiApiError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: "Unable to save the generated AI summary. Please try again." });
  }
});
app.get("/api/notifications", requireAuth, async (req, res) => {
  try {
    await ensureSeedData();
    const profile = req.profile;
    const rows = profile.role === "admin" ? await db.select().from(notifications).where(or(eq2(notifications.recipientRole, "admin"), eq2(notifications.recipientId, profile.id))).orderBy(desc(notifications.createdAt)).limit(30) : await db.select().from(notifications).where(eq2(notifications.recipientId, profile.id)).orderBy(desc(notifications.createdAt)).limit(30);
    res.json({
      notifications: rows.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error("Failed to load notifications:", error);
    res.status(500).json({ error: "Unable to load notifications." });
  }
});
app.patch("/api/notifications/:id/read", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid notification ID." });
      return;
    }
    const profile = req.profile;
    const condition = profile.role === "admin" ? and(
      eq2(notifications.id, id),
      or(eq2(notifications.recipientRole, "admin"), eq2(notifications.recipientId, profile.id))
    ) : and(eq2(notifications.id, id), eq2(notifications.recipientId, profile.id));
    await db.update(notifications).set({ isRead: true }).where(condition);
    res.json({ ok: true });
  } catch (error) {
    console.error("Mark notification read failed:", error);
    res.status(500).json({ error: "Unable to update notification." });
  }
});
app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  try {
    const profile = req.profile;
    const condition = profile.role === "admin" ? or(eq2(notifications.recipientRole, "admin"), eq2(notifications.recipientId, profile.id)) : eq2(notifications.recipientId, profile.id);
    await db.update(notifications).set({ isRead: true }).where(condition);
    res.json({ ok: true });
  } catch (error) {
    console.error("Mark all notifications read failed:", error);
    res.status(500).json({ error: "Unable to mark notifications read." });
  }
});
app.use((err, _req, res, _next) => {
  console.error("Unhandled Express error:", err);
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal server error." });
  }
});
async function startServer() {
  if (process.env["NODE_ENV"] !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ScholarFlow AI server listening on http://0.0.0.0:${PORT}`);
  });
}
if (!process.env["VERCEL"]) {
  startServer();
}
var server_default = app;
export {
  app,
  server_default as default
};
