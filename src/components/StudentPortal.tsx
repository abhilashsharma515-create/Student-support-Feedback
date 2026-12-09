import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  Lock,
  PlusCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { FeedbackItem, NotificationItem, UserProfile } from '../shared/types';
import { canStudentModifyFeedback } from '../utils/analytics';
import { FeedbackForm } from './FeedbackForm';

interface CampusSummary {
  executiveSummary: string;
  updatedAt: string | null;
  totalCampusReports: number;
  positivePercentage: number;
  resolvedCount: number;
  resolutionRate: number;
}

interface StudentPortalProps {
  profile: UserProfile;
  activeView: 'dashboard' | 'submit' | 'history';
  feedbackList: FeedbackItem[];
  campusSummary: CampusSummary | null;
  notifications: NotificationItem[];
  searchQuery: string;
  loading: boolean;
  onNavigate: (route: string) => void;
  onRefresh: () => Promise<void>;
}

const TRACKER_STEPS = ['Pending', 'Under Review', 'In Progress', 'Resolved'] as const;

function statusColorClass(status: string): string {
  switch (status) {
    case 'Resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Under Review':
    case 'In Progress':
      return 'text-[#712ae2] dark:text-violet-400';
    case 'Rejected':
      return 'text-red-700 dark:text-red-400';
    case 'Draft':
      return 'text-slate-500 dark:text-slate-400';
    default:
      return 'text-amber-700 dark:text-amber-400';
  }
}

function priorityColorClass(priority: string): string {
  switch (priority) {
    case 'Urgent':
      return 'text-red-700 dark:text-red-400 font-semibold';
    case 'High':
      return 'text-amber-700 dark:text-amber-400 font-semibold';
    case 'Medium':
      return 'text-[#3525cd] dark:text-indigo-400 font-medium';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function StudentPortal({
  profile,
  activeView,
  feedbackList,
  campusSummary,
  notifications,
  searchQuery,
  loading,
  onNavigate,
  onRefresh,
}: StudentPortalProps) {
  const [editingDraft, setEditingDraft] = useState<FeedbackItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const submittedCount = feedbackList.filter((f) => f.status !== 'Draft').length;
  const underReviewCount = feedbackList.filter(
    (f) => f.status === 'Pending' || f.status === 'Under Review' || f.status === 'In Progress',
  ).length;
  const resolvedCount = feedbackList.filter((f) => f.status === 'Resolved').length;
  const draftsCount = feedbackList.filter((f) => f.status === 'Draft').length;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feedbackList.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.feedbackCode} ${item.title} ${item.category} ${item.department} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [feedbackList, statusFilter, searchQuery]);

  const handleDeleteDraft = async (item: FeedbackItem) => {
    if (!canStudentModifyFeedback(item.status)) return;
    setActionError(null);
    setDeletingId(item.id);
    try {
      await apiRequest(`/api/student/feedback/${item.id}`, { method: 'DELETE' });
      if (selectedId === item.id) setSelectedId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete draft.');
    } finally {
      setDeletingId(null);
    }
  };

  if (activeView === 'submit' || editingDraft) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <FeedbackForm
          defaultDepartment={profile.department}
          defaultAcademicYear={profile.academicYear}
          defaultLanguage={profile.preferredLanguage}
          editingDraft={editingDraft}
          onCancelEdit={() => {
            setEditingDraft(null);
            onNavigate('/student/history');
          }}
          onSuccess={async () => {
            setEditingDraft(null);
            await onRefresh();
          }}
        />
      </div>
    );
  }

  if (activeView === 'history') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              My Feedback History
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Track real-time resolution progress, read administrative responses, and manage saved drafts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/student/submit')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Submit Feedback</span>
          </button>
        </div>

        {/* Status Segmented Filter */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
          {['All', 'Draft', 'Pending', 'Under Review', 'In Progress', 'Resolved'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {actionError && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : filteredList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
            <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-1">
              No feedback entries found
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              {statusFilter === 'All'
                ? 'Submit your first campus report or save a draft to begin tracking resolutions.'
                : `You have no feedback items in "${statusFilter}" status.`}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/student/submit')}
              className="px-4 py-2 bg-[#3525cd] text-white text-sm font-semibold rounded-lg hover:bg-[#2c1eb3]"
            >
              Submit First Feedback
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredList.map((item) => {
              const isDraft = canStudentModifyFeedback(item.status);
              const isExpanded = selectedId === item.id;
              const currentStepIdx = TRACKER_STEPS.indexOf(
                item.status as (typeof TRACKER_STEPS)[number],
              );

              return (
                <article
                  key={item.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                          {item.feedbackCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.department}</span>
                        <span aria-hidden="true">·</span>
                        <span className={priorityColorClass(item.priority)}>{item.priority} Priority</span>
                        {item.isAnonymous && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#712ae2] dark:text-violet-400 font-medium">
                              <Lock className="w-3 h-3" /> Anonymous
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.description || 'No description added yet (saved draft).'}
                      </p>
                    </div>

                    <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                      <span className={`text-xs font-semibold ${statusColorClass(item.status)}`}>
                        {item.status}
                      </span>
                      <span className="text-xs font-mono-tabular text-slate-400">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>

                      <div className="flex items-center gap-2 mt-1">
                        {isDraft ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingDraft(item)}
                              aria-label={`Edit draft ${item.title}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#3525cd] dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit Draft</span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleDeleteDraft(item)}
                              aria-label={`Delete draft ${item.title}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{deletingId === item.id ? 'Deleting...' : 'Delete'}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedId(isExpanded ? null : item.id)}
                            className="text-xs font-semibold text-[#3525cd] dark:text-indigo-400 hover:underline"
                          >
                            {isExpanded ? 'Hide Tracker' : 'View Resolution Tracker'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Resolution Stepper & Details */}
                  {!isDraft && isExpanded && (
                    <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-5">
                      {/* 4-Step Resolution Progress */}
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                          Feedback Resolution Tracker
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {TRACKER_STEPS.map((step, idx) => {
                            const reached = currentStepIdx >= idx;
                            return (
                              <div
                                key={step}
                                className={`p-3 rounded-lg border text-xs ${
                                  reached
                                    ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-[#3525cd] dark:text-indigo-300 font-semibold'
                                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  {reached ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>{step}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* AI Analysis */}
                      {item.analysis && (
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-[#3525cd] dark:text-indigo-300">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI Summary</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.analysis.sentiment} Sentiment</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.analysis.urgencyLevel} Urgency</span>
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-200">{item.analysis.summary}</p>
                        </div>
                      )}

                      {/* Admin Remarks Timeline */}
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                          Administrative Updates ({item.actions?.length ?? 0})
                        </p>
                        {item.actions && item.actions.length > 0 ? (
                          <div className="space-y-2.5">
                            {item.actions.map((act) => (
                              <div
                                key={act.id}
                                className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                              >
                                <div className="flex flex-wrap justify-between gap-2 font-semibold text-slate-800 dark:text-slate-200">
                                  <span>{act.action}</span>
                                  <span className="font-mono-tabular text-slate-400 font-normal">
                                    {new Date(act.createdAt).toLocaleString()}
                                  </span>
                                </div>
                                {act.remarks && (
                                  <p className="text-slate-600 dark:text-slate-300">{act.remarks}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Awaiting initial review from the {item.assignedDepartment ?? item.department} team.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default: Student Dashboard Overview
  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back, {profile.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Track the resolution status of your campus reports and see how student feedback shapes improvements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/student/submit')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Submit Feedback</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Feedback Submitted</p>
          <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-white mt-2">
            {submittedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {draftsCount} saved {draftsCount === 1 ? 'draft' : 'drafts'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Feedback Under Review</p>
          <p className="text-3xl font-bold font-mono-tabular text-[#712ae2] dark:text-violet-400 mt-2">
            {underReviewCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Pending & active triage</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Resolved Complaints</p>
          <p className="text-3xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-2">
            {resolvedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {submittedCount > 0 ? `${Math.round((resolvedCount / submittedCount) * 100)}% closure rate` : 'No submissions yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Campus Resolution Rate</p>
          <p className="text-3xl font-bold font-mono-tabular text-[#3525cd] dark:text-indigo-400 mt-2">
            {campusSummary ? `${campusSummary.resolutionRate}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {campusSummary ? `${campusSummary.resolvedCount} of ${campusSummary.totalCampusReports} campus reports` : 'Loading...'}
          </p>
        </div>
      </div>

      {/* Campus AI Synthesis & Recent Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#3525cd] dark:text-indigo-400 font-display font-bold text-base">
                <Sparkles className="w-4 h-4" />
                <span>AI Campus Feedback Synthesis</span>
              </div>
              {campusSummary?.updatedAt && (
                <span className="text-xs font-mono-tabular text-slate-400">
                  Updated {new Date(campusSummary.updatedAt).toLocaleDateString()}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {campusSummary?.executiveSummary ??
                'Loading the latest campus-wide AI feedback synthesis...'}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Campus Positive Sentiment:{' '}
              <strong className="font-mono-tabular text-slate-900 dark:text-white">
                {campusSummary ? `${campusSummary.positivePercentage}%` : '—'}
              </strong>
            </span>
            <span>
              Total Analyzed Reports:{' '}
              <strong className="font-mono-tabular text-slate-900 dark:text-white">
                {campusSummary ? campusSummary.totalCampusReports : '—'}
              </strong>
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-3">
            Recent Notifications
          </h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Updates will appear here when you submit feedback or receive an administrative response.
            </p>
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Feedback Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Feedback
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your latest submissions and saved drafts
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/student/history')}
            className="text-xs font-semibold text-[#3525cd] dark:text-indigo-400 hover:underline whitespace-nowrap"
          >
            View All History
          </button>
        </div>

        {loading && feedbackList.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">Loading your feedback...</div>
        ) : filteredList.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              You have not submitted any feedback yet.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/student/submit')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] rounded-lg"
            >
              Submit Your First Feedback
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Feedback & ID</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredList.slice(0, 6).map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-slate-900 dark:text-white">{item.title}</div>
                      <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        {item.feedbackCode}
                        {item.isAnonymous ? ' · Anonymous' : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.department}
                    </td>
                    <td className={`py-3.5 px-4 text-xs whitespace-nowrap ${priorityColorClass(item.priority)}`}>
                      {item.priority}
                    </td>
                    <td className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${statusColorClass(item.status)}`}>
                      {item.status}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
