import type { AnalyticsSummary, DashboardFilters, FeedbackItem, FeedbackStatus, Priority } from '../shared/types.ts';
import { FEEDBACK_CATEGORIES, DEPARTMENTS, PRIORITIES } from '../shared/types.ts';

export interface FeedbackFormInput {
  title: string;
  description: string;
  category: string;
  department: string;
  academicYear: string;
  priority: string;
  isAnonymous?: boolean;
  language?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateFeedbackInput(input: FeedbackFormInput, isDraft = false): ValidationResult {
  const errors: Record<string, string> = {};
  const title = (input.title ?? '').trim();
  const description = (input.description ?? '').trim();

  if (!title) {
    errors.title = 'Feedback title is required.';
  } else if (title.length < 4) {
    errors.title = 'Title must be at least 4 characters.';
  } else if (title.length > 160) {
    errors.title = 'Title must be under 160 characters.';
  }

  if (!isDraft) {
    if (!description) {
      errors.description = 'Please describe the issue or feedback in detail.';
    } else if (description.length < 12) {
      errors.description = 'Description must be at least 12 characters for accurate AI analysis.';
    } else if (description.length > 4000) {
      errors.description = 'Description must be under 4000 characters.';
    }
  } else if (description.length > 4000) {
    errors.description = 'Description must be under 4000 characters.';
  }

  if (!input.category || !FEEDBACK_CATEGORIES.includes(input.category as (typeof FEEDBACK_CATEGORIES)[number])) {
    errors.category = 'Please select a valid category.';
  }

  if (!input.department || !DEPARTMENTS.includes(input.department as (typeof DEPARTMENTS)[number])) {
    errors.department = 'Please select a valid department.';
  }

  if (!input.academicYear || input.academicYear.trim().length < 2) {
    errors.academicYear = 'Please select an academic year.';
  }

  if (!input.priority || !PRIORITIES.includes(input.priority as Priority)) {
    errors.priority = 'Please select a valid priority.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function canStudentModifyFeedback(status: FeedbackStatus): boolean {
  return status === 'Draft';
}

export function generateFeedbackCode(randomSource: () => number = Math.random): string {
  const num = Math.floor(1000 + randomSource() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const suffix = chars[Math.floor(randomSource() * chars.length)] + chars[Math.floor(randomSource() * chars.length)];
  return `SF-${num}${suffix}`;
}

export function redactPiiForAi(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)?\d{3}[\s-]?\d{4}/g, '[REDACTED_PHONE]')
    .replace(/\b(?:USN|Roll\s*No\.?|Student\s*ID)\s*[:#-]?\s*[A-Z0-9-]{4,16}\b/gi, '[REDACTED_ID]');
}

export function filterFeedbackItems(
  items: FeedbackItem[],
  filters: DashboardFilters,
  now: Date = new Date(),
): FeedbackItem[] {
  const cutoffMs =
    filters.dateRange === '7d'
      ? now.getTime() - 7 * 86400000
      : filters.dateRange === '30d'
        ? now.getTime() - 30 * 86400000
        : filters.dateRange === '90d'
          ? now.getTime() - 90 * 86400000
          : 0;

  const query = filters.search.trim().toLowerCase();

  return items.filter((item) => {
    if (item.status === 'Draft') return false;

    if (cutoffMs > 0) {
      const createdMs = new Date(item.createdAt).getTime();
      if (Number.isFinite(createdMs) && createdMs < cutoffMs) return false;
    }

    if (filters.department !== 'All' && item.department !== filters.department) {
      return false;
    }

    if (filters.category !== 'All' && item.category !== filters.category) {
      return false;
    }

    if (filters.priority !== 'All' && item.priority !== filters.priority) {
      return false;
    }

    if (filters.status !== 'All' && item.status !== filters.status) {
      return false;
    }

    if (filters.sentiment !== 'All') {
      const itemSentiment = item.analysis?.sentiment ?? 'Unanalyzed';
      if (itemSentiment !== filters.sentiment) return false;
    }

    if (query) {
      const haystack = [
        item.feedbackCode,
        item.title,
        item.description,
        item.category,
        item.department,
        item.analysis?.summary ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function computeAnalyticsSummary(items: FeedbackItem[]): AnalyticsSummary {
  const submitted = items.filter((i) => i.status !== 'Draft');

  let positive = 0;
  let negative = 0;
  let neutral = 0;
  let pending = 0;
  let resolved = 0;
  let urgent = 0;

  const trendMap = new Map<
    string,
    { date: string; total: number; positive: number; negative: number; neutral: number }
  >();
  const deptMap = new Map<string, { department: string; count: number; negative: number; resolved: number }>();
  const catMap = new Map<string, number>();
  const prioMap = new Map<string, number>([
    ['Low', 0],
    ['Medium', 0],
    ['High', 0],
    ['Urgent', 0],
  ]);

  const heatmapCells: Record<string, number> = {};
  let maxHeat = 0;

  for (const item of submitted) {
    const sentiment = item.analysis?.sentiment ?? 'Neutral';
    if (sentiment === 'Positive') positive++;
    else if (sentiment === 'Negative') negative++;
    else neutral++;

    if (item.status === 'Pending' || item.status === 'Under Review' || item.status === 'In Progress') {
      pending++;
    }
    if (item.status === 'Resolved') {
      resolved++;
    }
    if (item.priority === 'Urgent' || item.analysis?.urgencyLevel === 'Critical') {
      urgent++;
    }

    const dayKey = new Date(item.createdAt).toISOString().slice(0, 10);
    const existingTrend = trendMap.get(dayKey) ?? {
      date: dayKey,
      total: 0,
      positive: 0,
      negative: 0,
      neutral: 0,
    };
    existingTrend.total++;
    if (sentiment === 'Positive') existingTrend.positive++;
    else if (sentiment === 'Negative') existingTrend.negative++;
    else existingTrend.neutral++;
    trendMap.set(dayKey, existingTrend);

    const existingDept = deptMap.get(item.department) ?? {
      department: item.department,
      count: 0,
      negative: 0,
      resolved: 0,
    };
    existingDept.count++;
    if (sentiment === 'Negative') existingDept.negative++;
    if (item.status === 'Resolved') existingDept.resolved++;
    deptMap.set(item.department, existingDept);

    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
    prioMap.set(item.priority, (prioMap.get(item.priority) ?? 0) + 1);

    const heatKey = `${item.department}::${item.category}`;
    const nextHeat = (heatmapCells[heatKey] ?? 0) + 1;
    heatmapCells[heatKey] = nextHeat;
    if (nextHeat > maxHeat) maxHeat = nextHeat;
  }

  const total = submitted.length;
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

  const feedbackTrends = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const departmentBreakdown = Array.from(deptMap.values()).sort((a, b) => b.count - a.count);
  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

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
      resolutionRate,
    },
    sentimentDistribution: [
      { name: 'Positive', value: positive, color: '#16a34a' },
      { name: 'Negative', value: negative, color: '#dc2626' },
      { name: 'Neutral', value: neutral, color: '#6366f1' },
    ],
    feedbackTrends,
    departmentBreakdown,
    categoryBreakdown,
    priorityDistribution: [
      { name: 'Low', value: prioMap.get('Low') ?? 0, color: '#64748b' },
      { name: 'Medium', value: prioMap.get('Medium') ?? 0, color: '#4f46e5' },
      { name: 'High', value: prioMap.get('High') ?? 0, color: '#d97706' },
      { name: 'Urgent', value: prioMap.get('Urgent') ?? 0, color: '#dc2626' },
    ],
    heatmap: {
      departments: usedDepartments,
      categories: usedCategories,
      cells: heatmapCells,
      maxCount: maxHeat,
    },
  };
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeFeedbackToCsv(items: FeedbackItem[]): string {
  const headers = [
    'Feedback ID',
    'Title',
    'Category',
    'Department',
    'Assigned Department',
    'Academic Year',
    'Priority',
    'Status',
    'Anonymous',
    'Sentiment',
    'Urgency',
    'AI Summary',
    'Submitted At',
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
    item.isAnonymous ? 'Yes' : 'No',
    item.analysis?.sentiment ?? 'Unanalyzed',
    item.analysis?.urgencyLevel ?? 'Normal',
    item.analysis?.summary ?? '',
    new Date(item.createdAt).toISOString(),
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
