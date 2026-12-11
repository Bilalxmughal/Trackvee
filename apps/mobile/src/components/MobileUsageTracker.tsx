import { AppState, type AppStateStatus, DeviceEventEmitter, Alert } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../auth/AuthProvider';
import { syncPushRegistration } from '../lib/pushNotifications';
import {
  enqueueMobileScreenEvent, flushMobileScreenEvents, getMobileInstallationId,
  MOBILE_USAGE_CONSENT_EVENT,
  getMobileUsageConsent, registerMobileAppInstall, retryMobileUsageConsentRevocation, setMobileUsageConsent,
  type MobileScreenEvent, type MobileUsageConsent,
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
  const [consent, setConsent] = useState<MobileUsageConsent | null>(null);
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);
  const [installationId, setInstallationId] = useState<string | null>(null);
  const visit = useRef<{ userId: string; screenKey: string; startedAt: Date; startedMs: number } | null>(null);
  const flushInProgress = useRef(false);
  const promptedForUser = useRef<string | null>(null);
  const consentRef = useRef(consent);
  const consentOwner = useRef<string | null>(null);
  consentRef.current = consent;

  useEffect(() => {
    if (loading || !user?.id || !user.role.startsWith('client_')) {
      consentOwner.current = null;
      setConsent(null);
      setInstallationId(null);
      return;
    }
    consentOwner.current = null;
    setConsent(null);
    setInstallationId(null);
    let alive = true;
    void getMobileUsageConsent(user.id).then(async saved => {
      if (!alive) return;
      consentOwner.current = user.id;
      if (saved) {
        setConsent(saved);
        if (saved === 'declined') await retryMobileUsageConsentRevocation(user.id).catch(() => {});
        return;
      }
      setConsent(null);
      if (promptedForUser.current === user.id) return;
      promptedForUser.current = user.id;
      Alert.alert(
        'App usage analytics',
        'If you allow it, Trackvee records page names and time spent while the app is in the foreground, plus your app version, phone model and operating-system version. We do not collect your IMEI, SIM phone number, phone location, screen contents or keystrokes. You can change this choice in More at any time.',
        [
          { text: 'Not now', style: 'cancel', onPress: () => { void setMobileUsageConsent(user.id, 'declined').then(() => { if (alive) setConsent('declined'); }); } },
          { text: 'Allow', onPress: () => { void setMobileUsageConsent(user.id, 'allowed').then(() => { if (alive) setConsent('allowed'); }); } },
        ],
        { cancelable: false },
      );
    }).catch(() => {});
    return () => { alive = false; };
  }, [loading, user?.id, user?.role]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', setAppState);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!user?.id || consentOwner.current !== user.id || consent !== 'allowed' || !user.role.startsWith('client_')) return;
    let alive = true;
    void (async () => {
      const id = await getMobileInstallationId(user.id);
      if (!alive) return;
      setInstallationId(id);
      await registerMobileAppInstall(id, user.id);
      if (alive) {
        await flushMobileScreenEvents(user.id, id);
        await syncPushRegistration(false).catch(() => 'registration_failed');
      }
    })().catch(() => {});
    return () => { alive = false; };
  }, [user?.id, user?.role, consent]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(MOBILE_USAGE_CONSENT_EVENT, (payload: { userId?: string; value?: MobileUsageConsent }) => {
      if (payload.userId === user?.id && (payload.value === 'allowed' || payload.value === 'declined')) setConsent(payload.value);
    });
    return () => sub.remove();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || consentOwner.current !== user.id || consent !== 'allowed' || !installationId || appState !== 'active') return;
    const current = { userId: user.id, screenKey: screenKey(pathname), startedAt: new Date(), startedMs: Date.now() };
    visit.current = current;
    return () => {
      if (visit.current !== current) return;
      visit.current = null;
      if (consentRef.current !== 'allowed') return;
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
  }, [user?.id, consent, installationId, pathname, appState]);

  useEffect(() => {
    if (!user?.id || consentOwner.current !== user.id || consent !== 'allowed' || !installationId || appState !== 'active' || flushInProgress.current) return;
    flushInProgress.current = true;
    void registerMobileAppInstall(installationId, user.id).then(() => flushMobileScreenEvents(user.id, installationId))
      .catch(() => {}).finally(() => { flushInProgress.current = false; });
  }, [appState, consent, installationId, user?.id]);

  return null;
}
