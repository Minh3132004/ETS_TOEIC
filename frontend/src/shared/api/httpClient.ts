import { API_BASE_URL } from '@/config/shared';
import { useAuthStore } from '@/store/useAuthStore';
import { ApiResponse, AuthResponse } from '@/types';

export type ApiRequestInit = RequestInit & { timeoutMs?: number };

export function isJwtExpiringSoon(token: string, bufferSeconds = 60): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const payload = JSON.parse(atob(base64 + pad)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + bufferSeconds * 1000;
  } catch {
    return false;
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const { refreshToken, guestToken, setSession, logout } = useAuthStore.getState();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (guestToken) headers['X-Guest-Token'] = guestToken;
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        logout();
        return null;
      }
      const json: ApiResponse<AuthResponse> = await res.json();
      if (json.success && json.data) {
        setSession(json.data.accessToken, json.data.refreshToken, json.data.user);
        return json.data.accessToken;
      }
      logout();
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest<T>(path: string, init: ApiRequestInit = {}, retry = true): Promise<T> {
  const { refreshToken, guestToken } = useAuthStore.getState();
  let { accessToken } = useAuthStore.getState();

  // Proactively refresh expired/near-expiry access token BEFORE calling public/optional-auth endpoints
  if (retry && accessToken && refreshToken && !path.startsWith('/auth/refresh') && isJwtExpiringSoon(accessToken)) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      accessToken = refreshed;
    } else {
      accessToken = useAuthStore.getState().accessToken;
    }
  }

  const { timeoutMs, signal: externalSignal, ...fetchInit } = init;
  const effectiveTimeout = timeoutMs ?? (fetchInit.body instanceof FormData ? 120_000 : 20_000);

  const headers = new Headers(fetchInit.headers);
  if (!(fetchInit.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (guestToken) {
    headers.set('X-Guest-Token', guestToken);
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer =
    effectiveTimeout > 0
      ? window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, effectiveTimeout)
      : undefined;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...fetchInit, headers, signal: controller.signal });
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error('Kết nối máy chủ quá lâu. Vui lòng kiểm tra mạng và thử lại.', { cause: err });
    }
    throw err;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  if (res.status === 401 && retry) {
    if (useAuthStore.getState().refreshToken) {
      const newAccess = await tryRefreshToken();
      if (newAccess) {
        return apiRequest<T>(path, init, false);
      }
    } else if (accessToken) {
      useAuthStore.getState().logout();
    }
  }

  const text = await res.text();
  let parsed: ApiResponse<T> | null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch (err) {
    throw new Error(`Lỗi máy chủ (${res.status})`, { cause: err });
  }

  if (!res.ok || (parsed && !parsed.success)) {
    throw new Error(parsed?.message || `Yêu cầu thất bại (${res.status})`);
  }

  return (parsed ? parsed.data : undefined) as T;
}
