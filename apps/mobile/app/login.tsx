import { useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../src/auth/AuthProvider';
import { PhosphorIcon } from '../src/components/PhosphorIcon';
import { useTheme } from '../src/hooks/useTheme';
import type { AppTheme } from '../src/theme';
import logo from '../assets/trackvee-logo.png';

export default function LoginScreen() {
  const { login, sessionRestoreFailed } = useAuth();
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = useMemo(() => createStyles(t), [t]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), password);
      router.replace('/map');
    } catch (cause) {
      if (isAxiosError(cause) && !cause.response) {
        setError('Unable to connect. Check your internet connection and try again.');
      } else if (isAxiosError(cause) && (cause.response?.status ?? 0) >= 500) {
        setError('Trackvee is temporarily unavailable. Please try again shortly.');
      } else if (isAxiosError(cause) && cause.response?.status === 401) {
        setError('Invalid email or password');
      } else if (!isAxiosError(cause) && cause instanceof Error && cause.message === 'Use a Trackvee client account to sign in to the mobile app.') {
        setError(cause.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <Pressable onPress={() => router.replace('/')} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to Get Started" hitSlop={10}>
        <PhosphorIcon name="arrow-left" size={22} color={t.ink} />
      </Pressable>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Image source={logo} resizeMode="contain" style={styles.logo} accessibilityLabel="Trackvee" />
            <View style={styles.accessLabel}><Text style={styles.accessText}>SECURE CLIENT ACCESS</Text></View>
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>Sign in to view and manage your fleet.</Text>
          </View>

          <View style={styles.formCard}>
            {sessionRestoreFailed && !error ? <Text accessibilityRole="alert" style={styles.error}>Unable to verify your saved session. Sign in again when your connection is available.</Text> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            <Text style={styles.label}>Email address</Text>
            <View style={[styles.inputRow, focused === 'email' && styles.inputFocused]}>
              <PhosphorIcon name="mail" size={18} color={focused === 'email' ? t.red : t.muted} />
              <TextInput value={email} onChangeText={setEmail} onFocus={() => setFocused('email')} onBlur={() => setFocused(null)} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="name@company.com" placeholderTextColor={t.muted} style={styles.fieldInput} accessibilityLabel="Email" />
            </View>
            <Text style={[styles.label, styles.passwordLabel]}>Password</Text>
            <View style={[styles.inputRow, focused === 'password' && styles.inputFocused]}>
              <PhosphorIcon name="shield" size={18} color={focused === 'password' ? t.red : t.muted} />
              <TextInput value={password} onChangeText={setPassword} onFocus={() => setFocused('password')} onBlur={() => setFocused(null)} secureTextEntry={!visible} autoComplete="current-password" textContentType="password" placeholder="Enter your password" placeholderTextColor={t.muted} style={[styles.fieldInput, styles.passwordInput]} accessibilityLabel="Password" onSubmitEditing={submit} returnKeyType="go" />
              <Pressable onPress={() => setVisible(v => !v)} hitSlop={12} style={styles.eye} accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}>
                <PhosphorIcon name={visible ? 'eye-off' : 'eye'} size={19} color={t.secondary} />
              </Pressable>
            </View>
            <Pressable disabled={busy || !email.trim() || !password} onPress={submit} style={({ pressed }) => [styles.submit, pressed && styles.submitPressed, (busy || !email.trim() || !password) && styles.submitDisabled]}>
              <Text style={styles.submitText}>{busy ? 'Signing in…' : 'Sign in'}</Text>
              {!busy && <PhosphorIcon name="arrow-right" size={19} color="#fff" />}
            </Pressable>
            <View style={styles.privacyRow}><PhosphorIcon name="shield" size={14} color={t.muted} /><Text style={styles.privacy}>Secure sign-in protects your account.</Text></View>
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>CREW ACCESS</Text>
            <View style={styles.dividerLine} />
          </View>
          <Pressable onPress={() => router.push('/scan')} style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.75 }]}>
            <View style={styles.driverIcon}><PhosphorIcon name="fleet" size={19} color={t.red} /></View>
            <View style={styles.driverCopy}><Text style={styles.scanBtnTitle}>Airline Driver Login</Text><Text style={styles.driverSubtitle}>Crew check-in and vehicle access</Text></View>
            <View style={styles.driverArrow}><PhosphorIcon name="arrow-right" size={17} color={t.secondary} /></View>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(t: AppTheme) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: t.bg }, fill: { flex: 1 },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: 10, paddingBottom: 28 },
    back: { height: 42, width: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 20, marginTop: 2, flexShrink: 0 },
    heading: { alignItems: 'center', marginBottom: 24 },
    logo: { width: 176, height: 50, marginBottom: 20 },
    accessLabel: { flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
    accessText: { color: t.red, fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
    title: { fontSize: 30, fontWeight: '700', color: t.ink, letterSpacing: -0.8 },
    subtitle: { fontSize: 14, color: t.secondary, marginTop: 7, textAlign: 'center' },
    formCard: { padding: 18, borderRadius: 16, borderWidth: 1, borderColor: t.cardBorder, backgroundColor: t.card, shadowColor: '#111827', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.06, shadowRadius: 14, elevation: 3 },
    label: { fontSize: 12, fontWeight: '700', color: t.ink, marginBottom: 8 },
    passwordLabel: { marginTop: 17 },
    inputRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, borderColor: t.border, borderWidth: 1, borderRadius: 10, backgroundColor: t.inputBg },
    inputFocused: { borderColor: t.red, backgroundColor: t.card },
    fieldInput: { flex: 1, height: 50, paddingHorizontal: 0, fontSize: 14, color: t.ink },
    passwordInput: { paddingRight: 48 },
    eye: { paddingHorizontal: 5, paddingVertical: 8 },
    error: { color: t.red, fontSize: 13, marginBottom: 16, lineHeight: 18 },
    submit: { marginTop: 22, height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: t.red, borderRadius: 10 },
    submitPressed: { opacity: 0.84 }, submitDisabled: { opacity: 0.55 },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    privacyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 15 },
    privacy: { color: t.muted, fontSize: 11 },
    dividerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 12, gap: 10 },
    dividerLine: { flex: 1, height: 1, backgroundColor: t.border },
    dividerText: { color: t.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
    scanBtn: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, borderColor: t.border, backgroundColor: t.card },
    driverIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(220, 38, 38, 0.08)' },
    driverCopy: { flex: 1 },
    scanBtnTitle: { fontSize: 13, fontWeight: '700', color: t.ink },
    driverSubtitle: { color: t.secondary, fontSize: 11, marginTop: 4 },
    driverArrow: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: t.inputBg },
  });
}
