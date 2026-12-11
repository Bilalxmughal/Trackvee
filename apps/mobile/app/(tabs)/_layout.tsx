import { Tabs } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhosphorIcon } from '../../src/components/PhosphorIcon';
import { usePortalPermissions } from '../../src/auth/PortalPermissionsProvider';
import { useTheme } from '../../src/hooks/useTheme';
import { TrackveeLoader } from '../../src/components/TrackveeLoader';
type BottomTabBarProps = { state: any; descriptors: any; navigation: any };

function TabItem({ route, focused, iconName, label, navigation, t, center = false }: { route: any; focused: boolean; iconName: string; label: string; navigation: any; t: any; center?: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (focused) {
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.28, useNativeDriver: true, damping: 6, stiffness: 400 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, damping: 10, stiffness: 300 }),
      ]).start();
    }
  }, [focused, scale]);

  const onPress = () => {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
  };

  if (center) return <Pressable style={styles.centerTab} onPress={onPress} hitSlop={{ top: 24 }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: focused }}>
    <Animated.View style={[styles.centerOrb, { backgroundColor: t.red, borderColor: t.bg, shadowColor: t.red, transform: [{ scale }] }, focused && styles.centerOrbFocused]}>
      <View pointerEvents="none" style={styles.centerOrbGloss} />
      <PhosphorIcon name={iconName} size={25} color="#fff" />
    </Animated.View>
    <View style={{ height: 22 }} />
    <Text style={[styles.label, { color: focused ? t.red : t.secondary, fontWeight: focused ? '700' : '600' }]}>{label}</Text>
  </Pressable>;

  return <Pressable style={styles.tab} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: focused }}>
    <Animated.View style={{ transform: [{ scale }] }}><PhosphorIcon name={iconName} size={22} color={focused ? t.red : t.secondary} /></Animated.View>
    <Text style={[styles.label, { color: focused ? t.red : t.secondary, fontWeight: focused ? '600' : '500' }]}>{label}</Text>
  </Pressable>;
}

const ICON_NAMES: Record<string, string> = {
  map: 'map', vehicles: 'fleet', dashboard: 'dashboard', reports: 'report', more: 'more',
};
function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const routes: any[] = state.routes;
  const tabCount = routes.length;
  const barWidth = useRef(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const indicatorWidth = useRef(new Animated.Value(0)).current;

  const visibleIndex = routes.findIndex((r: any) => r.key === state.routes[state.index]?.key);

  useEffect(() => {
    if (barWidth.current === 0) return;
    const tabW = barWidth.current / tabCount;
    const targetIndex = visibleIndex >= 0 ? visibleIndex : 0;
    Animated.spring(translateX, { toValue: tabW * targetIndex, useNativeDriver: false, damping: 20, stiffness: 260, mass: 0.8 }).start();
  }, [visibleIndex, tabCount, translateX]);

  return (
    <View
      style={[styles.bar, { backgroundColor: t.bg, borderTopColor: t.border, paddingBottom: Platform.OS === 'android' ? 5 : Math.max(insets.bottom, 5) }]}
      onLayout={e => {
        barWidth.current = e.nativeEvent.layout.width;
        const tabW = barWidth.current / tabCount;
        indicatorWidth.setValue(tabW);
        const targetIndex = visibleIndex >= 0 ? visibleIndex : 0;
        translateX.setValue(tabW * targetIndex);
      }}
    >
      {state.routes[state.index]?.name !== 'dashboard' && <Animated.View style={[styles.indicator, { backgroundColor: t.red, width: indicatorWidth, transform: [{ translateX }] }]} />}

      {routes.map((route: any) => {
        const { options } = descriptors[route.key];
        if (options.href === null && route.name !== 'dashboard') return <View key={route.key} style={styles.tab} />;
        const label = options.title ?? route.name;
        const focused = state.routes[state.index]?.key === route.key;
        const iconName = ICON_NAMES[route.name] ?? 'more';

        return (
          <TabItem
            key={route.key}
            route={route}
            focused={focused}
            iconName={iconName}
            label={label}
            navigation={navigation}
            t={t}
            center={route.name === 'dashboard'}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: 6,
    borderTopWidth: 0.5,
    overflow: 'visible',
  },
  indicator: {
    position: 'absolute',
    top: -6,
    left: 0,
    height: 3,
    borderRadius: 2,
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 6, gap: 3 },
  centerTab: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 6, gap: 3, zIndex: 2 },
  centerOrb: { position: 'absolute', top: -23, width: 56, height: 56, borderRadius: 28, borderWidth: 3, alignItems: 'center', justifyContent: 'center', elevation: 9, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.34, shadowRadius: 7, overflow: 'hidden' },
  centerOrbFocused: { elevation: 12, shadowOpacity: 0.42, shadowRadius: 9 },
  centerOrbGloss: { position: 'absolute', left: 7, right: 7, top: 4, height: 17, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.28)' },
  label: { fontSize: 11, marginBottom: 0 },
});

export default function TabLayout() {
  const t = useTheme();
  const { canDo, loading } = usePortalPermissions();
  if (loading) return <TrackveeLoader />;
  return (
    <Tabs
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
      initialRouteName="map"
    >
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="vehicles" options={{ title: 'Vehicles', href: canDo('vehicles') ? '/vehicles' : null }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports', href: canDo('reports') ? '/reports' : null }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
