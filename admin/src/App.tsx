import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import ChannelsPage from './pages/ChannelsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import MetricsPage from './pages/MetricsPage';
import Layout from './components/Layout';
import type { ReactNode } from 'react';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  const { isAuthenticated } = useAuth();

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
        />
        <Route
          path="/dashboard"
          element={<ProtectedRoute><DashboardPage /></ProtectedRoute>}
        />
        <Route
          path="/users"
          element={<ProtectedRoute><UsersPage /></ProtectedRoute>}
        />
        <Route
          path="/channels"
          element={<ProtectedRoute><ChannelsPage /></ProtectedRoute>}
        />
        <Route
          path="/audit-logs"
          element={<ProtectedRoute><AuditLogsPage /></ProtectedRoute>}
        />
        <Route
          path="/metrics"
          element={<ProtectedRoute><MetricsPage /></ProtectedRoute>}
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
