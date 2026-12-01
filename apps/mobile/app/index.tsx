import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import logo from '../assets/trackvee-logo.png';
import appIcon from '../assets/favicon.png';
import fleetIllustration from '../assets/get-started-fleet.png';
import { useAuth } from '../src/auth/AuthProvider';
import { useTheme } from '../src/hooks/useTheme';
import type { AppTheme } from '../src/theme';

export default function GetStartedScreen() {
  const t = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const compact = windowHeight < 700;
  const styles = useMemo(() => createStyles(t, compact), [t, compact]);
  const { user, loading } = useAuth();

  const pulse = useRef(new Animated.Value(1)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const illustrationMotion = useRef(new Animated.Value(0)).current;
  const openingSignIn = useRef(false);
  const illustrationHeight = compact ? 210 : 300;

  const openSignIn = () => {
    if (openingSignIn.current) return;
    openingSignIn.current = true;
    router.replace('/login');
  };

  useEffect(() => {
    if (!loading && user) router.replace('/map');
  }, [loading, user]);

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.82, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [loading, user, pulse]);

  useEffect(() => {
    if (loading || user) return;
    const entrance = Animated.timing(intro, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    const illustration = Animated.loop(Animated.sequence([
      Animated.timing(illustrationMotion, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(illustrationMotion, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]));
    entrance.start();
    illustration.start();
    return () => { entrance.stop(); illustration.stop(); };
  }, [loading, user, intro, illustrationMotion]);

  if (loading || user) {
    return (
      <SafeAreaView style={[styles.safe, { alignItems: 'center', justifyContent: 'center' }]}>
        <Animated.Image source={appIcon} style={[styles.splashIcon, { opacity: pulse }]} resizeMode="contain" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Animated.View style={[styles.hero, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
          <Image source={logo} resizeMode="contain" style={styles.logo} accessibilityLabel="Trackvee" />
          <Text style={styles.eyebrow}>FLEET TRACKING, MADE SIMPLE</Text>
          <Text style={styles.title}>Your fleet.{ '\n' }<Text style={styles.titleAccent}>Always in view.</Text></Text>
          <Text style={styles.subtitle}>Live locations, trip history and alerts in one place.</Text>
          <View style={[styles.routeArt, compact && styles.routeArtCompact]} accessibilityElementsHidden>
            <View style={styles.illustrationGlow} />
            <Animated.Image
              source={fleetIllustration}
              resizeMode="contain"
              style={[
                styles.fleetIllustration,
                { height: illustrationHeight, width: Math.min(windowWidth - 20, 430), transform: [{ translateY: illustrationMotion.interpolate({ inputRange: [0, 1], outputRange: [3, -7] }) }, { scale: illustrationMotion.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.08] }) }] },
              ]}
            />
            <View style={[styles.liveBadge, { backgroundColor: t.card }]}>
              <Animated.View style={[styles.liveDot, { backgroundColor: t.moving, opacity: pulse }]} />
              <Text style={[styles.liveBadgeText, { color: t.ink }]}>TRACKING PREVIEW</Text>
            </View>
          </View>
        </Animated.View>
        <Animated.View style={[styles.actions, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
          <Pressable accessibilityRole="button" onPress={openSignIn} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Get Started</Text>
          </Pressable>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

function createStyles(t: AppTheme, compact: boolean) { return StyleSheet.create({
  safe: { flex: 1, backgroundColor: t.bg },
  splashIcon: { width: 120, height: 120 },
  content: { flex: 1, paddingHorizontal: 28, paddingTop: compact ? 8 : 20, paddingBottom: compact ? 10 : 18 },
  hero: { flex: 1, justifyContent: 'center' },
  logo: { width: compact ? 175 : 190, height: compact ? 50 : 54, alignSelf: 'center', marginBottom: compact ? 24 : 34 },
  eyebrow: { color: t.red, fontSize: 10, fontWeight: '700', letterSpacing: 1.4, marginBottom: 9 },
  title: { fontSize: compact ? 30 : 35, lineHeight: compact ? 36 : 42, fontWeight: '700', color: t.ink, letterSpacing: -0.8 },
  titleAccent: { color: t.red },
  subtitle: { fontSize: compact ? 13 : 14, lineHeight: compact ? 19 : 21, color: t.secondary, marginTop: compact ? 9 : 11, maxWidth: 315 },
  routeArt: { height: 300, marginTop: 18, marginHorizontal: -18, alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' },
  routeArtCompact: { height: 210, marginTop: 10 },
  illustrationGlow: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(220, 38, 38, 0.04)' },
  fleetIllustration: { zIndex: 1 },
  liveBadge: { position: 'absolute', top: 7, right: 8, zIndex: 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  liveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  liveBadgeText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  actions: { marginTop: compact ? 8 : 14, marginBottom: 8 },
  primaryButton: { height: 54, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.red },
  pressed: { opacity: 0.82 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
}); }
