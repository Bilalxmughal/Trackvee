import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TrackveeIndicator as ActivityIndicator } from '../src/components/TrackveeLoader';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PhosphorIcon } from '../src/components/PhosphorIcon';
import { useTheme } from '../src/hooks/useTheme';
import type { AppTheme } from '../src/theme';
import { getCacheSize, clearCache } from '../src/lib/offlineMapCache';

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function OfflineMapScreen() {
  const t = useTheme();
  const styles = useMemo(() => createStyles(t), [t]);
  const [cacheInfo, setCacheInfo] = useState<{ count: number; bytes: number } | null>(null);

  const loadCacheInfo = useCallback(async () => {
    const info = await getCacheSize();
    setCacheInfo(info);
  }, []);

  useFocusEffect(useCallback(() => {
    void loadCacheInfo();
  }, [loadCacheInfo]));

  const handleClear = () => {
    Alert.alert(
      'Clear Offline Cache',
      'This will delete all downloaded map tiles. You will need to re-download them to use offline maps.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: async () => {
          await clearCache();
          await loadCacheInfo();
          Alert.alert('Cleared', 'Offline map cache has been cleared.');
        }},
      ],
    );
  };

  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)/more'); };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Go back">
          <PhosphorIcon name="arrow-left" size={19} color={t.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Offline Maps</Text>
          <Text style={styles.headerSubtitle}>Offline map availability</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Cache Status */}
        <View style={[styles.card, { borderColor: t.border }]}>
          <View style={styles.cardHeader}>
            <PhosphorIcon name="database" size={16} color={t.secondary} />
            <Text style={[styles.cardTitle, { color: t.ink }]}>Cache Status</Text>
          </View>
          {cacheInfo ? (
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: t.ink }]}>{cacheInfo.count.toLocaleString()}</Text>
                <Text style={[styles.statLabel, { color: t.secondary }]}>Tiles Cached</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: t.ink }]}>{fmtBytes(cacheInfo.bytes)}</Text>
                <Text style={[styles.statLabel, { color: t.secondary }]}>Storage Used</Text>
              </View>
            </View>
          ) : (
            <ActivityIndicator color={t.red} style={{ margin: 16 }} />
          )}
          {cacheInfo && cacheInfo.count > 0 && (
            <Pressable onPress={handleClear} style={[styles.clearBtn, { borderColor: t.red }]} accessibilityRole="button">
              <PhosphorIcon name="trash" size={14} color={t.red} />
              <Text style={[styles.clearBtnText, { color: t.red }]}>Clear Cache</Text>
            </Pressable>
          )}
        </View>

        {/* Benefit Info */}
        <View style={[styles.benefitCard, { backgroundColor: `${t.red}0d` }]}>
          <View style={[styles.benefitIconWrap, { backgroundColor: `${t.red}18` }]}>
            <PhosphorIcon name="map-pin" size={18} color={t.red} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.benefitTitle, { color: t.ink }]}>Cached maps remain available</Text>
            <Text style={[styles.benefitText, { color: t.secondary }]}>Previously cached map tiles can still appear without internet. New offline downloads will be enabled when a licensed map provider is configured.</Text>
          </View>
        </View>

        <Text style={[styles.note, { color: t.muted }]}>
          Existing cached tiles are stored on this device and cleared when the app is reinstalled or its data is removed.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(t: AppTheme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border, gap: 12 },
    back: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg2 },
    headerCopy: { flex: 1 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: t.ink },
    headerSubtitle: { fontSize: 11, color: t.secondary, marginTop: 1 },
    content: { paddingHorizontal: 16, paddingTop: 16, gap: 12, paddingBottom: 32 },
    card: { borderRadius: 16, backgroundColor: t.card, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.border },
    cardTitle: { fontSize: 14, fontWeight: '700' },
    statsRow: { flexDirection: 'row', padding: 16, gap: 20 },
    statItem: { alignItems: 'center' },
    statValue: { fontSize: 22, fontWeight: '700' },
    statLabel: { fontSize: 10, fontWeight: '600', marginTop: 2, textTransform: 'uppercase' },
    clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 14, marginBottom: 14, padding: 10, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
    clearBtnText: { fontSize: 13, fontWeight: '600' },
    progressBar: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
    progressFill: { height: '100%', borderRadius: 3 },
    progressText: { fontSize: 12, textAlign: 'center', marginBottom: 8 },
    cancelBtn: { alignItems: 'center', paddingVertical: 6 },
    cancelBtnText: { fontSize: 13 },
    benefitCard: { borderRadius: 14, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    benefitIconWrap: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 },
    benefitTitle: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
    benefitText: { fontSize: 12, lineHeight: 18 },
    sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.7, marginTop: 4, marginBottom: 2 },
    sectionNote: { fontSize: 11, marginBottom: 4 },
    presetsCard: { borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
    presetRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
    presetDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
    presetName: { fontSize: 14, fontWeight: '600' },
    presetBounds: { fontSize: 10, marginTop: 2 },
    dlBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9 },
    dlBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
    note: { fontSize: 10.5, textAlign: 'center', marginTop: 4 },
  });
}
