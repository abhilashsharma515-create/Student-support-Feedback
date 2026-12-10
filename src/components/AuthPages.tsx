import React, { useEffect, useState } from 'react';
import { ArrowLeft, Brain, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import { ACADEMIC_YEARS, DEPARTMENTS } from '../shared/types';

interface AuthPageProps {
  portal: 'student' | 'admin';
  onNavigate: (route: string) => void;
}

export function AuthPage({ portal, onNavigate }: AuthPageProps) {
  const { loginWithGoogle, loginWithCredentials, registerStudent, claimFirstAdmin } = useAuth();
  const [studentTab, setStudentTab] = useState<'login' | 'register'>('login');
  const [needsAdminClaim, setNeedsAdminClaim] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(portal === 'admin');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState<string>('CSE');
  const [academicYear, setAcademicYear] = useState<string>('Year 3 (Junior)');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setStudentTab('login');
    setNeedsAdminClaim(false);
    setHasEnvPasscode(false);

    if (portal === 'admin') {
      setCheckingAdmin(true);
      apiRequest<{ needsClaim: boolean; hasEnvPasscode: boolean }>('/api/auth/admin-status', {
        requireAuth: false,
      })
        .then((res) => {
          if (cancelled) return;
          setNeedsAdminClaim(res.needsClaim);
          setHasEnvPasscode(res.hasEnvPasscode);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Unable to check administrator setup status.');
          }
        })
        .finally(() => {
          if (!cancelled) setCheckingAdmin(false);
        });
    } else {
      setCheckingAdmin(false);
    }

    return () => {
      cancelled = true;
    };
  }, [portal]);

  const handleGoogleAuth = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const profile = await loginWithGoogle(portal);
      onNavigate(profile.role === 'admin' ? '/admin' : '/student');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (portal === 'admin') {
        if (needsAdminClaim) {
          await claimFirstAdmin({ fullName: fullName || 'Campus Administrator', email, password });
          onNavigate('/admin');
        } else {
          await loginWithCredentials({ email, password, portal: 'admin' });
          onNavigate('/admin');
        }
      } else if (studentTab === 'register') {
        await registerStudent({ fullName, email, password, department, academicYear });
        onNavigate('/student');
      } else {
        const profile = await loginWithCredentials({ email, password, portal: 'student' });
        onNavigate(profile.role === 'admin' ? '/admin' : '/student');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] dark:bg-[#0b1120] text-[#191c1d] dark:text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#3525cd] dark:hover:text-indigo-400 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#3525cd] dark:text-indigo-400 font-display font-bold text-lg mb-5">
            {portal === 'admin' ? <ShieldCheck className="w-6 h-6" /> : <Brain className="w-6 h-6" />}
            <span>ScholarFlow AI</span>
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-1.5">
            {portal === 'admin'
              ? needsAdminClaim
                ? 'First-Run Admin Setup'
                : 'Administrator Sign In'
              : studentTab === 'register'
                ? 'Create Student Account'
                : 'Student Portal Sign In'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            {portal === 'admin'
              ? needsAdminClaim
                ? 'Claim administrator credentials to access campus analytics, AI summaries, and feedback triage.'
                : hasEnvPasscode
                  ? 'Sign in with your administrator email and server-configured passcode, or use Google.'
                  : 'Access the campus analytics dashboard, Gemini summariser, and resolution workflow.'
              : studentTab === 'register'
                ? 'Register with your campus email to submit feedback and track resolutions.'
                : 'Sign in to submit feedback, edit drafts, and monitor administrative responses.'}
          </p>

          {portal === 'student' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-6" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={studentTab === 'login'}
                onClick={() => {
                  setStudentTab('login');
                  setError(null);
                }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                  studentTab === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studentTab === 'register'}
                onClick={() => {
                  setStudentTab('register');
                  setError(null);
                }}
                className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                  studentTab === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Register
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleAuth}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.87Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400">
                or use campus email
              </span>
            </div>
          </div>

          {checkingAdmin ? (
            <div className="py-6 text-center text-sm text-slate-500">Checking administrator configuration...</div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {((portal === 'student' && studentTab === 'register') || (portal === 'admin' && needsAdminClaim)) && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={portal === 'admin' ? 'Dr. Meera Kulkarni' : 'Alex Mercer'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd] dark:focus:border-indigo-400"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={portal === 'admin' ? 'admin@college.edu' : 'student@college.edu'}
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd] dark:focus:border-indigo-400"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {portal === 'admin' && needsAdminClaim ? 'Set Admin Password (min 8 chars)' : 'Password'}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={
                    (portal === 'student' && studentTab === 'register') || (portal === 'admin' && needsAdminClaim)
                      ? 8
                      : 1
                  }
                  maxLength={128}
                  autoComplete={
                    (portal === 'student' && studentTab === 'register') || (portal === 'admin' && needsAdminClaim)
                      ? 'new-password'
                      : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd] dark:focus:border-indigo-400"
                />
              </div>

              {portal === 'student' && studentTab === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="auth-dept" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Department
                    </label>
                    <select
                      id="auth-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="auth-year" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Academic Year
                    </label>
                    <select
                      id="auth-year"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#3525cd]"
                    >
                      {ACADEMIC_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
              >
                {portal === 'student' && studentTab === 'register' ? (
                  <UserPlus className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : portal === 'admin'
                      ? needsAdminClaim
                        ? 'Claim & Enter Admin Console'
                        : 'Sign In to Admin Console'
                      : studentTab === 'register'
                        ? 'Create Student Account'
                        : 'Sign In to Student Portal'}
                </span>
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
            {portal === 'admin' ? (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="text-[#3525cd] dark:text-indigo-400 font-medium hover:underline"
              >
                Are you a student? Go to Student Login
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/admin-login')}
                className="text-[#3525cd] dark:text-indigo-400 font-medium hover:underline"
              >
                College administrator? Sign in to Admin Console
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
