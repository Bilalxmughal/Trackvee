import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { DeviceEventEmitter, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import api from './api';

const INSTALL_ID_PREFIX = 'yt_mobile_installation_id:';
const CONSENT_PREFIX = 'yt_mobile_usage_consent:';
const REVOKE_PENDING_PREFIX = 'yt_mobile_usage_revoke_pending:';
const QUEUE_PREFIX = 'yt_mobile_usage_queue:';
const MAX_QUEUED_EVENTS = 300;
export const MOBILE_USAGE_CONSENT_EVENT = 'trackvee:mobile-usage-consent';

export type MobileUsageConsent = 'allowed' | 'declined';
export interface MobileScreenEvent {
  eventId: string;
  screenKey: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
}

export async function getMobileInstallationId(userId: string): Promise<string> {
  const key = `${INSTALL_ID_PREFIX}${userId}`;
  const stored = await AsyncStorage.getItem(key);
  if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)) return stored;
  const installationId = Crypto.randomUUID();
  await AsyncStorage.setItem(key, installationId);
  return installationId;
}

export async function getMobileUsageConsent(userId: string): Promise<MobileUsageConsent | null> {
  const value = await AsyncStorage.getItem(`${CONSENT_PREFIX}${userId}`);
  return value === 'allowed' || value === 'declined' ? value : null;
}

export async function setMobileUsageConsent(userId: string, consent: MobileUsageConsent): Promise<void> {
  const previous = await getMobileUsageConsent(userId);
  await AsyncStorage.setItem(`${CONSENT_PREFIX}${userId}`, consent);
  if (consent === 'declined') await AsyncStorage.removeItem(queueKey(userId)).catch(() => {});
  if (consent === 'declined' && previous === 'allowed') {
    const installationId = await getMobileInstallationId(userId);
    try {
      await api.post('/mobile-app-tracking/consent', { installationId, consentVersion: 'v1', allowed: false });
      await AsyncStorage.removeItem(`${REVOKE_PENDING_PREFIX}${userId}`);
    } catch {
      await AsyncStorage.setItem(`${REVOKE_PENDING_PREFIX}${userId}`, 'true');
    }
  }
  DeviceEventEmitter.emit(MOBILE_USAGE_CONSENT_EVENT, { userId, value: consent });
}

export async function registerMobileAppInstall(installationId?: string, userId?: string): Promise<string> {
  let accountId = userId;
  if (!accountId) {
    try {
      const raw = await SecureStore.getItemAsync('yt_user');
      accountId = raw ? (JSON.parse(raw) as { id?: string }).id : undefined;
    } catch { accountId = undefined; }
  }
  if (!accountId || await getMobileUsageConsent(accountId) !== 'allowed') throw new Error('Usage analytics consent is required');
  await retryMobileUsageConsentRevocation(accountId);
  const id = installationId ?? await getMobileInstallationId(accountId);
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return id;
  const buildValue = Constants.nativeBuildVersion ??
    (Platform.OS === 'ios' ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode);
  await api.post('/mobile-app-tracking/install', {
    installationId: id,
    consentVersion: 'v1',
    platform: Platform.OS,
    manufacturer: Device.manufacturer ?? null,
    model: Device.modelName ?? null,
    osName: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    appVersion: Constants.expoConfig?.version ?? null,
    buildVersion: buildValue == null ? null : String(buildValue),
  });
  await AsyncStorage.removeItem(`${REVOKE_PENDING_PREFIX}${accountId}`);
  return id;
}

export async function retryMobileUsageConsentRevocation(userId: string): Promise<void> {
  if (await AsyncStorage.getItem(`${REVOKE_PENDING_PREFIX}${userId}`) !== 'true') return;
  const installationId = await getMobileInstallationId(userId);
  await api.post('/mobile-app-tracking/consent', { installationId, consentVersion: 'v1', allowed: false });
  await AsyncStorage.removeItem(`${REVOKE_PENDING_PREFIX}${userId}`);
}

function queueKey(userId: string) { return `${QUEUE_PREFIX}${userId}`; }

export async function enqueueMobileScreenEvent(userId: string, event: MobileScreenEvent): Promise<void> {
  const key = queueKey(userId);
  let queue: MobileScreenEvent[] = [];
  try {
    const saved = await AsyncStorage.getItem(key);
    queue = saved ? JSON.parse(saved) as MobileScreenEvent[] : [];
    if (!Array.isArray(queue)) queue = [];
  } catch { queue = []; }
  queue.push(event);
  if (queue.length > MAX_QUEUED_EVENTS) queue = queue.slice(-MAX_QUEUED_EVENTS);
  await AsyncStorage.setItem(key, JSON.stringify(queue));
}

export async function flushMobileScreenEvents(userId: string, installationId: string): Promise<void> {
  const key = queueKey(userId);
  const saved = await AsyncStorage.getItem(key).catch(() => null);
  let queue: MobileScreenEvent[] = [];
  try { queue = saved ? JSON.parse(saved) as MobileScreenEvent[] : []; } catch { queue = []; }
  if (!Array.isArray(queue) || queue.length === 0) return;
  const batch = queue.slice(0, 50);
  await api.post('/mobile-app-tracking/events', { installationId, events: batch });
  const delivered = new Set(batch.map(event => event.eventId));
  const currentRaw = await AsyncStorage.getItem(key).catch(() => null);
  let current: MobileScreenEvent[] = [];
  try { current = currentRaw ? JSON.parse(currentRaw) as MobileScreenEvent[] : []; } catch { current = []; }
  const remaining = Array.isArray(current) ? current.filter(event => !delivered.has(event.eventId)) : [];
  if (remaining.length) await AsyncStorage.setItem(key, JSON.stringify(remaining));
  else await AsyncStorage.removeItem(key);
}
