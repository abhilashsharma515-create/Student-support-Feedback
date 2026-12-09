import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download, FileDown, RotateCcw, Sparkles } from 'lucide-react';
import {
  ADMIN_STATUS_OPTIONS,
  DEPARTMENTS,
  FEEDBACK_CATEGORIES,
  PRIORITIES,
  SENTIMENTS,
  type AiReportRecord,
  type DashboardFilters,
  type FeedbackItem,
} from '../shared/types';
import { computeAnalyticsSummary, filterFeedbackItems } from '../utils/analytics';
import { exportAiReportToPdf } from '../utils/pdfReport';

interface AdminDashboardProps {
  mode: 'dashboard' | 'analytics';
  feedbackList: FeedbackItem[];
  latestReport: AiReportRecord | null;
  filters: DashboardFilters;
  onFiltersChange: (next: DashboardFilters) => void;
  onExportCsv: () => void;
  onNavigate: (route: string) => void;
  loading: boolean;
}

export function AdminDashboard({
  mode,
  feedbackList,
  latestReport,
  filters,
  onFiltersChange,
  onExportCsv,
  onNavigate,
  loading,
}: AdminDashboardProps) {
  const filtered = useMemo(() => filterFeedbackItems(feedbackList, filters), [feedbackList, filters]);
  const analytics = useMemo(() => computeAnalyticsSummary(filtered), [filtered]);

  const urgentItems = useMemo(
    () =>
      filtered.filter(
        (item) =>
          (item.priority === 'Urgent' || item.analysis?.urgencyLevel === 'Critical' || item.analysis?.requiresHumanReview) &&
          item.status !== 'Resolved',
      ),
    [filtered],
  );

  const resetFilters = () => {
    onFiltersChange({
      dateRange: 'all',
      department: 'All',
      category: 'All',
      sentiment: 'All',
      priority: 'All',
      status: 'All',
      search: '',
    });
  };

  const hasActiveFilters =
    filters.dateRange !== 'all' ||
    filters.department !== 'All' ||
    filters.category !== 'All' ||
    filters.sentiment !== 'All' ||
    filters.priority !== 'All' ||
    filters.status !== 'All' ||
    filters.search.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'analytics' ? 'Analytics & Campus Reports' : 'Administrator Dashboard'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {mode === 'analytics'
              ? 'Department-by-category problem heatmap, satisfaction trends, and downloadable executive reports.'
              : 'Live campus feedback metrics, sentiment distribution, and priority triage updated in real time.'}
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          {latestReport && (
            <button
              type="button"
              onClick={() => exportAiReportToPdf(latestReport, analytics)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>Download PDF Report</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/admin/ai-summariser')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open AI Summariser</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label htmlFor="flt-date" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Date Range
            </label>
            <select
              id="flt-date"
              value={filters.dateRange}
              onChange={(e) =>
                onFiltersChange({ ...filters, dateRange: e.target.value as DashboardFilters['dateRange'] })
              }
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="all">All Time</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>

          <div>
            <label htmlFor="flt-dept" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Department
            </label>
            <select
              id="flt-dept"
              value={filters.department}
              onChange={(e) => onFiltersChange({ ...filters, department: e.target.value })}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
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
            <label htmlFor="flt-cat" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Category
            </label>
            <select
              id="flt-cat"
              value={filters.category}
              onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="All">All Categories</option>
              {FEEDBACK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="flt-sent" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Sentiment
            </label>
            <select
              id="flt-sent"
              value={filters.sentiment}
              onChange={(e) => onFiltersChange({ ...filters, sentiment: e.target.value })}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="All">All Sentiments</option>
              {SENTIMENTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="flt-prio" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Priority
            </label>
            <select
              id="flt-prio"
              value={filters.priority}
              onChange={(e) => onFiltersChange({ ...filters, priority: e.target.value })}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="All">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="flt-status" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Resolution Status
            </label>
            <select
              id="flt-status"
              value={filters.status}
              onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              <option value="All">All Statuses</option>
              {ADMIN_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Showing <strong className="font-mono-tabular text-slate-900 dark:text-white">{filtered.length}</strong> of{' '}
              <strong className="font-mono-tabular">{feedbackList.length}</strong> submitted reports
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#3525cd] dark:text-indigo-400 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Urgent Human Review Callout */}
      {urgentItems.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-red-900 dark:text-red-200">
                {urgentItems.length} Urgent {urgentItems.length === 1 ? 'Report' : 'Reports'} Flagged for Human Review
              </p>
              <p className="text-xs text-red-800/80 dark:text-red-300/80 mt-0.5">
                {urgentItems[0].feedbackCode} · {urgentItems[0].title} ({urgentItems[0].department})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/admin/feedback')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap shrink-0"
          >
            Review Urgent Queue
          </button>
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Feedback</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-1.5">
            {loading ? '—' : analytics.kpis.total}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Submitted records</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Positive Feedback</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1.5">
            {loading ? '—' : analytics.kpis.positive}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {analytics.kpis.total > 0 ? `${Math.round((analytics.kpis.positive / analytics.kpis.total) * 100)}% share` : '0%'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Negative Feedback</p>
          <p className="text-2xl font-bold font-mono-tabular text-red-700 dark:text-red-400 mt-1.5">
            {loading ? '—' : analytics.kpis.negative}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {analytics.kpis.total > 0 ? `${Math.round((analytics.kpis.negative / analytics.kpis.total) * 100)}% share` : '0%'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Neutral Feedback</p>
          <p className="text-2xl font-bold font-mono-tabular text-[#3525cd] dark:text-indigo-400 mt-1.5">
            {loading ? '—' : analytics.kpis.neutral}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Informational / mixed</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Issues</p>
          <p className="text-2xl font-bold font-mono-tabular text-amber-700 dark:text-amber-400 mt-1.5">
            {loading ? '—' : analytics.kpis.pending}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Open & active triage</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Resolved Issues</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1.5">
            {loading ? '—' : analytics.kpis.resolved}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {analytics.kpis.resolutionRate}% closure rate
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No feedback records match the current filters. Reset filters to view full campus charts.
          </p>
        </div>
      ) : (
        <>
          {/* Row 1: Feedback & Satisfaction Trends (Line) + Sentiment Distribution (Pie) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                Feedback & Student Satisfaction Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Daily submission volume comparing positive vs. negative feedback over time
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.feedbackTrends} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="total" name="Total" stroke="#3525cd" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="positive" name="Positive" stroke="#16a34a" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="negative" name="Negative" stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                Sentiment Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Gemini AI sentiment classification breakdown
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.sentimentDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      outerRadius={82}
                      label={({ name, value }) => (value > 0 ? `${name}: ${value}` : '')}
                    >
                      {analytics.sentimentDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 2: Department-Wise Bar + Category-Wise Bar + Priority Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                Department-Wise Feedback
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Total reports vs. resolved per department
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.departmentBreakdown} margin={{ top: 8, right: 8, left: -16, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis dataKey="department" tick={{ fontSize: 10 }} angle={-25} textAnchor="end" interval={0} stroke="#64748b" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="count" name="Total" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                Category-Wise Complaints
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Highest-volume campus issue categories
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.categoryBreakdown.slice(0, 7)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <YAxis type="category" dataKey="category" tick={{ fontSize: 11 }} width={95} stroke="#64748b" />
                    <Tooltip />
                    <Bar dataKey="count" name="Reports" fill="#712ae2" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                Issue Priority Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Low, Medium, High, and Urgent workload share
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.priorityDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {analytics.priorityDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Problem Heatmap (Department × Category) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Campus Problem Heatmap
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Intensity matrix showing which departments and campus facilities accumulate the highest issue volume
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Low</span>
                <span className="w-4 h-3 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                <span className="w-4 h-3 rounded bg-indigo-100 dark:bg-indigo-950" />
                <span className="w-4 h-3 rounded bg-indigo-400 dark:bg-indigo-600" />
                <span className="w-4 h-3 rounded bg-[#3525cd] dark:bg-indigo-500" />
                <span>High</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Department</th>
                    {analytics.heatmap.categories.map((cat) => (
                      <th key={cat} className="py-2.5 px-2 font-medium text-center whitespace-nowrap">
                        {cat}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.heatmap.departments.map((dept) => (
                    <tr key={dept}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {dept}
                      </td>
                      {analytics.heatmap.categories.map((cat) => {
                        const count = analytics.heatmap.cells[`${dept}::${cat}`] ?? 0;
                        const ratio = analytics.heatmap.maxCount > 0 ? count / analytics.heatmap.maxCount : 0;
                        const cellBg =
                          count === 0
                            ? 'bg-slate-50 dark:bg-slate-800/30 text-slate-300 dark:text-slate-600'
                            : ratio >= 0.75
                              ? 'bg-[#3525cd] text-white font-bold'
                              : ratio >= 0.45
                                ? 'bg-indigo-400 dark:bg-indigo-600 text-white font-semibold'
                                : 'bg-indigo-100 dark:bg-indigo-950/70 text-[#3525cd] dark:text-indigo-200 font-semibold';
                        return (
                          <td key={cat} className="p-1 text-center">
                            <div
                              className={`h-8 min-w-[44px] rounded-md flex items-center justify-center font-mono-tabular ${cellBg}`}
                              title={`${dept} · ${cat}: ${count} reports`}
                            >
                              {count}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
