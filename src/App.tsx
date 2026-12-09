import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  History,
  LayoutDashboard,
  MessageSquarePlus,
  Settings,
  Sparkles,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { apiRequest, downloadAuthenticatedCsv } from './lib/api';
import type {
  AiReportRecord,
  AnalyticsSummary,
  DashboardFilters,
  FeedbackItem,
  IssueGroupRecord,
  NotificationItem,
} from './shared/types';
import { computeAnalyticsSummary } from './utils/analytics';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPages';
import { WorkspaceShell, type NavItem } from './components/WorkspaceShell';
import { StudentPortal } from './components/StudentPortal';
import { AdminDashboard } from './components/AdminDashboard';
import { FeedbackManagement } from './components/FeedbackManagement';
import { AiSummariserView } from './components/AiSummariserView';
import { SettingsPage } from './components/SettingsPage';

const DEFAULT_FILTERS: DashboardFilters = {
  dateRange: 'all',
  department: 'All',
  category: 'All',
  sentiment: 'All',
  priority: 'All',
  status: 'All',
  search: '',
};

function AppRouter() {
  const { profile, loading: authLoading, geminiConfigured: authGeminiFlag, logout } = useAuth();
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');

  const [studentFeedback, setStudentFeedback] = useState<FeedbackItem[]>([]);
  const [campusSummary, setCampusSummary] = useState<{
    executiveSummary: string;
    updatedAt: string | null;
    totalCampusReports: number;
    positivePercentage: number;
    resolvedCount: number;
    resolutionRate: number;
  } | null>(null);

  const [adminFeedback, setAdminFeedback] = useState<FeedbackItem[]>([]);
  const [aiReports, setAiReports] = useState<AiReportRecord[]>([]);
  const [issueClusters, setIssueClusters] = useState<IssueGroupRecord[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(authGeminiFlag);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [studentSearch, setStudentSearch] = useState('');
  const [dataLoading, setDataLoading] = useState(false);

  const navigate = useCallback((nextRoute: string) => {
    setRoute(nextRoute);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!profile) return;
    setDataLoading(true);
    try {
      const notifRes = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(notifRes.notifications);

      if (profile.role === 'admin') {
        const [fbRes, aiRes] = await Promise.all([
          apiRequest<{
            feedback: FeedbackItem[];
            analytics: AnalyticsSummary;
            geminiConfigured: boolean;
          }>('/api/admin/feedback'),
          apiRequest<{
            reports: AiReportRecord[];
            clusters: IssueGroupRecord[];
            geminiConfigured: boolean;
          }>('/api/admin/ai/reports'),
        ]);
        setAdminFeedback(fbRes.feedback);
        setAiReports(aiRes.reports);
        setIssueClusters(aiRes.clusters);
        setGeminiConfigured(fbRes.geminiConfigured && aiRes.geminiConfigured);
      } else {
        const [fbRes, summaryRes] = await Promise.all([
          apiRequest<{ feedback: FeedbackItem[] }>('/api/student/feedback'),
          apiRequest<{
            executiveSummary: string;
            updatedAt: string | null;
            totalCampusReports: number;
            positivePercentage: number;
            resolvedCount: number;
            resolutionRate: number;
          }>('/api/student/campus-summary'),
        ]);
        setStudentFeedback(fbRes.feedback);
        setCampusSummary(summaryRes);
      }
    } catch (err) {
      // Ignore expected 401 when a user signs out while a background refresh is in flight
      if (err instanceof Error && 'status' in err && (err as { status?: number }).status === 401) {
        return;
      }
      console.error('Failed to load workspace data:', err);
    } finally {
      setDataLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile) {
      loadWorkspaceData();
    }
  }, [profile, loadWorkspaceData]);

  // Keep authenticated users inside their portal when hitting login routes
  useEffect(() => {
    if (authLoading) return;
    if (profile && (route === '/login' || route === '/admin-login')) {
      navigate(profile.role === 'admin' ? '/admin' : '/student');
    }
  }, [authLoading, profile, route, navigate]);

  const handleMarkNotificationRead = async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    } catch {
      // Ignore transient mark-read failure
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
    } catch {
      // Ignore transient mark-read failure
    }
  };

  const handleLogout = async () => {
    await logout();
    setStudentFeedback([]);
    setAdminFeedback([]);
    setNotifications([]);
    navigate('/');
  };

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedCsv(
        '/api/admin/feedback/export.csv',
        `scholarflow-feedback-${new Date().toISOString().slice(0, 10)}.csv`,
      );
    } catch (err) {
      console.error('CSV export error:', err);
    }
  };

  const adminAnalytics = useMemo(() => computeAnalyticsSummary(adminFeedback), [adminFeedback]);

  // Public landing page renders immediately without blocking on auth check
  if (route === '/') {
    return <LandingPage onNavigate={navigate} />;
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] dark:bg-[#0b1120] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading ScholarFlow AI...
        </div>
      </div>
    );
  }

  if (route === '/login') {
    return <AuthPage portal="student" onNavigate={navigate} />;
  }
  if (route === '/admin-login') {
    return <AuthPage portal="admin" onNavigate={navigate} />;
  }

  // Protected route gate
  if (!profile) {
    return (
      <AuthPage
        portal={route.startsWith('/admin') ? 'admin' : 'student'}
        onNavigate={navigate}
      />
    );
  }

  // Admin Portal Shell
  if (profile.role === 'admin' && (route.startsWith('/admin') || route === '/settings')) {
    const adminNav: NavItem[] = [
      { id: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard },
      { id: '/admin/feedback', label: 'Feedback Management', icon: ClipboardList },
      { id: '/admin/ai-summariser', label: 'AI Feedback Summariser', icon: Sparkles },
      { id: '/admin/analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { id: '/settings', label: 'Settings', icon: Settings },
    ];

    return (
      <WorkspaceShell
        profile={profile}
        portalLabel="Admin Console"
        navItems={adminNav}
        activeRoute={route}
        onNavigate={navigate}
        onLogout={handleLogout}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllRead}
        searchQuery={filters.search}
        onSearchChange={(q) => setFilters((prev) => ({ ...prev, search: q }))}
      >
        {route === '/admin/feedback' ? (
          <FeedbackManagement
            feedbackList={adminFeedback}
            filters={filters}
            onFiltersChange={setFilters}
            onExportCsv={handleExportCsv}
            onRefresh={loadWorkspaceData}
            loading={dataLoading}
          />
        ) : route === '/admin/ai-summariser' ? (
          <AiSummariserView
            reports={aiReports}
            clusters={issueClusters}
            feedbackList={adminFeedback}
            analytics={adminAnalytics}
            geminiConfigured={geminiConfigured}
            onReportGenerated={(report, clusters) => {
              setAiReports((prev) => [report, ...prev]);
              setIssueClusters(clusters);
            }}
            onNavigate={navigate}
          />
        ) : route === '/admin/analytics' ? (
          <AdminDashboard
            mode="analytics"
            feedbackList={adminFeedback}
            latestReport={aiReports[0] ?? null}
            filters={filters}
            onFiltersChange={setFilters}
            onExportCsv={handleExportCsv}
            onNavigate={navigate}
            loading={dataLoading}
          />
        ) : route === '/settings' ? (
          <SettingsPage />
        ) : (
          <AdminDashboard
            mode="dashboard"
            feedbackList={adminFeedback}
            latestReport={aiReports[0] ?? null}
            filters={filters}
            onFiltersChange={setFilters}
            onExportCsv={handleExportCsv}
            onNavigate={navigate}
            loading={dataLoading}
          />
        )}
      </WorkspaceShell>
    );
  }

  // Student Portal Shell (students trying to visit /admin are cleanly redirected to /student)
  const studentNav: NavItem[] = [
    { id: '/student', label: 'Student Dashboard', icon: LayoutDashboard },
    { id: '/student/submit', label: 'Submit Feedback', icon: MessageSquarePlus },
    { id: '/student/history', label: 'My Feedback History', icon: History },
    { id: '/settings', label: 'Settings', icon: Settings },
  ];

  const effectiveStudentRoute =
    route === '/student/submit' || route === '/student/history' || route === '/settings'
      ? route
      : '/student';

  return (
    <WorkspaceShell
      profile={profile}
      portalLabel="Student Hub"
      navItems={studentNav}
      activeRoute={effectiveStudentRoute}
      onNavigate={navigate}
      onLogout={handleLogout}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      onMarkAllRead={handleMarkAllRead}
      searchQuery={studentSearch}
      onSearchChange={setStudentSearch}
      sidebarFooter={
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Have something to report?</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Submit anonymously or track live department updates.
          </p>
          <button
            type="button"
            onClick={() => navigate('/student/submit')}
            className="w-full py-2 text-xs font-semibold text-white bg-[#3525cd] hover:bg-[#2c1eb3] dark:bg-indigo-600 rounded-lg transition-colors"
          >
            New Feedback
          </button>
        </div>
      }
    >
      {effectiveStudentRoute === '/settings' ? (
        <SettingsPage />
      ) : (
        <StudentPortal
          profile={profile}
          activeView={
            effectiveStudentRoute === '/student/submit'
              ? 'submit'
              : effectiveStudentRoute === '/student/history'
                ? 'history'
                : 'dashboard'
          }
          feedbackList={studentFeedback}
          campusSummary={campusSummary}
          notifications={notifications}
          searchQuery={studentSearch}
          loading={dataLoading}
          onNavigate={navigate}
          onRefresh={loadWorkspaceData}
        />
      )}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
