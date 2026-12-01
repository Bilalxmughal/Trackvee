import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { TablerIcon } from '../../src/components/TablerIcon';
import { useTheme } from '../../src/hooks/useTheme';
import type { AppTheme } from '../../src/theme';
import api from '../../src/lib/api';
import { hasCachedPushRegistration, syncPushRegistration } from '../../src/lib/pushNotifications';

type InboxItem = { id: string; subject: string; body: string; sentAt: string; readAt: string | null; deliveryStatus: string };
type InboxResponse = { items: InboxItem[]; unreadCount: number };

function formatTime(value: string) {
  return new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(new Date(value));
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
      const [inbox, registered] = await Promise.all([
        api.get<InboxResponse>('/mobile-notifications'),
        hasCachedPushRegistration(),
      ]);
      setItems(inbox.data.items);
      setUnreadCount(inbox.data.unreadCount);
      setPushEnabled(registered);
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
      else if (result !== 'enabled') setError('Push notifications are not available on this device.');
      else setError('');
    } catch { setError('Push notifications could not be enabled. Try again later.'); }
    finally { setEnablingPush(false); }
  };

  return <SafeAreaView style={styles.container} edges={['top']}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to map" onPress={() => router.back()} style={styles.headerAction}><TablerIcon name="back" size={20} color={t.ink} /></Pressable>
      <View style={styles.titleWrap}><Text style={styles.title}>Notifications</Text>{unreadCount > 0 && <Text style={styles.count}>{unreadCount} unread</Text>}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mark all as read" disabled={!unreadCount || markingRead} onPress={() => void markAllRead()} style={[styles.headerAction, (!unreadCount || markingRead) && { opacity: 0.45 }]}><TablerIcon name="check" size={19} color={t.red} /></Pressable>
    </View>
    {!pushEnabled && <Pressable accessibilityRole="button" disabled={enablingPush} onPress={() => void enablePush()} style={styles.enableRow}><TablerIcon name="bell" size={17} color={t.red} /><View style={{ flex: 1 }}><Text style={styles.enableTitle}>Enable push notifications</Text><Text style={styles.enableText}>Get important client updates when the app is closed.</Text></View><Text style={styles.enableAction}>{enablingPush ? 'Enabling…' : 'Enable'}</Text></Pressable>}
    {error ? <View style={styles.errorRow}><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
    {loading ? <ActivityIndicator style={{ marginTop: 42 }} color={t.red} /> : items.length ? <ScrollView contentContainerStyle={styles.list}>
      {items.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => router.push(`/notifications/${item.id}` as never)} style={[styles.item, !item.readAt && styles.unreadItem]}>
        <View style={[styles.itemIcon, !item.readAt && { backgroundColor: `${t.red}15` }]}><TablerIcon name="bell" size={18} color={!item.readAt ? t.red : t.secondary} /></View>
        <View style={styles.itemBody}><View style={styles.itemHeading}><Text style={styles.itemTitle} numberOfLines={2}>{item.subject}</Text>{!item.readAt && <View style={styles.unreadDot} />}</View><Text style={styles.message} numberOfLines={3}>{item.body}</Text><Text style={styles.time}>{formatTime(item.sentAt)}</Text></View>
      </Pressable>)}
    </ScrollView> : <View style={styles.empty}><View style={styles.emptyIcon}><TablerIcon name="bell" size={24} color={t.secondary} /></View><Text style={styles.emptyTitle}>You’re all caught up</Text><Text style={styles.emptyText}>New messages from your service team will appear here.</Text></View>}
  </SafeAreaView>;
}

function createStyles(t: AppTheme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: t.bg },
    header: { height: 56, paddingHorizontal: 14, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    headerAction: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
    titleWrap: { flex: 1, alignItems: 'center', gap: 2 }, title: { color: t.ink, fontSize: 16, fontWeight: '700' }, count: { color: t.red, fontSize: 10, fontWeight: '600' },
    enableRow: { minHeight: 65, marginHorizontal: 14, marginTop: 12, paddingHorizontal: 12, gap: 10, borderWidth: 1, borderColor: t.border, borderRadius: 7, flexDirection: 'row', alignItems: 'center' },
    enableTitle: { color: t.ink, fontSize: 12, fontWeight: '600' }, enableText: { color: t.secondary, fontSize: 10, marginTop: 3 }, enableAction: { color: t.red, fontSize: 11, fontWeight: '700' },
    errorRow: { marginHorizontal: 14, marginTop: 10, padding: 10, backgroundColor: `${t.red}12`, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 9 }, error: { flex: 1, color: t.red, fontSize: 11 }, retry: { color: t.red, fontSize: 11, fontWeight: '700' },
    list: { padding: 14, gap: 8 }, item: { minHeight: 82, padding: 12, borderWidth: 1, borderColor: t.border, borderRadius: 7, backgroundColor: t.card, flexDirection: 'row', alignItems: 'flex-start', gap: 11 }, unreadItem: { borderLeftWidth: 3, borderLeftColor: t.red }, itemIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }, itemBody: { flex: 1, minWidth: 0 }, itemHeading: { flexDirection: 'row', gap: 8, alignItems: 'center' }, itemTitle: { flex: 1, color: t.ink, fontSize: 12.5, fontWeight: '700' }, unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: t.red }, message: { color: t.secondary, fontSize: 11.5, lineHeight: 17, marginTop: 5 }, time: { color: t.muted, fontSize: 10, marginTop: 7 },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }, emptyIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', marginBottom: 13 }, emptyTitle: { color: t.ink, fontSize: 15, fontWeight: '700' }, emptyText: { color: t.secondary, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  });
}
