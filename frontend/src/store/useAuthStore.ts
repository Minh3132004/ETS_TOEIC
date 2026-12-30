import { create } from 'zustand';
import { UserDto } from '@/types';

const STORAGE_KEY = 'ets_toeic_auth_v1';
const GUEST_KEY = 'ets_toeic_guest_token';

function getOrCreateGuestToken(): string {
  let token = localStorage.getItem(GUEST_KEY);
  if (!token) {
    token = crypto.randomUUID ? crypto.randomUUID() : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(GUEST_KEY, token);
  }
  return token;
}

interface PersistedAuth {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserDto | null;
}

function loadInitial(): PersistedAuth {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { accessToken: null, refreshToken: null, user: null };
}

interface AuthState extends PersistedAuth {
  guestToken: string;
  setSession: (accessToken: string, refreshToken: string, user: UserDto) => void;
  setUser: (user: UserDto) => void;
  logout: () => void;
}

const initial = loadInitial();

export const useAuthStore = create<AuthState>((set) => ({
  ...initial,
  guestToken: getOrCreateGuestToken(),
  setSession: (accessToken, refreshToken, user) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ accessToken, refreshToken, user }));
    set({ accessToken, refreshToken, user });
  },
  setUser: (user) =>
    set((s) => {
      const next = { accessToken: s.accessToken, refreshToken: s.refreshToken, user };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    }),
  logout: () => {
    localStorage.removeItem(STORAGE_KEY);
    const nextGuest = crypto.randomUUID
      ? crypto.randomUUID()
      : `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(GUEST_KEY, nextGuest);
    set({ accessToken: null, refreshToken: null, user: null, guestToken: nextGuest });
  },
}));
