import { AppState, type AppStateStatus } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../auth/AuthProvider';
import { syncPushRegistration } from '../lib/pushNotifications';
import {
  enqueueMobileScreenEvent, flushMobileScreenEvents, getMobileInstallationId,
  registerMobileAppInstall,
  type MobileScreenEvent,
} from '../lib/mobileAppTracking';

function screenKey(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/map') return 'map';
  if (path === '/dashboard') return 'dashboard';
  if (path === '/vehicles') return 'vehicles';
  if (/^\/vehicle\/[^/]+\/history$/.test(path)) return 'vehicle_history';
  if (/^\/vehicle\/[^/]+\/replay$/.test(path)) return 'vehicle_replay';
  if (/^\/vehicle\/[^/]+\/alerts$/.test(path)) return 'vehicle_alerts';
  if (/^\/vehicle\/[^/]+$/.test(path)) return 'vehicle_detail';
  if (path === '/alerts') return 'alerts';
  if (path === '/reports') return 'reports';
  if (path === '/maintenance') return 'maintenance';
  if (path === '/offline-map') return 'offline_maps';
  if (path === '/share-links') return 'share_links';
  if (path === '/alert-rule') return 'alert_rule';
  if (path === '/command-center') return 'command_center';
  if (path === '/more') return 'more';
  if (path === '/notifications') return 'notifications';
  if (/^\/(?:notification|notifications)\/[^/]+$/.test(path)) return 'notification_detail';
  if (path === '/users') return 'users';
  if (path === '/settings') return 'settings';
  if (path === '/device-health') return 'device_health';
  if (path === '/behavior') return 'behavior';
  if (path === '/geofences') return 'geofences';
  if (path === '/pois') return 'pois';
  if (path === '/support') return 'support';
  if (path === '/scan') return 'scan';
  return 'other';
}

export default function MobileUsageTracker() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);
  const [installationId, setInstallationId] = useState<string | null>(null);
  const [trackingOwner, setTrackingOwner] = useState<string | null>(null);
  const visit = useRef<{ userId: string; screenKey: string; startedAt: Date; startedMs: number } | null>(null);
  const flushInProgress = useRef(false);
  const previousAppState = useRef(appState);
  useEffect(() => {
    if (loading || !user?.id || !user.role.startsWith('client_')) {
      setTrackingOwner(null);
      setInstallationId(null);
      return;
    }
    setTrackingOwner(null);
    setInstallationId(null);
    let alive = true;
    void (async () => {
      const id = await getMobileInstallationId(user.id);
      await registerMobileAppInstall(id, user.id);
      if (!alive) return;
      setInstallationId(id);
      setTrackingOwner(user.id);
      await flushMobileScreenEvents(user.id, id).catch(() => {});
      await syncPushRegistration(false).catch(() => 'registration_failed');
    })().catch(() => {});
    return () => { alive = false; };
  }, [loading, user?.id, user?.role]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const wasAppState = previousAppState.current;
    previousAppState.current = appState;
    if (wasAppState === 'active' || appState !== 'active' || !user?.id || trackingOwner !== user.id || !installationId || flushInProgress.current) return;
    let alive = true;
    void (async () => {
      flushInProgress.current = true;
      await registerMobileAppInstall(installationId, user.id);
      if (alive) await flushMobileScreenEvents(user.id, installationId);
      if (alive) await syncPushRegistration(false).catch(() => 'registration_failed');
    })().catch(() => {});
    return () => { alive = false; flushInProgress.current = false; };
  }, [appState, user?.id, trackingOwner, installationId]);

  useEffect(() => {
    if (!user?.id || trackingOwner !== user.id || !installationId || appState !== 'active') return;
    const current = { userId: user.id, screenKey: screenKey(pathname), startedAt: new Date(), startedMs: Date.now() };
    visit.current = current;
    return () => {
      if (visit.current !== current) return;
      visit.current = null;
      const endedAt = new Date();
      const durationSeconds = Math.floor((endedAt.getTime() - current.startedMs) / 1000);
      if (durationSeconds < 2) return;
      const event: MobileScreenEvent = {
        eventId: Crypto.randomUUID(),
        screenKey: current.screenKey,
        startedAt: current.startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        durationSeconds,
      };
      void enqueueMobileScreenEvent(current.userId, event).then(async () => {
        if (flushInProgress.current) return;
        flushInProgress.current = true;
        try { await flushMobileScreenEvents(current.userId, installationId); } catch { /* queued locally for the next foreground session */ }
        finally { flushInProgress.current = false; }
      }).catch(() => {});
    };
  }, [user?.id, trackingOwner, installationId, pathname, appState]);

  useEffect(() => {
    if (!user?.id || trackingOwner !== user.id || !installationId || appState !== 'active' || flushInProgress.current) return;
    flushInProgress.current = true;
    void registerMobileAppInstall(installationId, user.id).then(() => flushMobileScreenEvents(user.id, installationId))
      .catch(() => {}).finally(() => { flushInProgress.current = false; });
  }, [appState, trackingOwner, installationId, user?.id]);

  return null;
}
