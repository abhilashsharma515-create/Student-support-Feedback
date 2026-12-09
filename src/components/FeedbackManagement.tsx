import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  Lock,
  Paperclip,
  RefreshCw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ADMIN_STATUS_OPTIONS,
  DEPARTMENTS,
  FEEDBACK_CATEGORIES,
  PRIORITIES,
  SENTIMENTS,
  type DashboardFilters,
  type FeedbackItem,
} from '../shared/types';
import { filterFeedbackItems } from '../utils/analytics';

interface FeedbackManagementProps {
  feedbackList: FeedbackItem[];
  filters: DashboardFilters;
  onFiltersChange: (next: DashboardFilters) => void;
  onExportCsv: () => void;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

type SortField = 'createdAt' | 'priority' | 'department' | 'status';

const PRIORITY_WEIGHT: Record<string, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export function FeedbackManagement({
  feedbackList,
  filters,
  onFiltersChange,
  onExportCsv,
  onRefresh,
  loading,
}: FeedbackManagementProps) {
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<FeedbackItem | null>(null);

  const [editStatus, setEditStatus] = useState<string>('Pending');
  const [editAssignedDept, setEditAssignedDept] = useState<string>('CSE');
  const [editRemarks, setEditRemarks] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const base = filterFeedbackItems(feedbackList, filters);
    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'createdAt') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortField === 'priority') {
        cmp = (PRIORITY_WEIGHT[a.priority] ?? 0) - (PRIORITY_WEIGHT[b.priority] ?? 0);
      } else if (sortField === 'department') {
        cmp = a.department.localeCompare(b.department);
      } else if (sortField === 'status') {
        cmp = a.status.localeCompare(b.status);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [feedbackList, filters, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const openDrawer = (item: FeedbackItem) => {
    setSelected(item);
    setEditStatus(item.status);
    setEditAssignedDept(item.assignedDepartment ?? item.department);
    setEditRemarks('');
    setDrawerError(null);
    setDrawerNotice(null);
  };

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const res = await apiRequest<{ feedback: FeedbackItem }>(`/api/admin/feedback/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          assignedDepartment: editAssignedDept,
          remarks: editRemarks,
        }),
      });
      setSelected(res.feedback);
      setEditRemarks('');
      setDrawerNotice('Status updated, audit log recorded, and student notified.');
      await onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Unable to save update.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSingleAi = async (item: FeedbackItem) => {
    setAnalyzingId(item.id);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const res = await apiRequest<{ feedback: FeedbackItem }>(`/api/admin/ai/analyze/${item.id}`, {
        method: 'POST',
      });
      setSelected(res.feedback);
      setDrawerNotice('Gemini AI analysis refreshed and saved.');
      await onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Gemini AI analysis failed.');
    } finally {
      setAnalyzingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Feedback Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Triage student submissions, assign responsible departments, record remarks, and export CSV datasets.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Compact Filter Row */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-2 md:grid-cols-5 gap-3">
        <select
          aria-label="Filter by department"
          value={filters.department}
          onChange={(e) => onFiltersChange({ ...filters, department: e.target.value })}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
        >
          <option value="All">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={filters.category}
          onChange={(e) => onFiltersChange({ ...filters, category: e.target.value })}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
        >
          <option value="All">All Categories</option>
          {FEEDBACK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by sentiment"
          value={filters.sentiment}
          onChange={(e) => onFiltersChange({ ...filters, sentiment: e.target.value })}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
        >
          <option value="All">All Sentiments</option>
          {SENTIMENTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(e) => onFiltersChange({ ...filters, priority: e.target.value })}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
        >
          <option value="All">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
        >
          <option value="All">All Statuses</option>
          {ADMIN_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Management Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 whitespace-nowrap">Feedback ID</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('department')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Department</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Sentiment</th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('priority')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Priority</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('createdAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Submission Date</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    Loading feedback records...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    No feedback records match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.feedbackCode}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        {item.isAnonymous ? (
                          <span className="inline-flex items-center gap-1 text-[#712ae2] dark:text-violet-400">
                            <Lock className="w-3 h-3" /> Anonymous Student
                          </span>
                        ) : (
                          <span>{item.authorName ?? 'Student'}</span>
                        )}
                        {item.analysis?.requiresHumanReview && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-red-600 dark:text-red-400 font-semibold inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" /> Human Review
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.department}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          item.analysis?.sentiment === 'Positive'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.analysis?.sentiment === 'Negative'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {item.analysis?.sentiment ?? 'Unanalyzed'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          item.priority === 'Urgent'
                            ? 'text-red-700 dark:text-red-400 font-bold'
                            : item.priority === 'High'
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {item.priority}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          item.status === 'Resolved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'Rejected'
                              ? 'text-red-700 dark:text-red-400'
                              : item.status === 'In Progress' || item.status === 'Under Review'
                                ? 'text-[#712ae2] dark:text-violet-400'
                                : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDrawer(item)}
                        aria-label={`Manage feedback ${item.feedbackCode}`}
                        className="px-3 py-1.5 text-xs font-semibold text-[#3525cd] dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Feedback Details & Resolution Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full overflow-y-auto border-l border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#3525cd] dark:text-indigo-400">
                  {selected.feedbackCode} · {selected.category} · {selected.department}
                </p>
                <h2 id="drawer-title" className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close detail drawer"
                onClick={() => setSelected(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerError && (
              <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {drawerError}
              </div>
            )}
            {drawerNotice && (
              <div role="status" className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
                {drawerNotice}
              </div>
            )}

            {/* Submission Context */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Submitted by:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {selected.isAnonymous ? 'Anonymous Student (Identity Hidden)' : selected.authorName ?? 'Student'}
                  </strong>
                </span>
                {!selected.isAnonymous && selected.authorEmail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selected.authorEmail}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{selected.academicYear}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{new Date(selected.createdAt).toLocaleString()}</span>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {selected.description}
              </div>

              {selected.attachmentName && (
                <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attachment: {selected.attachmentName}</span>
                </div>
              )}
            </div>

            {/* AI Analysis Card */}
            <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#3525cd] dark:text-indigo-300">
                  <Sparkles className="w-4 h-4" />
                  <span>Gemini AI Assessment</span>
                </div>
                <button
                  type="button"
                  disabled={analyzingId === selected.id}
                  onClick={() => handleRunSingleAi(selected)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#3525cd] dark:text-indigo-300 hover:underline disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${analyzingId === selected.id ? 'animate-spin' : ''}`} />
                  <span>{analyzingId === selected.id ? 'Analyzing...' : 'Re-run AI'}</span>
                </button>
              </div>

              {selected.analysis ? (
                <div className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                  <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono-tabular">
                    <span>Sentiment: <strong>{selected.analysis.sentiment}</strong> ({Math.round(selected.analysis.sentimentConfidence * 100)}%)</span>
                    <span>·</span>
                    <span>Urgency: <strong>{selected.analysis.urgencyLevel}</strong></span>
                    <span>·</span>
                    <span>Detected: <strong>{selected.analysis.detectedCategory}</strong></span>
                  </div>
                  <p>
                    <strong>Summary:</strong> {selected.analysis.summary}
                  </p>
                  <p>
                    <strong>Recommended Action:</strong> {selected.analysis.aiRecommendation}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Not analyzed yet. Click "Re-run AI" to generate sentiment, urgency, and recommended actions.
                </p>
              )}
            </div>

            {/* Admin Update Form */}
            <form onSubmit={handleSaveUpdate} className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Update Resolution & Assign Department
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="admin-status" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Resolution Status
                  </label>
                  <select
                    id="admin-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {ADMIN_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="admin-assign" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Department
                  </label>
                  <select
                    id="admin-assign"
                    value={editAssignedDept}
                    onChange={(e) => setEditAssignedDept(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="admin-remarks" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Administrative Remarks (visible to submitting student)
                </label>
                <textarea
                  id="admin-remarks"
                  rows={3}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  placeholder="Document maintenance ticket number, scheduled timeline, or resolution confirmation..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Update...' : 'Save Status & Notify Student'}</span>
              </button>
            </form>

            {/* Audit Trail */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Administrative Audit Trail
              </h3>
              {selected.actions && selected.actions.length > 0 ? (
                <div className="space-y-2">
                  {selected.actions.map((act) => (
                    <div
                      key={act.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                    >
                      <div className="flex justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                        <span>{act.action}</span>
                        <span className="font-mono-tabular text-slate-400 font-normal">
                          {new Date(act.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">By {act.adminName}</p>
                      {act.remarks && <p className="text-slate-700 dark:text-slate-200">{act.remarks}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">No administrative actions recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
