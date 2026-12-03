import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { PortalPanelProvider } from './contexts/PortalPanelContext';
import { PortalPermsProvider } from './contexts/PortalPermsContext';
import Layout from './components/Layout';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const PortalMapPage = lazy(() => import('./pages/MapPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const VehiclesPage = lazy(() => import('./pages/VehiclesPage'));
import { usePortalPerms } from './contexts/PortalPermsContext';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontSize: 13, color: '#888' }}>
      Loading...
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequirePortalFeature({ feature, children }: { feature: 'dashboard' | 'map' | 'vehicles'; children: React.ReactNode }) {
  const { canDo, loading } = usePortalPerms();
  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontSize: 13, color: '#888' }}>Loading...</div>;
  if (canDo(feature, 'view')) return <>{children}</>;
  const fallback = canDo('dashboard', 'view') ? '/dashboard' : canDo('map', 'view') ? '/map' : canDo('vehicles', 'view') ? '/vehicles' : '/login';
  return <Navigate to={fallback} replace />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontSize: 13, color: '#888' }}>Loading...</div>}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<RequirePortalFeature feature="dashboard"><DashboardPage /></RequirePortalFeature>} />
        <Route path="/map" element={<RequirePortalFeature feature="map"><PortalMapPage /></RequirePortalFeature>} />
        <Route path="/vehicles" element={<RequirePortalFeature feature="vehicles"><VehiclesPage /></RequirePortalFeature>} />
        <Route path="*"    element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PortalPermsProvider>
        <PortalPanelProvider>
          <AppRoutes />
        </PortalPanelProvider>
      </PortalPermsProvider>
    </AuthProvider>
  );
}
