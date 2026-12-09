export const FEEDBACK_CATEGORIES = [
  'Academics',
  'Faculty',
  'Infrastructure',
  'Library',
  'Hostel',
  'Transportation',
  'Canteen',
  'Internet / Wi-Fi',
  'Administration',
  'Student Support',
  'Other',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const DEPARTMENTS = [
  'CSE',
  'ECE',
  'Mechanical',
  'Civil',
  'Electrical',
  'Chemical',
  'Biotech',
  'General Administration',
] as const;

export type Department = (typeof DEPARTMENTS)[number];

export const ACADEMIC_YEARS = [
  'Year 1 (Freshman)',
  'Year 2 (Sophomore)',
  'Year 3 (Junior)',
  'Year 4 (Senior)',
  'Postgraduate / PhD',
] as const;

export type AcademicYear = (typeof ACADEMIC_YEARS)[number];

export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const FEEDBACK_STATUSES = [
  'Draft',
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
] as const;

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const ADMIN_STATUS_OPTIONS = [
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
  'Rejected',
] as const;

export const SENTIMENTS = ['Positive', 'Negative', 'Neutral'] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export const LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
] as const;

export type LanguageCode = 'en' | 'kn' | 'hi';

export interface UserProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  role: 'student' | 'admin';
  department: string;
  academicYear: string;
  preferredLanguage: LanguageCode;
  emailNotifications: boolean;
  hasPassword?: boolean;
  createdAt: string;
}

export interface AdminAccountSummary {
  id: number;
  fullName: string;
  email: string;
  department: string;
  hasPassword: boolean;
  isPrimaryOwner: boolean;
  createdAt: string;
}

export interface AiAnalysisRecord {
  id: number;
  feedbackId: number;
  sentiment: Sentiment;
  sentimentConfidence: number;
  detectedCategory: string;
  summary: string;
  urgencyLevel: 'Normal' | 'Elevated' | 'Critical';
  requiresHumanReview: boolean;
  aiRecommendation: string;
  createdAt: string;
}

export interface AdminActionRecord {
  id: number;
  feedbackId: number;
  adminId: number;
  adminName?: string;
  action: string;
  remarks: string;
  previousStatus: string;
  newStatus: string;
  createdAt: string;
}

export interface FeedbackItem {
  id: number;
  feedbackCode: string;
  title: string;
  description: string;
  category: string;
  department: string;
  assignedDepartment: string | null;
  academicYear: string;
  priority: Priority;
  isAnonymous: boolean;
  status: FeedbackStatus;
  language: LanguageCode;
  attachmentName: string | null;
  attachmentSize: number | null;
  createdAt: string;
  updatedAt: string;
  authorName?: string | null;
  authorEmail?: string | null;
  analysis?: AiAnalysisRecord | null;
  actions?: AdminActionRecord[];
}

export interface IssueGroupRecord {
  id: number;
  issueTitle: string;
  issueDescription: string;
  category: string;
  department: string;
  reportCount: number;
  priority: Priority;
  status: string;
  aiRecommendation: string;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentSummaryItem {
  department: string;
  summary: string;
  topIssues: string[];
  recommendedAction: string;
  feedbackCount: number;
}

export interface AiReportRecord {
  id: number;
  reportType: 'executive' | 'weekly' | 'monthly';
  language: LanguageCode;
  departmentFilter: string;
  executiveSummary: string;
  departmentSummaries: DepartmentSummaryItem[];
  topIssues: Array<{
    title: string;
    category: string;
    department: string;
    reportCount: number;
    priority: string;
    recommendation: string;
  }>;
  recommendations: string[];
  improvementTrends: string;
  unresolvedProblems: string[];
  feedbackCount: number;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  recipientId: number | null;
  recipientRole: 'student' | 'admin';
  feedbackId: number | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardFilters {
  dateRange: '7d' | '30d' | '90d' | 'all';
  department: string;
  category: string;
  sentiment: string;
  priority: string;
  status: string;
  search: string;
}

export interface AnalyticsSummary {
  kpis: {
    total: number;
    positive: number;
    negative: number;
    neutral: number;
    pending: number;
    resolved: number;
    urgent: number;
    resolutionRate: number;
  };
  sentimentDistribution: Array<{ name: string; value: number; color: string }>;
  feedbackTrends: Array<{ date: string; total: number; positive: number; negative: number; neutral: number }>;
  departmentBreakdown: Array<{ department: string; count: number; negative: number; resolved: number }>;
  categoryBreakdown: Array<{ category: string; count: number }>;
  priorityDistribution: Array<{ name: string; value: number; color: string }>;
  heatmap: {
    departments: string[];
    categories: string[];
    cells: Record<string, number>;
    maxCount: number;
  };
}
