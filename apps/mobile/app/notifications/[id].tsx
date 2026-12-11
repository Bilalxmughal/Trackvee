import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TrackveeIndicator as ActivityIndicator } from '../../src/components/TrackveeLoader';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { PhosphorIcon } from '../../src/components/PhosphorIcon';
import { useTheme } from '../../src/hooks/useTheme';
import type { AppTheme } from '../../src/theme';
import api from '../../src/lib/api';
import { formatDateTime } from '../../src/lib/date';

type NotificationDetail = { id: string; notificationType: 'campaign' | 'alert'; alertLogId: string | null; subject: string; body: string; sentAt: string; readAt: string | null; openedAt: string | null };
function formatTime(value: string) { return formatDateTime(value, 'Asia/Karachi'); }

export default function NotificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const styles = useMemo(() => createStyles(t), [t]);
  const [notification, setNotification] = useState<NotificationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!id || Array.isArray(id)) { setError('This notification could not be opened.'); setLoading(false); return; }
    api.post<NotificationDetail>(`/mobile-notifications/${encodeURIComponent(id)}/open`)
      .then(response => { if (active) setNotification(response.data); })
      .catch(() => { if (active) setError('This notification is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  return <SafeAreaView style={styles.container} edges={['top']}>
    <View style={styles.header}><Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.back}><PhosphorIcon name="back" size={20} color={t.ink} /></Pressable><Text style={styles.headerTitle}>Notification</Text><View style={styles.back} /></View>
    {loading ? <ActivityIndicator style={{ marginTop: 48 }} color={t.red} /> : error ? <View style={styles.center}><PhosphorIcon name="alert-triangle" size={26} color={t.red} /><Text style={styles.error}>{error}</Text><Pressable onPress={() => router.replace('/notifications')}><Text style={styles.link}>Go to notifications</Text></Pressable></View> : notification ? <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.icon}><PhosphorIcon name="bell" size={23} color={t.red} /></View>
      <Text style={styles.title}>{notification.subject}</Text>
      <Text style={styles.time}>{formatTime(notification.sentAt)}</Text>
      <View style={styles.message}><Text style={styles.messageText}>{notification.body}</Text></View>
      {notification.notificationType === 'alert' && notification.alertLogId && <Pressable style={styles.eventButton} onPress={() => router.push(`/notification/${notification.alertLogId}` as never)}><Text style={styles.eventButtonText}>View alert details</Text><PhosphorIcon name="forward" size={16} color={t.red} /></Pressable>}
    </ScrollView> : null}
  </SafeAreaView>;
}

function createStyles(t: AppTheme) { return StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg }, header: { height: 54, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }, headerTitle: { color: t.ink, fontSize: 16, fontWeight: '700' }, body: { padding: 20 }, icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: `${t.red}15`, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  title: { color: t.ink, fontSize: 20, fontWeight: '700', lineHeight: 27 }, time: { color: t.secondary, fontSize: 11, marginTop: 8 }, message: { marginTop: 21, paddingTop: 19, borderTopWidth: 1, borderColor: t.border }, messageText: { color: t.ink, fontSize: 14, lineHeight: 23 }, eventButton: { minHeight: 48, marginTop: 18, borderBottomWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, eventButtonText: { color: t.red, fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }, error: { color: t.ink, fontSize: 13, textAlign: 'center', marginTop: 12 }, link: { color: t.red, fontWeight: '600', marginTop: 15 },
}); }
