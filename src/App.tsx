import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import MembersPage from './pages/MembersPage';
import MembershipsPage from './pages/MembershipsPage';
import PaymentsPage from './pages/PaymentsPage';
import LockersSeatsPage from './pages/LockersSeatsPage';
import AttendancePage from './pages/AttendancePage';
import QrCheckinPage from './pages/QrCheckinPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060B16] text-slate-200 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-red-500/40 bg-[#0B1222] p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-red-300">24SevenLibrary ERP Recovery</h2>
            <p className="text-xs text-slate-400">{this.state.message}</p>
            <button
              onClick={() => window.location.assign('/')}
              className="btn-primary w-full"
            >
              Reload ERP
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <HashRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/qr-checkin" element={<QrCheckinPage />} />
              <Route path="/" element={<AppShell><DashboardPage /></AppShell>} />
              <Route path="/members" element={<AppShell><MembersPage /></AppShell>} />
              <Route path="/memberships" element={<AppShell><MembershipsPage /></AppShell>} />
              <Route path="/payments" element={<AppShell><PaymentsPage /></AppShell>} />
              <Route path="/lockers-seats" element={<AppShell><LockersSeatsPage /></AppShell>} />
              <Route path="/attendance" element={<AppShell><AttendancePage /></AppShell>} />
              <Route path="/notifications" element={<AppShell><NotificationsPage /></AppShell>} />
              <Route path="/settings" element={<AppShell><SettingsPage /></AppShell>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </AuthProvider>
      </ToastProvider>
    </AppErrorBoundary>
  );
}
