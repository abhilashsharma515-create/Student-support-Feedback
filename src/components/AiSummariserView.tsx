import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileDown,
  Globe,
  Layers,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  DEPARTMENTS,
  LANGUAGES,
  type AiReportRecord,
  type AnalyticsSummary,
  type FeedbackItem,
  type IssueGroupRecord,
  type LanguageCode,
} from '../shared/types';
import { exportAiReportToPdf } from '../utils/pdfReport';

interface AiSummariserViewProps {
  reports: AiReportRecord[];
  clusters: IssueGroupRecord[];
  feedbackList: FeedbackItem[];
  analytics: AnalyticsSummary;
  geminiConfigured: boolean;
  onReportGenerated: (report: AiReportRecord, clusters: IssueGroupRecord[]) => void;
  onNavigate: (route: string) => void;
}

export function AiSummariserView({
  reports,
  clusters,
  feedbackList,
  analytics,
  geminiConfigured,
  onReportGenerated,
  onNavigate,
}: AiSummariserViewProps) {
  const [reportType, setReportType] = useState<'executive' | 'weekly' | 'monthly'>('executive');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [department, setDepartment] = useState<string>('All');
  const [selectedReportId, setSelectedReportId] = useState<number | null>(reports[0]?.id ?? null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedReportId && reports.length > 0) {
      setSelectedReportId(reports[0].id);
    }
  }, [reports, selectedReportId]);

  const activeReport = reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  const urgentReports = feedbackList.filter(
    (f) =>
      (f.priority === 'Urgent' || f.analysis?.urgencyLevel === 'Critical' || f.analysis?.requiresHumanReview) &&
      f.status !== 'Resolved',
  );

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await apiRequest<{ report: AiReportRecord; clusters: IssueGroupRecord[] }>(
        '/api/admin/ai/summarize',
        {
          method: 'POST',
          body: JSON.stringify({ reportType, language, department }),
        },
      );
      onReportGenerated(res.report, res.clusters);
      setSelectedReportId(res.report.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Gemini AI summarisation.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI Feedback Summariser
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Generate structured Gemini AI executive briefs, recurring complaint clusters, department digests, and multilingual reports.
          </p>
        </div>

        {activeReport && (
          <button
            type="button"
            onClick={() => exportAiReportToPdf(activeReport, analytics)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Download PDF Report</span>
          </button>
        )}
      </div>

      {/* Missing API Key Notice */}
      {!geminiConfigured && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200"
        >
          <strong>Gemini API Key Required for Live Generation:</strong> Add <code className="font-mono">GEMINI_API_KEY</code> in AI Studio <strong>Settings &gt; Secrets</strong> to generate new summaries on demand. Previously saved summaries remain viewable below.
        </div>
      )}

      {/* Generator Control Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="ai-scope" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Report Type
            </label>
            <select
              id="ai-scope"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as 'executive' | 'weekly' | 'monthly')}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="executive">Executive Summary (All Active)</option>
              <option value="weekly">Weekly Feedback Report</option>
              <option value="monthly">Monthly Feedback Report</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-dept" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Department Scope
            </label>
            <select
              id="ai-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ai-lang" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Output Language
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="ai-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Synthesizing with Gemini...' : 'Generate AI Summary'}</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-4 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Urgent Safety / Human Review Queue */}
      {urgentReports.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-400 font-display font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Urgency Detection — Flagged for Immediate Human Review ({urgentReports.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/admin/feedback')}
              className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
            >
              Open Triage Table
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {urgentReports.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-lg bg-red-50/70 dark:bg-red-950/20 border border-red-200/70 dark:border-red-900/50 text-xs space-y-1"
              >
                <div className="font-mono-tabular font-semibold text-red-800 dark:text-red-300">
                  {u.feedbackCode} · {u.department} · {u.category}
                </div>
                <div className="font-bold text-slate-900 dark:text-white text-sm">{u.title}</div>
                <p className="text-slate-700 dark:text-slate-300">
                  {u.analysis?.aiRecommendation ?? u.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Saved Reports Switcher */}
      {reports.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-500 dark:text-slate-400">Saved Reports:</span>
          {reports.slice(0, 6).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedReportId(r.id)}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                activeReport?.id === r.id
                  ? 'bg-[#3525cd] text-white border-[#3525cd]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              }`}
            >
              {r.reportType.toUpperCase()} · {r.departmentFilter} · {r.language.toUpperCase()} (
              {new Date(r.createdAt).toLocaleDateString()})
            </button>
          ))}
        </div>
      )}

      {/* Executive Summary + Trends + Recommendations */}
      {activeReport ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Executive Feedback Synthesis
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  {activeReport.reportType.toUpperCase()} · {activeReport.feedbackCount} reports ·{' '}
                  {new Date(activeReport.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeReport.executiveSummary}
              </p>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                  Improvement & Satisfaction Trends
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeReport.improvementTrends}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                AI Action Recommendations
              </h2>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {activeReport.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{rec}</span>
                  </li>
                ))}
              </ul>

              {activeReport.unresolvedProblems.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-xs font-bold text-amber-700 dark:text-amber-400 mb-2">
                    Key Unresolved Problems
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {activeReport.unresolvedProblems.map((prob, idx) => (
                      <li key={idx}>{prob}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Smart Complaint Clustering / Repeated Issues */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#712ae2] dark:text-violet-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Smart Complaint Clustering & Repeated Issues
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {clusters.map((cluster) => (
                <div
                  key={cluster.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
                      <span className="text-[#3525cd] dark:text-indigo-400 font-semibold">
                        {cluster.department} · {cluster.category}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {cluster.reportCount} {cluster.reportCount === 1 ? 'report' : 'reports'}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {cluster.issueTitle}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {cluster.issueDescription}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Priority:</span>
                      <span
                        className={
                          cluster.priority === 'Urgent'
                            ? 'text-red-700 dark:text-red-400 font-bold'
                            : cluster.priority === 'High'
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-300 font-medium'
                        }
                      >
                        {cluster.priority}
                      </span>
                    </div>
                    {cluster.aiRecommendation && (
                      <p className="text-slate-700 dark:text-slate-200 pt-1">
                        <strong>AI Recommendation:</strong> {cluster.aiRecommendation}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Department-Wise Summaries */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#3525cd] dark:text-indigo-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Department-Wise AI Summaries
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeReport.departmentSummaries.map((dept) => (
                <div
                  key={dept.department}
                  className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {dept.department}
                    </h3>
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {dept.feedbackCount} reports
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{dept.summary}</p>
                  <p className="text-xs text-[#3525cd] dark:text-indigo-300 font-medium">
                    Recommended Action: {dept.recommendedAction}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Click "Generate AI Summary" above to synthesize campus feedback with Gemini.
          </p>
        </div>
      )}
    </div>
  );
}
