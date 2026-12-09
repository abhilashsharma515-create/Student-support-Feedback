import { GoogleGenAI, Type } from '@google/genai';
import { FEEDBACK_CATEGORIES, type LanguageCode, type Sentiment } from '../shared/types.ts';
import { redactPiiForAi } from '../utils/analytics.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI feedback analysis.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export class GeminiApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'GeminiApiError';
    this.statusCode = statusCode;
  }
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new SyntaxError('Empty response from Gemini API.');
  }

  // Strip optional markdown code fences if present
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFences) as T;
  } catch {
    const firstBrace = withoutFences.indexOf('{');
    const lastBrace = withoutFences.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new SyntaxError('Gemini returned non-JSON structured output.');
  }
}

function classifyGeminiError(error: unknown): GeminiConfigError | GeminiApiError {
  if (error instanceof GeminiConfigError || error instanceof GeminiApiError) {
    return error;
  }

  const errObj = error as { status?: number; code?: number; message?: string };
  const status = Number(errObj?.status ?? errObj?.code ?? 0);
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';

  if (status === 401 || status === 403 || /api key not valid|permission_denied|unauthenticated/i.test(rawMessage)) {
    return new GeminiApiError(
      'Gemini API authentication failed. Please check that GEMINI_API_KEY in Settings > Secrets is valid.',
      403,
    );
  }
  if (status === 429 || /resource_exhausted|quota|rate limit/i.test(rawMessage)) {
    return new GeminiApiError(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      429,
    );
  }
  if (status === 503 || status === 500 || /unavailable|overloaded|deadline|timeout/i.test(rawMessage)) {
    return new GeminiApiError(
      'Gemini AI service is temporarily busy. Please try again in a few seconds.',
      503,
    );
  }
  return new GeminiApiError(
    'Gemini AI summarisation could not complete right now. Please try again shortly.',
    502,
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (error instanceof GeminiConfigError) throw error;
      const errObj = error as { status?: number; code?: number; name?: string; message?: string };
      const status = Number(errObj?.status ?? errObj?.code ?? 0);
      const isRetryable =
        attempt === 0 &&
        (status === 503 ||
          status === 500 ||
          status === 429 ||
          errObj?.name === 'SyntaxError' ||
          /fetch failed|network|timeout|unavailable|overloaded/i.test(errObj?.message ?? ''));
      if (!isRetryable) {
        throw classifyGeminiError(error);
      }
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }
  throw classifyGeminiError(lastError);
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export interface SingleFeedbackAnalysisResult {
  sentiment: Sentiment;
  sentimentConfidence: number;
  detectedCategory: string;
  summary: string;
  urgencyLevel: 'Normal' | 'Elevated' | 'Critical';
  requiresHumanReview: boolean;
  aiRecommendation: string;
}

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
};

export async function analyzeSingleFeedbackWithGemini(input: {
  title: string;
  description: string;
  category: string;
  department: string;
  priority: string;
  language: LanguageCode;
}): Promise<SingleFeedbackAnalysisResult> {
  const ai = getGeminiClient();

  const sanitizedTitle = redactPiiForAi(input.title);
  const sanitizedDescription = redactPiiForAi(input.description);
  const targetLang = LANGUAGE_NAMES[input.language] ?? 'English';

  const prompt = `Analyze the following college student feedback. Do NOT invent personally identifiable details.
Output the summary and recommendation in ${targetLang}.
Allowed categories: ${FEEDBACK_CATEGORIES.join(', ')}.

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
        systemInstruction:
          'You are an institutional student support analyst for a university. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentiment: { type: Type.STRING, description: 'Positive, Negative, or Neutral' },
            sentimentConfidence: { type: Type.NUMBER, description: 'Confidence score from 0 to 1' },
            detectedCategory: { type: Type.STRING, description: 'Best matching category from the allowed list' },
            summary: { type: Type.STRING, description: 'Concise 1-2 sentence summary in the requested language' },
            urgencyLevel: { type: Type.STRING, description: 'Normal, Elevated, or Critical' },
            requiresHumanReview: { type: Type.BOOLEAN, description: 'Whether immediate human review is required' },
            aiRecommendation: { type: Type.STRING, description: 'Practical actionable recommendation for administrators' },
          },
          required: [
            'sentiment',
            'sentimentConfidence',
            'detectedCategory',
            'summary',
            'urgencyLevel',
            'requiresHumanReview',
            'aiRecommendation',
          ],
        },
      },
    });
    return parseJsonResponse<Partial<SingleFeedbackAnalysisResult>>(response.text);
  });

  const sentiment: Sentiment =
    parsed.sentiment === 'Positive' || parsed.sentiment === 'Negative' || parsed.sentiment === 'Neutral'
      ? parsed.sentiment
      : 'Neutral';

  const confidence =
    typeof parsed.sentimentConfidence === 'number' && Number.isFinite(parsed.sentimentConfidence)
      ? Math.max(0, Math.min(1, parsed.sentimentConfidence))
      : 0.85;

  const detectedCategory = FEEDBACK_CATEGORIES.includes(
    parsed.detectedCategory as (typeof FEEDBACK_CATEGORIES)[number],
  )
    ? (parsed.detectedCategory as string)
    : input.category;

  const urgencyLevel: 'Normal' | 'Elevated' | 'Critical' =
    parsed.urgencyLevel === 'Critical' || parsed.urgencyLevel === 'Elevated'
      ? parsed.urgencyLevel
      : 'Normal';

  const requiresHumanReview = Boolean(parsed.requiresHumanReview) || urgencyLevel === 'Critical';

  return {
    sentiment,
    sentimentConfidence: Number(confidence.toFixed(2)),
    detectedCategory,
    summary: (parsed.summary ?? sanitizedTitle).trim().slice(0, 600),
    urgencyLevel,
    requiresHumanReview,
    aiRecommendation: (
      parsed.aiRecommendation ??
      'Review this student report with the relevant department coordinator and schedule a follow-up.'
    )
      .trim()
      .slice(0, 800),
  };
}

export interface BatchSynthesisResult {
  executiveSummary: string;
  improvementTrends: string;
  recommendations: string[];
  unresolvedProblems: string[];
  issueClusters: Array<{
    issueTitle: string;
    issueDescription: string;
    category: string;
    department: string;
    reportCount: number;
    priority: 'Low' | 'Medium' | 'High' | 'Urgent';
    aiRecommendation: string;
  }>;
  departmentSummaries: Array<{
    department: string;
    summary: string;
    topIssues: string[];
    recommendedAction: string;
    feedbackCount: number;
  }>;
}

export async function generateBatchSummaryWithGemini(input: {
  reportType: 'executive' | 'weekly' | 'monthly';
  language: LanguageCode;
  departmentFilter: string;
  records: Array<{
    feedbackCode: string;
    title: string;
    description: string;
    category: string;
    department: string;
    priority: string;
    status: string;
    sentiment?: string;
    createdAt: string;
  }>;
}): Promise<BatchSynthesisResult> {
  const ai = getGeminiClient();
  const targetLang = LANGUAGE_NAMES[input.language] ?? 'English';

  const compactRecords = input.records.slice(0, 60).map((r) => ({
    code: r.feedbackCode,
    dept: r.department,
    cat: r.category,
    prio: r.priority,
    status: r.status,
    sentiment: r.sentiment ?? 'Unknown',
    date: r.createdAt.slice(0, 10),
    title: redactPiiForAi(r.title),
    desc: redactPiiForAi(r.description).slice(0, 260),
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
        systemInstruction:
          'You are a university student affairs analytics engine. Output strictly valid JSON matching the requested schema.',
        responseMimeType: 'application/json',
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
                  aiRecommendation: { type: Type.STRING },
                },
                required: [
                  'issueTitle',
                  'issueDescription',
                  'category',
                  'department',
                  'reportCount',
                  'priority',
                  'aiRecommendation',
                ],
              },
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
                  feedbackCount: { type: Type.INTEGER },
                },
                required: ['department', 'summary', 'topIssues', 'recommendedAction', 'feedbackCount'],
              },
            },
          },
          required: [
            'executiveSummary',
            'improvementTrends',
            'recommendations',
            'unresolvedProblems',
            'issueClusters',
            'departmentSummaries',
          ],
        },
      },
    });
    return parseJsonResponse<Partial<BatchSynthesisResult>>(response.text);
  });

  const validPriorities = new Set(['Low', 'Medium', 'High', 'Urgent']);

  return {
    executiveSummary: (parsed.executiveSummary ?? 'Feedback summary generated.').trim(),
    improvementTrends: (parsed.improvementTrends ?? 'Trends calculated from active submissions.').trim(),
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.slice(0, 8) : [],
    unresolvedProblems: Array.isArray(parsed.unresolvedProblems) ? parsed.unresolvedProblems.slice(0, 8) : [],
    issueClusters: Array.isArray(parsed.issueClusters)
      ? parsed.issueClusters.map((c) => ({
          issueTitle: String(c.issueTitle ?? 'Recurring Campus Issue').trim(),
          issueDescription: String(c.issueDescription ?? '').trim(),
          category: String(c.category ?? 'Other').trim(),
          department: String(c.department ?? 'General Administration').trim(),
          reportCount: Math.max(1, Math.round(Number(c.reportCount) || 1)),
          priority: validPriorities.has(c.priority) ? c.priority : 'Medium',
          aiRecommendation: String(c.aiRecommendation ?? '').trim(),
        }))
      : [],
    departmentSummaries: Array.isArray(parsed.departmentSummaries)
      ? parsed.departmentSummaries.map((d) => ({
          department: String(d.department ?? 'General Administration').trim(),
          summary: String(d.summary ?? '').trim(),
          topIssues: Array.isArray(d.topIssues) ? d.topIssues.map(String) : [],
          recommendedAction: String(d.recommendedAction ?? '').trim(),
          feedbackCount: Math.max(1, Math.round(Number(d.feedbackCount) || 1)),
        }))
      : [],
  };
}
