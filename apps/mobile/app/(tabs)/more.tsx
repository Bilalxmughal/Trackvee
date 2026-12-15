import { Alert, Animated, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/auth/AuthProvider';
import { usePortalPermissions } from '../../src/auth/PortalPermissionsProvider';
import { PhosphorIcon } from '../../src/components/PhosphorIcon';
import { useTheme } from '../../src/hooks/useTheme';
import { useThemeContext, type ThemeMode } from '../../src/contexts/ThemeContext';
import api from '../../src/lib/api';

type SocialPlatform = 'linkedin' | 'facebook' | 'instagram' | 'tiktok';
type SocialLinks = Record<SocialPlatform, { url: string; enabled: boolean }>;
const DEFAULT_SOCIAL_LINKS: SocialLinks = {
  linkedin: { url: 'https://www.linkedin.com/company/trackvee', enabled: true },
  facebook: { url: 'https://www.facebook.com/Trackvee', enabled: true },
  instagram: { url: 'https://www.instagram.com/Trackvee', enabled: true },
  tiktok: { url: '', enabled: true },
};
const SOCIAL_PLATFORMS: { id: SocialPlatform; label: string; icon: string; color: string; tint: string }[] = [
  { id: 'linkedin', label: 'LinkedIn', icon: 'linkedin-logo', color: '#0A66C2', tint: '#0A66C210' },
  { id: 'facebook', label: 'Facebook', icon: 'facebook-logo', color: '#1877F2', tint: '#1877F210' },
  { id: 'instagram', label: 'Instagram', icon: 'instagram-logo', color: '#C13584', tint: '#C1358410' },
  { id: 'tiktok', label: 'TikTok', icon: 'tiktok-logo', color: '#111827', tint: '#11182710' },
];

export default function MoreScreen() {
  const t = useTheme();
  const { user, logout } = useAuth();
  const { canDo } = usePortalPermissions();
  const { themeMode, setThemeMode } = useThemeContext();
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Account';
  const initial = name[0]?.toUpperCase() ?? 'U';
  const roleLabel = user?.role.replace('client_', '').replaceAll('_', ' ') || '';
  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [socialLinks, setSocialLinks] = useState<SocialLinks>(DEFAULT_SOCIAL_LINKS);
  const visibleSocialPlatforms = SOCIAL_PLATFORMS.filter(platform => {
    const link = socialLinks[platform.id];
    return link.enabled === true && (!link.url || isSafeSocialUrl(platform.id, link.url));
  });
  const slideAnim = useRef(new Animated.Value(80)).current;

  const openSignOut = () => {
    setShowSignOutConfirm(true);
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }).start();
  };
  const closeSignOut = () => {
    Animated.timing(slideAnim, { toValue: 80, duration: 200, useNativeDriver: true }).start(() => setShowSignOutConfirm(false));
  };
  const confirmSignOut = () => {
    closeSignOut();
    setTimeout(() => {
      void logout().catch(error => {
        const message = error instanceof Error ? error.message : 'Please check your connection and try again.';
        Alert.alert('Unable to sign out', message);
      });
    }, 220);
  };

  const openLegalPage = (path: 'privacy' | 'terms' | 'account-deletion') => {
    void WebBrowser.openBrowserAsync(`https://trackvee.com/${path}`, {
      controlsColor: t.red,
      dismissButtonStyle: 'close',
      enableBarCollapsing: true,
    }).catch(() => Alert.alert('Unable to open page', 'Check your internet connection and try again.'));
  };

  useFocusEffect(useCallback(() => {
    let active = true;
    api.get<{ socials?: Partial<SocialLinks> } | null>('/site-settings/contact')
      .then(response => {
        if (!active) return;
        setSocialLinks({ ...DEFAULT_SOCIAL_LINKS, ...(response.data?.socials ?? {}) });
      })
      .catch(() => {});
    return () => { active = false; };
  }, []));

  const openSocial = (platform: SocialPlatform, rawUrl: string) => {
    try {
      const url = new URL(rawUrl.trim());
      const domains: Record<SocialPlatform, string> = { linkedin: 'linkedin.com', facebook: 'facebook.com', instagram: 'instagram.com', tiktok: 'tiktok.com' };
      const domain = domains[platform];
      if (url.protocol !== 'https:' || url.username || url.password || ![domain, `www.${domain}`].includes(url.hostname)) return;
      void Linking.openURL(url.toString())
        .catch(() => Alert.alert('Unable to open link', 'Check your internet connection and try again.'));
    } catch {
      Alert.alert('Social link unavailable', 'This social link has not been configured yet.');
    }
  };

  const hasRouteHistory = canDo('map') || canDo('vehicles');
  const hasFleet = hasRouteHistory || canDo('share-links') || canDo('device-health') || canDo('geofences') || canDo('pois') || canDo('driver-behavior') || canDo('maintenance') || canDo('alerts') || canDo('engine_cut');
  const hasAdmin = canDo('users');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>


        {/* Header */}
        <Text style={[styles.pageTitle, { color: t.ink }]}>More</Text>

        {/* Profile Card */}
        <View style={[styles.profileCard, { backgroundColor: t.card, shadowColor: '#000' }]}>
          <View style={[styles.avatar, { backgroundColor: t.red }]}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, { color: t.ink }]} numberOfLines={1}>{name}</Text>
            {!!roleLabel && <Text style={[styles.profileRole, { color: t.secondary }]} numberOfLines={1}>{roleLabel}</Text>}
            <Text style={[styles.profileOrg, { color: t.muted }]} numberOfLines={1}>{user?.organizationName || user?.email || ''}</Text>
          </View>
          <View style={[styles.profileBadge, { backgroundColor: t.bg2 }]}>
            <PhosphorIcon name="shield" size={14} color={t.red} />
          </View>
        </View>

        {/* Crew Scan */}
        <SectionLabel label="AIRLINES" t={t} />
        <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
          <Row icon="nfc" iconBg="#dc26260f" iconColor="#dc2626" title="Crew Scan" sub="NFC card scan for crew check-in/out" t={t} onPress={() => router.push('/scan')} last />
        </View>

        {/* Fleet Tools */}
        {hasFleet ? (
          <>
            <SectionLabel label="FLEET TOOLS" t={t} />
            {hasRouteHistory && (
              <View style={styles.toolGrid}>
                <QuickToolCard icon="report" iconBg="#dc26260f" iconColor="#dc2626" title="History" sub="Vehicle routes and stop events" t={t} onPress={() => router.push('/history')} />
                <QuickToolCard icon="replay" iconBg="#7C3AED0f" iconColor="#7C3AED" title="Replay" sub="Replay a vehicle trip" t={t} onPress={() => router.push('/replay')} />
              </View>
            )}
            <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
              {canDo('alerts') && <Row icon="bell" iconBg="#EF44440f" iconColor="#EF4444" title="Alerts" sub="History and notifications" t={t} onPress={() => router.push('/alerts')} />}
              {canDo('device-health', 'view') && <Row icon="cpu" iconBg="#3B82F60f" iconColor="#3B82F6" title="Device Health" sub="Connection, GPS and power status" t={t} onPress={() => router.push('/device-health')} />}
              {canDo('maintenance') && <Row icon="tool" iconBg="#F59E0B0f" iconColor="#F59E0B" title="Maintenance" sub="Service history and reminders" t={t} onPress={() => router.push('/maintenance')} />}
              {canDo('driver-behavior') && <Row icon="activity" iconBg="#10B9810f" iconColor="#10B981" title="Driver Behavior" sub="Safety scores and events" t={t} onPress={() => router.push('/behavior')} />}
              {canDo('geofences') && <Row icon="geofence" iconBg="#8B5CF60f" iconColor="#8B5CF6" title="Geofences" sub="Circle and polygon zones" t={t} onPress={() => router.push('/geofences')} />}
              {canDo('pois') && <Row icon="map-pin" iconBg="#EC48990f" iconColor="#EC4899" title="Points of Interest" sub="Saved locations" t={t} onPress={() => router.push('/pois')} last={!canDo('engine_cut')} />}
              {canDo('engine_cut') && <Row icon="bolt" iconBg="#EF44440f" iconColor="#EF4444" title="Command Center" sub="Engine cut and restore" t={t} onPress={() => router.push('/command-center')} />}
              {canDo('share-links') && <Row icon="share" iconBg="#06B6D40f" iconColor="#06B6D4" title="Share Links" sub="Share live vehicle location" t={t} onPress={() => router.push('/share-links')} last />}
            </View>
          </>
        ) : null}

        {/* Administration */}
        {hasAdmin ? (
          <>
            <SectionLabel label="ADMINISTRATION" t={t} />
            <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
              {canDo('users') && <Row icon="users" iconBg="#8B5CF60f" iconColor="#8B5CF6" title="Users" sub="Manage accounts and access" t={t} onPress={() => router.push('/users')} />}
              <Row icon="settings" iconBg="#6B72800f" iconColor="#6B7280" title="Settings" sub="Notifications and preferences" t={t} onPress={() => router.push('/settings')} last />
            </View>
          </>
        ) : (
          <>
            <SectionLabel label="ADMINISTRATION" t={t} />
            <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
              <Row icon="settings" iconBg="#6B72800f" iconColor="#6B7280" title="Settings" sub="Notifications and preferences" t={t} onPress={() => router.push('/settings')} last />
            </View>
          </>
        )}

        {/* Preferences */}
        <SectionLabel label="PREFERENCES" t={t} />
        <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
          <AppearanceRow themeMode={themeMode} setThemeMode={setThemeMode} t={t} />
          <Row icon="map-off" iconBg="#10B9810f" iconColor="#10B981" title="Offline Maps" sub="Download tiles for offline use" t={t} onPress={() => router.push('/offline-map')} />
          <Row icon="headset" iconBg="#3B82F60f" iconColor="#3B82F6" title="Support" sub="WhatsApp, phone or email" t={t} onPress={() => router.push('/support')} last />
        </View>

        {/* Social links */}
        {visibleSocialPlatforms.length > 0 && (
          <View style={styles.socialSection}>
            <SectionLabel label="STAY IN THE LOOP" t={t} />
            <View style={styles.socialGrid}>
              {visibleSocialPlatforms.map(platform => (
                <Pressable
                  key={platform.id}
                  accessibilityRole="link"
                  accessibilityLabel={`Follow Trackvee on ${platform.label}`}
                  onPress={() => openSocial(platform.id, socialLinks[platform.id].url)}
                  style={({ pressed }) => [styles.socialButton, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <View style={[styles.iconWrap, { backgroundColor: platform.tint }]}>
                    <PhosphorIcon name={platform.icon} size={22} color={platform.color} />
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Legal and privacy */}
        <SectionLabel label="LEGAL & PRIVACY" t={t} />
        <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
          <Row icon="shield" iconBg="#3B82F60f" iconColor="#3B82F6" title="Privacy Policy" sub="How Trackvee handles account and vehicle data" t={t} onPress={() => openLegalPage('privacy')} />
          <Row icon="file-download" iconBg="#6B72800f" iconColor="#6B7280" title="Terms of Service" sub="Terms for using Trackvee services" t={t} onPress={() => openLegalPage('terms')} />
          <Row icon="trash" iconBg="#EF44440f" iconColor="#EF4444" title="Request account deletion" sub="Request removal of your account data" t={t} onPress={() => openLegalPage('account-deletion')} last />
        </View>

        {/* Account */}
        <SectionLabel label="ACCOUNT" t={t} />
        <View style={[styles.card, { backgroundColor: t.card, shadowColor: '#000' }]}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: '#6B72800f' }]}>
              <PhosphorIcon name="building" size={18} color="#6B7280" />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: t.ink }]} numberOfLines={1}>{user?.organizationName || '—'}</Text>
              <Text style={[styles.rowSub, { color: t.secondary }]}>Organization</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Pressable onPress={openSignOut} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={[styles.iconWrap, { backgroundColor: '#EF44440f' }]}>
              <PhosphorIcon name="logout" size={18} color="#EF4444" />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: '#EF4444' }]}>Sign out</Text>
              <Text style={[styles.rowSub, { color: t.secondary }]}>End your current session</Text>
            </View>
          </Pressable>
        </View>

        <Text style={[styles.version, { color: t.muted }]}>Trackvee Live · Version {appVersion}</Text>
      </ScrollView>

      {/* Sign out bottom confirmation */}
      {showSignOutConfirm && (
        <Pressable style={styles.overlay} onPress={closeSignOut}>
          <Animated.View style={[styles.signOutSheet, { backgroundColor: t.card, transform: [{ translateY: slideAnim }] }]}>
            <View style={[styles.sheetHandle, { backgroundColor: t.border }]} />
            <View style={[styles.sheetIconWrap, { backgroundColor: '#EF44440f' }]}>
              <PhosphorIcon name="logout" size={22} color="#EF4444" />
            </View>
            <Text style={[styles.sheetTitle, { color: t.ink }]}>Sign out?</Text>
            <Text style={[styles.sheetSub, { color: t.secondary }]}>You will need to sign in again to access your fleet.</Text>
            <Pressable onPress={confirmSignOut} style={styles.sheetConfirmBtn}>
              <Text style={styles.sheetConfirmText}>Sign out</Text>
            </Pressable>
            <Pressable onPress={closeSignOut} style={[styles.sheetCancelBtn, { backgroundColor: t.bg2 }]}>
              <Text style={[styles.sheetCancelText, { color: t.ink }]}>Cancel</Text>
            </Pressable>
          </Animated.View>
        </Pressable>
      )}
    </SafeAreaView>
  );
}

function SectionLabel({ label, t }: { label: string; t: ReturnType<typeof useTheme> }) {
  return <Text style={[styles.sectionLabel, { color: t.secondary }]}>{label}</Text>;
}

function QuickToolCard({ icon, iconBg, iconColor, title, sub, t, onPress }: {
  icon: string; iconBg: string; iconColor: string; title: string; sub: string;
  t: ReturnType<typeof useTheme>; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.toolCard, { backgroundColor: t.card, shadowColor: '#000', opacity: pressed ? 0.78 : 1 }]}>
      <View style={styles.toolCardTop}>
        <View style={[styles.toolIconWrap, { backgroundColor: iconBg }]}>
          <PhosphorIcon name={icon} size={19} color={iconColor} />
        </View>
        <PhosphorIcon name="chevron-right" size={16} color={t.muted} />
      </View>
      <Text style={[styles.toolCardTitle, { color: t.ink }]}>{title}</Text>
      <Text style={[styles.toolCardSub, { color: t.secondary }]} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );
}

function Row({
  icon, iconBg, iconColor, title, sub, t, onPress, last,
}: {
  icon: string; iconBg: string; iconColor: string; title: string; sub: string;
  t: ReturnType<typeof useTheme>; onPress: () => void; last?: boolean;
}) {
  return (
    <>
      <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
          <PhosphorIcon name={icon} size={18} color={iconColor} />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowTitle, { color: t.ink }]}>{title}</Text>
          <Text style={[styles.rowSub, { color: t.secondary }]}>{sub}</Text>
        </View>
        <PhosphorIcon name="chevron-right" size={16} color={t.muted} />
      </Pressable>
      {!last && <View style={[styles.divider, { backgroundColor: t.border }]} />}
    </>
  );
}

const MODES: { mode: ThemeMode; label: string; icon: string }[] = [
  { mode: 'light', label: 'Light', icon: 'sun' },
  { mode: 'dark', label: 'Dark', icon: 'moon' },
  { mode: 'system', label: 'System', icon: 'monitor' },
];

function AppearanceRow({ themeMode, setThemeMode, t }: { themeMode: ThemeMode; setThemeMode: (m: ThemeMode) => void; t: ReturnType<typeof useTheme> }) {
  return (
    <>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: '#F59E0B0f' }]}>
          <PhosphorIcon name="sun" size={18} color="#F59E0B" />
        </View>
        <Text style={[styles.rowTitle, { color: t.ink, flex: 1 }]}>Appearance</Text>
        <View style={[styles.segTrack, { backgroundColor: t.bg2 }]}>
          {MODES.map(({ mode, label, icon }) => {
            const active = themeMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setThemeMode(mode)}
                style={[styles.segBtn, active && { backgroundColor: t.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }]}
              >
                <PhosphorIcon name={icon} size={13} color={active ? t.red : t.secondary} />
                <Text style={[styles.segText, { color: active ? t.red : t.secondary, fontWeight: active ? '700' : '500' }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: t.border }]} />
    </>
  );
}

function isSafeSocialUrl(platform: SocialPlatform, rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl.trim());
    const domain: Record<SocialPlatform, string> = { linkedin: 'linkedin.com', facebook: 'facebook.com', instagram: 'instagram.com', tiktok: 'tiktok.com' };
    return url.protocol === 'https:' && !url.username && !url.password && [domain[platform], `www.${domain[platform]}`].includes(url.hostname);
  } catch { return false; }
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },

  pageTitle: { fontSize: 26, fontWeight: '800', marginBottom: 16, letterSpacing: -0.5 },

  profileCard: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 16, gap: 14,
    marginBottom: 8,
    shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarText: { fontSize: 20, fontWeight: '800', color: '#fff' },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 15, fontWeight: '700' },
  profileRole: { fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  profileOrg: { fontSize: 11, marginTop: 1 },
  profileBadge: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, marginTop: 20, marginBottom: 8, paddingHorizontal: 4 },

  card: {
    borderRadius: 16, overflow: 'hidden',
    shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  toolGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  toolCard: { flex: 1, minHeight: 116, borderRadius: 16, padding: 14, justifyContent: 'space-between', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  toolCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolIconWrap: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toolCardTitle: { fontSize: 14, fontWeight: '700', marginTop: 12 },
  toolCardSub: { fontSize: 11, lineHeight: 15, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 13 },
  iconWrap: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 11.5, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 67 },

  segTrack: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 2 },
  segBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8 },
  segText: { fontSize: 10.5 },

  version: { textAlign: 'center', marginTop: 24, fontSize: 11 },
  socialSection: { paddingHorizontal: 0 },
  socialSubtitle: { fontSize: 12, marginTop: -3 },
  socialGrid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  socialButton: { flex: 1, minWidth: 0, height: 46, alignItems: 'center', justifyContent: 'center' },

  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  signOutSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 24, paddingBottom: 36, paddingTop: 12, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: -4 }, elevation: 16 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, marginBottom: 20 },
  sheetIconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: '700', marginBottom: 6 },
  sheetSub: { fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 24 },
  sheetConfirmBtn: { width: '100%', backgroundColor: '#EF4444', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 10 },
  sheetConfirmText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  sheetCancelBtn: { width: '100%', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sheetCancelText: { fontSize: 15, fontWeight: '600' },
});
