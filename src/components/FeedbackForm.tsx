import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Globe, Lock, Paperclip, RotateCcw, Save, Send, Sparkles } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  ACADEMIC_YEARS,
  DEPARTMENTS,
  FEEDBACK_CATEGORIES,
  LANGUAGES,
  PRIORITIES,
  type FeedbackItem,
  type LanguageCode,
} from '../shared/types';
import { validateFeedbackInput } from '../utils/analytics';

interface FeedbackFormProps {
  defaultDepartment: string;
  defaultAcademicYear: string;
  defaultLanguage: LanguageCode;
  editingDraft?: FeedbackItem | null;
  onSuccess: (item: FeedbackItem, isDraft: boolean) => void;
  onCancelEdit?: () => void;
}

export function FeedbackForm({
  defaultDepartment,
  defaultAcademicYear,
  defaultLanguage,
  editingDraft,
  onSuccess,
  onCancelEdit,
}: FeedbackFormProps) {
  const [title, setTitle] = useState(editingDraft?.title ?? '');
  const [description, setDescription] = useState(editingDraft?.description ?? '');
  const [category, setCategory] = useState(editingDraft?.category ?? 'Academics');
  const [department, setDepartment] = useState(editingDraft?.department ?? defaultDepartment);
  const [academicYear, setAcademicYear] = useState(editingDraft?.academicYear ?? defaultAcademicYear);
  const [priority, setPriority] = useState<string>(editingDraft?.priority ?? 'Medium');
  const [language, setLanguage] = useState<LanguageCode>(editingDraft?.language ?? defaultLanguage);
  const [isAnonymous, setIsAnonymous] = useState(editingDraft?.isAnonymous ?? false);
  const [attachmentName, setAttachmentName] = useState<string | null>(editingDraft?.attachmentName ?? null);
  const [attachmentSize, setAttachmentSize] = useState<number | null>(editingDraft?.attachmentSize ?? null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittingMode, setSubmittingMode] = useState<'submit' | 'draft' | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<{
    item: FeedbackItem;
    isDraft: boolean;
    aiStatus?: string;
    aiMessage?: string;
  } | null>(null);

  useEffect(() => {
    if (editingDraft) {
      setTitle(editingDraft.title);
      setDescription(editingDraft.description);
      setCategory(editingDraft.category);
      setDepartment(editingDraft.department);
      setAcademicYear(editingDraft.academicYear);
      setPriority(editingDraft.priority);
      setLanguage(editingDraft.language);
      setIsAnonymous(editingDraft.isAnonymous);
      setAttachmentName(editingDraft.attachmentName);
      setAttachmentSize(editingDraft.attachmentSize);
      setFieldErrors({});
      setServerError(null);
      setSubmittedConfirmation(null);
    }
  }, [editingDraft]);

  const handleReset = () => {
    setTitle('');
    setDescription('');
    setCategory('Academics');
    setDepartment(defaultDepartment);
    setAcademicYear(defaultAcademicYear);
    setPriority('Medium');
    setLanguage(defaultLanguage);
    setIsAnonymous(false);
    setAttachmentName(null);
    setAttachmentSize(null);
    setFieldErrors({});
    setServerError(null);
    setSubmittedConfirmation(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachmentName(file.name);
    setAttachmentSize(file.size);
  };

  const submitPayload = async (isDraft: boolean) => {
    setServerError(null);
    setSubmittedConfirmation(null);

    const validation = validateFeedbackInput(
      { title, description, category, department, academicYear, priority, isAnonymous, language },
      isDraft,
    );
    setFieldErrors(validation.errors);
    if (!validation.valid) return;

    setSubmittingMode(isDraft ? 'draft' : 'submit');
    try {
      let response: { feedback: FeedbackItem; aiStatus?: string; aiMessage?: string };

      if (editingDraft) {
        response = await apiRequest(`/api/student/feedback/${editingDraft.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            description,
            category,
            department,
            academicYear,
            priority,
            language,
            isAnonymous,
            publish: !isDraft,
          }),
        });
      } else {
        response = await apiRequest('/api/student/feedback', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            department,
            academicYear,
            priority,
            language,
            isAnonymous,
            isDraft,
            attachmentName,
            attachmentSize,
          }),
        });
      }

      setSubmittedConfirmation({
        item: response.feedback,
        isDraft,
        aiStatus: response.aiStatus,
        aiMessage: response.aiMessage,
      });

      if (!editingDraft) {
        setTitle('');
        setDescription('');
        setAttachmentName(null);
        setAttachmentSize(null);
        setIsAnonymous(false);
      }

      onSuccess(response.feedback, isDraft);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.errors) setFieldErrors(err.errors);
        setServerError(err.message);
      } else {
        setServerError(err instanceof Error ? err.message : 'Unable to save feedback.');
      }
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-6 mb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {editingDraft ? `Editing Draft ${editingDraft.feedbackCode}` : 'Submit Student Feedback'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Share academic, infrastructure, or campus support feedback. Submitted reports are analyzed by Gemini AI and routed to the appropriate department.
          </p>
        </div>
        {editingDraft && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
          >
            Cancel Editing
          </button>
        )}
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {serverError}
        </div>
      )}

      {submittedConfirmation && (
        <div
          role="status"
          className="mb-6 p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {submittedConfirmation.isDraft
                ? `Draft saved (${submittedConfirmation.item.feedbackCode}). You can edit or submit it anytime from My Feedback History.`
                : `Feedback submitted successfully (${submittedConfirmation.item.feedbackCode})`}
            </span>
          </div>
          <div className="text-xs text-emerald-900/80 dark:text-emerald-200/80 flex flex-wrap gap-x-3 gap-y-1 font-mono-tabular">
            <span>Status: {submittedConfirmation.item.status}</span>
            <span>·</span>
            <span>Submitted: {new Date(submittedConfirmation.item.createdAt).toLocaleString()}</span>
            {submittedConfirmation.item.isAnonymous && (
              <>
                <span>·</span>
                <span>Anonymous Voice Active</span>
              </>
            )}
          </div>
          {submittedConfirmation.item.analysis && (
            <div className="pt-2.5 mt-2.5 border-t border-emerald-200/80 dark:border-emerald-800/60 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#3525cd] dark:text-indigo-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Gemini AI Analysis · {submittedConfirmation.item.analysis.sentiment} (
                  {Math.round(submittedConfirmation.item.analysis.sentimentConfidence * 100)}%) ·{' '}
                  {submittedConfirmation.item.analysis.urgencyLevel} Urgency
                </span>
              </div>
              <p>{submittedConfirmation.item.analysis.summary}</p>
            </div>
          )}
          {submittedConfirmation.aiMessage && (
            <p className="text-xs text-amber-700 dark:text-amber-300 pt-1">{submittedConfirmation.aiMessage}</p>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPayload(false);
        }}
        noValidate
        className="space-y-5"
      >
        <div>
          <label htmlFor="fb-title" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
            Feedback Title <span className="text-red-600">*</span>
          </label>
          <input
            id="fb-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: '' }));
            }}
            placeholder="e.g., Wi-Fi disconnects frequently in Block C classrooms"
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd] dark:focus:border-indigo-400"
          />
          {fieldErrors.title && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{fieldErrors.title}</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="fb-category" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Category <span className="text-red-600">*</span>
            </label>
            <select
              id="fb-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
            >
              {FEEDBACK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {fieldErrors.category && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{fieldErrors.category}</p>}
          </div>

          <div>
            <label htmlFor="fb-department" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Department <span className="text-red-600">*</span>
            </label>
            <select
              id="fb-department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            {fieldErrors.department && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">{fieldErrors.department}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label htmlFor="fb-year" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Academic Year <span className="text-red-600">*</span>
            </label>
            <select
              id="fb-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
            >
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fb-priority" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Priority <span className="text-red-600">*</span>
            </label>
            <select
              id="fb-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fb-language" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
              Feedback Language
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="fb-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="fb-description" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
            Feedback Description <span className="text-red-600">*</span>
          </label>
          <textarea
            id="fb-description"
            rows={5}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: '' }));
            }}
            placeholder="Describe the location, frequency, impact on learning, or suggested improvement (supports English, ಕನ್ನಡ, or हिन्दी)..."
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd] dark:focus:border-indigo-400"
          />
          {fieldErrors.description && (
            <p className="text-xs text-red-600 dark:text-red-400 mt-1">{fieldErrors.description}</p>
          )}
        </div>

        {/* Anonymous Toggle & Attachment */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <label className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#3525cd] focus:ring-[#3525cd]"
            />
            <div className="text-sm">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#712ae2] dark:text-violet-400" />
                <span>Anonymous Submission</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Hides your name and email from ordinary admin views while still letting you track status updates.
              </p>
            </div>
          </label>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                <span>Optional Attachment</span>
              </div>
              {attachmentName ? (
                <p className="text-xs text-[#3525cd] dark:text-indigo-300 truncate mt-0.5 flex items-center gap-1">
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate">{attachmentName}</span>
                  {attachmentSize ? ` (${Math.max(1, Math.round(attachmentSize / 1024))} KB)` : ''}
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attach a photo, PDF, or lab screenshot reference.
                </p>
              )}
            </div>
            <label className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
              <span>{attachmentName ? 'Replace' : 'Choose File'}</span>
              <input type="file" onChange={handleFileChange} className="hidden" />
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={submittingMode !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Form</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => submitPayload(true)}
              disabled={submittingMode !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{submittingMode === 'draft' ? 'Saving Draft...' : 'Save as Draft'}</span>
            </button>

            <button
              type="submit"
              disabled={submittingMode !== null}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{submittingMode === 'submit' ? 'Submitting & Analyzing...' : 'Submit Feedback'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
