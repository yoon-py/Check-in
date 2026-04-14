const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const SESSION_TOKEN_HEADER = 'X-Session-Token';
let sessionToken: string | null = null;

export type AlertHistoryItem = {
  alertId: string;
  triggerAt: string;
  sendAt: string;
  processedAt: string;
  status: 'sent' | 'skipped' | 'failed';
  reason: string | null;
  recipients: string[];
  provider: string;
  providerMessageId: string | null;
};

export type UserState = {
  userId: string;
  email: string | null;
  displayName: string | null;
  timezone: string;
  alertHourLocal: number;
  checkinWindowHours: number;
  emergencyEmails: string[];
  emergencyPhones: string[];
  alertMessage: string | null;
  createdAt: string;
  updatedAt: string;
  lastCheckInAt: string | null;
  missedCheckIn: {
    triggerAt: string | null;
    msUntilTrigger: number | null;
    isOverdue: boolean;
  };
  pendingAlert: {
    alertId: string;
    triggerAt: string;
    sendAt: string;
    status: 'scheduled';
  } | null;
  alertHistory: AlertHistoryItem[];
};

type BootstrapPayload = {
  userId?: string;
  displayName?: string;
  timezone?: string;
  alertHourLocal?: number;
  emergencyEmails?: string[];
};

type SettingsPayload = {
  displayName?: string;
  timezone?: string;
  alertHourLocal?: number;
  checkinWindowHours?: number;
  alertMessage?: string;
};

function assertApiBaseUrl() {
  if (!API_BASE_URL) {
    throw new Error('서버에 연결할 수 없습니다.');
  }
}

export function setSessionToken(token: string | null) {
  const trimmed = token?.trim() ?? '';
  sessionToken = trimmed || null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  assertApiBaseUrl();
  const endpoint = `${API_BASE_URL}${path}`;
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (sessionToken) {
    headers.set(SESSION_TOKEN_HEADER, sessionToken);
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('network request failed')) {
      throw new Error('네트워크 연결을 확인해주세요.');
    }
    throw error;
  }

  const text = await response.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data as T;
}

export function getConfiguredApiUrl() {
  return API_BASE_URL ?? null;
}

export async function healthCheck() {
  return request<{ ok: true; service: string; now: string; users: number }>('/health', {
    method: 'GET',
  });
}

export async function bootstrapUser(payload: BootstrapPayload) {
  return request<{ ok: true; user: UserState; sessionToken: string }>('/v1/users/bootstrap', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getUser(userId: string) {
  return request<{ ok: true; user: UserState }>(`/v1/users/${encodeURIComponent(userId)}`, {
    method: 'GET',
  });
}

export async function updateSettings(userId: string, payload: SettingsPayload) {
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/settings`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export async function addEmergencyEmail(userId: string, email: string) {
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/emails`,
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    }
  );
}

export async function removeEmergencyEmail(userId: string, email: string) {
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/emails?email=${encodeURIComponent(email)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function addEmergencyPhone(userId: string, phone: string) {
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/phones`,
    {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }
  );
}

export async function removeEmergencyPhone(userId: string, phone: string) {
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/phones?phone=${encodeURIComponent(phone)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function sendCheckIn(userId: string) {
  return request<{ ok: true; checkedAt: string; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/checkin`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}

export async function savePushToken(userId: string, token: string) {
  return request<{ ok: true }>(`/v1/users/${encodeURIComponent(userId)}/push-token`, {
    method: 'PUT',
    body: JSON.stringify({ token }),
  });
}

export async function deleteUser(userId: string) {
  return request<{ ok: true }>(`/v1/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export async function authWithApple(identityToken: string, fullName?: string) {
  return request<{ ok: true; user: UserState; sessionToken: string }>('/v1/auth/apple', {
    method: 'POST',
    body: JSON.stringify({ identityToken, fullName }),
  });
}

export async function authWithGoogle(idToken: string) {
  return request<{ ok: true; user: UserState; sessionToken: string }>('/v1/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export async function authWithPhone(phone: string, code?: string) {
  return request<{ ok: true; user?: UserState; sessionToken?: string; message?: string }>(
    '/v1/auth/phone',
    {
      method: 'POST',
      body: JSON.stringify({ phone, code }),
    }
  );
}
