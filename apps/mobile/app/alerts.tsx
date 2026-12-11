import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import api from '../src/lib/api';
import { TrackveeRefreshOverlay } from '../src/components/TrackveeLoader';
import { PhosphorIcon } from '../src/components/PhosphorIcon';
import type { FleetAlertRule } from '../src/components/FleetAlertForm';
import { useTheme } from '../src/hooks/useTheme';
import type { AppTheme } from '../src/theme';
import { usePortalPermissions } from '../src/auth/PortalPermissionsProvider';

type Filter = 'all' | 'active' | 'inactive';
const label = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());

export default function AlertsScreen() {
  const t = useTheme();
  const s = useMemo(() => createStyles(t), [t]);
  const [alerts, setAlerts] = useState<FleetAlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [menuRuleId, setMenuRuleId] = useState<string | null>(null);
  const { canDo, loading: permissionsLoading } = usePortalPermissions();
  const hasDataRef = useRef(false);
  const busyRef = useRef(false);

  useEffect(() => { if (!permissionsLoading && !canDo('alerts')) router.replace('/map'); }, [canDo, permissionsLoading]);

  const load = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    const silent = hasDataRef.current;
    if (!silent) { setLoading(true); setError(''); }
    try {
      const alertResult = await api.get<FleetAlertRule[]>('/alerts');
      setAlerts(alertResult.data ?? []);
      hasDataRef.current = true;
      if (silent) setError('');
    } catch {
      if (!silent) setError('Alerts could not be loaded. Check your connection and try again.');
    } finally {
      if (!silent) setLoading(false);
      busyRef.current = false;
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 60_000);
    return () => { clearInterval(timer); };
  }, [load]));
  const openNew = () => router.push('/alert-rule');
  const openEdit = (rule: FleetAlertRule) => router.push({ pathname: '/alert-rule', params: { ruleId: rule.id } });
  const remove = (rule: FleetAlertRule) => Alert.alert('Delete alert rule?', `Delete â€œ${rule.name}â€ for its selected vehicles?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { void (async () => {
      try { await api.delete(`/alerts/${rule.id}`); setAlerts(current => current.filter(item => item.id !== rule.id)); }
      catch { setError('The alert rule could not be deleted. Check your access and try again.'); }
    })(); } },
  ]);

  const visibleAlerts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter(rule => (filter === 'all' || (filter === 'active' ? rule.active : !rule.active))
      && (!q || rule.name.toLowerCase().includes(q) || rule.type.toLowerCase().includes(q)));
  }, [alerts, filter, query]);
  const counts = useMemo(() => ({ all: alerts.length, active: alerts.filter(item => item.active).length, inactive: alerts.filter(item => !item.active).length }), [alerts]);
  const canManage = (rule: FleetAlertRule, action: 'edit' | 'delete') => {
    const field = action === 'edit' ? rule.canEdit : rule.canDelete;
    if (typeof field === 'boolean') return field && canDo('alerts', action);
    return false;
  };

  return <SafeAreaView style={s.container} edges={['top']}>
    <View style={s.header}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" style={[s.backBtn, { backgroundColor: t.bg2 }]}><PhosphorIcon name="arrow-left" size={19} color={t.ink}/></Pressable>
      <View style={{ flex: 1 }}><Text style={s.title}>Alerts</Text><Text style={s.subtitle}>Rules for your fleet</Text></View>
      <View style={s.headerActions}>
        {canDo('alerts', 'add') ? <Pressable onPress={openNew} accessibilityRole="button" accessibilityLabel="Create alert rule" style={s.addBtn}><PhosphorIcon name="plus" size={20} color="#fff"/></Pressable> : null}
        <Pressable onPress={() => void load()} accessibilityLabel="Refresh alerts" style={[s.iconBtn, { backgroundColor: t.bg2 }]}><PhosphorIcon name="refresh" size={18} color={t.ink} /></Pressable>
      </View>
    </View>

    <View style={[s.search, { backgroundColor: t.card }]}>
      <PhosphorIcon name="search" size={16} color={t.secondary}/>
      <TextInput value={query} onChangeText={setQuery} placeholder="Search alert rules" placeholderTextColor={t.muted} style={[s.searchInput, { color: t.ink }]}/>
    </View>

    <View style={[s.filterRow, { borderBottomColor: t.border }]}>
      {(['all', 'active', 'inactive'] as Filter[]).map(value => {
        const sel = filter === value;
        return (
          <Pressable key={value} onPress={() => setFilter(value)} style={[s.filterTab, sel && { borderBottomWidth: 2, borderBottomColor: t.red }]}>
            <Text style={[s.filterCount, { color: sel ? t.ink : t.muted }]}>{counts[value]}</Text>
            <Text style={[s.filterLabel, { color: sel ? t.secondary : t.muted }]}>{label(value)}</Text>
          </Pressable>
        );
      })}
    </View>

    {error ? <Pressable onPress={() => void load()} style={s.errorRow}><Text style={[s.errorText, { color: t.red }]}>{error}  Retry</Text></Pressable> : null}

    <View style={{ flex: 1 }}>
    <FlatList
      data={visibleAlerts}
      keyExtractor={item => item.id}
      refreshControl={<RefreshControl refreshing={pullRefreshing} onRefresh={async () => { setPullRefreshing(true); await load(); setPullRefreshing(false); }} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" />}
      contentContainerStyle={!visibleAlerts.length ? s.empty : s.listContent}
      renderItem={({ item }) => {
        const editAllowed = canManage(item, 'edit');
        const deleteAllowed = canManage(item, 'delete');
        const targetText = item.fleetWide || !item.vehicleImeis.length ? 'All vehicles' : `${item.vehicleImeis.length} ${item.vehicleImeis.length === 1 ? 'vehicle' : 'vehicles'}`;
        const activeColor = item.active ? t.red : t.muted;
        return (
          <View style={[s.rule, { backgroundColor: t.card, borderColor: t.cardBorder }]}>
            <View style={s.cardGloss} />
            <View style={s.ruleMain}>
              <Text style={[s.ruleName, { color: t.ink }]} numberOfLines={1}>{item.name}</Text>
              <View style={s.ruleMetaRow}>
                <View style={[s.ruleDot, { backgroundColor: activeColor }]} />
                <Text style={[s.ruleMetaText, { color: t.secondary }]} numberOfLines={1}>{label(item.type)}</Text>
                <View style={[s.ruleDiv, { backgroundColor: t.border }]} />
                <Text style={[s.ruleMetaText, { color: t.secondary }]} numberOfLines={1}>{targetText}</Text>
                <View style={[s.ruleDiv, { backgroundColor: t.border }]} />
                <Text style={[s.statusText, { color: activeColor }]}>{item.active ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>
            {(editAllowed || deleteAllowed)
              ? <Pressable accessibilityRole="button" accessibilityLabel={`Actions for ${item.name}`} style={s.moreBtn} onPress={() => setMenuRuleId(item.id)}>
                  <PhosphorIcon name="more-vertical" size={18} color={t.secondary}/>
                </Pressable>
              : null}
          </View>
        );
      }}
      ListEmptyComponent={
        <View style={s.emptyCopy}>
          <PhosphorIcon name="bell" size={36} color={t.muted} />
          <Text style={[s.emptyTitle, { color: t.ink }]}>{loading ? 'Loading alertsâ€¦' : 'No alert rules'}</Text>
          <Text style={[s.emptySubtitle, { color: t.secondary }]}>{loading ? '' : query ? 'Try another search.' : 'Create an alert rule to monitor your fleet.'}</Text>
          {!loading && !alerts.length && canDo('alerts', 'add')
            ? <Pressable onPress={openNew} style={s.emptyAction}>
                <PhosphorIcon name="plus" size={15} color={t.red}/>
                <Text style={[s.emptyActionText, { color: t.red }]}>New alert rule</Text>
              </Pressable>
            : null}
        </View>
      }
    />
    <TrackveeRefreshOverlay visible={pullRefreshing || (loading && visibleAlerts.length === 0)} />
    </View>

    {(() => {
      const menuItem = visibleAlerts.find(r => r.id === menuRuleId) ?? alerts.find(r => r.id === menuRuleId) ?? null;
      const editAllowed = menuItem ? canManage(menuItem, 'edit') : false;
      const deleteAllowed = menuItem ? canManage(menuItem, 'delete') : false;
      return (
        <Modal visible={!!menuItem} transparent animationType="fade" onRequestClose={() => setMenuRuleId(null)}>
          <Pressable onPress={() => setMenuRuleId(null)} style={s.menuShade}>
            <Pressable onPress={e => e.stopPropagation()} style={[s.menuCard, { backgroundColor: t.card }]}>
              <Text style={[s.menuTitle, { color: t.ink, borderBottomColor: t.border }]} numberOfLines={1}>{menuItem?.name ?? ''}</Text>
              {editAllowed && <Pressable style={s.menuAction} onPress={() => { setMenuRuleId(null); openEdit(menuItem!); }}>
                <PhosphorIcon name="edit" size={17} color={t.secondary} />
                <Text style={[s.menuActionText, { color: t.ink }]}>Edit</Text>
              </Pressable>}
              {deleteAllowed && <Pressable style={s.menuAction} onPress={() => { setMenuRuleId(null); remove(menuItem!); }}>
                <PhosphorIcon name="trash" size={17} color={t.red} />
                <Text style={[s.menuActionText, { color: t.red }]}>Delete</Text>
              </Pressable>}
            </Pressable>
          </Pressable>
        </Modal>
      );
    })()}
  </SafeAreaView>;
}

function createStyles(t: AppTheme) { return StyleSheet.create({
  container: { flex: 1, backgroundColor: t.bg },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  title: { fontSize: 22, fontWeight: '800', color: t.ink, letterSpacing: -0.4 },
  subtitle: { fontSize: 12, color: t.secondary, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pushCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 12, padding: 13, borderWidth: 1, borderRadius: 10 },
  pushIcon: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  pushTitle: { fontSize: 13, fontWeight: '600' },
  pushSubtitle: { fontSize: 11, marginTop: 2 },
  enabledBadge: { backgroundColor: `${t.moving}18`, borderRadius: 5, paddingHorizontal: 9, paddingVertical: 4, overflow: 'hidden' },
  enabledText: { fontSize: 11, fontWeight: '600' },
  enableBtn: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 6 },
  enableBtnText: { fontSize: 12, fontWeight: '600' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 2 },
  filterRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  filterTab: { flex: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
  filterCount: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] as any },
  filterLabel: { fontSize: 10, letterSpacing: 0.2 },
  listContent: { paddingTop: 4, paddingBottom: 20 },
  rule: { flexDirection: 'row', alignItems: 'stretch', marginHorizontal: 14, marginTop: 8, borderRadius: 12, borderWidth: 1, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 3 },
  cardGloss: { position: 'absolute', top: 0, left: 0, right: 0, height: 36, backgroundColor: 'rgba(255,255,255,0.1)', borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  ruleMain: { flex: 1, paddingHorizontal: 16, paddingVertical: 14 },
  ruleName: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  ruleMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ruleDot: { width: 7, height: 7, borderRadius: 4 },
  ruleMetaText: { fontSize: 11, fontWeight: '500' },
  ruleDiv: { width: 1, height: 11 },
  statusText: { fontSize: 11, fontWeight: '600' },
  moreBtn: { width: 44, alignItems: 'center', justifyContent: 'center' },
  errorRow: { paddingHorizontal: 16, paddingVertical: 8 },
  errorText: { fontSize: 12 },
  empty: { flexGrow: 1, justifyContent: 'center' },
  emptyCopy: { alignItems: 'center', padding: 36 },
  emptyTitle: { marginTop: 14, fontSize: 16, fontWeight: '600' },
  emptySubtitle: { marginTop: 6, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  emptyAction: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, backgroundColor: `${t.red}14` },
  emptyActionText: { fontSize: 13, fontWeight: '600' },
  menuShade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)', justifyContent: 'flex-end', padding: 14 },
  menuCard: { borderRadius: 9, paddingBottom: 7, marginBottom: 20, overflow: 'hidden' },
  menuTitle: { fontSize: 14, fontWeight: '700', paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: 1 },
  menuAction: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14 },
  menuActionText: { fontSize: 14 },
}); }
