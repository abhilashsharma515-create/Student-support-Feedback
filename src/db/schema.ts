import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    role: text('role').notNull().default('student'),
    department: text('department').notNull().default('CSE'),
    academicYear: text('academic_year').notNull().default('Year 3 (Junior)'),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    emailNotifications: boolean('email_notifications').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_profiles_role').on(table.role),
    index('idx_profiles_department').on(table.department),
  ],
);

export const feedback = pgTable(
  'feedback',
  {
    id: serial('id').primaryKey(),
    feedbackCode: text('feedback_code').notNull().unique(),
    userId: integer('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    department: text('department').notNull(),
    assignedDepartment: text('assigned_department'),
    academicYear: text('academic_year').notNull(),
    priority: text('priority').notNull().default('Medium'),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    status: text('status').notNull().default('Pending'),
    language: text('language').notNull().default('en'),
    attachmentName: text('attachment_name'),
    attachmentSize: integer('attachment_size'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_feedback_department').on(table.department),
    index('idx_feedback_category').on(table.category),
    index('idx_feedback_status').on(table.status),
    index('idx_feedback_priority').on(table.priority),
    index('idx_feedback_created_at').on(table.createdAt),
    index('idx_feedback_user_id').on(table.userId),
  ],
);

export const anonymousOwnership = pgTable(
  'anonymous_ownership',
  {
    id: serial('id').primaryKey(),
    feedbackId: integer('feedback_id')
      .notNull()
      .unique()
      .references(() => feedback.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_anon_ownership_profile').on(table.profileId)],
);

export const aiAnalysis = pgTable(
  'ai_analysis',
  {
    id: serial('id').primaryKey(),
    feedbackId: integer('feedback_id')
      .notNull()
      .unique()
      .references(() => feedback.id, { onDelete: 'cascade' }),
    sentiment: text('sentiment').notNull(),
    sentimentConfidence: real('sentiment_confidence').notNull().default(0.85),
    detectedCategory: text('detected_category').notNull(),
    summary: text('summary').notNull(),
    urgencyLevel: text('urgency_level').notNull().default('Normal'),
    requiresHumanReview: boolean('requires_human_review').notNull().default(false),
    aiRecommendation: text('ai_recommendation').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_ai_analysis_sentiment').on(table.sentiment),
    index('idx_ai_analysis_urgency').on(table.urgencyLevel),
  ],
);

export const issueGroups = pgTable(
  'issue_groups',
  {
    id: serial('id').primaryKey(),
    issueTitle: text('issue_title').notNull(),
    issueDescription: text('issue_description').notNull(),
    category: text('category').notNull(),
    department: text('department').notNull(),
    reportCount: integer('report_count').notNull().default(1),
    priority: text('priority').notNull().default('Medium'),
    status: text('status').notNull().default('Open'),
    aiRecommendation: text('ai_recommendation').notNull().default(''),
    language: text('language').notNull().default('en'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_issue_groups_department').on(table.department),
    index('idx_issue_groups_priority').on(table.priority),
  ],
);

export const aiReports = pgTable(
  'ai_reports',
  {
    id: serial('id').primaryKey(),
    reportType: text('report_type').notNull(),
    language: text('language').notNull().default('en'),
    departmentFilter: text('department_filter').notNull().default('All'),
    executiveSummary: text('executive_summary').notNull(),
    departmentSummariesJson: text('department_summaries_json').notNull(),
    topIssuesJson: text('top_issues_json').notNull(),
    recommendationsJson: text('recommendations_json').notNull(),
    improvementTrends: text('improvement_trends').notNull(),
    unresolvedProblemsJson: text('unresolved_problems_json').notNull(),
    feedbackCount: integer('feedback_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ai_reports_type_lang').on(table.reportType, table.language)],
);

export const adminActions = pgTable(
  'admin_actions',
  {
    id: serial('id').primaryKey(),
    feedbackId: integer('feedback_id')
      .notNull()
      .references(() => feedback.id, { onDelete: 'cascade' }),
    adminId: integer('admin_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    remarks: text('remarks').notNull().default(''),
    previousStatus: text('previous_status').notNull(),
    newStatus: text('new_status').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_admin_actions_feedback').on(table.feedbackId),
    index('idx_admin_actions_admin').on(table.adminId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientId: integer('recipient_id').references(() => profiles.id, { onDelete: 'cascade' }),
    recipientRole: text('recipient_role').notNull().default('student'),
    feedbackId: integer('feedback_id').references(() => feedback.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_recipient').on(table.recipientId),
    index('idx_notifications_role').on(table.recipientRole),
  ],
);

export const profilesRelations = relations(profiles, ({ many }) => ({
  feedback: many(feedback),
  adminActions: many(adminActions),
  notifications: many(notifications),
}));

export const feedbackRelations = relations(feedback, ({ one, many }) => ({
  author: one(profiles, {
    fields: [feedback.userId],
    references: [profiles.id],
  }),
  analysis: one(aiAnalysis, {
    fields: [feedback.id],
    references: [aiAnalysis.feedbackId],
  }),
  actions: many(adminActions),
}));

export const aiAnalysisRelations = relations(aiAnalysis, ({ one }) => ({
  feedbackItem: one(feedback, {
    fields: [aiAnalysis.feedbackId],
    references: [feedback.id],
  }),
}));

export const adminActionsRelations = relations(adminActions, ({ one }) => ({
  feedbackItem: one(feedback, {
    fields: [adminActions.feedbackId],
    references: [feedback.id],
  }),
  admin: one(profiles, {
    fields: [adminActions.adminId],
    references: [profiles.id],
  }),
}));
