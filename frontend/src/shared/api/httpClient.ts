import { API_BASE_URL } from '@/config/shared';
import { hasSessionHint, useAuthStore } from '@/store/useAuthStore';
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
let bootstrapPromise: Promise<void> | null = null;

async function withCrossTabRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request('ets_toeic_auth_refresh', fn);
  }
  return fn();
}

export async function refreshAccessToken(staleToken?: string | null): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = withCrossTabRefreshLock(async () => {
    // Another tab may have already rotated the cookie and broadcast a fresh access token
    const current = useAuthStore.getState().accessToken;
    if (current && current !== staleToken && !isJwtExpiringSoon(current)) {
      return current;
    }

    const { guestToken, setSession, logout } = useAuthStore.getState();
    try {
      const headers: Record<string, string> = {};
      if (guestToken) headers['X-Guest-Token'] = guestToken;
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers,
      });

      if (!res.ok) {
        // Re-check in case a sibling tab finished refreshing during our in-flight race
        const latest = useAuthStore.getState().accessToken;
        if (latest && latest !== staleToken && !isJwtExpiringSoon(latest)) {
          return latest;
        }
        if (res.status === 401 || res.status === 403) {
          logout();
        }
        return null;
      }

      const json: ApiResponse<AuthResponse> = await res.json();
      if (json.success && json.data) {
        setSession(json.data.accessToken, json.data.user);
        return json.data.accessToken;
      }
      logout();
      return null;
    } catch {
      return null;
    }
  }).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

/**
 * Restores the RAM-only access token once on page reload when a returning user
 * has an active session hint, using the HttpOnly refresh cookie.
 */
export function bootstrapAuthSession(): Promise<void> {
  if (useAuthStore.getState().authReady) {
    return Promise.resolve();
  }
  if (bootstrapPromise) {
    return bootstrapPromise;
  }

  bootstrapPromise = (async () => {
    try {
      await refreshAccessToken();
    } finally {
      useAuthStore.getState().setAuthReady(true);
      bootstrapPromise = null;
    }
  })();

  return bootstrapPromise;
}

/**
 * Revokes the refresh token family on the server and clears the HttpOnly cookie,
 * then wipes in-memory auth state and notifies all sibling tabs.
 */
export async function logoutSession(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Always clear client state even if offline
  } finally {
    useAuthStore.getState().logout();
  }
}

function isPublicAuthMutation(path: string): boolean {
  return (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh') ||
    path.startsWith('/auth/logout')
  );
}

export async function apiRequest<T>(path: string, init: ApiRequestInit = {}, retry = true): Promise<T> {
  const { guestToken } = useAuthStore.getState();
  let { accessToken } = useAuthStore.getState();

  // Proactively refresh expired/near-expiry access token BEFORE calling public/optional-auth endpoints
  if (retry && accessToken && !isPublicAuthMutation(path) && isJwtExpiringSoon(accessToken)) {
    const refreshed = await refreshAccessToken(accessToken);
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
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchInit,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error('Kết nối máy chủ quá lâu. Vui lòng kiểm tra mạng và thử lại.', { cause: err });
    }
    throw err;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  if (res.status === 401 && retry && !isPublicAuthMutation(path)) {
    if (accessToken || hasSessionHint()) {
      const newAccess = await refreshAccessToken(accessToken);
      if (newAccess) {
        return apiRequest<T>(path, init, false);
      }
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
