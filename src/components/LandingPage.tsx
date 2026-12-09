import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquareText,
  Moon,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface PublicStats {
  totalFeedback: number;
  resolvedCount: number;
  resolutionRate: number;
  positiveRate: number;
  departmentCount: number;
}

interface LandingPageProps {
  onNavigate: (route: string) => void;
}

const FEATURES = [
  {
    title: 'AI-Powered Summarisation',
    description:
      'Distills hundreds of individual student submissions into concise executive briefs, department digests, and practical administrative actions.',
    icon: Sparkles,
    span: 'lg:col-span-2',
  },
  {
    title: 'Anonymous Feedback',
    description:
      'Protects student identity on sensitive reports by separating ownership records from ordinary administrative views.',
    icon: Lock,
    span: 'lg:col-span-1',
  },
  {
    title: 'Sentiment Analysis',
    description:
      'Classifies every submission as Positive, Negative, or Neutral with confidence scoring to track campus satisfaction over time.',
    icon: MessageSquareText,
    span: 'lg:col-span-1',
  },
  {
    title: 'Smart Issue Detection',
    description:
      'Automatically clusters recurring complaints across classrooms, labs, and hostels while flagging safety concerns for immediate human review.',
    icon: SearchCheck,
    span: 'lg:col-span-2',
  },
  {
    title: 'Department-Wise Analytics',
    description:
      'Breaks down complaint volume, priority levels, and problem heatmaps by academic department and campus facility.',
    icon: BarChart3,
    span: 'lg:col-span-2',
  },
  {
    title: 'Real-Time Feedback Tracking',
    description:
      'Keeps students notified as reports move from Pending to Under Review, In Progress, and Resolved with transparent administrative remarks.',
    icon: Clock,
    span: 'lg:col-span-1',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Students submit feedback',
    description: 'Share issues or appreciation securely in English, Kannada, or Hindi with optional anonymity.',
  },
  {
    num: '02',
    title: 'AI analyses feedback',
    description: 'Gemini evaluates sentiment, category, urgency signals, and drafts a concise summary.',
  },
  {
    num: '03',
    title: 'Common problems are identified',
    description: 'Similar reports from multiple students are grouped into recurring issue clusters.',
  },
  {
    num: '04',
    title: 'College administrators receive actionable insights',
    description: 'Department heads review structured summaries, heatmaps, and practical recommendations.',
  },
  {
    num: '05',
    title: 'Administrators track resolutions',
    description: 'Status updates and remarks close the loop and notify students in real time.',
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [modalDoc, setModalDoc] = useState<'privacy' | 'contact' | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/public/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (mounted && data && typeof data.totalFeedback === 'number') {
          setStats(data);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#f8f9fa] dark:bg-[#0b1120] text-[#191c1d] dark:text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#f8f9fa]/90 dark:bg-[#0b1120]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#3525cd] dark:text-indigo-400 whitespace-nowrap shrink-0 font-display"
          >
            <Brain className="w-6 h-6" aria-hidden="true" />
            <span>ScholarFlow AI</span>
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#about" className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin-login')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-sm font-medium text-[#3525cd] dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Admin Login
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative pt-16 pb-20 sm:pt-24 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-xs font-medium text-[#3525cd] dark:text-indigo-400 tracking-wide mb-4">
              Student Support Feedback Summariser · Built for Higher Education
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08] text-slate-900 dark:text-white [text-wrap:balance] mb-6">
              Your Voice Matters. We Make It Heard.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto mb-10">
              An intelligent student feedback platform that transforms student opinions into actionable insights.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-16">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin-login')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4 text-[#712ae2] dark:text-violet-400" />
                <span>Admin Login</span>
              </button>
            </div>
          </div>

          {/* Live Campus Metrics Preview Strip (Real PostgreSQL Counts) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-6 mb-6 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Live Campus Feedback Snapshot
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Real-time metrics aggregated directly from submitted campus feedback.
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                Real-Time Campus Insights
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-5 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Submitted Reports Analyzed
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                  {stats ? stats.totalFeedback : '—'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                  Across {stats ? stats.departmentCount : '—'} active academic departments
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-5 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Positive Sentiment Share
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-[#712ae2] dark:text-violet-400">
                  {stats ? `${stats.positiveRate}%` : '—'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                  Evaluated with confidence scoring & urgency triage
                </p>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-5 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Resolved Issues
                </p>
                <p className="text-3xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                  {stats ? `${stats.resolvedCount} / ${stats.totalFeedback}` : '—'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                  {stats ? `${stats.resolutionRate}% verified closure rate` : 'Loading live metrics...'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section (Asymmetric Bento Grid) */}
        <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-200/80 dark:border-slate-800">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-[#3525cd] dark:text-indigo-400 mb-2">
              Platform Capabilities
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Built for institutional clarity, student privacy, and measurable resolution
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className={`${feat.span} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 hover:border-[#3525cd]/50 dark:hover:border-indigo-500/60 transition-colors`}
                >
                  <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-[#3525cd] dark:text-indigo-400 flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-100/70 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800"
        >
          <div className="max-w-7xl mx-auto">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-semibold text-[#3525cd] dark:text-indigo-400 mb-2">
                End-to-End Resolution Workflow
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                How ScholarFlow AI turns student voices into campus improvements
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
              {STEPS.map((step) => (
                <div
                  key={step.num}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono-tabular text-xs font-semibold text-[#3525cd] dark:text-indigo-400">
                      {step.num}.
                    </span>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-2 mb-2">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
          <div className="bg-[#3525cd] dark:bg-indigo-900 text-white rounded-2xl p-8 sm:p-14 text-center">
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight mb-4 [text-wrap:balance]">
              Ready to close the feedback loop on your campus?
            </h2>
            <p className="text-indigo-100 text-base max-w-xl mx-auto mb-8">
              Submit feedback as a student or inspect department-wise AI summaries and resolution queues from the admin dashboard.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="px-6 py-3 bg-white text-[#3525cd] font-semibold text-sm rounded-lg hover:bg-indigo-50 transition-colors whitespace-nowrap"
              >
                Open Student Portal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin-login')}
                className="px-6 py-3 bg-indigo-800/70 hover:bg-indigo-800 text-white font-semibold text-sm rounded-lg border border-indigo-400/40 transition-colors whitespace-nowrap"
              >
                Administrator Console
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="about" className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 font-display font-bold text-lg text-[#3525cd] dark:text-indigo-400 mb-2">
              <Brain className="w-5 h-5" aria-hidden="true" />
              <span>ScholarFlow AI</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Student Support Feedback Summariser helping institutions collect, analyze, and resolve campus feedback with multilingual Gemini AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#about" className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors">
              About
            </a>
            <a href="#features" className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors">
              Features
            </a>
            <button
              type="button"
              onClick={() => setModalDoc('contact')}
              className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setModalDoc('privacy')}
              className="hover:text-[#3525cd] dark:hover:text-indigo-400 transition-colors"
            >
              Privacy Policy
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            © {new Date().getFullYear()} ScholarFlow AI. All rights reserved.
          </p>
        </div>
      </footer>

      {/* Privacy Policy & Contact Modal */}
      {modalDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 id="footer-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {modalDoc === 'privacy' ? 'Privacy & Anonymity Policy' : 'Campus Support Contact'}
              </h3>
              <button
                type="button"
                onClick={() => setModalDoc(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {modalDoc === 'privacy' ? (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Anonymous Identity Isolation:</strong> Anonymous submissions store a null student reference in the feedback table so ordinary administrative views never display your name or email.
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>PII Redaction Before AI Analysis:</strong> Email addresses, phone numbers, and student IDs are automatically stripped before text is sent to Gemini for summarisation.
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Human Oversight on Urgent Reports:</strong> Safety or harassment concerns are flagged for immediate human review and are never auto-dismissed by AI.
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  For campus deployment inquiries, department onboarding, or student support escalation, contact the Student Affairs Technology Office:
                </p>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono-tabular text-xs space-y-1">
                  <div>Email: support@scholarflow.edu</div>
                  <div>Office Hours: Mon–Fri, 9:00 AM – 5:30 PM</div>
                  <div>Emergency Campus Helpline: Ext. 4400 (24/7)</div>
                </div>
              </div>
            )}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setModalDoc(null)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
