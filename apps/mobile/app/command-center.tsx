import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  RefreshControl
} from 'react-native';
import { TrackveeIndicator as ActivityIndicator, TrackveeRefreshOverlay } from '../src/components/TrackveeLoader';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePortalPermissions } from '../src/auth/PortalPermissionsProvider';
import { PhosphorIcon } from '../src/components/PhosphorIcon';
import api from '../src/lib/api';
import { useTheme } from '../src/hooks/useTheme';
import type { AppTheme } from '../src/theme';

interface VehicleCmd {
  id: string;
  displayId: number;
  licensePlate: string | null;
  name: string | null;
  imei: string | null;
  lastImmobilizer: boolean | null;
  lastSeen: string | null;
}

export default function CommandCenterScreen() {
  const t = useTheme();
  const styles = useMemo(() => createStyles(t), [t]);
  const { canDo, loading: permsLoading } = usePortalPermissions();
  const canUse = !permsLoading && canDo('engine_cut');
  const [vehicles, setVehicles] = useState<VehicleCmd[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const busy = useRef(false);
  const focused = useRef(false);

  const load = useCallback(async (manual = false) => {
    if (busy.current) return;
    busy.current = true;
    if (manual) setRefreshing(true);
    try {
      const r = await api.get<VehicleCmd[]>('/vehicles?includeDevice=true&limit=500');
      if (focused.current) setVehicles(Array.isArray(r.data) ? r.data : (r.data as any).items ?? []);
    } catch {} finally {
      busy.current = false;
      if (focused.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    void load();
    return () => { focused.current = false; };
  }, [load]));

  const sendCommand = (v: VehicleCmd, action: 'immobilize' | 'activate') => {
    const last4 = v.imei?.slice(-4) ?? '';
    const actionLabel = action === 'immobilize' ? 'Cut Engine' : 'Restore Engine';
    const color = action === 'immobilize' ? 'destructive' : 'default';

    Alert.prompt(
      action === 'immobilize' ? '⚠️ Engine Cut Confirm' : '✅ Engine Restore Confirm',
      `Vehicle: ${v.licensePlate || v.name || `#${v.displayId}`}\nEnter last 4 digits of IMEI to confirm:`,
      async (input) => {
        if (!input) return;
        if (input !== last4) { Alert.alert('Error', 'Incorrect IMEI digits'); return; }
        setSending(prev => ({ ...prev, [v.id]: true }));
        try {
          await api.post(`/devices/${v.imei}/command`, { action });
          setVehicles(prev => prev.map(vv => vv.id === v.id ? { ...vv, lastImmobilizer: action === 'immobilize' } : vv));
          Alert.alert('Success', action === 'immobilize' ? 'Engine cut command sent' : 'Engine restore command sent');
        } catch {
          Alert.alert('Error', 'Command could not be sent. Check your connection.');
        } finally { setSending(prev => { const n = { ...prev }; delete n[v.id]; return n; }); }
      },
      'plain-text',
      '',
      'numeric',
    );
  };

  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)/more'); };

  const filtered = useMemo(() => {
    const term = query.toLowerCase().trim();
    return vehicles.filter(v => {
      if (!term) return true;
      return [v.licensePlate ?? '', v.name ?? '', v.imei ?? ''].some(s => s.toLowerCase().includes(term));
    });
  }, [vehicles, query]);

  if (permsLoading) return (
    <SafeAreaView style={styles.center} edges={['top']}><ActivityIndicator color={t.red} /></SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={[styles.back, { backgroundColor: t.bg2 }]} accessibilityRole="button" accessibilityLabel="Go back">
          <PhosphorIcon name="arrow-left" size={19} color={t.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Command Center</Text>
          <Text style={styles.headerSubtitle}>Engine cut &amp; restore commands</Text>
        </View>
        <Pressable onPress={() => { void load(true); }} disabled={refreshing} style={[styles.refresh, { backgroundColor: t.bg2 }]} accessibilityRole="button" accessibilityLabel="Refresh">
          {refreshing ? <ActivityIndicator size="small" color={t.red} /> : <PhosphorIcon name="refresh" size={19} color={t.red} />}
        </Pressable>
      </View>

      {!canUse && (
        <View style={{ margin: 16, padding: 14, backgroundColor: t.card, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border }}>
          <Text style={{ color: t.secondary, fontSize: 13, textAlign: 'center' }}>Your account does not have permission to send engine commands.</Text>
        </View>
      )}

      {/* Stats */}
      <View style={styles.statsRow}>
        {[
          { label: 'Total', value: vehicles.length, color: t.ink },
          { label: 'Active', value: vehicles.filter(v => !v.lastImmobilizer).length, color: t.moving },
          { label: 'Cut', value: vehicles.filter(v => v.lastImmobilizer).length, color: t.red },
        ].map(s => (
          <View key={s.label} style={[styles.statCell, { backgroundColor: t.card }]}>
            <Text style={[styles.statValue, { color: s.color }]}>{loading ? '—' : s.value}</Text>
            <Text style={[styles.statLabel, { color: t.secondary }]}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.searchBox, { backgroundColor: t.card }]}>
        <PhosphorIcon name="search" size={17} color={t.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search by plate, name or IMEI"
          placeholderTextColor={t.muted} style={[styles.searchInput, { color: t.ink }]}
          autoCapitalize="none" autoCorrect={false} />
        {query.length > 0 && <Pressable onPress={() => setQuery('')} accessibilityRole="button"><PhosphorIcon name="close" size={17} color={t.secondary} /></Pressable>}
      </View>

      <View style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); }} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" />}
      >
        {loading ? (
          <View style={styles.state}><ActivityIndicator color={t.red} /><Text style={[styles.stateText, { color: t.secondary }]}>Loading vehicles…</Text></View>
        ) : filtered.length === 0 ? (
          <View style={styles.state}><PhosphorIcon name="bolt" size={28} color={t.muted} /><Text style={[styles.emptyTitle, { color: t.ink }]}>No vehicles found</Text></View>
        ) : filtered.map(v => {
          const isImmobilized = !!v.lastImmobilizer;
          const noImei = !v.imei;
          return (
            <View key={v.id} style={[styles.row, { backgroundColor: t.card, borderColor: t.cardBorder }]}>
              <View style={styles.cardGloss} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.plate, { color: t.ink }]} numberOfLines={1}>{v.licensePlate || `#${v.displayId}`}</Text>
                {v.name && <Text style={[styles.name, { color: t.secondary }]} numberOfLines={1}>{v.name}</Text>}
                {v.imei && <Text style={[styles.imei, { color: t.muted }]} numberOfLines={1}>{v.imei}</Text>}
              </View>
              <View style={styles.rowRight}>
                <View style={[styles.statusBadge, { backgroundColor: isImmobilized ? '#fef2f2' : '#f0fdf4' }]}>
                  <Text style={[styles.statusText, { color: isImmobilized ? t.red : t.moving }]}>{isImmobilized ? 'Cut' : 'Active'}</Text>
                </View>
                {noImei ? (
                  <Text style={[styles.noDevice, { color: t.muted }]}>No device</Text>
                ) : sending[v.id] ? (
                  <ActivityIndicator size="small" color={t.red} />
                ) : canUse ? (
                  <Pressable
                    onPress={() => sendCommand(v, isImmobilized ? 'activate' : 'immobilize')}
                    style={[styles.cmdBtn, { backgroundColor: isImmobilized ? '#f0fdf4' : '#fef2f2' }]}
                    accessibilityRole="button"
                    accessibilityLabel={isImmobilized ? 'Restore engine' : 'Cut engine'}
                  >
                    <PhosphorIcon name={isImmobilized ? 'bolt' : 'bolt-off'} size={13} color={isImmobilized ? t.moving : t.red} />
                    <Text style={[styles.cmdBtnText, { color: isImmobilized ? t.moving : t.red }]}>{isImmobilized ? 'Restore' : 'Cut'}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <TrackveeRefreshOverlay visible={refreshing} />
      </View>
    </SafeAreaView>
  );
}

function createStyles(t: AppTheme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 10 },
    back: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    headerCopy: { flex: 1 },
    headerTitle: { fontSize: 22, fontWeight: '800', color: t.ink, letterSpacing: -0.4 },
    headerSubtitle: { fontSize: 12, color: t.secondary, marginTop: 1 },
    refresh: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    statsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
    statCell: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
    statValue: { fontSize: 22, fontWeight: '700' },
    statLabel: { fontSize: 10, fontWeight: '600', marginTop: 2, textTransform: 'uppercase' },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
    searchInput: { flex: 1, fontSize: 14 },
    list: { paddingHorizontal: 14, paddingBottom: 20, gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, overflow: 'hidden', gap: 10, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
    cardGloss: { position: 'absolute', top: 0, left: 0, right: 0, height: 36, backgroundColor: 'rgba(255,255,255,0.1)', borderTopLeftRadius: 12, borderTopRightRadius: 12 },
    plate: { fontSize: 14, fontWeight: '700' },
    name: { fontSize: 11, marginTop: 1 },
    imei: { fontSize: 10, fontFamily: 'monospace', marginTop: 2 },
    rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 5 },
    statusText: { fontSize: 11, fontWeight: '700' },
    cmdBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7 },
    cmdBtnText: { fontSize: 12, fontWeight: '700' },
    noDevice: { fontSize: 11 },
    state: { alignItems: 'center', paddingVertical: 40, gap: 10 },
    stateText: { fontSize: 12 },
    emptyTitle: { fontSize: 14, fontWeight: '600' },
  });
}
