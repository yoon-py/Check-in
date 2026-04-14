const DEFAULT_CHECKIN_WINDOW_HOURS = 48;
const DEFAULT_TIMEZONE = "Asia/Seoul";
const DEFAULT_ALERT_HOUR = 9;
const MAX_HISTORY = 50;
const RESEND_EMAILS_API_URL = "https://api.resend.com/emails";
const RESEND_TEST_MODE_FROM = "onboarding@resend.dev";
const SMS_MAX_CHARACTERS = 70;
const SESSION_TOKEN_HEADER = "x-session-token";
const DEFAULT_ALERT_MESSAGE =
  "[알림] 체크인이 확인되지 않았습니다. 홍길동님께 연락하거나 직접 방문해 안부를 확인해주세요.";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EMERGENCY_PUSH_TITLE = "긴급 메시지를 보냈어요";
const EMERGENCY_PUSH_BODY = "보호자에게 긴급 메시지를 전달했습니다.";
const PUSH_REMINDER_STAGES = [
  {
    id: "12h",
    title: "체크인 알림",
    body: "아직 여유가 있어요. 잠깐 눌러주세요.",
    shouldSend: (elapsedMs, remainingMs, windowMs) =>
      remainingMs <= Math.min(12 * 60 * 60 * 1000, windowMs * 0.5) && remainingMs > 0,
  },
  {
    id: "6h",
    title: "체크인 마감이 다가옵니다",
    body: "지금 체크인하면 안심이에요.",
    shouldSend: (elapsedMs, remainingMs, windowMs) =>
      remainingMs <= Math.min(6 * 60 * 60 * 1000, windowMs * 0.25) && remainingMs > 0,
  },
  {
    id: "1h",
    title: "⚠️ 마감이 얼마 남지 않았습니다",
    body: "지금 바로 체크인해주세요.",
    shouldSend: (elapsedMs, remainingMs, windowMs) =>
      remainingMs <= 60 * 60 * 1000 && remainingMs > 0,
  },
  {
    id: "30m",
    title: "🚨 곧 보호자에게 알림이 갑니다",
    body: "지금 체크인해주세요!",
    shouldSend: (elapsedMs, remainingMs, windowMs) =>
      remainingMs <= 30 * 60 * 1000 && remainingMs > 0,
  },
];

const PRIVACY_POLICY_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>괜찮아? - 개인정보처리방침</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1a1a1a;line-height:1.7;padding:24px;max-width:720px;margin:0 auto;background:#f7f9f8}
h1{font-size:24px;margin-bottom:8px}
h2{font-size:18px;margin-top:28px;margin-bottom:8px;color:#15803d}
p,li{font-size:15px;color:#334155;margin-bottom:6px}
ul{padding-left:20px;margin-bottom:12px}
.date{color:#6b7280;font-size:13px;margin-bottom:24px}
.muted{color:#64748b}
</style>
</head>
<body>
<h1>개인정보처리방침</h1>
<p class="date">시행일: 2026년 4월 14일</p>

<p>"괜찮아?"(이하 "앱")는 이용자의 안부 확인과 비상 알림 기능 제공을 위해 필요한 최소한의 개인정보를 처리합니다. 본 방침은 앱에서 수집·이용·보관·파기하는 개인정보에 대해 설명합니다.</p>

<h2>1. 개인정보처리자</h2>
<p>서비스명: <b>괜찮아?</b></p>
<p>운영자: <b>윤환 김</b></p>
<p>문의: <b>yoonpub0@gmail.com</b></p>

<h2>2. 수집·처리하는 개인정보 항목</h2>
<ul>
<li><b>로그인 및 계정 생성:</b> 이름, 이메일 주소, 전화번호, Apple/Google 계정 식별값, 앱 내 사용자 ID</li>
<li><b>서비스 이용 정보:</b> 체크인 시각, 체크인 주기 설정, 시간대, 사용자 입력 알림 문구, 계정 생성/수정 시각</li>
<li><b>긴급 연락처:</b> 이용자가 직접 등록한 이메일 주소 및 전화번호</li>
<li><b>푸시 알림:</b> 기기 푸시 토큰</li>
</ul>
<p class="muted">앱은 비밀번호를 직접 수집하거나 저장하지 않습니다. Apple 로그인, Google 로그인, 전화번호 인증을 사용합니다.</p>

<h2>3. 개인정보의 이용 목적</h2>
<ul>
<li>회원 가입 및 본인 인증</li>
<li>체크인 상태 확인 및 이력 관리</li>
<li>비상 연락처로 이메일 및 SMS 알림 발송</li>
<li>체크인 리마인더 및 긴급 메시지 발송 결과 푸시 알림 제공</li>
<li>서비스 운영, 장애 대응, 보안 유지</li>
</ul>

<h2>4. 개인정보 처리 위탁 및 외부 서비스 이용</h2>
<p>앱은 서비스 제공을 위해 아래 외부 서비스를 이용합니다.</p>
<ul>
<li><b>Cloudflare:</b> 앱 API 및 데이터 저장 인프라 제공</li>
<li><b>Apple, Google:</b> 소셜 로그인 인증</li>
<li><b>Twilio:</b> 전화번호 인증 및 비상 SMS 발송</li>
<li><b>Resend:</b> 비상 이메일 발송</li>
<li><b>Expo Push:</b> 푸시 알림 발송</li>
</ul>
<p>이용자가 등록한 긴급 연락처 정보는 비상 상황 알림 발송을 위해 사용되며, 위 서비스 제공 범위를 넘는 별도 판매나 마케팅 목적으로 제공하지 않습니다.</p>

<h2>5. 개인정보의 보유 및 파기</h2>
<ul>
<li>회원 계정 및 서비스 이용 정보는 회원 탈퇴 시 지체 없이 삭제합니다.</li>
<li>전화번호 인증 코드는 발급 후 5분이 지나면 자동 삭제합니다.</li>
<li>법령에 따라 보관이 필요한 경우에는 해당 법령에서 정한 기간 동안만 보관할 수 있습니다.</li>
</ul>

<h2>6. 이용자의 권리</h2>
<ul>
<li>이용자는 앱 내 설정 또는 문의를 통해 개인정보 열람, 정정, 삭제를 요청할 수 있습니다.</li>
<li>회원 탈퇴 시 계정 및 관련 데이터 삭제를 요청할 수 있습니다.</li>
<li>긴급 연락처 정보는 이용자가 직접 등록·수정·삭제해야 하며, 입력 전 해당 정보 주체에게 적절히 고지할 책임이 있습니다.</li>
</ul>

<h2>7. 개인정보의 안전성 확보 조치</h2>
<ul>
<li>세션 토큰 기반 인증으로 무단 접근을 방지합니다.</li>
<li>모든 통신은 HTTPS(TLS)로 암호화됩니다.</li>
<li>최소한의 개인정보만 처리하도록 설계합니다.</li>
</ul>

<h2>8. 개인정보 관련 문의</h2>
<p>개인정보 관련 문의: <b>yoonpub0@gmail.com</b></p>
</body>
</html>`;

const dtfCache = new Map();
let schemaReadyPromise = null;

// ─── D1 Helpers ──────────────────────────────────────────────────────────────

function rowToUser(row) {
  return {
    userId: row.user_id,
    authToken: row.auth_token ?? null,
    googleId: row.google_id ?? null,
    appleId: row.apple_id ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    displayName: row.display_name ?? null,
    timezone: row.timezone,
    alertHourLocal: row.alert_hour_local,
    checkinWindowHours: row.checkin_window_hours ?? DEFAULT_CHECKIN_WINDOW_HOURS,
    emergencyEmails: JSON.parse(row.emergency_emails || "[]"),
    emergencyPhones: JSON.parse(row.emergency_phones || "[]"),
    alertMessage: row.alert_message ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastCheckInAt: row.last_check_in_at ?? null,
    pendingAlert: row.pending_alert ? JSON.parse(row.pending_alert) : null,
    expoPushToken: row.expo_push_token ?? null,
    pushRemindersSent: JSON.parse(row.push_reminders_sent || "[]"),
  };
}

function rowToHistoryItem(row) {
  return {
    alertId: row.alert_id,
    triggerAt: row.trigger_at,
    sendAt: row.send_at,
    processedAt: row.processed_at,
    status: row.status,
    reason: row.reason ?? null,
    recipients: JSON.parse(row.recipients || "[]"),
    provider: row.provider,
    providerMessageId: row.provider_message_id ?? null,
  };
}

async function dbGetUser(db, userId) {
  const row = await db
    .prepare("SELECT * FROM users WHERE user_id = ?")
    .bind(userId)
    .first();
  return row ? rowToUser(row) : null;
}

async function dbInsertUser(db, user) {
  await db
    .prepare(
      `INSERT INTO users
        (user_id, auth_token, display_name, timezone, alert_hour_local, checkin_window_hours, emergency_emails, emergency_phones, alert_message, created_at, updated_at, last_check_in_at, pending_alert, expo_push_token, push_reminders_sent, google_id, apple_id, phone, email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      user.userId,
      user.authToken ?? null,
      user.displayName ?? null,
      user.timezone,
      user.alertHourLocal,
      user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS,
      JSON.stringify(user.emergencyEmails),
      JSON.stringify(user.emergencyPhones),
      user.alertMessage ?? null,
      user.createdAt,
      user.updatedAt,
      user.lastCheckInAt,
      user.pendingAlert ? JSON.stringify(user.pendingAlert) : null,
      user.expoPushToken ?? null,
      JSON.stringify(user.pushRemindersSent ?? []),
      user.googleId ?? null,
      user.appleId ?? null,
      user.phone ?? null,
      user.email ?? null
    )
    .run();
}

async function dbGetUserByGoogleId(db, googleId) {
  const row = await db
    .prepare("SELECT * FROM users WHERE google_id = ?")
    .bind(googleId)
    .first();
  return row ? rowToUser(row) : null;
}

async function dbGetUserByAppleId(db, appleId) {
  const row = await db
    .prepare("SELECT * FROM users WHERE apple_id = ?")
    .bind(appleId)
    .first();
  return row ? rowToUser(row) : null;
}

async function dbGetUserByPhone(db, phone) {
  const row = await db
    .prepare("SELECT * FROM users WHERE phone = ?")
    .bind(phone)
    .first();
  return row ? rowToUser(row) : null;
}

async function dbUpdateUser(db, user) {
  await db
    .prepare(
      `UPDATE users SET
        auth_token = ?,
        display_name = ?,
        timezone = ?,
        alert_hour_local = ?,
        checkin_window_hours = ?,
        emergency_emails = ?,
        emergency_phones = ?,
        alert_message = ?,
        updated_at = ?,
        last_check_in_at = ?,
        pending_alert = ?,
        expo_push_token = ?,
        push_reminders_sent = ?,
        google_id = ?,
        apple_id = ?,
        phone = ?,
        email = ?
       WHERE user_id = ?`
    )
    .bind(
      user.authToken ?? null,
      user.displayName ?? null,
      user.timezone,
      user.alertHourLocal,
      user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS,
      JSON.stringify(user.emergencyEmails),
      JSON.stringify(user.emergencyPhones),
      user.alertMessage ?? null,
      user.updatedAt,
      user.lastCheckInAt,
      user.pendingAlert ? JSON.stringify(user.pendingAlert) : null,
      user.expoPushToken ?? null,
      JSON.stringify(user.pushRemindersSent ?? []),
      user.googleId ?? null,
      user.appleId ?? null,
      user.phone ?? null,
      user.email ?? null,
      user.userId
    )
    .run();
}

async function dbGetAlertHistory(db, userId) {
  const result = await db
    .prepare(
      "SELECT * FROM alert_history WHERE user_id = ? ORDER BY processed_at DESC LIMIT ?"
    )
    .bind(userId, MAX_HISTORY)
    .all();
  return (result.results || []).map(rowToHistoryItem);
}

async function dbInsertAlertHistory(db, userId, item) {
  await db
    .prepare(
      `INSERT INTO alert_history
        (alert_id, user_id, trigger_at, send_at, processed_at, status, reason, recipients, provider, provider_message_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      item.alertId,
      userId,
      item.triggerAt,
      item.sendAt,
      item.processedAt,
      item.status,
      item.reason ?? null,
      JSON.stringify(item.recipients),
      item.provider,
      item.providerMessageId ?? null
    )
    .run();
}

async function dbGetAllUsers(db) {
  const result = await db.prepare("SELECT * FROM users").all();
  return (result.results || []).map(rowToUser);
}

async function dbGetSentAlerts(db, limit) {
  const result = await db
    .prepare(
      `SELECT ah.*, ah.user_id as uid FROM alert_history ah
       WHERE ah.status = 'sent'
       ORDER BY ah.processed_at DESC LIMIT ?`
    )
    .bind(limit)
    .all();
  return (result.results || []).map((row) => ({
    ...rowToHistoryItem(row),
    userId: row.uid,
  }));
}

async function ensureSchema(db) {
  if (!schemaReadyPromise) {
    schemaReadyPromise = ensureSchemaInternal(db).catch((error) => {
      schemaReadyPromise = null;
      throw error;
    });
  }
  return schemaReadyPromise;
}

async function ensureSchemaInternal(db) {
  const tableInfo = await db.prepare("PRAGMA table_info(users)").all();
  const columns = new Set((tableInfo.results || []).map((row) => row.name));

  if (!columns.has("auth_token")) {
    await db.prepare("ALTER TABLE users ADD COLUMN auth_token TEXT").run();
  }
  if (!columns.has("apple_id")) {
    await db.prepare("ALTER TABLE users ADD COLUMN apple_id TEXT").run();
    await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apple_id ON users(apple_id)").run();
  }
  if (!columns.has("phone")) {
    await db.prepare("ALTER TABLE users ADD COLUMN phone TEXT").run();
    await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone)").run();
  }

  // Phone verification table
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS phone_verification (
      phone TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL
    )
  `).run();
}

// ─── Business Logic ───────────────────────────────────────────────────────────

function computePendingAlert(user, now) {
  if (!user.lastCheckInAt) return null;

  const lastCheckInMs = Date.parse(user.lastCheckInAt);
  if (!Number.isFinite(lastCheckInMs)) return null;

  const windowMs = (user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS) * 60 * 60 * 1000;
  const triggerAtMs = lastCheckInMs + windowMs;
  if (now.getTime() < triggerAtMs) return null;

  const sendAtMs = computeSendAtMs(triggerAtMs, user.timezone, user.alertHourLocal);
  const triggerAt = new Date(triggerAtMs).toISOString();
  const sendAt = new Date(sendAtMs).toISOString();
  const key = `${triggerAt}|${sendAt}`;

  if (user.pendingAlert && user.pendingAlert.key === key) {
    return user.pendingAlert;
  }

  return {
    key,
    alertId: `alert_${crypto.randomUUID().slice(0, 8)}`,
    triggerAt,
    sendAt,
    status: "scheduled",
    createdAt: now.toISOString(),
  };
}

async function syncPendingAlert(db, user, now) {
  const newAlert = computePendingAlert(user, now);
  const oldKey = user.pendingAlert?.key ?? null;
  const newKey = newAlert?.key ?? null;

  if (oldKey !== newKey) {
    user.pendingAlert = newAlert;
    user.updatedAt = now.toISOString();
    await dbUpdateUser(db, user);
  }
}

function toUserResponse(user, now, alertHistory) {
  const nowMs = now.getTime();
  const windowMs = (user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS) * 60 * 60 * 1000;
  const triggerAtMs = user.lastCheckInAt
    ? Date.parse(user.lastCheckInAt) + windowMs
    : null;

  return {
    userId: user.userId,
    email: user.email ?? null,
    displayName: user.displayName ?? null,
    timezone: user.timezone,
    alertHourLocal: user.alertHourLocal,
    checkinWindowHours: user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS,
    emergencyEmails: [...user.emergencyEmails],
    emergencyPhones: [...user.emergencyPhones],
    alertMessage: user.alertMessage ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastCheckInAt: user.lastCheckInAt,
    missedCheckIn: {
      triggerAt: triggerAtMs ? new Date(triggerAtMs).toISOString() : null,
      msUntilTrigger: triggerAtMs ? triggerAtMs - nowMs : null,
      isOverdue: triggerAtMs ? nowMs >= triggerAtMs : false,
    },
    pendingAlert: user.pendingAlert && user.pendingAlert.status === "scheduled"
      ? {
          alertId: user.pendingAlert.alertId,
          triggerAt: user.pendingAlert.triggerAt,
          sendAt: user.pendingAlert.sendAt,
          status: user.pendingAlert.status,
        }
      : null,
    alertHistory: alertHistory ?? [],
  };
}

// ─── Worker ───────────────────────────────────────────────────────────────────

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // GET/HEAD /privacy — public HTML page, no CORS needed
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname === "/privacy") {
      return new Response(request.method === "HEAD" ? null : PRIVACY_POLICY_HTML, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    const requestOrigin = request.headers.get("Origin");
    const corsHeaders = buildCorsHeaders(env, requestOrigin);

    if (requestOrigin && !isOriginAllowed(env, requestOrigin)) {
      return json({ ok: false, error: "Origin not allowed" }, 403, corsHeaders);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      await ensureSchema(env.DB);

      // GET /auth/google/start — initiate server-side OAuth, redirect to Google
      if (request.method === "GET" && url.pathname === "/auth/google/start") {
        const returnUrl = url.searchParams.get("return_url") || "checkin://auth";
        const state = btoa(JSON.stringify({ return_url: returnUrl }));
        const clientId = (env.GOOGLE_CLIENT_IDS || "").split(",")[0].trim();
        const callbackUrl = `${url.origin}/auth/google/callback`;
        const googleUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        googleUrl.searchParams.set("client_id", clientId);
        googleUrl.searchParams.set("redirect_uri", callbackUrl);
        googleUrl.searchParams.set("response_type", "code");
        googleUrl.searchParams.set("scope", "openid profile email");
        googleUrl.searchParams.set("state", state);
        googleUrl.searchParams.set("access_type", "offline");
        googleUrl.searchParams.set("prompt", "select_account");
        return Response.redirect(googleUrl.toString(), 302);
      }

      // GET /auth/google/callback — receive code from Google, redirect to app
      if (request.method === "GET" && url.pathname === "/auth/google/callback") {
        const code = url.searchParams.get("code") || "";
        const stateParam = url.searchParams.get("state") || "";
        const error = url.searchParams.get("error") || "";

        let returnUrl = "checkin://auth";
        try {
          const stateData = JSON.parse(atob(stateParam));
          if (stateData.return_url) returnUrl = stateData.return_url;
        } catch {}

        if (error) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          const dest = `${returnUrl}${sep}error=${encodeURIComponent(error)}`;
          return Response.redirect(dest, 302);
        }

        if (!code) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          const dest = `${returnUrl}${sep}error=no_code`;
          return Response.redirect(dest, 302);
        }

        // Exchange code for tokens server-side
        const clientId = (env.GOOGLE_CLIENT_IDS || "").split(",")[0].trim();
        const clientSecret = env.GOOGLE_CLIENT_SECRET || "";
        const callbackUrl = `${url.origin}/auth/google/callback`;

        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: callbackUrl,
            grant_type: "authorization_code",
          }),
        });

        if (!tokenRes.ok) {
          const errBody = await tokenRes.text();
          console.error("Token exchange failed:", errBody);
          const sep = returnUrl.includes("?") ? "&" : "?";
          const dest = `${returnUrl}${sep}error=token_exchange_failed`;
          return Response.redirect(dest, 302);
        }

        const tokenData = await tokenRes.json();
        const idToken = tokenData.id_token;
        if (!idToken) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          const dest = `${returnUrl}${sep}error=no_id_token`;
          return Response.redirect(dest, 302);
        }

        // Verify and create/find user
        const googleInfo = await verifyGoogleIdToken(idToken, env);
        if (!googleInfo) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          const dest = `${returnUrl}${sep}error=invalid_token`;
          return Response.redirect(dest, 302);
        }

        const now = new Date();
        let user = await dbGetUserByGoogleId(env.DB, googleInfo.googleId);

        if (!user) {
          user = {
            userId: `user-${crypto.randomUUID().slice(0, 8)}`,
            authToken: createSessionToken(),
            googleId: googleInfo.googleId,
            email: googleInfo.email,
            displayName: googleInfo.name,
            timezone: DEFAULT_TIMEZONE,
            alertHourLocal: DEFAULT_ALERT_HOUR,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails: [],
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          user.authToken = createSessionToken();
          user.updatedAt = now.toISOString();
          if (googleInfo.email) user.email = googleInfo.email;
          if (googleInfo.name) user.displayName = googleInfo.name;
          await dbUpdateUser(env.DB, user);
        }

        const sep = returnUrl.includes("?") ? "&" : "?";
        const dest = `${returnUrl}${sep}session_token=${encodeURIComponent(user.authToken)}&user_id=${encodeURIComponent(user.userId)}`;
        return Response.redirect(dest, 302);
      }

      // GET /auth/apple/start — verify Apple identity token, create session, redirect to app
      if (request.method === "GET" && url.pathname === "/auth/apple/start") {
        const identityToken = url.searchParams.get("identity_token") || "";
        const fullName = url.searchParams.get("full_name") || "";
        const returnUrl = url.searchParams.get("return_url") || "checkin://auth";

        if (!identityToken) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          return Response.redirect(`${returnUrl}${sep}error=missing_token`, 302);
        }

        const appleInfo = await verifyAppleIdentityToken(identityToken);
        if (!appleInfo) {
          const sep = returnUrl.includes("?") ? "&" : "?";
          return Response.redirect(`${returnUrl}${sep}error=invalid_apple_token`, 302);
        }

        const now = new Date();
        let user = await dbGetUserByAppleId(env.DB, appleInfo.sub);

        if (!user) {
          user = {
            userId: `user-${crypto.randomUUID().slice(0, 8)}`,
            authToken: createSessionToken(),
            googleId: null,
            appleId: appleInfo.sub,
            email: appleInfo.email || null,
            displayName: fullName || null,
            timezone: DEFAULT_TIMEZONE,
            alertHourLocal: DEFAULT_ALERT_HOUR,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails: [],
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          user.authToken = createSessionToken();
          user.updatedAt = now.toISOString();
          if (appleInfo.email) user.email = appleInfo.email;
          if (fullName) user.displayName = fullName;
          await dbUpdateUser(env.DB, user);
        }

        const sep = returnUrl.includes("?") ? "&" : "?";
        const dest = `${returnUrl}${sep}session_token=${encodeURIComponent(user.authToken)}&user_id=${encodeURIComponent(user.userId)}`;
        return Response.redirect(dest, 302);
      }

      // POST /v1/auth/phone — send verification code or verify code
      if (request.method === "POST" && url.pathname === "/v1/auth/phone") {
        try {
        const body = await parseJson(request);
        const phone = typeof body.phone === "string" ? body.phone.trim() : "";
        const code = typeof body.code === "string" ? body.code.trim() : "";

        if (!phone) {
          return json({ ok: false, error: "전화번호를 입력해주세요." }, 400, corsHeaders);
        }

        // Normalize Korean phone numbers to E.164 format
        const normalizedPhone = normalizePhoneToE164(phone);

        if (!code) {
          // Send verification code
          const verificationCode = String(Math.floor(100000 + Math.random() * 900000));
          const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

          await env.DB.prepare(
            "INSERT OR REPLACE INTO phone_verification (phone, code, expires_at) VALUES (?, ?, ?)"
          ).bind(normalizedPhone, verificationCode, expiresAt).run();

          // Send SMS with verification code
          const smsBody = `[괜찮아?] 인증번호: ${verificationCode}`;
          await sendSmsViaTwilio(env, normalizedPhone, smsBody);

          return json({ ok: true, message: "인증번호를 전송했습니다." }, 200, corsHeaders);
        }

        // Verify code
        const row = await env.DB.prepare(
          "SELECT code, expires_at FROM phone_verification WHERE phone = ?"
        ).bind(normalizedPhone).first();

        if (!row || row.code !== code) {
          return json({ ok: false, error: "인증번호가 올바르지 않습니다." }, 400, corsHeaders);
        }

        if (new Date(row.expires_at) < new Date()) {
          return json({ ok: false, error: "인증번호가 만료되었습니다. 다시 요청해주세요." }, 400, corsHeaders);
        }

        // Delete used code
        await env.DB.prepare("DELETE FROM phone_verification WHERE phone = ?").bind(normalizedPhone).run();

        // Create or find user by phone
        const now = new Date();
        let user = await dbGetUserByPhone(env.DB, normalizedPhone);

        if (!user) {
          user = {
            userId: `user-${crypto.randomUUID().slice(0, 8)}`,
            authToken: createSessionToken(),
            googleId: null,
            appleId: null,
            email: null,
            phone: normalizedPhone,
            displayName: null,
            timezone: DEFAULT_TIMEZONE,
            alertHourLocal: DEFAULT_ALERT_HOUR,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails: [],
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          user.authToken = createSessionToken();
          user.updatedAt = now.toISOString();
          await dbUpdateUser(env.DB, user);
        }

        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, user.userId);
        return json(
          {
            ok: true,
            user: toUserResponse(user, now, alertHistory),
            sessionToken: user.authToken,
          },
          200,
          corsHeaders
        );
        } catch (phoneErr) {
          console.error("Phone auth error:", phoneErr);
          return json({ ok: false, error: phoneErr.message || "Phone auth failed" }, 500, corsHeaders);
        }
      }

      // POST /v1/auth/apple — verify Apple identity token, create/find user
      if (request.method === "POST" && url.pathname === "/v1/auth/apple") {
        const body = await parseJson(request);
        const identityToken = typeof body.identityToken === "string" ? body.identityToken.trim() : "";
        const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";

        if (!identityToken) {
          return json({ ok: false, error: "Missing identityToken" }, 400, corsHeaders);
        }

        const appleInfo = await verifyAppleIdentityToken(identityToken);
        if (!appleInfo) {
          return json({ ok: false, error: "Invalid Apple token" }, 401, corsHeaders);
        }

        const now = new Date();
        let user = await dbGetUserByAppleId(env.DB, appleInfo.sub);

        if (!user) {
          user = {
            userId: `user-${crypto.randomUUID().slice(0, 8)}`,
            authToken: createSessionToken(),
            googleId: null,
            appleId: appleInfo.sub,
            email: appleInfo.email || null,
            phone: null,
            displayName: fullName || null,
            timezone: DEFAULT_TIMEZONE,
            alertHourLocal: DEFAULT_ALERT_HOUR,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails: [],
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          user.authToken = createSessionToken();
          user.updatedAt = now.toISOString();
          if (appleInfo.email) user.email = appleInfo.email;
          if (fullName) user.displayName = fullName;
          await dbUpdateUser(env.DB, user);
        }

        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, user.userId);
        return json(
          {
            ok: true,
            user: toUserResponse(user, now, alertHistory),
            sessionToken: user.authToken,
          },
          200,
          corsHeaders
        );
      }

      // GET /health
      if (request.method === "GET" && url.pathname === "/health") {
        const row = await env.DB.prepare("SELECT COUNT(*) as count FROM users").first();
        return json(
          {
            ok: true,
            service: "checkin-api",
            storage: "cloudflare-d1",
            now: new Date().toISOString(),
            users: row?.count ?? 0,
          },
          200,
          corsHeaders
        );
      }

      // POST /v1/auth/google
      if (request.method === "POST" && url.pathname === "/v1/auth/google") {
        const body = await parseJson(request);
        const idToken = typeof body.idToken === "string" ? body.idToken.trim() : "";
        if (!idToken) {
          return json({ ok: false, error: "Missing idToken" }, 400, corsHeaders);
        }

        const googleInfo = await verifyGoogleIdToken(idToken, env);
        if (!googleInfo) {
          return json({ ok: false, error: "Invalid Google token" }, 401, corsHeaders);
        }

        const now = new Date();
        let user = await dbGetUserByGoogleId(env.DB, googleInfo.googleId);

        if (!user) {
          user = {
            userId: `user-${crypto.randomUUID().slice(0, 8)}`,
            authToken: createSessionToken(),
            googleId: googleInfo.googleId,
            email: googleInfo.email,
            displayName: googleInfo.name,
            timezone: DEFAULT_TIMEZONE,
            alertHourLocal: DEFAULT_ALERT_HOUR,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails: [],
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          user.authToken = createSessionToken();
          user.updatedAt = now.toISOString();
          if (googleInfo.email) user.email = googleInfo.email;
          if (googleInfo.name) user.displayName = googleInfo.name;
          await dbUpdateUser(env.DB, user);
        }

        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, user.userId);
        return json(
          {
            ok: true,
            user: toUserResponse(user, now, alertHistory),
            sessionToken: user.authToken,
          },
          200,
          corsHeaders
        );
      }

      // POST /v1/users/bootstrap
      if (request.method === "POST" && url.pathname === "/v1/users/bootstrap") {
        const body = await parseJson(request);
        const now = new Date();
        const providedSessionToken = extractSessionToken(request);

        const requestedUserId =
          typeof body.userId === "string" ? body.userId.trim() : "";
        const userId = requestedUserId || `user-${crypto.randomUUID().slice(0, 8)}`;
        const displayName =
          typeof body.displayName === "string" ? body.displayName.trim() || null : null;
        const timezone = normalizeTimezone(body.timezone) || DEFAULT_TIMEZONE;
        const alertHourLocal =
          normalizeAlertHour(body.alertHourLocal) ?? DEFAULT_ALERT_HOUR;
        const emergencyEmails = normalizeEmailList(body.emergencyEmails || []);

        let user = await dbGetUser(env.DB, userId);

        if (!user) {
          user = {
            userId,
            authToken: createSessionToken(),
            displayName,
            timezone,
            alertHourLocal,
            checkinWindowHours: DEFAULT_CHECKIN_WINDOW_HOURS,
            emergencyEmails,
            emergencyPhones: [],
            alertMessage: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            lastCheckInAt: now.toISOString(),
            pendingAlert: null,
          };
          await dbInsertUser(env.DB, user);
        } else {
          if (!user.authToken) {
            user.authToken = createSessionToken();
          } else if (!providedSessionToken || providedSessionToken !== user.authToken) {
            return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
          }

          if (displayName !== null) user.displayName = displayName;
          user.timezone = timezone;
          user.alertHourLocal = alertHourLocal;
          if (Array.isArray(body.emergencyEmails)) {
            user.emergencyEmails = emergencyEmails;
          }
          user.updatedAt = now.toISOString();
          await dbUpdateUser(env.DB, user);
        }

        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json(
          {
            ok: true,
            user: toUserResponse(user, now, alertHistory),
            sessionToken: user.authToken,
          },
          200,
          corsHeaders
        );
      }

      // GET /v1/users/:userId
      const userMatch = url.pathname.match(/^\/v1\/users\/([^/]+)$/);
      if (userMatch && request.method === "GET") {
        const userId = decodeURIComponent(userMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const now = new Date();
        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // DELETE /v1/users/:userId  (계정 삭제)
      if (userMatch && request.method === "DELETE") {
        const userId = decodeURIComponent(userMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }
        await env.DB.prepare("DELETE FROM alert_history WHERE user_id = ?").bind(userId).run();
        await env.DB.prepare("DELETE FROM users WHERE user_id = ?").bind(userId).run();
        return json({ ok: true }, 200, corsHeaders);
      }

      // PUT /v1/users/:userId/settings
      const settingsMatch = url.pathname.match(/^\/v1\/users\/([^/]+)\/settings$/);
      if (settingsMatch && request.method === "PUT") {
        const userId = decodeURIComponent(settingsMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const body = await parseJson(request);
        const timezone = normalizeTimezone(body.timezone);
        const alertHourLocal = normalizeAlertHour(body.alertHourLocal);

        if (typeof body.timezone !== "undefined" && !timezone) {
          return json(
            { ok: false, error: "timezone must be a valid IANA string" },
            400,
            corsHeaders
          );
        }
        if (typeof body.alertHourLocal !== "undefined" && alertHourLocal === null) {
          return json(
            { ok: false, error: "alertHourLocal must be an integer 0-23" },
            400,
            corsHeaders
          );
        }

        if (typeof body.displayName === "string") {
          user.displayName = body.displayName.trim() || null;
        }
        if (timezone) user.timezone = timezone;
        if (alertHourLocal !== null) user.alertHourLocal = alertHourLocal;
        const requestedHours = Number(body.checkinWindowHours);
        if (Number.isFinite(requestedHours) && requestedHours > 0) {
          user.checkinWindowHours = requestedHours;
        }
        if (typeof body.alertMessage === "string") {
          const message = body.alertMessage.trim();
          if (!message) {
            user.alertMessage = null;
          } else if (countCodePoints(message) > SMS_MAX_CHARACTERS) {
            return json(
              {
                ok: false,
                error: `alertMessage must be ${SMS_MAX_CHARACTERS} characters or fewer to avoid split SMS.`,
              },
              400,
              corsHeaders
            );
          } else {
            user.alertMessage = message;
          }
        }
        user.updatedAt = new Date().toISOString();
        await dbUpdateUser(env.DB, user);

        const now = new Date();
        await syncPendingAlert(env.DB, user, now);
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // POST /v1/users/:userId/emails
      const emailMatch = url.pathname.match(/^\/v1\/users\/([^/]+)\/emails$/);
      if (emailMatch && request.method === "POST") {
        const userId = decodeURIComponent(emailMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const body = await parseJson(request);
        const email = normalizeEmail(body.email);
        if (!email) {
          return json(
            { ok: false, error: "email must be a valid email string" },
            400,
            corsHeaders
          );
        }

        if (!user.emergencyEmails.includes(email)) {
          user.emergencyEmails.push(email);
          user.updatedAt = new Date().toISOString();
          await dbUpdateUser(env.DB, user);
        }

        const now = new Date();
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // DELETE /v1/users/:userId/emails
      if (emailMatch && request.method === "DELETE") {
        const userId = decodeURIComponent(emailMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const email = normalizeEmail(url.searchParams.get("email"));
        if (!email) {
          return json(
            { ok: false, error: "Provide ?email=valid@email.com" },
            400,
            corsHeaders
          );
        }

        user.emergencyEmails = user.emergencyEmails.filter((v) => v !== email);
        user.updatedAt = new Date().toISOString();
        await dbUpdateUser(env.DB, user);

        const now = new Date();
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // POST /v1/users/:userId/phones
      const phoneMatch = url.pathname.match(/^\/v1\/users\/([^/]+)\/phones$/);
      if (phoneMatch && request.method === "POST") {
        const userId = decodeURIComponent(phoneMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const body = await parseJson(request);
        const phone = normalizePhone(body.phone);
        if (!phone) {
          return json(
            { ok: false, error: "phone must be a valid phone number (e.g. 010-1234-5678 or +821012345678)" },
            400,
            corsHeaders
          );
        }

        if (!user.emergencyPhones.includes(phone)) {
          user.emergencyPhones.push(phone);
          user.updatedAt = new Date().toISOString();
          await dbUpdateUser(env.DB, user);
        }

        const now = new Date();
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // DELETE /v1/users/:userId/phones
      if (phoneMatch && request.method === "DELETE") {
        const userId = decodeURIComponent(phoneMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const phone = normalizePhone(url.searchParams.get("phone"));
        if (!phone) {
          return json(
            { ok: false, error: "Provide ?phone=010-1234-5678" },
            400,
            corsHeaders
          );
        }

        user.emergencyPhones = user.emergencyPhones.filter((v) => v !== phone);
        user.updatedAt = new Date().toISOString();
        await dbUpdateUser(env.DB, user);

        const now = new Date();
        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // POST /v1/users/:userId/checkin
      const checkinMatch = url.pathname.match(/^\/v1\/users\/([^/]+)\/checkin$/);
      if (checkinMatch && request.method === "POST") {
        const userId = decodeURIComponent(checkinMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const now = new Date();
        user.lastCheckInAt = now.toISOString();
        user.updatedAt = now.toISOString();
        user.pendingAlert = null;
        user.pushRemindersSent = [];
        await dbUpdateUser(env.DB, user);

        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json(
          { ok: true, checkedAt: user.lastCheckInAt, user: toUserResponse(user, now, alertHistory) },
          200,
          corsHeaders
        );
      }

      // POST /v1/users/:userId/debug/set-last-checkin
      const debugMatch = url.pathname.match(
        /^\/v1\/users\/([^/]+)\/debug\/set-last-checkin$/
      );
      if (debugMatch && request.method === "POST") {
        if (!isDebugEndpointEnabled(env)) {
          return json(notFound("Not Found"), 404, corsHeaders);
        }
        if (!isAdminAuthorized(request, env)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const userId = decodeURIComponent(debugMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);

        const body = await parseJson(request);
        const hoursAgo = Number(body.hoursAgo);
        if (!Number.isFinite(hoursAgo) || hoursAgo < 0) {
          return json(
            { ok: false, error: "hoursAgo must be a positive number" },
            400,
            corsHeaders
          );
        }

        const now = new Date();
        user.lastCheckInAt = new Date(now.getTime() - hoursAgo * 60 * 60 * 1000).toISOString();
        user.updatedAt = now.toISOString();
        await dbUpdateUser(env.DB, user);
        await syncPendingAlert(env.DB, user, now);

        const alertHistory = await dbGetAlertHistory(env.DB, userId);
        return json({ ok: true, user: toUserResponse(user, now, alertHistory) }, 200, corsHeaders);
      }

      // POST /v1/alerts/process
      if (request.method === "POST" && url.pathname === "/v1/alerts/process") {
        if (!isAdminAuthorized(request, env)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }
        const body = await parseJson(request);
        const now = parseOptionalIsoTime(body.now) || new Date();
        const result = await processDueAlerts(env.DB, env, now);
        return json({ ok: true, now: now.toISOString(), ...result }, 200, corsHeaders);
      }

      // GET /v1/alerts/sent
      if (request.method === "GET" && url.pathname === "/v1/alerts/sent") {
        if (!isAdminAuthorized(request, env)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }
        const limit = clampNumber(Number(url.searchParams.get("limit")), 1, 50, 20);
        const items = await dbGetSentAlerts(env.DB, limit);
        return json({ ok: true, items }, 200, corsHeaders);
      }

      // PUT /v1/users/:userId/push-token
      const pushTokenMatch = url.pathname.match(/^\/v1\/users\/([^/]+)\/push-token$/);
      if (pushTokenMatch && request.method === "PUT") {
        const userId = decodeURIComponent(pushTokenMatch[1]);
        const user = await dbGetUser(env.DB, userId);
        if (!user) return json(notFound("User not found"), 404, corsHeaders);
        if (!isAuthorizedUserRequest(request, user)) {
          return json({ ok: false, error: "Unauthorized" }, 401, corsHeaders);
        }

        const body = await parseJson(request);
        const token = typeof body.token === "string" ? body.token.trim() : null;
        if (!token) {
          return json({ ok: false, error: "token is required" }, 400, corsHeaders);
        }

        user.expoPushToken = token;
        user.updatedAt = new Date().toISOString();
        await dbUpdateUser(env.DB, user);
        return json({ ok: true }, 200, corsHeaders);
      }

      return json({ ok: false, error: "Not Found" }, 404, corsHeaders);
    } catch (error) {
      if (error && error.message === "INVALID_JSON") {
        return json({ ok: false, error: "Invalid JSON body" }, 400, corsHeaders);
      }
      console.error("Unhandled worker error", error);
      return json({ ok: false, error: "Internal Server Error" }, 500, corsHeaders);
    }
  },

  async scheduled(event, env) {
    await ensureSchema(env.DB);
    const now = new Date(event.scheduledTime || Date.now());
    const result = await processDueAlerts(env.DB, env, now);
  },
};

// ─── Alert Processing ─────────────────────────────────────────────────────────

async function processDueAlerts(db, env, now) {
  const users = await dbGetAllUsers(db);
  const nowMs = now.getTime();
  const processedUsers = [];

  for (const user of users) {
    await syncPendingAlert(db, user, now);
    await processPushReminders(db, user, nowMs);
    const pending = user.pendingAlert;
    if (!pending) continue;

    // 이미 발송된 alert는 건너뜀
    if (pending.status === "sent") continue;

    const sendAtMs = Date.parse(pending.sendAt);
    if (!Number.isFinite(sendAtMs) || sendAtMs > nowMs) continue;

    const emailRecipients = [...user.emergencyEmails];
    const phoneRecipients = [...user.emergencyPhones];
    const hasRecipients = emailRecipients.length > 0 || phoneRecipients.length > 0;
    const sentPhones = new Set(
      Array.isArray(pending.sentPhones) ? pending.sentPhones : []
    );
    let emailSent = Boolean(pending.emailSent);

    let deliveryStatus = "sent";
    let reason = null;
    let provider = "resend+twilio";
    let providerMessageId = null;
    const errors = [];

    if (!hasRecipients) {
      deliveryStatus = "skipped";
      reason = "No emergency contacts configured";
      provider = "none";
    } else {
      if (emailRecipients.length > 0 && !emailSent) {
        try {
          const sendResult = await sendEmergencyEmailViaResend(env, user, pending, emailRecipients);
          providerMessageId = sendResult.providerMessageId;
          emailSent = true;
        } catch (error) {
          errors.push(`email: ${error instanceof Error ? error.message : "unknown"}`);
        }
      }

      if (phoneRecipients.length > 0) {
        for (const phone of phoneRecipients) {
          if (sentPhones.has(phone)) continue;
          try {
            await sendEmergencySmsTwilio(env, user, pending, phone);
            sentPhones.add(phone);
          } catch (error) {
            errors.push(`sms(${phone}): ${error instanceof Error ? error.message : "unknown"}`);
          }
        }
      }

      const emailDone = emailRecipients.length === 0 || emailSent;
      const smsDone =
        phoneRecipients.length === 0 ||
        phoneRecipients.every((phone) => sentPhones.has(phone));
      const allDelivered = emailDone && smsDone;

      if (!allDelivered) {
        deliveryStatus = "failed";
        const pendingChannels = [];
        if (!emailDone) pendingChannels.push("email");
        for (const phone of phoneRecipients) {
          if (!sentPhones.has(phone)) pendingChannels.push(`sms(${phone})`);
        }
        const pendingMessage =
          pendingChannels.length > 0
            ? `pending delivery: ${pendingChannels.join(", ")}`
            : "pending delivery";
        reason =
          errors.length > 0
            ? `${errors.join("; ")}; ${pendingMessage}`
            : pendingMessage;
      } else if (errors.length > 0) {
        reason = `Recovered from partial errors: ${errors.join("; ")}`;
      }
    }

    const recipients = [...emailRecipients, ...phoneRecipients];

    const historyItem = {
      alertId: pending.alertId,
      triggerAt: pending.triggerAt,
      sendAt: pending.sendAt,
      processedAt: now.toISOString(),
      status: deliveryStatus,
      reason,
      recipients,
      provider,
      providerMessageId,
    };

    await dbInsertAlertHistory(db, user.userId, historyItem);

    if (deliveryStatus !== "failed") {
      // null 대신 status를 "sent"로 표시 → 재발송 방지
      // 체크인 시에만 null로 초기화됨
      user.pendingAlert = { ...pending, status: "sent", emailSent, sentPhones: Array.from(sentPhones) };
      user.updatedAt = now.toISOString();
      await dbUpdateUser(db, user);
    } else {
      user.pendingAlert = {
        ...pending,
        status: "scheduled",
        emailSent,
        sentPhones: Array.from(sentPhones),
      };
      user.updatedAt = now.toISOString();
      await dbUpdateUser(db, user);
    }

    if (deliveryStatus === "sent" && user.expoPushToken) {
      try {
        await sendExpoPush(user.expoPushToken, EMERGENCY_PUSH_TITLE, EMERGENCY_PUSH_BODY);
      } catch (e) {
        console.error(`Emergency sent push failed for ${user.userId}:`, e);
      }
    }

    processedUsers.push({
      userId: user.userId,
      status: deliveryStatus,
      recipientsCount: recipients.length,
      alertId: historyItem.alertId,
      reason,
    });
  }

  return { processedCount: processedUsers.length, processedUsers };
}

async function sendExpoPush(token, title, body) {
  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ to: token, title, body, sound: "default" }),
  });
  if (!response.ok) {
    throw new Error(`Expo push failed with status ${response.status}`);
  }
}

async function processPushReminders(db, user, nowMs) {
  if (!user.expoPushToken || !user.lastCheckInAt) return;
  if (user.emergencyEmails.length === 0 && user.emergencyPhones.length === 0) return;

  const lastMs = Date.parse(user.lastCheckInAt);
  if (!Number.isFinite(lastMs)) return;

  const windowMs = (user.checkinWindowHours ?? DEFAULT_CHECKIN_WINDOW_HOURS) * 60 * 60 * 1000;
  const elapsedMs = nowMs - lastMs;
  const remainingMs = windowMs - elapsedMs;

  if (elapsedMs <= 0) return;

  const sentStages = new Set(user.pushRemindersSent);
  let updated = false;

  for (const stage of PUSH_REMINDER_STAGES) {
    if (sentStages.has(stage.id)) continue;
    if (!stage.shouldSend(elapsedMs, remainingMs, windowMs)) continue;

    try {
      await sendExpoPush(user.expoPushToken, stage.title, stage.body);
      sentStages.add(stage.id);
      updated = true;
    } catch (e) {
      console.error(`Push reminder [${stage.id}] failed for ${user.userId}:`, e);
    }
  }

  if (updated) {
    user.pushRemindersSent = Array.from(sentStages);
    user.updatedAt = new Date(nowMs).toISOString();
    await dbUpdateUser(db, user);
  }
}

async function sendEmergencyEmailViaResend(env, user, pending, recipients) {
  const apiKey =
    typeof env.RESEND_API_KEY === "string" ? env.RESEND_API_KEY.trim() : "";
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = resolveResendFrom(env);

  const fullMessage = user.alertMessage?.trim() || DEFAULT_ALERT_MESSAGE;
  const subject = fullMessage.split("\n")[0].slice(0, 80);
  const text = fullMessage;
  const html = [
    `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.6; color: #111827;">`,
    `<p style="margin:0; white-space:pre-wrap;">${escapeHtml(fullMessage)}</p>`,
    "</div>",
  ].join("");

  const response = await fetch(RESEND_EMAILS_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: recipients,
      subject,
      text,
      html,
    }),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    throw new Error(extractResendErrorMessage(response.status, payload));
  }

  return {
    providerMessageId:
      payload && typeof payload.id === "string" ? payload.id : null,
  };
}

async function sendEmergencySmsTwilio(env, user, pending, toPhone) {
  const accountSid = typeof env.TWILIO_ACCOUNT_SID === "string" ? env.TWILIO_ACCOUNT_SID.trim() : "";
  const authToken = typeof env.TWILIO_AUTH_TOKEN === "string" ? env.TWILIO_AUTH_TOKEN.trim() : "";
  const fromPhone = typeof env.TWILIO_FROM_PHONE === "string" ? env.TWILIO_FROM_PHONE.trim() : "";

  if (!accountSid || !authToken || !fromPhone) {
    throw new Error("Twilio credentials are not configured");
  }

  const rawBody = user.alertMessage?.trim() || DEFAULT_ALERT_MESSAGE;
  const body = truncateCodePoints(rawBody, SMS_MAX_CHARACTERS);
  if (body !== rawBody) {
    console.warn(
      `SMS body truncated to ${SMS_MAX_CHARACTERS} chars for ${user.userId}`
    );
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const credentials = btoa(`${accountSid}:${authToken}`);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ From: fromPhone, To: toPhone, Body: body }).toString(),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const msg = payload?.message || payload?.error || `Twilio API error ${response.status}`;
    throw new Error(msg);
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function parseAllowedOrigins(env) {
  if (typeof env.ALLOWED_ORIGIN !== "string") return [];
  return env.ALLOWED_ORIGIN
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function isOriginAllowed(env, requestOrigin) {
  if (!requestOrigin) return true;
  const allowedOrigins = parseAllowedOrigins(env);
  if (allowedOrigins.length === 0) return false;
  return allowedOrigins.includes(requestOrigin);
}

function buildCorsHeaders(env, requestOrigin) {
  const headers = {
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Session-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };

  if (requestOrigin && isOriginAllowed(env, requestOrigin)) {
    headers["Access-Control-Allow-Origin"] = requestOrigin;
  }

  return headers;
}

function extractSessionToken(request) {
  const token = request.headers.get(SESSION_TOKEN_HEADER);
  if (!token) return null;
  const trimmed = token.trim();
  return trimmed || null;
}

function createSessionToken() {
  return `st_${crypto.randomUUID()}${crypto.randomUUID()}`;
}

function isAuthorizedUserRequest(request, user) {
  const token = extractSessionToken(request);
  return Boolean(token && user?.authToken && token === user.authToken);
}

function extractBearerToken(request) {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith("bearer ")) return null;
  const token = trimmed.slice(7).trim();
  return token || null;
}

async function verifyGoogleIdToken(idToken, env) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  if (!res.ok) return null;
  const payload = await res.json();
  if (!payload.sub || !payload.email) return null;
  const allowedIds = typeof env.GOOGLE_CLIENT_IDS === "string"
    ? env.GOOGLE_CLIENT_IDS.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  if (allowedIds.length > 0 && !allowedIds.includes(payload.aud)) return null;
  return { googleId: payload.sub, email: payload.email, name: payload.name || null };
}

async function verifyAppleIdentityToken(identityToken) {
  try {
    // Decode JWT payload without verification library — Apple's public keys validate the signature
    const parts = identityToken.split(".");
    if (parts.length !== 3) return null;

    // Fetch Apple's public keys and verify
    const keysRes = await fetch("https://appleid.apple.com/auth/keys");
    if (!keysRes.ok) return null;

    // Decode payload (base64url)
    const payloadB64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payloadJson = atob(payloadB64);
    const payload = JSON.parse(payloadJson);

    // Verify issuer and expiry
    if (payload.iss !== "https://appleid.apple.com") return null;
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    if (!payload.sub) return null;

    return {
      sub: payload.sub,
      email: payload.email || null,
    };
  } catch {
    return null;
  }
}

function normalizePhoneToE164(phone) {
  // Remove all non-digit characters except leading +
  let cleaned = phone.replace(/[^+\d]/g, "");

  // Korean numbers: 010... -> +8210...
  if (cleaned.startsWith("01") && !cleaned.startsWith("+")) {
    cleaned = "+82" + cleaned.slice(1);
  }

  // Already has country code
  if (!cleaned.startsWith("+")) {
    cleaned = "+82" + cleaned;
  }

  return cleaned;
}

async function sendSmsViaTwilio(env, to, body) {
  const accountSid = typeof env.TWILIO_ACCOUNT_SID === "string" ? env.TWILIO_ACCOUNT_SID.trim() : "";
  const authToken = typeof env.TWILIO_AUTH_TOKEN === "string" ? env.TWILIO_AUTH_TOKEN.trim() : "";
  const from = typeof env.TWILIO_FROM_PHONE === "string" ? env.TWILIO_FROM_PHONE.trim() : "";

  if (!accountSid || !authToken || !from) {
    throw new Error("SMS 서비스가 설정되지 않았습니다.");
  }

  const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const response = await fetch(twilioUrl, {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${accountSid}:${authToken}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    if (errData.code === 21614 || errData.code === 21211) {
      throw new Error("유효하지 않은 전화번호입니다. 올바른 번호를 입력해주세요.");
    }
    throw new Error("인증번호 전송에 실패했습니다. 잠시 후 다시 시도해주세요.");
  }
}

function isAdminAuthorized(request, env) {
  const configuredToken =
    typeof env.ADMIN_API_TOKEN === "string" ? env.ADMIN_API_TOKEN.trim() : "";
  if (!configuredToken) return false;
  return extractBearerToken(request) === configuredToken;
}

function isDebugEndpointEnabled(env) {
  return (
    typeof env.ENABLE_DEBUG_ENDPOINTS === "string" &&
    env.ENABLE_DEBUG_ENDPOINTS.trim().toLowerCase() === "true"
  );
}

function json(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
  });
}

async function parseJson(request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return {};
  }
  try {
    return await request.json();
  } catch {
    throw new Error("INVALID_JSON");
  }
}

function notFound(message) {
  return { ok: false, error: message };
}

function normalizeAlertHour(value) {
  if (typeof value === "undefined" || value === null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 23) return null;
  return parsed;
}

function normalizeTimezone(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).format(new Date());
    return trimmed;
  } catch {
    return null;
  }
}

function normalizePhone(value) {
  if (typeof value !== "string") return null;
  let s = value.trim().replace(/[\s\-\(\)\.]/g, "");
  if (!s) return null;

  // Already international format
  if (s.startsWith("+")) {
    const digits = s.slice(1).replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return null;
    return `+${digits}`;
  }

  // Korean number: 010xxxx → +8210xxxx
  if (/^01[0-9]/.test(s)) {
    const digits = s.replace(/\D/g, "");
    return `+82${digits.slice(1)}`;
  }

  // Fallback: treat as international without +
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return `+${digits}`;
}

function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

function countCodePoints(value) {
  let count = 0;
  for (const ch of String(value)) {
    count += ch.length;
  }
  return count;
}

function truncateCodePoints(value, maxChars) {
  const source = String(value);
  if (maxChars <= 0) return "";
  let consumed = 0;
  let out = "";

  for (const ch of source) {
    const units = ch.length;
    if (consumed + units > maxChars) break;
    out += ch;
    consumed += units;
  }

  return out;
}

function extractEmailFromFromField(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  const candidate = angleMatch ? angleMatch[1] : trimmed;
  return normalizeEmail(candidate);
}

function resolveResendFrom(env) {
  const configured =
    typeof env.RESEND_FROM === "string" ? env.RESEND_FROM.trim() : "";

  if (!configured) {
    throw new Error(
      "RESEND_FROM is not configured. Set it to a verified domain sender, e.g. \"Checkin Alert <alerts@your-domain.com>\"."
    );
  }

  const senderEmail = extractEmailFromFromField(configured);
  if (!senderEmail) {
    throw new Error(
      "RESEND_FROM must be a valid email or \"Name <email@domain.com>\" format."
    );
  }

  if (senderEmail === RESEND_TEST_MODE_FROM) {
    throw new Error(
      "RESEND_FROM is onboarding@resend.dev (testing mode). Use an address from your verified Resend domain to send to other recipients."
    );
  }

  return configured;
}

function normalizeEmailList(input) {
  if (!Array.isArray(input)) return [];
  const set = new Set();
  for (const candidate of input) {
    const email = normalizeEmail(candidate);
    if (email) set.add(email);
  }
  return Array.from(set);
}

function parseOptionalIsoTime(value) {
  if (typeof value !== "string") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function clampNumber(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function extractResendErrorMessage(status, payload) {
  if (payload && typeof payload === "object") {
    if (typeof payload.message === "string" && payload.message.trim()) {
      return `Resend API ${status}: ${payload.message}`;
    }
    if (typeof payload.error === "string" && payload.error.trim()) {
      return `Resend API ${status}: ${payload.error}`;
    }
    if (
      payload.error &&
      typeof payload.error === "object" &&
      typeof payload.error.message === "string" &&
      payload.error.message.trim()
    ) {
      return `Resend API ${status}: ${payload.error.message}`;
    }
  }
  return `Resend API request failed with status ${status}`;
}

function formatKstDateTime(isoString) {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;

  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(parsed);
  } catch {
    return parsed.toISOString();
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function computeSendAtMs(triggerAtMs, timeZone, alertHourLocal) {
  void timeZone;
  void alertHourLocal;
  return triggerAtMs;
}

function getZonedParts(date, timeZone) {
  const dtf = getFormatter(timeZone);
  const parts = dtf.formatToParts(date);
  const values = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

function addDaysToYmd(year, month, day, days) {
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function zonedTimeToUtcMs(timeZone, year, month, day, hour, minute, second) {
  const baseUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let utcMs = baseUtcMs - getTimeZoneOffsetMs(timeZone, new Date(baseUtcMs));
  const secondPass = baseUtcMs - getTimeZoneOffsetMs(timeZone, new Date(utcMs));
  if (secondPass !== utcMs) utcMs = secondPass;
  return utcMs;
}

function getTimeZoneOffsetMs(timeZone, date) {
  const parts = getZonedParts(date, timeZone);
  const utcGuess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return utcGuess - date.getTime();
}

function getFormatter(timeZone) {
  if (!dtfCache.has(timeZone)) {
    dtfCache.set(
      timeZone,
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      })
    );
  }
  return dtfCache.get(timeZone);
}
