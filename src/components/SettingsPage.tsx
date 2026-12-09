import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Moon,
  Pencil,
  Save,
  Shield,
  ShieldCheck,
  Sun,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../lib/api';
import {
  ACADEMIC_YEARS,
  DEPARTMENTS,
  LANGUAGES,
  type AdminAccountSummary,
  type LanguageCode,
} from '../shared/types';

export function SettingsPage() {
  const { profile, updateProfile, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();

  // Profile preferences state
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [department, setDepartment] = useState(profile?.department ?? 'CSE');
  const [academicYear, setAcademicYear] = useState(profile?.academicYear ?? 'Year 3 (Junior)');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    profile?.preferredLanguage ?? 'en',
  );
  const [emailNotifications, setEmailNotifications] = useState(profile?.emailNotifications ?? true);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  // Admin management state (admin-only)
  const [admins, setAdmins] = useState<AdminAccountSummary[]>([]);
  const [envPasscodeActive, setEnvPasscodeActive] = useState(false);
  const [primaryOwnerEmail, setPrimaryOwnerEmail] = useState('');
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);

  // Add / promote admin form
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminDept, setNewAdminDept] = useState<string>('General Administration');
  const [addingAdmin, setAddingAdmin] = useState(false);

  // Inline edit admin credentials state
  const [editingAdminId, setEditingAdminId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const loadAdmins = useCallback(async () => {
    if (profile?.role !== 'admin') return;
    setAdminsLoading(true);
    try {
      const res = await apiRequest<{
        admins: AdminAccountSummary[];
        envPasscodeActive: boolean;
        primaryOwnerEmail: string;
      }>('/api/admin/admins');
      setAdmins(res.admins);
      setEnvPasscodeActive(res.envPasscodeActive);
      setPrimaryOwnerEmail(res.primaryOwnerEmail);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to load administrator list.');
    } finally {
      setAdminsLoading(false);
    }
  }, [profile?.role]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setDepartment(profile.department);
      setAcademicYear(profile.academicYear);
      setPreferredLanguage(profile.preferredLanguage);
      setEmailNotifications(profile.emailNotifications);
    }
  }, [profile]);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);
    setError(null);
    try {
      await updateProfile({
        fullName,
        department,
        academicYear,
        preferredLanguage,
        emailNotifications,
      });
      setSavedMessage('Your account preferences have been saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: profile.hasPassword ? currentPassword : '',
          newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMessage(res.message);
      await refreshProfile();
      if (profile.role === 'admin') {
        void loadAdmins();
      }
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminMessage(null);
    setAddingAdmin(true);
    try {
      const res = await apiRequest<{ admin: AdminAccountSummary; message: string }>('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newAdminName,
          email: newAdminEmail,
          password: newAdminPassword,
          department: newAdminDept,
        }),
      });
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setNewAdminDept('General Administration');
      setAdminMessage(res.message);
      await loadAdmins();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to add administrator.');
    } finally {
      setAddingAdmin(false);
    }
  };

  const startEditingAdmin = (admin: AdminAccountSummary) => {
    setEditingAdminId(admin.id);
    setEditName(admin.fullName);
    setEditEmail(admin.email);
    setEditPassword('');
    setAdminError(null);
    setAdminMessage(null);
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdminId) return;
    setSavingEdit(true);
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await apiRequest<{ message: string; updatedSelf?: unknown }>(
        `/api/admin/admins/${editingAdminId}/credentials`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: editName,
            email: editEmail,
            password: editPassword,
          }),
        },
      );
      setEditingAdminId(null);
      setEditPassword('');
      setAdminMessage(res.message);
      await loadAdmins();
      if (res.updatedSelf) {
        await refreshProfile();
      }
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update administrator credentials.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRevokeAdmin = async (admin: AdminAccountSummary) => {
    setRevokingId(admin.id);
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/admins/${admin.id}`, {
        method: 'DELETE',
      });
      setAdminMessage(res.message);
      await loadAdmins();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to revoke administrator access.');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your profile, password, theme, and{profile.role === 'admin' ? ' administrator login access.' : ' language preferences.'}
        </p>
      </div>

      {/* Appearance Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Appearance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between Light Mode and Dark Mode across all dashboards.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              theme === 'dark'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Dark</span>
          </button>
        </div>
      </div>

      {/* Profile Preferences Form */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Profile & Preferences
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Shield className="w-3.5 h-3.5 text-[#3525cd] dark:text-indigo-400" />
            Role: <strong className="capitalize text-slate-800 dark:text-slate-200">{profile.role}</strong>
          </span>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {savedMessage && (
          <div role="status" className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              id="set-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="set-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              id="set-email"
              type="email"
              disabled
              value={profile.email}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-500 dark:text-slate-400 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="set-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Department
            </label>
            <select
              id="set-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-year" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Academic Year
            </label>
            <select
              id="set-year"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="set-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Default Feedback & AI Summary Language
          </label>
          <select
            id="set-lang"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
            className="w-full sm:w-64 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-[#3525cd] focus:ring-[#3525cd]"
          />
          <span className="text-sm text-slate-700 dark:text-slate-300">
            Receive notifications for feedback status updates, responses, and resolution alerts
          </span>
        </label>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Change / Set Password Form */}
      <form
        onSubmit={handlePasswordChange}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#3525cd] dark:text-indigo-400" />
              <span>{profile.hasPassword ? 'Change Your Password' : 'Set a Login Password'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {profile.hasPassword
                ? 'Update the password you use for email and password sign-in.'
                : 'Add a password to your account so you can also sign in with email and password.'}
            </p>
          </div>
        </div>

        {pwError && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {pwError}
          </div>
        )}
        {pwMessage && (
          <div role="status" className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pwMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {profile.hasPassword && (
            <div className="sm:col-span-2">
              <label htmlFor="pw-current" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Current Password
              </label>
              <input
                id="pw-current"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your current password"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              New Password
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="pw-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Confirm New Password
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
          >
            <KeyRound className="w-4 h-4" />
            <span>{pwSaving ? 'Updating...' : profile.hasPassword ? 'Update Password' : 'Save Password'}</span>
          </button>
        </div>
      </form>

      {/* Admin Access Management Section (Admin Only) */}
      {profile.role === 'admin' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#3525cd] dark:text-indigo-400" />
                <span>Admin Login & Access Management</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add new administrators, update admin login emails or passwords, or revoke admin access.
              </p>
            </div>
          </div>

          {envPasscodeActive && (
            <div className="p-3.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 text-xs text-indigo-900 dark:text-indigo-200">
              An environment <code className="font-mono font-semibold">ADMIN_PASSCODE</code> secret is active in AI Studio Settings &gt; Secrets. Individual admin passwords configured below also work for email sign-in.
            </div>
          )}

          {primaryOwnerEmail && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              Primary Google Sign-In Admin: <strong className="text-slate-900 dark:text-white">{primaryOwnerEmail}</strong>
            </div>
          )}

          {adminError && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {adminError}
            </div>
          )}
          {adminMessage && (
            <div role="status" className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{adminMessage}</span>
            </div>
          )}

          {/* Existing Admin List */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Administrators ({admins.length})
            </h3>

            {adminsLoading ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Loading administrator accounts...</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {admins.map((admin) => {
                  const isSelf = admin.id === profile.id;
                  const isEditing = editingAdminId === admin.id;
                  return (
                    <div key={admin.id} className="p-4 bg-white dark:bg-slate-900">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {admin.fullName}
                            </span>
                            {isSelf && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 rounded">
                                You
                              </span>
                            )}
                            {admin.isPrimaryOwner && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 rounded">
                                Primary Owner
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {admin.hasPassword ? 'Password set' : 'Google / Passcode only'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                            {admin.email} · {admin.department}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingAdminId(null) : startEditingAdmin(admin))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                          >
                            {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                            <span>{isEditing ? 'Cancel' : 'Edit Login'}</span>
                          </button>

                          {!isSelf && !admin.isPrimaryOwner && (
                            <button
                              type="button"
                              disabled={revokingId === admin.id}
                              onClick={() => handleRevokeAdmin(admin)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>{revokingId === admin.id ? 'Revoking...' : 'Revoke'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={handleSaveAdminEdit}
                          className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3"
                        >
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Name
                            </label>
                            <input
                              type="text"
                              required
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              Login Email
                            </label>
                            <input
                              type="email"
                              required
                              disabled={admin.isPrimaryOwner}
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              New Password (optional)
                            </label>
                            <input
                              type="password"
                              minLength={8}
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="Leave blank to keep current"
                              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-3 flex justify-end">
                            <button
                              type="submit"
                              disabled={savingEdit}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingEdit ? 'Saving...' : 'Save Admin Login'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add / Promote Admin Form */}
          <form
            onSubmit={handleAddAdmin}
            className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#3525cd] dark:text-indigo-400" />
                <span>Add New Admin or Promote Existing Account</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Enter an existing user&apos;s email to grant them admin access, or create a new admin email and password.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="admin-add-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  id="admin-add-name"
                  type="text"
                  required
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="Dr. Rajeshwari Nair"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="admin-add-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Admin Email Address
                </label>
                <input
                  id="admin-add-email"
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="dean.academics@college.edu"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="admin-add-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Initial Password
                </label>
                <input
                  id="admin-add-password"
                  type="password"
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Min 8 chars (optional if promoting)"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="admin-add-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Department Scope
                </label>
                <select
                  id="admin-add-dept"
                  value={newAdminDept}
                  onChange={(e) => setNewAdminDept(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={addingAdmin}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{addingAdmin ? 'Adding...' : 'Add / Promote Admin'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
