import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canStudentModifyFeedback,
  computeAnalyticsSummary,
  filterFeedbackItems,
  generateFeedbackCode,
  redactPiiForAi,
  serializeFeedbackToCsv,
  validateFeedbackInput,
} from './analytics.ts';
import type { DashboardFilters, FeedbackItem } from '../shared/types.ts';

function makeFeedback(overrides: Partial<FeedbackItem> = {}): FeedbackItem {
  return {
    id: 1,
    feedbackCode: 'SF-1001AB',
    title: 'Classroom Wi-Fi drops during lectures',
    description: 'The Wi-Fi in Block C disconnects every 15 minutes during online quizzes.',
    category: 'Internet / Wi-Fi',
    department: 'CSE',
    assignedDepartment: null,
    academicYear: 'Year 3 (Junior)',
    priority: 'High',
    isAnonymous: false,
    status: 'Pending',
    language: 'en',
    attachmentName: null,
    attachmentSize: null,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    analysis: {
      id: 1,
      feedbackId: 1,
      sentiment: 'Negative',
      sentimentConfidence: 0.92,
      detectedCategory: 'Internet / Wi-Fi',
      summary: 'Wi-Fi frequently disconnects in Block C classrooms.',
      urgencyLevel: 'Elevated',
      requiresHumanReview: false,
      aiRecommendation: 'Audit access points in Block C and upgrade bandwidth.',
      createdAt: '2026-12-05T10:01:00.000Z',
    },
    ...overrides,
  };
}

test('validateFeedbackInput rejects empty submissions and accepts valid payloads', () => {
  const empty = validateFeedbackInput({
    title: '',
    description: '',
    category: '',
    department: '',
    academicYear: '',
    priority: '',
  });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.title);
  assert.ok(empty.errors.description);

  const valid = validateFeedbackInput({
    title: 'Library AC malfunction',
    description: 'Second floor quiet reading room AC has not worked for 3 days.',
    category: 'Library',
    department: 'CSE',
    academicYear: 'Year 2 (Sophomore)',
    priority: 'Medium',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const draftWithShortDesc = validateFeedbackInput(
    {
      title: 'Draft note',
      description: '',
      category: 'Academics',
      department: 'ECE',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Low',
    },
    true,
  );
  assert.equal(draftWithShortDesc.valid, true);
});

test('canStudentModifyFeedback allows edits only for Draft status', () => {
  assert.equal(canStudentModifyFeedback('Draft'), true);
  assert.equal(canStudentModifyFeedback('Pending'), false);
  assert.equal(canStudentModifyFeedback('Under Review'), false);
  assert.equal(canStudentModifyFeedback('Resolved'), false);
});

test('redactPiiForAi strips emails, phone numbers, and student IDs', () => {
  const raw = 'Contact me at student@college.edu or +91 98765-43210, USN: 1RV22CS045 regarding lab access.';
  const cleaned = redactPiiForAi(raw);
  assert.equal(cleaned.includes('student@college.edu'), false);
  assert.equal(cleaned.includes('98765'), false);
  assert.equal(cleaned.includes('1RV22CS045'), false);
  assert.equal(cleaned.includes('regarding lab access'), true);
});

test('computeAnalyticsSummary accurately computes KPIs, distributions, and heatmap excluding drafts', () => {
  const items: FeedbackItem[] = [
    makeFeedback({ id: 1, status: 'Pending', department: 'CSE', category: 'Internet / Wi-Fi', priority: 'Urgent' }),
    makeFeedback({
      id: 2,
      feedbackCode: 'SF-1002CD',
      status: 'Resolved',
      department: 'ECE',
      category: 'Academics',
      priority: 'Low',
      createdAt: '2026-12-06T10:00:00.000Z',
      analysis: {
        id: 2,
        feedbackId: 2,
        sentiment: 'Positive',
        sentimentConfidence: 0.95,
        detectedCategory: 'Academics',
        summary: 'Great lab mentorship.',
        urgencyLevel: 'Normal',
        requiresHumanReview: false,
        aiRecommendation: 'Share lab handbook across departments.',
        createdAt: '2026-12-06T10:01:00.000Z',
      },
    }),
    makeFeedback({ id: 3, feedbackCode: 'SF-1003EF', status: 'Draft' }),
  ];

  const summary = computeAnalyticsSummary(items);
  assert.equal(summary.kpis.total, 2);
  assert.equal(summary.kpis.positive, 1);
  assert.equal(summary.kpis.negative, 1);
  assert.equal(summary.kpis.pending, 1);
  assert.equal(summary.kpis.resolved, 1);
  assert.equal(summary.kpis.urgent, 1);
  assert.equal(summary.kpis.resolutionRate, 50);
  assert.equal(summary.heatmap.cells['CSE::Internet / Wi-Fi'], 1);
  assert.equal(summary.heatmap.cells['ECE::Academics'], 1);
});

test('filterFeedbackItems filters by department, sentiment, date range, and search query', () => {
  const items = [
    makeFeedback({ id: 1, department: 'CSE', createdAt: '2026-12-08T10:00:00.000Z' }),
    makeFeedback({
      id: 2,
      feedbackCode: 'SF-2002XY',
      title: 'Hostel water supply',
      department: 'Mechanical',
      createdAt: '2026-09-01T10:00:00.000Z',
    }),
  ];

  const filters: DashboardFilters = {
    dateRange: '7d',
    department: 'CSE',
    category: 'All',
    sentiment: 'Negative',
    priority: 'All',
    status: 'All',
    search: 'wi-fi',
  };

  const result = filterFeedbackItems(items, filters, new Date('2026-12-09T12:00:00.000Z'));
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 1);
});

test('serializeFeedbackToCsv neutralizes spreadsheet formula injection', () => {
  const csv = serializeFeedbackToCsv([makeFeedback({ title: '=CMD("calc")' })]);
  assert.equal(csv.includes("'=CMD("), true);
  assert.equal(csv.includes('SF-1001AB'), true);
});

test('generateFeedbackCode creates deterministic code format', () => {
  const code = generateFeedbackCode(() => 0.5);
  assert.match(code, /^SF-\d{4}[A-Z]{2}$/);
  assert.equal(generateFeedbackCode(() => 0), 'SF-1000AA');
});

test('validateFeedbackInput enforces length bounds and enum options', () => {
  const shortTitle = validateFeedbackInput({
    title: 'Lab',
    description: 'Too short',
    category: 'InvalidCategory',
    department: 'UnknownDept',
    academicYear: ' ',
    priority: 'Critical',
  });
  assert.equal(shortTitle.valid, false);
  assert.ok(shortTitle.errors.title);
  assert.ok(shortTitle.errors.description);
  assert.ok(shortTitle.errors.category);
  assert.ok(shortTitle.errors.department);
  assert.ok(shortTitle.errors.academicYear);
  assert.ok(shortTitle.errors.priority);

  const oversized = validateFeedbackInput(
    {
      title: 'A'.repeat(161),
      description: 'B'.repeat(4001),
      category: 'Academics',
      department: 'CSE',
      academicYear: 'Year 1 (Freshman)',
      priority: 'Low',
    },
    true,
  );
  assert.equal(oversized.valid, false);
  assert.ok(oversized.errors.title);
  assert.ok(oversized.errors.description);
});

test('canStudentModifyFeedback blocks In Progress and Rejected statuses', () => {
  assert.equal(canStudentModifyFeedback('In Progress'), false);
  assert.equal(canStudentModifyFeedback('Rejected'), false);
});

test('redactPiiForAi masks Roll No and Student ID patterns', () => {
  const raw = 'Roll No: 22CS019 and Student ID #ST-9981 reported slow portal loading.';
  const cleaned = redactPiiForAi(raw);
  assert.equal(cleaned.includes('22CS019'), false);
  assert.equal(cleaned.includes('ST-9981'), false);
  assert.equal(cleaned.includes('[REDACTED_ID]'), true);
  assert.equal(cleaned.includes('reported slow portal loading.'), true);
});

test('filterFeedbackItems excludes drafts and supports unanalyzed sentiment, category, priority, and status', () => {
  const items = [
    makeFeedback({ id: 1, status: 'Draft', feedbackCode: 'SF-3001AA' }),
    makeFeedback({
      id: 2,
      feedbackCode: 'SF-3002BB',
      category: 'Hostel',
      priority: 'Urgent',
      status: 'In Progress',
      analysis: null,
      createdAt: '2026-11-20T10:00:00.000Z',
    }),
    makeFeedback({
      id: 3,
      feedbackCode: 'SF-3003CC',
      category: 'Hostel',
      priority: 'Low',
      status: 'Resolved',
      createdAt: '2026-12-08T10:00:00.000Z',
    }),
  ];

  const filters: DashboardFilters = {
    dateRange: '30d',
    department: 'All',
    category: 'Hostel',
    sentiment: 'Unanalyzed',
    priority: 'Urgent',
    status: 'In Progress',
    search: 'sf-3002bb',
  };

  const result = filterFeedbackItems(items, filters, new Date('2026-12-10T12:00:00.000Z'));
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 2);
});

test('computeAnalyticsSummary handles empty lists and critical AI urgency counts', () => {
  const empty = computeAnalyticsSummary([]);
  assert.equal(empty.kpis.total, 0);
  assert.equal(empty.kpis.resolutionRate, 0);
  assert.equal(empty.heatmap.maxCount, 0);

  const items: FeedbackItem[] = [
    makeFeedback({
      id: 10,
      status: 'Under Review',
      priority: 'Low',
      createdAt: '2026-12-07T08:00:00.000Z',
      analysis: {
        id: 10,
        feedbackId: 10,
        sentiment: 'Neutral',
        sentimentConfidence: 0.75,
        detectedCategory: 'Hostel',
        summary: 'Safety latch repair requested.',
        urgencyLevel: 'Critical',
        requiresHumanReview: true,
        aiRecommendation: 'Dispatch maintenance immediately.',
        createdAt: '2026-12-07T08:05:00.000Z',
      },
    }),
    makeFeedback({
      id: 11,
      status: 'In Progress',
      priority: 'Medium',
      createdAt: '2026-12-05T08:00:00.000Z',
      analysis: null,
    }),
  ];

  const summary = computeAnalyticsSummary(items);
  assert.equal(summary.kpis.total, 2);
  assert.equal(summary.kpis.pending, 2);
  assert.equal(summary.kpis.urgent, 1);
  assert.equal(summary.kpis.neutral, 2);
  assert.deepEqual(
    summary.feedbackTrends.map((t) => t.date),
    ['2026-12-05', '2026-12-07'],
  );
});

test('serializeFeedbackToCsv quotes commas and neutralizes formula prefixes', () => {
  const csv = serializeFeedbackToCsv([
    makeFeedback({
      title: '+SUM(1,2), "urgent"',
      assignedDepartment: null,
      analysis: null,
    }),
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[1].includes(`"'+SUM(1,2), ""urgent"""`), true);
  assert.equal(lines[1].includes(',Unanalyzed,Normal,'), true);
});
