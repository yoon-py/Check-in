import { useAuth } from '@/lib/auth-context';
import { authWithApple, authWithPhone, setSessionToken } from '@/lib/api';
import { Image } from 'expo-image';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

WebBrowser.maybeCompleteAuthSession();

const API_BASE = (process.env.EXPO_PUBLIC_API_URL ?? 'https://checkin-api.yoonpub0.workers.dev').replace(/\/+$/, '');

export default function LoginScreen() {
  const { signIn, sessionToken } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'main' | 'phone' | 'verify'>('main');
  const [phoneInput, setPhoneInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const pendingPhoneRef = useRef('');

  if (sessionToken) {
    return <Redirect href="/(tabs)" />;
  }

  async function handleAuthResult(st: string | undefined, uid: string | undefined, error: string | undefined) {
    if (error) {
      Alert.alert('로그인 실패', `인증 오류: ${error}`);
      return;
    }
    if (st && uid) {
      setSessionToken(st);
      await signIn(st, uid);
    } else {
      Alert.alert('로그인 실패', '인증 정보를 받지 못했습니다.');
    }
  }

  async function handleGoogleLogin() {
    setBusy(true);
    try {
      const returnUrl = Linking.createURL('auth');
      const startUrl = `${API_BASE}/auth/google/start?return_url=${encodeURIComponent(returnUrl)}`;
      const result = await WebBrowser.openAuthSessionAsync(startUrl, returnUrl);

      if (result.type === 'success' && result.url) {
        const parsed = Linking.parse(result.url);
        await handleAuthResult(
          parsed.queryParams?.session_token as string | undefined,
          parsed.queryParams?.user_id as string | undefined,
          parsed.queryParams?.error as string | undefined,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      Alert.alert('로그인 실패', message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAppleLogin() {
    setBusy(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        Alert.alert('로그인 실패', 'Apple 인증 토큰을 받지 못했습니다.');
        return;
      }

      const fullName = [credential.fullName?.familyName, credential.fullName?.givenName]
        .filter(Boolean)
        .join('') || undefined;

      const result = await authWithApple(credential.identityToken, fullName);
      if (result.sessionToken && result.user) {
        setSessionToken(result.sessionToken);
        await signIn(result.sessionToken, result.user.userId);
      } else {
        Alert.alert('로그인 실패', '인증 정보를 받지 못했습니다.');
      }
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') {
        return;
      }
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      Alert.alert('로그인 실패', message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePhoneSendCode() {
    const phone = phoneInput.trim();
    if (!phone) {
      Alert.alert('입력 필요', '전화번호를 입력해주세요.');
      return;
    }
    setBusy(true);
    try {
      await authWithPhone(phone);
      pendingPhoneRef.current = phone;
      setMode('verify');
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      Alert.alert('인증 실패', message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePhoneVerify() {
    const code = codeInput.trim();
    if (!code) {
      Alert.alert('입력 필요', '인증번호를 입력해주세요.');
      return;
    }
    setBusy(true);
    try {
      const result = await authWithPhone(pendingPhoneRef.current, code);
      if (result.sessionToken && result.user) {
        setSessionToken(result.sessionToken);
        await signIn(result.sessionToken, result.user.userId);
      } else {
        Alert.alert('인증 실패', '인증번호가 올바르지 않습니다.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      Alert.alert('인증 실패', message);
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'phone' || mode === 'verify') {
    return (
      <KeyboardAvoidingView
        style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.content}>
          <View style={styles.hero}>
            <ThemedText style={styles.title}>
              {mode === 'phone' ? '전화번호 입력' : '인증번호 입력'}
            </ThemedText>
            <ThemedText style={styles.subtitle}>
              {mode === 'phone'
                ? '인증번호를 받을 전화번호를 입력해주세요'
                : `${pendingPhoneRef.current}로 전송된 인증번호를 입력해주세요`}
            </ThemedText>
          </View>

          <View style={styles.phoneSection}>
            {mode === 'phone' ? (
              <TextInput
                value={phoneInput}
                onChangeText={setPhoneInput}
                style={styles.phoneInput}
                keyboardType="phone-pad"
                placeholder="010-0000-0000"
                placeholderTextColor="#b0b8c1"
                autoFocus
              />
            ) : (
              <TextInput
                value={codeInput}
                onChangeText={setCodeInput}
                style={styles.phoneInput}
                keyboardType="number-pad"
                placeholder="인증번호 6자리"
                placeholderTextColor="#b0b8c1"
                maxLength={6}
                autoFocus
              />
            )}

            <Pressable
              style={({ pressed }) => [
                styles.loginButton,
                styles.phoneConfirmButton,
                pressed && styles.loginButtonPressed,
                busy && styles.loginButtonDisabled,
              ]}
              onPress={mode === 'phone' ? handlePhoneSendCode : handlePhoneVerify}
              disabled={busy}>
              {busy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <ThemedText style={styles.loginButtonText}>
                  {mode === 'phone' ? '인증번호 받기' : '확인'}
                </ThemedText>
              )}
            </Pressable>

            <Pressable
              style={styles.backButton}
              onPress={() => {
                setMode('main');
                setCodeInput('');
              }}>
              <ThemedText style={styles.backButtonText}>뒤로</ThemedText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.content}>
        <View style={styles.hero}>
          <Image
            source={require('@/assets/images/login-logo.png')}
            contentFit="contain"
            style={styles.logoImage}
          />
          <ThemedText style={styles.title}>괜찮아?</ThemedText>
          <ThemedText style={styles.subtitle}>
            당신의 상태를 소중한 사람에게 전달해요
          </ThemedText>
        </View>

        <View style={styles.bottom}>
          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              styles.phoneLoginButton,
              pressed && styles.loginButtonPressed,
              busy && styles.loginButtonDisabled,
            ]}
            onPress={() => setMode('phone')}
            disabled={busy}>
            <ThemedText style={styles.loginButtonText}>전화번호로 시작하기</ThemedText>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              styles.googleButton,
              pressed && styles.loginButtonPressed,
              busy && styles.loginButtonDisabled,
            ]}
            onPress={handleGoogleLogin}
            disabled={busy}>
            <ThemedText style={styles.loginButtonText}>Google로 시작하기</ThemedText>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              styles.appleButton,
              pressed && styles.loginButtonPressed,
              busy && styles.loginButtonDisabled,
            ]}
            onPress={handleAppleLogin}
            disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <ThemedText style={styles.loginButtonText}> Apple로 시작하기</ThemedText>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f7f9f8',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 32,
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoImage: {
    width: 140,
    height: 140,
    marginBottom: 28,
    borderRadius: 70,
  },
  title: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 26,
    color: '#6b7280',
    textAlign: 'center',
  },
  bottom: {
    paddingBottom: 40,
    gap: 12,
  },
  loginButton: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
  },
  loginButtonPressed: {
    opacity: 0.85,
  },
  loginButtonDisabled: {
    opacity: 0.5,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  phoneLoginButton: {
    backgroundColor: '#4ecb71',
  },
  googleButton: {
    backgroundColor: '#1a73e8',
  },
  appleButton: {
    backgroundColor: '#000000',
  },
  phoneSection: {
    paddingBottom: 40,
    gap: 12,
  },
  phoneInput: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontSize: 18,
    color: '#1a1a1a',
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    textAlign: 'center',
  },
  phoneConfirmButton: {
    backgroundColor: '#4ecb71',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  backButtonText: {
    color: '#6b7280',
    fontSize: 15,
    fontWeight: '600',
  },
});
