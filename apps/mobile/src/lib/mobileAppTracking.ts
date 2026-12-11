import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import api from './api';

const INSTALL_ID_PREFIX = 'yt_mobile_installation_id:';
const QUEUE_PREFIX = 'yt_mobile_usage_queue:';
const MAX_QUEUED_EVENTS = 300;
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

export async function registerMobileAppInstall(installationId?: string, userId?: string): Promise<string> {
  let accountId = userId;
  if (!accountId) {
    try {
      const raw = await SecureStore.getItemAsync('yt_user');
      accountId = raw ? (JSON.parse(raw) as { id?: string }).id : undefined;
    } catch { accountId = undefined; }
  }
  if (!accountId) throw new Error('A signed-in account is required');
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
  return id;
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
