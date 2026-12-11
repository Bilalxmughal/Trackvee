import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../hooks/useTheme';
import logo from '../../assets/trackvee-logo.png';

const AnimatedRect = Animated.createAnimatedComponent(Rect as any);
const PIN_PATH = 'M24 53C21.3 49.4 7 32.2 7 20.5a17 17 0 1 1 34 0c0 11.7-14.3 28.9-17 32.5Z';

export function TrackveeLoader() {
  const t = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: t.bg }]} accessibilityRole="progressbar" accessibilityLabel="Loading Trackvee">
      <LocationMark size={54} halo />
      <Image source={logo} resizeMode="contain" style={styles.logo} accessibilityLabel="Trackvee" />
    </View>
  );
}

export function TrackveeIndicator({
  size = 'small',
  style,
}: {
  size?: 'small' | 'large' | number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const markSize = typeof size === 'number' ? size : size === 'large' ? 36 : 20;
  return (
    <View style={[{ width: markSize + 4, height: markSize + 7, alignItems: 'center', justifyContent: 'center' }, style]} accessibilityRole="progressbar" accessibilityLabel="Loading">
      <LocationMark size={markSize} />
    </View>
  );
}

export function TrackveeRefreshOverlay({ visible, top = 14 }: { visible: boolean; top?: number }) {
  if (!visible) return null;
  return (
    <View pointerEvents="none" style={[styles.refreshOverlay, { top }]}>
      <TrackveeIndicator size="large" />
    </View>
  );
}

function LocationMark({ size, halo = false }: { size: number; halo?: boolean }) {
  const fill = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fillLoop = Animated.loop(Animated.sequence([
      Animated.timing(fill, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      Animated.timing(fill, { toValue: 0, duration: 500, easing: Easing.in(Easing.quad), useNativeDriver: false }),
    ]));
    const liftLoop = Animated.loop(Animated.sequence([
      Animated.timing(lift, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(lift, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    fillLoop.start();
    liftLoop.start();
    return () => { fillLoop.stop(); liftLoop.stop(); };
  }, [fill, lift]);

  const fillY = fill.interpolate({ inputRange: [0, 1], outputRange: [54, 0] });
  const fillHeight = fill.interpolate({ inputRange: [0, 1], outputRange: [0, 54] });
  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [2, -3] });

  return (
    <Animated.View style={{ width: size + (halo ? 14 : 0), height: size + 6, alignItems: 'center', justifyContent: 'center', transform: [{ translateY }] }}>
      {halo && <View style={styles.halo} />}
      <Svg width={size} height={size * 1.11} viewBox="0 0 48 56">
        <Defs>
          <LinearGradient id="trackveeLoaderFill" x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#dc2626" />
            <Stop offset="0.48" stopColor="#f97316" />
            <Stop offset="1" stopColor="#2563eb" />
          </LinearGradient>
          <ClipPath id="trackveeLoaderPinClip"><Path d={PIN_PATH} /></ClipPath>
        </Defs>
        <Path d={PIN_PATH} fill="#0b1730" />
        <AnimatedRect x={0} y={fillY} width={48} height={fillHeight} fill="url(#trackveeLoaderFill)" clipPath="url(#trackveeLoaderPinClip)" />
        <Circle cx={24} cy={20.5} r={9.5} fill="#fff" />
        <Circle cx={24} cy={20.5} r={4.5} fill="#dc2626" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  refreshOverlay: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 20 },
  halo: { position: 'absolute', width: 60, height: 60, borderWidth: 1, borderRadius: 30, borderColor: '#dc262624', backgroundColor: '#dc262608' },
  logo: { width: 178, height: 30 },
});
