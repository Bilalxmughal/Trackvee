import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TrackveeIndicator as ActivityIndicator } from '../../src/components/TrackveeLoader';
import * as Notifications from 'expo-notifications';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { PhosphorIcon } from '../../src/components/PhosphorIcon';
import { useTheme } from '../../src/hooks/useTheme';
import type { AppTheme } from '../../src/theme';
import api from '../../src/lib/api';
import { hasCachedPushRegistration, isPushNotificationsEnabled, syncPushRegistration } from '../../src/lib/pushNotifications';
import { formatDateTime } from '../../src/lib/date';

type InboxItem = { id: string; subject: string; body: string; sentAt: string; readAt: string | null; deliveryStatus: string };
type InboxResponse = { items: InboxItem[]; unreadCount: number };

function formatTime(value: string) {
  return formatDateTime(value, 'Asia/Karachi');
}

export default function NotificationsInboxScreen() {
  const t = useTheme();
  const styles = createStyles(t);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingRead, setMarkingRead] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [inbox, registered, preference, permission] = await Promise.all([
        api.get<InboxResponse>('/mobile-notifications'),
        hasCachedPushRegistration(),
        isPushNotificationsEnabled(),
        Notifications.getPermissionsAsync().catch(() => null),
      ]);
      setItems(inbox.data.items);
      setUnreadCount(inbox.data.unreadCount);
      setPushEnabled(registered && preference && Boolean(permission?.granted));
    } catch { setError('Notifications could not be loaded. Check your connection and try again.'); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const markAllRead = async () => {
    if (!unreadCount || markingRead) return;
    setMarkingRead(true);
    try {
      await api.post('/mobile-notifications/read-all');
      setItems(current => current.map(item => item.readAt ? item : { ...item, readAt: new Date().toISOString() }));
      setUnreadCount(0);
    } catch { setError('Unread notifications could not be marked as read. Try again.'); }
    finally { setMarkingRead(false); }
  };

  const enablePush = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      const result = await syncPushRegistration(true);
      setPushEnabled(result === 'enabled');
      if (result === 'denied') setError('Notification permission is off. Enable it in your device settings to receive push notifications.');
      else if (result === 'registration_failed') setError('This device could not be registered for push notifications. Check your connection and try again.');
      else if (result !== 'enabled') setError('Push notifications are not available on this device.');
      else setError('');
    } catch { setError('Push notifications could not be enabled. Try again later.'); }
    finally { setEnablingPush(false); }
  };

  return <SafeAreaView style={styles.container} edges={['top']}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to map" onPress={() => router.back()} style={styles.headerAction}><PhosphorIcon name="back" size={20} color={t.ink} /></Pressable>
      <View style={styles.titleWrap}><Text style={styles.title}>Notifications</Text><Text style={styles.count}>{unreadCount ? `${unreadCount} unread` : 'All caught up'}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mark all as read" disabled={!unreadCount || markingRead} onPress={() => void markAllRead()} style={[styles.readAll, (!unreadCount || markingRead) && { opacity: 0.45 }]}><PhosphorIcon name="check" size={15} color={t.red} /><Text style={styles.readAllText}>{markingRead ? 'Saving' : 'Read all'}</Text></Pressable>
    </View>
    {!pushEnabled && <Pressable accessibilityRole="button" disabled={enablingPush} onPress={() => void enablePush()} style={styles.enableRow}><PhosphorIcon name="bell" size={16} color={t.red} /><Text style={styles.enableTitle}>Enable push notifications</Text><Text style={styles.enableAction}>{enablingPush ? 'Enabling…' : 'Enable'}</Text></Pressable>}
    {error ? <View style={styles.errorRow}><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
    {loading ? <ActivityIndicator style={{ marginTop: 42 }} color={t.red} /> : items.length ? <ScrollView contentContainerStyle={styles.list}>
      <View style={styles.listCard}>{items.map((item, index) => <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(`/notifications/${item.id}` as never)} style={({ pressed }) => [styles.item, index < items.length - 1 && styles.itemDivider, pressed && styles.itemPressed]}>
        <View style={[styles.itemIcon, !item.readAt && { backgroundColor: `${t.red}12` }]}><PhosphorIcon name="bell" size={16} color={!item.readAt ? t.red : t.secondary} /></View>
        <View style={styles.itemBody}><View style={styles.itemHeading}><Text style={[styles.itemTitle, !item.readAt && styles.unreadTitle]} numberOfLines={1}>{item.subject}</Text>{!item.readAt && <View style={styles.unreadDot} />}</View><Text style={styles.message} numberOfLines={2}>{item.body}</Text><Text style={styles.time}>{formatTime(item.sentAt)}</Text></View>
      </Pressable>)}</View>
    </ScrollView> : <View style={styles.empty}><View style={styles.emptyIcon}><PhosphorIcon name="bell" size={24} color={t.secondary} /></View><Text style={styles.emptyTitle}>You’re all caught up</Text><Text style={styles.emptyText}>New messages from your service team will appear here.</Text></View>}
  </SafeAreaView>;
}

function createStyles(t: AppTheme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg },
    header: { minHeight: 76, paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
    headerAction: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
    titleWrap: { flex: 1, alignItems: 'flex-start', gap: 2 }, title: { color: t.ink, fontSize: 23, fontWeight: '800', letterSpacing: -0.4 }, count: { color: t.secondary, fontSize: 10.5, fontWeight: '500' },
    readAll: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 7 }, readAllText: { color: t.red, fontSize: 10.5, fontWeight: '700' },
    enableRow: { minHeight: 46, marginHorizontal: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 9 },
    enableTitle: { color: t.ink, flex: 1, fontSize: 11.5, fontWeight: '600' }, enableAction: { color: t.red, fontSize: 11, fontWeight: '700' },
    errorRow: { marginHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 9 }, error: { flex: 1, color: t.red, fontSize: 11 }, retry: { color: t.red, fontSize: 11, fontWeight: '700' },
    list: { paddingHorizontal: 16, paddingTop: 13, paddingBottom: 30 }, listCard: { paddingHorizontal: 12, backgroundColor: t.card, borderRadius: 13, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 7, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, item: { minHeight: 72, paddingVertical: 11, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, itemDivider: { borderBottomWidth: 1, borderColor: t.border }, itemPressed: { opacity: 0.7 }, itemIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, itemBody: { flex: 1, minWidth: 0 }, itemHeading: { flexDirection: 'row', gap: 7, alignItems: 'center' }, itemTitle: { flex: 1, color: t.ink, fontSize: 12, fontWeight: '600' }, unreadTitle: { fontWeight: '700' }, unreadDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.red }, message: { color: t.secondary, fontSize: 10.5, lineHeight: 15, marginTop: 3 }, time: { color: t.muted, fontSize: 9.5, marginTop: 4 },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }, emptyIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', marginBottom: 13 }, emptyTitle: { color: t.ink, fontSize: 15, fontWeight: '700' }, emptyText: { color: t.secondary, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  });
}
