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

export type ProcessAlertsResult = {
  ok: true;
  now: string;
  processedCount: number;
  processedUsers: Array<{
    userId: string;
    status: 'sent' | 'skipped' | 'failed';
    recipientsCount: number;
    alertId: string;
    reason: string | null;
  }>;
};

export type SentAlertItem = AlertHistoryItem & { userId: string };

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
    throw new Error('Missing EXPO_PUBLIC_API_URL');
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
      throw new Error(`Network request failed. Check Worker server and URL: ${endpoint}`);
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

export async function setLastCheckinHoursAgo(userId: string, hoursAgo: number) {
  const adminToken = process.env.EXPO_PUBLIC_ADMIN_API_TOKEN?.trim();
  if (!adminToken) {
    throw new Error('Missing EXPO_PUBLIC_ADMIN_API_TOKEN');
  }
  return request<{ ok: true; user: UserState }>(
    `/v1/users/${encodeURIComponent(userId)}/debug/set-last-checkin`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ hoursAgo }),
    }
  );
}

export async function processAlerts() {
  const adminToken = process.env.EXPO_PUBLIC_ADMIN_API_TOKEN?.trim();
  if (!adminToken) {
    throw new Error('Missing EXPO_PUBLIC_ADMIN_API_TOKEN');
  }
  return request<ProcessAlertsResult>('/v1/alerts/process', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({}),
  });
}

export async function getSentAlerts(limit = 10) {
  const adminToken = process.env.EXPO_PUBLIC_ADMIN_API_TOKEN?.trim();
  if (!adminToken) {
    throw new Error('Missing EXPO_PUBLIC_ADMIN_API_TOKEN');
  }
  return request<{ ok: true; items: SentAlertItem[] }>(`/v1/alerts/sent?limit=${limit}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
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
