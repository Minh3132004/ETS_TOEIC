import { create } from 'zustand';
import { UserDto } from '@/types';

const LEGACY_STORAGE_KEY = 'ets_toeic_auth_v1';
const SESSION_HINT_KEY = 'ets_toeic_has_session';
const GUEST_KEY = 'ets_toeic_guest_token';
const AUTH_CHANNEL_NAME = 'ets_toeic_auth_v2';

type AuthBroadcastMessage =
  | { type: 'session'; accessToken: string; user: UserDto }
  | { type: 'user'; user: UserDto }
  | { type: 'logout' };

function createGuestId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getOrCreateGuestToken(): string {
  try {
    let token = localStorage.getItem(GUEST_KEY);
    if (!token) {
      token = createGuestId();
      localStorage.setItem(GUEST_KEY, token);
    }
    return token;
  } catch {
    return createGuestId();
  }
}

function scrubLegacyTokenStorage(): void {
  try {
    // Remove legacy localStorage key that previously held plaintext JWT access/refresh tokens
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean): void {
  try {
    if (active) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

scrubLegacyTokenStorage();

const authChannel: BroadcastChannel | null =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(AUTH_CHANNEL_NAME)
    : null;

function broadcastAuth(message: AuthBroadcastMessage): void {
  try {
    authChannel?.postMessage(message);
  } catch {
    // Ignore channel errors
  }
}

interface AuthState {
  /** Short-lived JWT stored strictly in RAM (never persisted to localStorage). */
  accessToken: string | null;
  user: UserDto | null;
  guestToken: string;
  /** False only while bootstrapping a returning user's session via the HttpOnly refresh cookie. */
  authReady: boolean;
  setSession: (accessToken: string, user: UserDto, broadcast?: boolean) => void;
  setUser: (user: UserDto, broadcast?: boolean) => void;
  setAuthReady: (ready: boolean) => void;
  logout: (broadcast?: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  guestToken: getOrCreateGuestToken(),
  authReady: !hasSessionHint(),
  setSession: (accessToken, user, broadcast = true) => {
    setSessionHint(true);
    set({ accessToken, user, authReady: true });
    if (broadcast) {
      broadcastAuth({ type: 'session', accessToken, user });
    }
  },
  setUser: (user, broadcast = true) => {
    set({ user });
    if (broadcast) {
      broadcastAuth({ type: 'user', user });
    }
  },
  setAuthReady: (ready) => set({ authReady: ready }),
  logout: (broadcast = true) => {
    setSessionHint(false);
    scrubLegacyTokenStorage();
    const nextGuest = createGuestId();
    try {
      localStorage.setItem(GUEST_KEY, nextGuest);
    } catch {
      // Ignore storage errors
    }
    set({ accessToken: null, user: null, guestToken: nextGuest, authReady: true });
    if (broadcast) {
      broadcastAuth({ type: 'logout' });
    }
  },
}));

if (authChannel) {
  authChannel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    const state = useAuthStore.getState();
    if (msg.type === 'session') {
      state.setSession(msg.accessToken, msg.user, false);
    } else if (msg.type === 'user') {
      state.setUser(msg.user, false);
    } else if (msg.type === 'logout') {
      state.logout(false);
    }
  };
}
