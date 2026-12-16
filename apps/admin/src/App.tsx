import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import type { UserRole } from '@yotrack/types';
import Layout from './components/Layout';
import Spinner from './components/Spinner';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const ClientsPage = lazy(() => import('./pages/ClientsPage'));
const ClientDetailPage = lazy(() => import('./pages/ClientDetailPage'));
const VehiclesPage = lazy(() => import('./pages/VehiclesPage'));
const DevicesPage = lazy(() => import('./pages/DevicesPage'));
const DeviceHealthPage = lazy(() => import('./pages/DeviceHealthPage'));
const TelemetryPage = lazy(() => import('./pages/TelemetryPage'));
const RoleAccessPage = lazy(() => import('./pages/RoleAccessPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SetupGuidePage = lazy(() => import('./pages/SetupGuidePage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ClientUsersPage = lazy(() => import('./pages/ClientUsersPage'));
const DriverBehaviorPage = lazy(() => import('./pages/DriverBehaviorPage'));
const MaintenancePage = lazy(() => import('./pages/MaintenancePage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const ClientStatementsPage = lazy(() => import('./pages/ClientStatementsPage'));
const OrgBillingPage = lazy(() => import('./pages/OrgBillingPage'));
const CommandCenterPage = lazy(() => import('./pages/CommandCenterPage'));
import { OrgRolePermsProvider } from './contexts/OrgRolePermsContext';
import { InternalRolePermsProvider, useInternalRolePerms } from './contexts/InternalRolePermsContext';
import { ToastProvider } from './contexts/ToastContext';
const LiveSharePage = lazy(() => import('./pages/LiveSharePage'));
const AirlinesPage = lazy(() => import('./pages/AirlinesPage'));
const AirlineDutySheetsPage = lazy(() => import('./pages/AirlineDutySheetsPage'));
const AirlineFlightsPage = lazy(() => import('./pages/AirlineFlightsPage'));
const PushNotificationsPage = lazy(() => import('./pages/PushNotificationsPage'));
const AppTrackingPage = lazy(() => import('./pages/AppTrackingPage'));
const ServerPage = lazy(() => import('./pages/ServerPage'));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner style={{ height: '100vh' }} />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RoleRoute({ page, children }: { page: string; children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const { loading, can } = useInternalRolePerms();
  const role = (user?.role ?? 'client_user') as UserRole;
  if (loading) return <Spinner style={{ height: '100vh' }} />;
  const airlinePage = page === 'airlines'
    ? (location.pathname.includes('/duty-sheets') ? 'airlines.duty-sheets'
      : location.pathname.includes('/flights') ? 'airlines.flights'
      : location.pathname.includes('/dashboard') ? 'airlines.dashboard'
      : location.pathname.includes('/crew') ? 'airlines.crew'
        : location.pathname.includes('/vehicles') ? 'airlines.vehicles'
          : location.pathname.includes('/trips') ? 'airlines.trips'
            : location.pathname.includes('/settings') ? 'airlines.settings' : 'airlines.clients')
    : page;
  const allowed = page === 'airlines'
    ? can(role, airlinePage, 'view')
    : page === 'settings'
      ? ['settings.cities', 'settings.notifications', 'settings.website', 'settings.app', 'notification-sounds'].some(key => can(role, key, 'view'))
      : can(role, page, 'view');
  if (!allowed) return <div style={{ padding: 32, color: 'var(--text)' }}>You do not have permission to access this page.</div>;
  return <>{children}</>;
}

function SettingsRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { loading, can } = useInternalRolePerms();
  const role = (user?.role ?? 'client_user') as UserRole;
  if (loading) return <Spinner style={{ height: '100vh' }} />;
  if (!['settings.cities', 'settings.notifications', 'settings.website', 'settings.app', 'notification-sounds'].some(key => can(role, key, 'view'))) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner style={{ height: '100vh' }} />;

  return (
    <ToastProvider>
    <Suspense fallback={<Spinner style={{ height: '100vh' }} />}>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/live/:token" element={<LiveSharePage />} />

      <Route element={<RequireAuth><InternalRolePermsProvider><OrgRolePermsProvider><Layout /></OrgRolePermsProvider></InternalRolePermsProvider></RequireAuth>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<RoleRoute page="dashboard"><DashboardPage /></RoleRoute>} />
        <Route path="/clients" element={<RoleRoute page="clients"><ClientsPage /></RoleRoute>} />
        <Route path="/clients/:id" element={<RoleRoute page="clients.details"><ClientDetailPage /></RoleRoute>} />
        <Route path="/customers" element={<Navigate to="/clients" replace />} />
        <Route path="/customers/:id" element={<Navigate to="/clients" replace />} />
        <Route path="/organizations" element={<Navigate to="/clients" replace />} />
        <Route path="/vehicles" element={<RoleRoute page="vehicles"><VehiclesPage /></RoleRoute>} />
        <Route path="/maintenance" element={<RoleRoute page="maintenance"><MaintenancePage /></RoleRoute>} />
        <Route path="/devices" element={<RoleRoute page="devices"><DevicesPage /></RoleRoute>} />
        <Route path="/device-health" element={<RoleRoute page="device-health"><DeviceHealthPage /></RoleRoute>} />
        <Route path="/telemetry" element={<RoleRoute page="telemetry"><TelemetryPage /></RoleRoute>} />
        <Route path="/map" element={<RoleRoute page="map"><MapPage /></RoleRoute>} />
        <Route path="/command-center" element={<RoleRoute page="command-center"><CommandCenterPage /></RoleRoute>} />
        <Route path="/airlines/duty-sheets" element={<RoleRoute page="airlines"><AirlineDutySheetsPage /></RoleRoute>} />
        <Route path="/airlines/flights" element={<RoleRoute page="airlines"><AirlineFlightsPage /></RoleRoute>} />
        <Route path="/airlines/*" element={<RoleRoute page="airlines"><AirlinesPage /></RoleRoute>} />
        <Route path="/client-users" element={<RoleRoute page="client-users"><ClientUsersPage /></RoleRoute>} />
        <Route path="/driver-behavior" element={<RoleRoute page="driver-behavior"><DriverBehaviorPage /></RoleRoute>} />
        <Route path="/users" element={<RoleRoute page="users"><UsersPage /></RoleRoute>} />
        <Route path="/roles" element={<RoleRoute page="roles"><RoleAccessPage /></RoleRoute>} />
        <Route path="/audit-logs" element={<RoleRoute page="audit-logs"><AuditLogsPage /></RoleRoute>} />
        <Route path="/push-notifications" element={<RoleRoute page="push-notifications"><PushNotificationsPage /></RoleRoute>} />
        <Route path="/app-tracking" element={<RoleRoute page="app-tracking"><AppTrackingPage /></RoleRoute>} />
        <Route path="/server-operations" element={<RoleRoute page="server-operations"><ServerPage /></RoleRoute>} />
        <Route path="/push-notifications/campaigns/:campaignId" element={<RoleRoute page="push-notifications"><PushNotificationsPage /></RoleRoute>} />
        <Route path="/reports" element={<RoleRoute page="reports"><ReportsPage /></RoleRoute>} />
        <Route path="/setup" element={<RoleRoute page="setup"><SetupGuidePage /></RoleRoute>} />
        <Route path="/financial/pricing" element={<RoleRoute page="financial-pricing"><PricingPage /></RoleRoute>} />
        <Route path="/financial/statements" element={<RoleRoute page="financial-statements"><ClientStatementsPage /></RoleRoute>} />
        <Route path="/financial/billing" element={<RoleRoute page="financial-billing"><OrgBillingPage /></RoleRoute>} />
        <Route path="/settings" element={<SettingsRoute><SettingsPage /></SettingsRoute>} />
        <Route path="/settings/notifications" element={<SettingsRoute><RoleRoute page="notification-sounds"><SettingsPage /></RoleRoute></SettingsRoute>} />
        <Route path="/notification-sounds" element={<RoleRoute page="notification-sounds"><Navigate to="/settings/notifications" replace /></RoleRoute>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
    </Suspense>
    </ToastProvider>
  );
}
