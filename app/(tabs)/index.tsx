import { ThemedText } from '@/components/themed-text';
import { Image } from 'expo-image';
import Constants from 'expo-constants';
import {
  addEmergencyEmail,
  addEmergencyPhone,
  deleteUser,
  getConfiguredApiUrl,
  getUser,
  removeEmergencyEmail,
  removeEmergencyPhone,
  savePushToken,
  sendCheckIn,
  updateSettings,
  type UserState,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getStoredItem, setStoredItem, deleteStoredItem } from '@/lib/storage';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const NOTIFICATION_IDS_KEY = 'checkin_notification_ids';
const ONBOARDING_STORAGE_PREFIX = 'onboarding_seen';
const EMERGENCY_PUSH_TITLE = '긴급 메시지를 보냈어요';
const EMERGENCY_PUSH_BODY = '보호자에게 긴급 메시지를 전달했습니다.';

const REMINDER_STAGES = [
  {
    title: '체크인 알림',
    body: '아직 여유가 있어요. 잠깐 눌러주세요.',
    computeFire: (checkinMs: number, windowMs: number) => checkinMs + windowMs * 0.5,
  },
  {
    title: '체크인 마감이 다가옵니다',
    body: '지금 체크인하면 안심이에요.',
    computeFire: (checkinMs: number, windowMs: number) => checkinMs + windowMs * 0.75,
  },
  {
    title: '⚠️ 1시간 후 긴급 알림 발송',
    body: '지금 바로 체크인해주세요.',
    computeFire: (checkinMs: number, windowMs: number) =>
      Math.max(checkinMs + windowMs - 60 * 60 * 1000, checkinMs + windowMs * 0.875),
  },
  {
    title: '🚨 30분 후 보호자에게 알림이 갑니다',
    body: '지금 체크인해주세요!',
    computeFire: (checkinMs: number, windowMs: number) =>
      Math.max(checkinMs + windowMs - 30 * 60 * 1000, checkinMs + windowMs * 0.9375),
  },
];

async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

async function registerExpoPushToken(userId: string) {
  if (Platform.OS === 'web') return;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

  const tokenResponse = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();

  const token = tokenResponse.data?.trim();
  if (!token) return;
  await savePushToken(userId, token);
}

async function cancelCheckinReminders() {
  try {
    const stored = await getStoredItem(NOTIFICATION_IDS_KEY);
    if (!stored) return;
    const ids: string[] = JSON.parse(stored);
    await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
    await deleteStoredItem(NOTIFICATION_IDS_KEY);
  } catch {}
}

async function scheduleCheckinReminders(lastCheckInAt: string, windowHours: number) {
  await cancelCheckinReminders();

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return;

  const checkinMs = Date.parse(lastCheckInAt);
  const windowMs = windowHours * 60 * 60 * 1000;
  const now = Date.now();
  const ids: string[] = [];

  for (const stage of REMINDER_STAGES) {
    const fireMs = stage.computeFire(checkinMs, windowMs);

    if (fireMs <= now) continue;

    const id = await Notifications.scheduleNotificationAsync({
      content: { title: stage.title, body: stage.body, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(fireMs),
        channelId: 'default',
      },
    });
    ids.push(id);
  }

  if (ids.length > 0) {
    await setStoredItem(NOTIFICATION_IDS_KEY, JSON.stringify(ids));
  }
}

const FIXED_TIMEZONE = 'Asia/Seoul';
const DEFAULT_ALERT_HOUR = 9;
const WINDOW_OPTIONS = [24, 48, 72] as const;

function formatWindowOption(h: number) {
  if (h < 1) return `${Math.round(h * 60)}분`;
  return `${h}시간`;
}
const ALERT_MESSAGE_MAX_CHARACTERS = 70;
const DEFAULT_ALERT_MESSAGE =
  '[알림] 체크인이 확인되지 않았습니다. 홍길동님께 연락하거나 직접 방문해 안부를 확인해주세요.';
const ALERT_SMS_FROM =
  process.env.EXPO_PUBLIC_ALERT_SMS_FROM?.trim() || '';
const ALERT_EMAIL_FROM_RAW =
  process.env.EXPO_PUBLIC_ALERT_EMAIL_FROM?.trim() || '';

function countCodePoints(value: string) {
  let count = 0;
  for (const ch of value) {
    count += ch.length;
  }
  return count;
}

function truncateCodePoints(value: string, maxChars: number) {
  if (maxChars <= 0) return '';
  let consumed = 0;
  let out = '';
  for (const ch of value) {
    const units = ch.length;
    if (consumed + units > maxChars) break;
    out += ch;
    consumed += units;
  }
  return out;
}

function getEmailAddressForDisplay(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  return (angleMatch ? angleMatch[1] : trimmed).trim();
}

function isGmailAddress(value: string) {
  const trimmed = value.trim().toLowerCase();
  const at = trimmed.lastIndexOf('@');
  if (at < 0) return false;
  const domain = trimmed.slice(at + 1);
  return domain === 'gmail.com' || domain === 'googlemail.com';
}

const ALERT_EMAIL_FROM = getEmailAddressForDisplay(ALERT_EMAIL_FROM_RAW);
const GMAIL_CONTACTS_URL = 'https://contacts.google.com';
type SenderInfoKind = 'email' | 'phone' | 'overview';
type SenderInfoEmailTarget = 'gmail' | 'generic';
type OnboardingStep = 'hero' | 'hamburger' | 'message' | 'contacts' | 'window';
type DrawerOnboardingStep = Extract<OnboardingStep, 'message' | 'contacts' | 'window'>;

const ONBOARDING_COPY: Record<
  OnboardingStep,
  { title: string; body: string; actionLabel?: string }
> = {
  hero: {
    title: '체크인 버튼',
    body: '가운데 버튼을 누르면 체크인됩니다. 정해둔 시간 안에 활동이 없으면 비상연락처로 알림이 갑니다.',
    actionLabel: '다음',
  },
  hamburger: {
    title: '메뉴 열기',
    body: '왼쪽 위 메뉴에서 알림 메시지, 비상연락처, 알림 시간을 설정할 수 있어요. 메뉴를 눌러보세요.',
  },
  message: {
    title: '알림 메시지',
    body: '알림 메시지는 보호자에게 실제로 전송되는 문구입니다.',
    actionLabel: '다음',
  },
  contacts: {
    title: '긴급 연락처',
    body: '긴급 연락처에 보호자 이메일이나 전화번호를 등록하세요.',
    actionLabel: '다음',
  },
  window: {
    title: '알림 시간',
    body: '알림 시간에서 24시간, 48시간, 72시간 기준을 선택할 수 있습니다.',
    actionLabel: '시작하기',
  },
};

function getOnboardingStorageKey(userId: string, createdAt?: string | null) {
  const createdAtKey = typeof createdAt === 'string' && createdAt.trim()
    ? createdAt.trim().replace(/[^a-zA-Z0-9._-]/g, '_')
    : 'unknown';
  return `${ONBOARDING_STORAGE_PREFIX}_${userId}_${createdAtKey}_main_v1`;
}

export default function HomeScreen() {
  const apiUrl = getConfiguredApiUrl();
  const { userId: authUserId, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const outerSize = Math.min(Math.max(screenWidth * 0.85, 290), 400);
  const innerSize = Math.round(outerSize * 0.83);
  const topPadding = insets.top + 10;
  const heroTopGap = Math.max(screenHeight * 0.12, 92);
  const noticeBottomGap = Math.max(screenHeight * 0.09, 62);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [contactTab, setContactTab] = useState<'email' | 'phone'>('email');
  const [messageInput, setMessageInput] = useState(DEFAULT_ALERT_MESSAGE);
  const [messageSaved, setMessageSaved] = useState(false);
  const isEditingMessageRef = useRef(false);
  const drawerScrollRef = useRef<ScrollView | null>(null);
  const drawerSectionOffsetsRef = useRef<Record<DrawerOnboardingStep, number>>({
    message: 0,
    contacts: 0,
    window: 0,
  });
  const onboardingCheckedKeyRef = useRef<string | null>(null);

  const [user, setUser] = useState<UserState | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [checkinFeedback, setCheckinFeedback] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [senderInfoKind, setSenderInfoKind] = useState<SenderInfoKind | null>(null);
  const [senderInfoEmailTarget, setSenderInfoEmailTarget] =
    useState<SenderInfoEmailTarget>('generic');
  const [senderInfoNotice, setSenderInfoNotice] = useState<string | null>(null);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep | null>(null);

  const controlsDisabled = Boolean(busyLabel) || !user;
  const onboardingStorageKey =
    authUserId && user ? getOnboardingStorageKey(authUserId, user.createdAt) : null;
  const isOnboardingActive = onboardingStep !== null;
  const isDrawerOnboardingStep =
    onboardingStep === 'message' || onboardingStep === 'contacts' || onboardingStep === 'window';
  const onboardingCopy = onboardingStep ? ONBOARDING_COPY[onboardingStep] : null;

  const senderInfoContent = useMemo(() => {
    if (senderInfoKind === 'overview') {
      return {
        title: '문자/이메일 발신 정보 안내',
        bodyTop: '보호자 알림은 아래 발신 정보로 전달됩니다.',
        bodyBottom: '보호자에게 미리 공유하고, 스팸 분류 및 차단 여부를 꼭 확인해주세요.',
        emphasisText: `👉 ${ALERT_EMAIL_FROM}`,
        emphasisCopyValue: ALERT_EMAIL_FROM,
        emphasisCopiedMessage: '이메일 발신 주소를 복사했습니다.',
        extraLabel: '문자 발신 번호',
        extraValue: ALERT_SMS_FROM,
        extraCopyValue: ALERT_SMS_FROM,
        extraCopiedMessage: '문자 발신 번호를 복사했습니다.',
      };
    }

    if (senderInfoKind === 'email') {
      if (senderInfoEmailTarget === 'gmail') {
        return {
          title: '이메일 등록 안내',
          bodyTop: 'Gmail은 이메일이 스팸함으로 수신됩니다.',
          bodyBottom: '아래 주소를 보호자의 Gmail 연락처에 추가해주세요.',
          emphasisText: `👉 ${ALERT_EMAIL_FROM}`,
          emphasisCopyValue: ALERT_EMAIL_FROM,
          emphasisCopiedMessage: '이메일 발신 주소를 복사했습니다.',
          extraLabel: '보호자에게 전달할 Gmail 연락처 링크',
          extraValue: GMAIL_CONTACTS_URL,
          extraCopyValue: GMAIL_CONTACTS_URL,
          extraCopiedMessage: 'Gmail 연락처 링크를 복사했습니다.',
        };
      }

      return {
        title: '이메일 등록 안내',
        bodyTop: '이메일 알림은 서비스에 따라 스팸함이나 프로모션함으로 분류될 수 있습니다.',
        bodyBottom: '보호자에게 아래 발신 주소를 미리 공유하고, 수신 허용 또는 주소록 등록을 요청해주세요.',
        emphasisText: `👉 ${ALERT_EMAIL_FROM}`,
        emphasisCopyValue: ALERT_EMAIL_FROM,
        emphasisCopiedMessage: '이메일 발신 주소를 복사했습니다.',
        extraLabel: null,
        extraValue: null,
        extraCopyValue: null,
        extraCopiedMessage: null,
      };
    }

    if (senderInfoKind === 'phone') {
      return {
        title: '전화번호 등록 안내',
        bodyTop: '문자 알림은 아래 번호로 발신됩니다.',
        bodyBottom: '해외 발신으로 표시될 수 있으니 보호자 연락처에 저장해주세요.',
        emphasisText: `👉 ${ALERT_SMS_FROM}`,
        emphasisCopyValue: ALERT_SMS_FROM,
        emphasisCopiedMessage: '문자 발신 번호를 복사했습니다.',
        extraLabel: null,
        extraValue: null,
        extraCopyValue: null,
        extraCopiedMessage: null,
      };
    }

    return null;
  }, [senderInfoEmailTarget, senderInfoKind]);

  const isUnauthorizedError = (error: unknown) => {
    if (!(error instanceof Error)) return false;
    const message = error.message.toLowerCase();
    return message.includes('unauthorized') || message.includes('401');
  };

  const loadUser = useCallback(async () => {
    if (!authUserId) return;
    try {
      const result = await getUser(authUserId);
      setUser(result.user);
    } catch (error) {
      if (isUnauthorizedError(error)) {
        await signOut();
      }
    }
  }, [authUserId, signOut]);

  useEffect(() => {
    if (user != null && !isEditingMessageRef.current) {
      setMessageInput(
        truncateCodePoints(
          user.alertMessage ?? DEFAULT_ALERT_MESSAGE,
          ALERT_MESSAGE_MAX_CHARACTERS
        )
      );
    }
  }, [user]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    if (!authUserId) {
      onboardingCheckedKeyRef.current = null;
      setOnboardingStep(null);
    }
  }, [authUserId]);

  useEffect(() => {
    if (!onboardingStorageKey) return;
    if (onboardingCheckedKeyRef.current === onboardingStorageKey) return;

    onboardingCheckedKeyRef.current = onboardingStorageKey;
    let cancelled = false;

    (async () => {
      const seen = await getStoredItem(onboardingStorageKey);
      if (!cancelled && seen !== 'true') {
        setDrawerOpen(false);
        setOnboardingStep('hero');
      }
    })().catch((e) => console.error('[Onboarding] error:', e));

    return () => {
      cancelled = true;
    };
  }, [onboardingStorageKey]);

  useEffect(() => {
    if (!authUserId) return;
    registerExpoPushToken(authUserId).catch(() => {});
  }, [authUserId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const receivedSub = Notifications.addNotificationReceivedListener(notification => {
      if (
        notification.request.content.title === EMERGENCY_PUSH_TITLE ||
        notification.request.content.body === EMERGENCY_PUSH_BODY
      ) {
        loadUser().catch(() => {});
      }
    });
    const responseSub = Notifications.addNotificationResponseReceivedListener(() => {
      loadUser().catch(() => {});
    });

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [loadUser]);

  useEffect(() => {
    if (!authUserId) return;
    const timer = setInterval(() => {
      loadUser().catch(() => {});
    }, 60000);

    return () => clearInterval(timer);
  }, [authUserId, loadUser]);

  useEffect(() => {
    if (user?.lastCheckInAt) {
      scheduleCheckinReminders(user.lastCheckInAt, user.checkinWindowHours).catch(() => {});
      return;
    }
    cancelCheckinReminders().catch(() => {});
  }, [user?.lastCheckInAt, user?.checkinWindowHours]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!drawerOpen || !isDrawerOnboardingStep || !onboardingStep) return;

    const timer = setTimeout(() => {
      const y = drawerSectionOffsetsRef.current[onboardingStep];
      drawerScrollRef.current?.scrollTo({
        y: Math.max(0, y - 16),
        animated: true,
      });
    }, 120);

    return () => clearTimeout(timer);
  }, [drawerOpen, isDrawerOnboardingStep, onboardingStep]);

  const elapsedMs = useMemo(() => {
    if (!user?.lastCheckInAt) return null;
    const checkedMs = Date.parse(user.lastCheckInAt);
    if (!Number.isFinite(checkedMs)) return null;
    return Math.max(0, nowMs - checkedMs);
  }, [nowMs, user?.lastCheckInAt]);

  const windowMs = (user?.checkinWindowHours ?? 48) * 60 * 60 * 1000;

  const remainingMs = useMemo(() => {
    if (elapsedMs === null) return null;
    return Math.max(0, windowMs - elapsedMs);
  }, [elapsedMs, windowMs]);

  const noticeRemainingText = useMemo(() => {
    const sourceMs = remainingMs ?? windowMs;
    return formatHoursMinutes(sourceMs);
  }, [remainingMs, windowMs]);

  const buttonMood = useMemo((): 'happy' | 'neutral' | 'angry' => {
    if (remainingMs === null || windowMs === 0) return 'happy';
    const pct = remainingMs / windowMs;
    if (pct <= 0.25) return 'angry';
    if (pct <= 0.5) return 'neutral';
    return 'happy';
  }, [remainingMs, windowMs]);

  const latestSentAlert = useMemo(() => {
    const latest = user?.alertHistory.find(item => item.status === 'sent') ?? null;
    if (!latest) return null;

    const processedAtMs = Date.parse(latest.processedAt);
    if (!Number.isFinite(processedAtMs)) return null;

    const lastCheckInMs = user?.lastCheckInAt ? Date.parse(user.lastCheckInAt) : null;
    if (lastCheckInMs !== null && Number.isFinite(lastCheckInMs) && processedAtMs < lastCheckInMs) {
      return null;
    }

    return latest;
  }, [user?.alertHistory, user?.lastCheckInAt]);

  const noticeAccentStyles = useMemo(() => {
    if (latestSentAlert || buttonMood === 'angry') {
      return {
        circle: styles.noticePrefixCircleRed,
        text: styles.noticePrefixTextRed,
      };
    }
    if (buttonMood === 'neutral') {
      return {
        circle: styles.noticePrefixCircleYellow,
        text: styles.noticePrefixTextYellow,
      };
    }
    return {
      circle: styles.noticePrefixCircleGreen,
      text: styles.noticePrefixTextGreen,
    };
  }, [buttonMood, latestSentAlert]);

  const noticeBodyText = latestSentAlert
    ? `${formatEmergencySentAt(latestSentAlert.processedAt)}에 긴급 메시지를 비상연락처로 발송했습니다.`
    : `${noticeRemainingText} 내 활동이 없으면, 즉시 보호자에게 알림을 발송합니다.`;
  const heroOnboardingActive = onboardingStep === 'hero';
  const hamburgerOnboardingActive = onboardingStep === 'hamburger';
  const messageOnboardingActive = onboardingStep === 'message';
  const contactsOnboardingActive = onboardingStep === 'contacts';
  const windowOnboardingActive = onboardingStep === 'window';
  const onboardingCardStyle = useMemo(() => {
    if (!onboardingStep) return null;
    if (onboardingStep === 'hamburger') {
      return [
        styles.onboardingCard,
        styles.onboardingCardTop,
        { top: topPadding + 60, left: 16, right: 16 },
      ] as const;
    }
    if (isDrawerOnboardingStep) {
      return [
        styles.onboardingCard,
        styles.onboardingCardDrawer,
        {
          left: 16,
          right: 16,
          bottom: Math.max(insets.bottom + 22, 28),
        },
      ] as const;
    }
    return [
      styles.onboardingCard,
      styles.onboardingCardBottom,
      {
        bottom: Math.max(insets.bottom + 22, 28),
        width: Math.min(screenWidth - 40, 360),
      },
    ] as const;
  }, [insets.bottom, isDrawerOnboardingStep, onboardingStep, screenWidth, topPadding]);

  const runTask = async (label: string, task: () => Promise<void>) => {
    if (!apiUrl) {
      Alert.alert('연결 오류', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    if (!user) {
      Alert.alert('초기화 중', '세션을 준비 중입니다. 잠시 후 다시 시도해주세요.');
      return;
    }

    setBusyLabel(label);

    try {
      await task();
    } catch (error) {
      if (isUnauthorizedError(error)) {
        await signOut();
        return;
      }

      const message = error instanceof Error ? error.message : '알 수 없는 오류';
      Alert.alert('오류', `${label} 실패: ${message}`);
    } finally {
      setBusyLabel(null);
    }
  };

  const ensureUserId = () => {
    if (!authUserId) throw new Error('사용자 ID가 초기화되지 않았습니다.');
    return authUserId;
  };

  const completeOnboarding = useCallback(async () => {
    if (!onboardingStorageKey) return;
    try {
      await setStoredItem(onboardingStorageKey, 'true');
      onboardingCheckedKeyRef.current = onboardingStorageKey;
    } finally {
      setOnboardingStep(null);
    }
  }, [onboardingStorageKey]);

  const advanceOnboarding = useCallback(() => {
    if (!onboardingStep) return;
    if (onboardingStep === 'hero') {
      setOnboardingStep('hamburger');
      return;
    }
    if (onboardingStep === 'message') {
      setOnboardingStep('contacts');
      return;
    }
    if (onboardingStep === 'contacts') {
      setOnboardingStep('window');
      return;
    }
    if (onboardingStep === 'window') {
      completeOnboarding().catch(() => {});
    }
  }, [completeOnboarding, onboardingStep]);

  const triggerCheckinFeedback = () => {
    setCheckinFeedback(true);
    setTimeout(() => {
      setCheckinFeedback(false);
    }, 650);
  };

  const openSenderInfo = (
    kind: SenderInfoKind,
    emailTarget: SenderInfoEmailTarget = 'generic'
  ) => {
    Keyboard.dismiss();
    setSenderInfoKind(kind);
    setSenderInfoEmailTarget(emailTarget);
    setSenderInfoNotice(null);
  };

  const closeSenderInfo = () => {
    setSenderInfoKind(null);
    setSenderInfoEmailTarget('generic');
    setSenderInfoNotice(null);
  };

  const copySenderInfoValue = async (value: string, copiedMessage: string) => {
    try {
      await Clipboard.setStringAsync(value);
      setSenderInfoNotice(copiedMessage);
    } catch {
      setSenderInfoNotice('복사에 실패했습니다. 다시 시도해주세요.');
    }
  };

  const showContactSenderInfo = () => {
    openSenderInfo('overview', 'generic');
  };

  const openDrawer = () => {
    if (controlsDisabled) return;
    if (isOnboardingActive && onboardingStep !== 'hamburger') return;
    setDrawerOpen(true);
    if (onboardingStep === 'hamburger') {
      setOnboardingStep('message');
    }
  };

  const closeDrawer = () => {
    if (isDrawerOnboardingStep) return;
    setDrawerOpen(false);
  };

  const onPrimaryCheckIn = async () => {
    if (Platform.OS !== 'web') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    await runTask('오늘 체크인', async () => {
      const userId = ensureUserId();
      const response = await sendCheckIn(userId);
      setUser(response.user);
      triggerCheckinFeedback();
      if (response.user.lastCheckInAt) {
        scheduleCheckinReminders(response.user.lastCheckInAt, response.user.checkinWindowHours).catch(() => {});
      }
    });
  };

  const MAX_FREE_EMAILS = 1;
  const MAX_FREE_PHONES = 1;

  const onAddEmail = async () => {
    const email = emailInput.trim();
    if (!email) {
      Alert.alert('입력 필요', '이메일을 먼저 입력하세요.');
      return;
    }
    if ((user?.emergencyEmails.length ?? 0) >= MAX_FREE_EMAILS) {
      Alert.alert('무료 플랜 제한', `무료 플랜에서는 이메일을 ${MAX_FREE_EMAILS}개까지만 등록할 수 있습니다.`);
      return;
    }
    Keyboard.dismiss();
    const emailTarget: SenderInfoEmailTarget = isGmailAddress(email) ? 'gmail' : 'generic';
    await runTask('긴급 이메일 추가', async () => {
      const response = await addEmergencyEmail(ensureUserId(), email);
      setUser(response.user);
      setEmailInput('');
      openSenderInfo('email', emailTarget);
    });
  };

  const onAddPhone = async () => {
    const phone = phoneInput.trim();
    if (!phone) {
      Alert.alert('입력 필요', '전화번호를 먼저 입력하세요.');
      return;
    }
    if ((user?.emergencyPhones.length ?? 0) >= MAX_FREE_PHONES) {
      Alert.alert('무료 플랜 제한', `무료 플랜에서는 전화번호를 ${MAX_FREE_PHONES}개까지만 등록할 수 있습니다.`);
      return;
    }
    Keyboard.dismiss();
    await runTask('긴급 전화번호 추가', async () => {
      const response = await addEmergencyPhone(ensureUserId(), phone);
      setUser(response.user);
      setPhoneInput('');
      openSenderInfo('phone');
    });
  };

  const onRemovePhone = async (phone: string) => {
    await runTask('긴급 전화번호 삭제', async () => {
      const response = await removeEmergencyPhone(ensureUserId(), phone);
      setUser(response.user);
    });
  };

  const onRemoveEmail = async (email: string) => {
    await runTask('긴급 이메일 삭제', async () => {
      const response = await removeEmergencyEmail(ensureUserId(), email);
      setUser(response.user);
    });
  };

  const onChangeWindow = async (hours: number) => {
    const userId = authUserId;
    if (!userId || !user) return;
    const prevUser = user;
    setUser({ ...user, checkinWindowHours: hours });
    try {
      const response = await updateSettings(userId, { checkinWindowHours: hours });
      setUser(response.user);
      if (response.user.lastCheckInAt) {
        scheduleCheckinReminders(response.user.lastCheckInAt, hours).catch(() => {});
      }
    } catch {
      setUser(prevUser);
    }
  };

  const onAutoSaveMessage = async () => {
    const userId = authUserId;
    if (!userId || !user) return;
    try {
      const response = await updateSettings(userId, { alertMessage: messageInput });
      isEditingMessageRef.current = false;
      setUser(response.user);
      setMessageSaved(true);
      setTimeout(() => setMessageSaved(false), 2000);
    } catch {
      // 자동 저장 실패 시 무시
    }
  };

  const onDeleteAccount = () => {
    Alert.alert(
      '회원탈퇴',
      '모든 데이터(긴급 연락처, 체크인 기록, 알림 메시지)가 영구적으로 삭제됩니다. 계속하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '탈퇴',
          style: 'destructive',
          onPress: async () => {
            if (!authUserId) return;
            try {
              await deleteUser(authUserId);
              try {
                if (onboardingStorageKey) {
                  await deleteStoredItem(onboardingStorageKey);
                }
              } catch {}
              onboardingCheckedKeyRef.current = null;
              setOnboardingStep(null);
              await signOut();
            } catch (error) {
              const message = error instanceof Error ? error.message : '다시 시도해주세요.';
              Alert.alert('오류', `회원탈퇴에 실패했습니다. ${message}`);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.root, { paddingTop: topPadding, paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={[styles.topBar, hamburgerOnboardingActive ? styles.topBarOnboardingActive : null]}>
        <View
          style={[
            styles.onboardingFocusTarget,
            hamburgerOnboardingActive ? styles.onboardingFocusHamburgerActive : null,
          ]}>
          <Pressable
            style={styles.hamburgerButton}
            onPress={openDrawer}
            disabled={controlsDisabled || (isOnboardingActive && !hamburgerOnboardingActive)}
            accessibilityRole="button"
            accessibilityLabel="메뉴 열기"
            hitSlop={14}>
            <View style={styles.hamburgerLine} />
            <View style={styles.hamburgerLine} />
            <View style={styles.hamburgerLine} />
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.onboardingFocusTarget,
          heroOnboardingActive ? styles.onboardingFocusHeroActive : null,
        ]}>
        <View style={[
          styles.circleOuter,
          { width: outerSize, height: outerSize, marginTop: heroTopGap },
          buttonMood === 'neutral' ? styles.circleOuterYellow : null,
          buttonMood === 'angry' ? styles.circleOuterRed : null,
        ]}>
          <Pressable
            style={({ pressed }) => [
              styles.circleInner,
              { width: innerSize, height: innerSize },
              buttonMood === 'neutral' ? styles.circleInnerYellow : null,
              buttonMood === 'angry' ? styles.circleInnerRed : null,
              pressed ? styles.circleInnerPressed : null,
              checkinFeedback ? styles.circleInnerSuccess : null,
              controlsDisabled ? styles.buttonDisabled : null,
            ]}
            onPress={onPrimaryCheckIn}
            disabled={controlsDisabled || isOnboardingActive}
            accessibilityRole="button"
            accessibilityLabel="오늘 체크인">
            <FaceIcon mood={buttonMood} />
          </Pressable>
        </View>
      </View>

      <View style={styles.noticeSpacer} />

      <View style={[styles.noticeWrap, { marginBottom: noticeBottomGap }]}>
        <View style={styles.noticeCard}>
          <View style={styles.noticeRow}>
            <View style={[styles.noticePrefixCircle, noticeAccentStyles.circle]}>
              <ThemedText style={[styles.noticePrefixText, noticeAccentStyles.text]}>!</ThemedText>
            </View>
            <ThemedText style={styles.noticeText}>{noticeBodyText}</ThemedText>
          </View>
        </View>
      </View>

      {drawerOpen ? (
        <View style={styles.drawerLayer}>
          <View
            style={[
              styles.drawerPanel,
              isDrawerOnboardingStep ? styles.drawerPanelOnboardingDimmed : null,
              { paddingTop: Math.max(insets.top + 20, 40) },
            ]}>
            {/* 헤더 */}
            <View style={[styles.drawerHeader, isDrawerOnboardingStep ? styles.onboardingDrawerSectionDimmed : null]}>
              <ThemedText style={styles.drawerTitle}>설정</ThemedText>
              <Pressable
                onPress={closeDrawer}
                style={styles.closeButton}
                disabled={isDrawerOnboardingStep}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="설정 닫기">
                <ThemedText style={styles.closeButtonText}>✕</ThemedText>
              </Pressable>
            </View>

            <ScrollView
              ref={drawerScrollRef}
              contentContainerStyle={[
                styles.drawerContent,
                { paddingBottom: Math.max(insets.bottom + 24, 40) },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled">

              <View
                pointerEvents={messageOnboardingActive ? 'none' : 'auto'}
                onLayout={(event) => {
                  drawerSectionOffsetsRef.current.message = event.nativeEvent.layout.y;
                }}
                style={[
                  styles.onboardingDrawerSection,
                  messageOnboardingActive ? styles.onboardingDrawerSectionActive : null,
                  isDrawerOnboardingStep && !messageOnboardingActive ? styles.onboardingDrawerSectionDimmed : null,
                ]}>
                {/* 알림 메시지 */}
                <SectionLabel text="알림 메시지" />
                <View style={styles.messageInputWrap}>
                  <TextInput
                    value={messageInput}
                    onChangeText={(text) =>
                      {
                        isEditingMessageRef.current = true;
                        setMessageInput(truncateCodePoints(text, ALERT_MESSAGE_MAX_CHARACTERS));
                      }
                    }
                    onFocus={() => {
                      isEditingMessageRef.current = true;
                    }}
                    onBlur={onAutoSaveMessage}
                    style={styles.messageInput}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    maxLength={ALERT_MESSAGE_MAX_CHARACTERS}
                  />
                  <ThemedText style={styles.messageLimitHint}>
                    {`${countCodePoints(messageInput)}/${ALERT_MESSAGE_MAX_CHARACTERS}자`}
                  </ThemedText>
                </View>
                {messageSaved ? (
                  <ThemedText style={styles.messageSavedHint}>저장됨 ✓</ThemedText>
                ) : null}
              </View>

              <View
                pointerEvents={contactsOnboardingActive ? 'none' : 'auto'}
                onLayout={(event) => {
                  drawerSectionOffsetsRef.current.contacts = event.nativeEvent.layout.y;
                }}
                style={[
                  styles.onboardingDrawerSection,
                  contactsOnboardingActive ? styles.onboardingDrawerSectionActive : null,
                  isDrawerOnboardingStep && !contactsOnboardingActive ? styles.onboardingDrawerSectionDimmed : null,
                ]}>
                {/* 긴급 연락처 */}
                <SectionLabel
                  text="긴급 연락처"
                  onInfo={showContactSenderInfo}
                />

                {/* 탭 (추가 입력용) */}
                <View style={styles.contactTabBar}>
                  <Pressable
                    style={[styles.contactTab, contactTab === 'email' && styles.contactTabActive]}
                    onPress={() => setContactTab('email')}>
                    <ThemedText style={[styles.contactTabText, contactTab === 'email' && styles.contactTabTextActive]}>
                      이메일
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    style={[styles.contactTab, contactTab === 'phone' && styles.contactTabActive]}
                    onPress={() => setContactTab('phone')}>
                    <ThemedText style={[styles.contactTabText, contactTab === 'phone' && styles.contactTabTextActive]}>
                      전화번호
                    </ThemedText>
                  </Pressable>
                </View>

                {/* 입력 필드 */}
                {contactTab === 'email' ? (
                  <View style={styles.emailRow}>
                    <TextInput
                      value={emailInput}
                      onChangeText={setEmailInput}
                      style={[styles.input, styles.emailInput]}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="example@email.com"
                      placeholderTextColor="#b0b8c1"
                    />
                    <MenuButton text="추가" onPress={onAddEmail} disabled={controlsDisabled} compact />
                  </View>
                ) : (
                  <View style={styles.emailRow}>
                    <TextInput
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      style={[styles.input, styles.emailInput]}
                      autoCapitalize="none"
                      keyboardType="phone-pad"
                      placeholder="010-0000-0000"
                      placeholderTextColor="#b0b8c1"
                    />
                    <MenuButton text="추가" onPress={onAddPhone} disabled={controlsDisabled} compact />
                  </View>
                )}

                {/* 통합 연락처 목록 */}
                {(user?.emergencyEmails.length ?? 0) + (user?.emergencyPhones.length ?? 0) > 0 ? (
                  <View style={styles.emailList}>
                    {[
                      ...(user?.emergencyEmails ?? []).map(v => ({ type: 'email' as const, value: v })),
                      ...(user?.emergencyPhones ?? []).map(v => ({ type: 'phone' as const, value: v })),
                    ].map((item, idx, arr) => (
                      <View
                        key={item.value}
                        style={[styles.emailItem, idx < arr.length - 1 && styles.emailItemBorder]}>
                        <View style={styles.emailDot} />
                        <ThemedText style={styles.emailText} numberOfLines={1}>
                          {item.type === 'phone' ? formatPhone(item.value) : item.value}
                        </ThemedText>
                        <Pressable
                          onPress={() => item.type === 'email' ? onRemoveEmail(item.value) : onRemovePhone(item.value)}
                          disabled={controlsDisabled}
                          style={styles.deletePill}
                          hitSlop={8}>
                          <ThemedText style={styles.deletePillText}>삭제</ThemedText>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>

              <View
                pointerEvents={windowOnboardingActive ? 'none' : 'auto'}
                onLayout={(event) => {
                  drawerSectionOffsetsRef.current.window = event.nativeEvent.layout.y;
                }}
                style={[
                  styles.onboardingDrawerSection,
                  windowOnboardingActive ? styles.onboardingDrawerSectionActive : null,
                  isDrawerOnboardingStep && !windowOnboardingActive ? styles.onboardingDrawerSectionDimmed : null,
                ]}>
                {/* 알림 시간 */}
                <SectionLabel text="알림 시간" />
                <View style={styles.contactTabBar}>
                  {WINDOW_OPTIONS.map((h) => (
                    <Pressable
                      key={h}
                      style={[styles.contactTab, (user?.checkinWindowHours ?? 48) === h && styles.contactTabActive]}
                      onPress={() => onChangeWindow(h)}>
                      <ThemedText style={[styles.contactTabText, (user?.checkinWindowHours ?? 48) === h && styles.contactTabTextActive]}>
                        {formatWindowOption(h)}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* 체크인 현황 */}
              <SectionLabel text="체크인 현황" />
              <View style={styles.infoCard}>
                <InfoRow
                  label="마지막 체크인"
                  value={user?.lastCheckInAt ? formatDateTime(user.lastCheckInAt) : '-'}
                />
                <View style={styles.infoDivider} />
                <InfoRow
                  label="남은 시간"
                  value={remainingMs === null ? '-' : formatDuration(remainingMs)}
                />
              </View>

              {/* 로그아웃 / 회원탈퇴 */}
              <View style={isDrawerOnboardingStep ? styles.onboardingDrawerSectionDimmed : undefined}>
                <Pressable onPress={() => signOut()} style={styles.logoutButton}>
                  <ThemedText style={styles.logoutButtonText}>로그아웃</ThemedText>
                </Pressable>
                <Pressable onPress={onDeleteAccount} style={styles.deleteAccountButton}>
                  <ThemedText style={styles.deleteAccountText}>회원탈퇴</ThemedText>
                </Pressable>
              </View>

            </ScrollView>
          </View>
          <Pressable
            style={[
              styles.drawerBackdrop,
              isDrawerOnboardingStep ? styles.drawerBackdropOnboarding : null,
            ]}
            onPress={closeDrawer}
            disabled={isDrawerOnboardingStep}
          />
        </View>
      ) : null}

      {senderInfoContent ? (
        <View style={styles.senderInfoLayer}>
          <Pressable style={styles.senderInfoBackdrop} onPress={closeSenderInfo} />
          <View style={styles.senderInfoCard}>
            <View style={styles.senderInfoTitleRow}>
              <View style={styles.senderInfoBadge}>
                <ThemedText style={styles.senderInfoBadgeText}>안내</ThemedText>
              </View>
              <ThemedText style={styles.senderInfoTitle}>{senderInfoContent.title}</ThemedText>
            </View>

            <View style={styles.senderInfoBodyBlock}>
              <ThemedText style={styles.senderInfoBodyText}>{senderInfoContent.bodyTop}</ThemedText>
              <ThemedText style={styles.senderInfoBodyText}>{senderInfoContent.bodyBottom}</ThemedText>
            </View>

            <Pressable
              style={styles.senderInfoHighlightBox}
              onPress={() =>
                void copySenderInfoValue(
                  senderInfoContent.emphasisCopyValue,
                  senderInfoContent.emphasisCopiedMessage
                )
              }>
              <ThemedText style={styles.senderInfoHighlightText}>{senderInfoContent.emphasisText}</ThemedText>
              <ThemedText style={styles.senderInfoTapHint}>누르면 복사됩니다</ThemedText>
            </Pressable>

            {senderInfoContent.extraLabel &&
            senderInfoContent.extraValue &&
            senderInfoContent.extraCopyValue &&
            senderInfoContent.extraCopiedMessage ? (
              <Pressable
                style={styles.senderInfoExtraBlock}
                onPress={() =>
                  void copySenderInfoValue(
                    senderInfoContent.extraCopyValue,
                    senderInfoContent.extraCopiedMessage
                  )
                }>
                <ThemedText style={styles.senderInfoExtraLabel}>{senderInfoContent.extraLabel}</ThemedText>
                <ThemedText style={styles.senderInfoExtraValue}>{senderInfoContent.extraValue}</ThemedText>
                <ThemedText style={styles.senderInfoTapHint}>누르면 복사됩니다</ThemedText>
              </Pressable>
            ) : null}

            {senderInfoNotice ? (
              <ThemedText style={styles.senderInfoNotice}>{senderInfoNotice}</ThemedText>
            ) : null}

            <View style={styles.senderInfoActionRow}>
              <Pressable
                style={[styles.senderInfoActionSecondary, styles.senderInfoActionSecondaryFull]}
                onPress={closeSenderInfo}>
                <ThemedText style={styles.senderInfoActionSecondaryText}>확인</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {onboardingCopy && onboardingCardStyle ? (
        <View style={styles.onboardingLayer} pointerEvents="box-none">
          {!isDrawerOnboardingStep ? <View style={styles.onboardingDim} /> : null}
          <View style={onboardingCardStyle}>
            <View style={styles.onboardingBadge}>
              <ThemedText style={styles.onboardingBadgeText}>사용 안내</ThemedText>
            </View>
            <ThemedText style={styles.onboardingTitle}>{onboardingCopy.title}</ThemedText>
            <ThemedText style={styles.onboardingBody}>{onboardingCopy.body}</ThemedText>
            <View style={styles.onboardingActionRow}>
              {onboardingCopy.actionLabel ? (
                <Pressable style={styles.onboardingNextButton} onPress={advanceOnboarding}>
                  <ThemedText style={styles.onboardingNextText}>{onboardingCopy.actionLabel}</ThemedText>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function formatDateTime(iso: string) {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString();
}

function formatEmergencySentAt(iso: string) {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '-';
  const month = parsed.getMonth() + 1;
  const day = parsed.getDate();
  const rawHour = parsed.getHours();
  const minute = String(parsed.getMinutes()).padStart(2, '0');
  const period = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 || 12;
  return `${month}월 ${day}일 ${hour12}:${minute} ${period}`;
}

function formatPhone(phone: string) {
  if (phone.startsWith('+82')) {
    const local = '0' + phone.slice(3);
    if (local.length === 11) return `${local.slice(0, 3)}-${local.slice(3, 7)}-${local.slice(7)}`;
    if (local.length === 10) return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
    return local;
  }
  return phone;
}

function formatDuration(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}시간 ${m}분 ${s}초`;
  if (m > 0) return `${m}분 ${s}초`;
  return `${s}초`;
}

function formatHoursMinutes(ms: number) {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}시간 ${m}분`;
}

function FaceIcon({ mood }: { mood: 'happy' | 'neutral' | 'angry' }) {
  const source =
    mood === 'happy'
      ? require('@/assets/images/ghost-button-beta-cutout.png')
      : mood === 'neutral'
        ? require('@/assets/images/ghost-button-cutout.png')
        : require('@/assets/images/ghost-button-angry-cutout.png');

  return (
    <View style={styles.faceWrap}>
      <Image
        source={source}
        contentFit="contain"
        style={[
          styles.ghostImage,
          mood === 'happy' ? styles.ghostImageHappy : null,
          mood === 'neutral' ? styles.ghostImageNeutral : null,
          mood === 'angry' ? styles.ghostImageAngry : null,
        ]}
      />
    </View>
  );
}

function SectionLabel({ text, onInfo }: { text: string; onInfo?: () => void }) {
  return (
    <View style={styles.sectionLabelRow}>
      <View style={styles.sectionLabelAccent} />
      <ThemedText style={styles.sectionLabelText}>{text}</ThemedText>
      {onInfo ? (
        <Pressable onPress={onInfo} hitSlop={10}>
          <View style={styles.infoIcon}>
            <ThemedText style={styles.infoIconText}>!</ThemedText>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText style={styles.infoLabel}>{label}</ThemedText>
      <ThemedText style={styles.infoValue}>{value}</ThemedText>
    </View>
  );
}

function MenuButton({
  text,
  onPress,
  disabled,
  compact,
}: {
  text: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.menuButton,
        compact ? styles.menuButtonCompact : null,
        disabled ? styles.buttonDisabled : null,
      ]}>
      <ThemedText style={styles.menuButtonText}>{text}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#f7f9f8',
  },
  topBar: {
    minHeight: 54,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
  },
  topBarOnboardingActive: {
    position: 'relative',
    zIndex: 70,
    elevation: 24,
  },
  hamburgerButton: {
    width: 58,
    height: 46,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
  },
  hamburgerLine: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#3f3f46',
  },
  circleOuter: {
    borderRadius: 999,
    alignSelf: 'center',
    backgroundColor: 'rgba(86, 204, 125, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOuterYellow: {
    backgroundColor: 'rgba(245, 166, 35, 0.18)',
  },
  circleOuterRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
  },
  circleInner: {
    borderRadius: 999,
    backgroundColor: '#4ecb71',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4ecb71',
    shadowOpacity: 0.36,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },
  circleInnerYellow: {
    backgroundColor: '#f5a623',
    shadowColor: '#f5a623',
  },
  circleInnerRed: {
    backgroundColor: '#ef4444',
    shadowColor: '#ef4444',
  },
  circleInnerPressed: {
    transform: [{ scale: 0.95 }],
  },
  circleInnerSuccess: {
    transform: [{ scale: 1.02 }],
    shadowOpacity: 0.55,
    shadowRadius: 22,
  },
  faceWrap: {
    width: 176,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostImage: {
    width: 168,
    height: 168,
  },
  ghostImageHappy: {
    opacity: 1,
  },
  ghostImageNeutral: {
    opacity: 0.92,
  },
  ghostImageAngry: {
    opacity: 0.88,
  },
  noticeSpacer: {
    flex: 1,
  },
  noticeWrap: {
    paddingHorizontal: 30,
    alignItems: 'center',
  },
  noticeCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#eef2ef',
    borderWidth: 1,
    borderColor: '#e6ece8',
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticePrefixCircle: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticePrefixCircleGreen: {
    borderColor: '#4ecb71',
  },
  noticePrefixCircleYellow: {
    borderColor: '#f5a623',
  },
  noticePrefixCircleRed: {
    borderColor: '#ef4444',
  },
  noticePrefixText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 12,
  },
  noticePrefixTextGreen: {
    color: '#4ecb71',
  },
  noticePrefixTextYellow: {
    color: '#f5a623',
  },
  noticePrefixTextRed: {
    color: '#ef4444',
  },
  noticeText: {
    flex: 1,
    textAlign: 'left',
    color: '#8b94a0',
    lineHeight: 21,
    fontSize: 13,
  },
  onboardingFocusTarget: {
    position: 'relative',
  },
  onboardingFocusHeroActive: {
    alignSelf: 'center',
    zIndex: 70,
    elevation: 24,
  },
  onboardingFocusHamburgerActive: {
    backgroundColor: '#f7f9f8',
    borderRadius: 16,
    zIndex: 70,
    elevation: 24,
  },
  onboardingDrawerSection: {
    marginHorizontal: -10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
  },
  onboardingDrawerSectionActive: {
    position: 'relative',
    zIndex: 70,
    elevation: 24,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#4ecb71',
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  onboardingDrawerSectionDimmed: {
    opacity: 0.25,
  },
  onboardingLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  onboardingDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.46)',
  },
  onboardingCard: {
    position: 'absolute',
    zIndex: 60,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#d8e4dc',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 20,
  },
  onboardingCardTop: {
    maxWidth: 340,
  },
  onboardingCardBottom: {
    alignSelf: 'center',
  },
  onboardingCardDrawer: {
  },
  onboardingBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#ecfdf3',
    marginBottom: 8,
  },
  onboardingBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  onboardingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  onboardingBody: {
    fontSize: 14,
    lineHeight: 21,
    color: '#334155',
  },
  onboardingActionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 14,
  },
  onboardingSkipButton: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d5dde5',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    flex: 1,
  },
  onboardingSkipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  onboardingNextButton: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: '#4ecb71',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    flex: 1,
  },
  onboardingNextText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },

  /* Sender info modal */
  senderInfoLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  senderInfoBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.5)',
  },
  senderInfoCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#dae6df',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  senderInfoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  senderInfoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#ecfdf3',
  },
  senderInfoBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  senderInfoTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  senderInfoBodyBlock: {
    gap: 6,
  },
  senderInfoBodyText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  senderInfoHighlightBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d9f2e2',
    backgroundColor: '#f3fcf6',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  senderInfoHighlightText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f5132',
    lineHeight: 20,
  },
  senderInfoExtraBlock: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e7ecf2',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  senderInfoExtraLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  senderInfoExtraValue: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '600',
  },
  senderInfoTapHint: {
    marginTop: 6,
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  senderInfoNotice: {
    fontSize: 12,
    color: '#15803d',
    fontWeight: '600',
  },
  senderInfoActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  senderInfoActionSecondary: {
    minWidth: 90,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#d4dbe4',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  senderInfoActionSecondaryFull: {
    flex: 1,
    minWidth: 0,
  },
  senderInfoActionSecondaryText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },

  /* ── Drawer ── */
  drawerLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  drawerBackdropOnboarding: {
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
  },
  drawerPanel: {
    width: '82%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 6, height: 0 },
    elevation: 16,
  },
  drawerPanelOnboardingDimmed: {
    backgroundColor: '#dfe6e2',
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f4f2',
  },
  drawerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 16,
    color: '#374151',
    fontWeight: '400',
    lineHeight: 20,
  },
  drawerContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 10,
  },

  /* Section label */
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 2,
  },
  sectionLabelAccent: {
    width: 3,
    height: 14,
    borderRadius: 99,
    backgroundColor: '#4ecb71',
  },
  sectionLabelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b7280',
    letterSpacing: 0.6,
  },
  infoIcon: {
    width: 17,
    height: 17,
    borderRadius: 99,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 14,
  },

  /* Input */
  input: {
    borderWidth: 1.5,
    borderColor: '#e5ede8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    backgroundColor: '#f8faf8',
  },

  /* Contact tabs */
  contactTabBar: {
    flexDirection: 'row',
    backgroundColor: '#f0f4f2',
    borderRadius: 10,
    padding: 3,
  },
  contactTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 5,
  },
  contactTabActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  contactTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9ca3af',
  },
  contactTabTextActive: {
    color: '#111827',
  },

  /* Email */
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  emailInput: {
    flex: 1,
  },
  emailList: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5ede8',
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  emailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    backgroundColor: '#ffffff',
  },
  emailItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#f0f4f2',
  },
  emailDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: '#4ecb71',
    flexShrink: 0,
  },
  emailText: {
    flex: 1,
    color: '#1f2937',
    fontSize: 13,
  },
  deletePill: {
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#fef2f2',
  },
  deletePillText: {
    color: '#dc2626',
    fontWeight: '600',
    fontSize: 12,
  },
  muted: {
    color: '#9ca3af',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 10,
  },

  /* Message */
  messageInputWrap: {
    position: 'relative',
  },
  messageInput: {
    borderWidth: 1.5,
    borderColor: '#e5ede8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    paddingBottom: 34,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#f8faf8',
    minHeight: 110,
    lineHeight: 21,
  },
  messageLimitHint: {
    position: 'absolute',
    right: 12,
    bottom: 10,
    fontSize: 12,
    color: '#9ca3af',
  },
  messageSavedHint: {
    alignSelf: 'flex-end',
    fontSize: 12,
    fontWeight: '600',
    color: '#4ecb71',
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#f9fafb',
    alignItems: 'center',
    marginBottom: 10,
  },
  logoutButtonText: {
    color: '#374151',
    fontWeight: '600',
    fontSize: 14,
  },
  deleteAccountButton: {
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
  },
  deleteAccountText: {
    color: '#dc2626',
    fontWeight: '600',
    fontSize: 14,
  },

  /* Info card */
  infoCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5ede8',
    backgroundColor: '#f8faf8',
    overflow: 'hidden',
  },
  infoDivider: {
    height: 1,
    backgroundColor: '#edf1ef',
  },
  infoRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 2,
  },
  infoLabel: {
    fontSize: 11,
    color: '#9ca3af',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  infoValue: {
    fontSize: 14,
    color: '#1f2937',
    fontWeight: '500',
  },

  /* Buttons */
  menuButton: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4ecb71',
  },
  menuButtonCompact: {
    minHeight: 46,
    paddingHorizontal: 14,
  },
  menuButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
});
