import { API_BASE_URL } from '@/config/shared';
import { useAuthStore } from '@/store/useAuthStore';
import {
  ActivityHeatmapDto,
  AdminOverviewDto,
  AnalyticsOverviewDto,
  ApiResponse,
  AttemptReviewDto,
  AttemptSessionDto,
  AttemptSummaryDto,
  AuthResponse,
  CollectionDto,
  CommonVocabOverviewDto,
  DictationProgressResultDto,
  DictationTestDetailDto,
  DictationTestSummaryDto,
  GrammarLessonDetailDto,
  GrammarOverviewDto,
  GrammarProgressResultDto,
  RoadmapCheckpointDetailDto,
  RoadmapLessonDetailDto,
  RoadmapOverviewDto,
  RoadmapProgressResultDto,
  TopicVocabOverviewDto,
  TestSummaryDto,
  UserDto,
  UserNoteDto,
  UserVocabDto,
  VocabEntryDto,
  VocabStatsDto,
} from '@/types';

function isJwtExpiringSoon(token: string, bufferSeconds = 60): boolean {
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

type ApiRequestInit = RequestInit & { timeoutMs?: number };

export async function apiRequest<T>(path: string, init: ApiRequestInit = {}, retry = true): Promise<T> {
  let { accessToken, refreshToken, guestToken } = useAuthStore.getState();

  // Proactively refresh expired/near-expiry access token BEFORE calling public/optional-auth endpoints
  // (e.g. /attempts, /analytics, /dictation, /grammar) so logged-in users never silently downgrade to guest!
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
  const timer = effectiveTimeout > 0
    ? window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, effectiveTimeout)
    : undefined;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...fetchInit, headers, signal: controller.signal });
  } catch (err: any) {
    if (timedOut) {
      throw new Error('Kết nối máy chủ quá lâu. Vui lòng kiểm tra mạng và thử lại.');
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
  let parsed: ApiResponse<T> | null = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Lỗi máy chủ (${res.status})`);
  }

  if (!res.ok || (parsed && !parsed.success)) {
    throw new Error(parsed?.message || `Yêu cầu thất bại (${res.status})`);
  }

  return (parsed ? parsed.data : undefined) as T;
}

export const api = {
  // Auth
  register: (body: { email: string; password: string; fullName: string; targetScore?: number }) =>
    apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => apiRequest<UserDto>('/auth/me'),
  updateProfile: (body: { fullName: string; targetScore: number }) =>
    apiRequest<UserDto>('/auth/me', { method: 'PUT', body: JSON.stringify(body) }),
  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest<UserDto>('/auth/me/avatar', { method: 'POST', body: fd });
  },
  deleteAvatar: () => apiRequest<UserDto>('/auth/me/avatar', { method: 'DELETE' }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiRequest<void>('/auth/me/password', { method: 'PUT', body: JSON.stringify(body) }),
  forgotPassword: (body: { email: string }) =>
    apiRequest<void>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) }),
  resetPassword: (body: { email: string; code: string; newPassword: string }) =>
    apiRequest<void>('/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),

  // Catalog
  getCollections: () => apiRequest<CollectionDto[]>('/collections'),
  getTests: (params?: { year?: number; hasAudioOnly?: boolean; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.year) sp.set('year', String(params.year));
    if (params?.hasAudioOnly) sp.set('hasAudioOnly', 'true');
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return apiRequest<TestSummaryDto[]>(`/tests${qs ? `?${qs}` : ''}`);
  },
  getTest: (slugOrId: string) => apiRequest<TestSummaryDto>(`/tests/${slugOrId}`),

  // Attempts
  startAttempt: (body: {
    testId: number;
    mode: 'FULL_TEST' | 'PRACTICE';
    selectedParts?: number[];
    timeLimitSeconds?: number;
  }) => apiRequest<AttemptSessionDto>('/attempts', { method: 'POST', body: JSON.stringify(body) }),
  getAttempt: (id: number) => apiRequest<AttemptSessionDto>(`/attempts/${id}`),
  getAttemptHistory: () => apiRequest<AttemptSummaryDto[]>('/attempts'),
  saveDraft: (
    id: number,
    body: {
      elapsedSeconds: number;
      answers: { questionNumber: number; selectedAnswer?: string | null; flagged?: boolean; note?: string }[];
      highlights?: Record<string, unknown>;
    }
  ) => apiRequest<void>(`/attempts/${id}/draft`, { method: 'PUT', body: JSON.stringify(body) }),
  submitAttempt: (
    id: number,
    body: {
      elapsedSeconds: number;
      answers: { questionNumber: number; selectedAnswer?: string | null; flagged?: boolean; note?: string }[];
      highlights?: Record<string, unknown>;
    }
  ) => apiRequest<AttemptSummaryDto>(`/attempts/${id}/submit`, { method: 'POST', body: JSON.stringify(body) }),
  getAttemptReview: (id: number) => apiRequest<AttemptReviewDto>(`/attempts/${id}/review`),

  // Vocabulary & Flashcards
  searchDictionary: (
    params: {
      q?: string;
      cefr?: string;
      part?: number;
      year?: number;
      testId?: number;
      page?: number;
      size?: number;
    },
    signal?: AbortSignal
  ) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.cefr) sp.set('cefr', params.cefr);
    if (params.part) sp.set('part', String(params.part));
    if (params.year) sp.set('year', String(params.year));
    if (params.testId) sp.set('testId', String(params.testId));
    sp.set('page', String(params.page ?? 0));
    sp.set('size', String(params.size ?? 24));
    return apiRequest<{
      items: VocabEntryDto[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`/vocab/dictionary?${sp.toString()}`, { signal });
  },
  addDictionaryYearToFlashcards: (year: number) =>
    apiRequest<{ year: number; addedCount: number }>(`/vocab/dictionary/year/${year}/add-flashcards`, {
      method: 'POST',
    }),
  getNotebook: () => apiRequest<UserVocabDto[]>('/vocab/notebook'),
  getNotebookPage: (page = 0, size = 12) =>
    apiRequest<{
      items: UserVocabDto[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>(`/vocab/notebook/page?page=${page}&size=${size}`),
  getDueFlashcards: (limit = 80) => apiRequest<UserVocabDto[]>(`/vocab/due?limit=${limit}`),
  getVocabStats: () => apiRequest<VocabStatsDto>('/vocab/stats'),
  saveVocab: (body: Partial<VocabEntryDto> & { vocabEntryId?: number; word: string; meaningVi: string; personalNote?: string }) =>
    apiRequest<UserVocabDto>('/vocab/notebook', { method: 'POST', body: JSON.stringify(body) }),
  deleteVocab: (id: number) => apiRequest<void>(`/vocab/notebook/${id}`, { method: 'DELETE' }),
  clearNotebook: () => apiRequest<{ deletedCount: number }>('/vocab/notebook', { method: 'DELETE' }),
  reviewFlashcard: (id: number, quality: number) =>
    apiRequest<UserVocabDto>(`/vocab/notebook/${id}/review`, { method: 'POST', body: JSON.stringify({ quality }) }),

  // 1000 Common TOEIC Words
  getCommon1000: (
    params?: { unit?: number; q?: string; pos?: string; letter?: string; unlearnedOnly?: boolean },
    signal?: AbortSignal
  ) => {
    const sp = new URLSearchParams();
    if (params?.unit) sp.set('unit', String(params.unit));
    if (params?.q) sp.set('q', params.q);
    if (params?.pos) sp.set('pos', params.pos);
    if (params?.letter) sp.set('letter', params.letter);
    if (params?.unlearnedOnly) sp.set('unlearnedOnly', 'true');
    const qs = sp.toString();
    return apiRequest<CommonVocabOverviewDto>(`/vocab/common1000${qs ? `?${qs}` : ''}`, { signal });
  },
  toggleCommonMastered: (id: number) =>
    apiRequest<{ id: number; mastered: boolean }>(`/vocab/common1000/${id}/toggle-mastered`, { method: 'POST' }),
  addCommonUnitToFlashcards: (unit: number) =>
    apiRequest<{ unit: number; addedCount: number }>(`/vocab/common1000/unit/${unit}/add-flashcards`, { method: 'POST' }),

  // 25-Topic TOEIC Vocabulary (2,245 entries)
  getTopicVocab: (params?: { topic?: string; band?: string; cefr?: string; q?: string; unlearnedOnly?: boolean; includeItems?: boolean }) => {
    const sp = new URLSearchParams();
    if (params?.topic) sp.set('topic', params.topic);
    if (params?.band) sp.set('band', params.band);
    if (params?.cefr) sp.set('cefr', params.cefr);
    if (params?.q) sp.set('q', params.q);
    if (params?.unlearnedOnly) sp.set('unlearnedOnly', 'true');
    if (params?.includeItems === false) sp.set('includeItems', 'false');
    const qs = sp.toString();
    return apiRequest<TopicVocabOverviewDto>(`/vocab/topics${qs ? `?${qs}` : ''}`);
  },
  toggleTopicVocabMastered: (id: number) =>
    apiRequest<{ id: number; mastered: boolean }>(`/vocab/topics/${id}/toggle-mastered`, { method: 'POST' }),
  addTopicVocabToFlashcards: (topicId: string) =>
    apiRequest<{ topicId: string; addedCount: number }>(`/vocab/topics/${topicId}/add-flashcards`, { method: 'POST' }),

  // Dictation Studio (Nghe chép chính tả)
  getDictationTests: (year?: number) => {
    const qs = year ? `?year=${year}` : '';
    return apiRequest<DictationTestSummaryDto[]>(`/dictation/tests${qs}`);
  },
  getDictationTest: (slugOrId: string, part?: number) => {
    const qs = part ? `?part=${part}` : '';
    return apiRequest<DictationTestDetailDto>(`/dictation/tests/${slugOrId}${qs}`);
  },
  saveDictationProgress: (body: {
    segmentId: number;
    mode: 'FILL_BLANK' | 'FULL_TYPING';
    completed: boolean;
    accuracyPercent: number;
    lastAnswer?: string;
  }) =>
    apiRequest<DictationProgressResultDto>('/dictation/progress', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Grammar Hub (131 lessons + interactive quizzes)
  getGrammarLessons: (
    params?: { category?: string; cefr?: string; q?: string; uncompletedOnly?: boolean },
    signal?: AbortSignal
  ) => {
    const sp = new URLSearchParams();
    if (params?.category) sp.set('category', params.category);
    if (params?.cefr) sp.set('cefr', params.cefr);
    if (params?.q) sp.set('q', params.q);
    if (params?.uncompletedOnly) sp.set('uncompletedOnly', 'true');
    const qs = sp.toString();
    return apiRequest<GrammarOverviewDto>(`/grammar/lessons${qs ? `?${qs}` : ''}`, { signal });
  },
  getGrammarLesson: (slug: string) => apiRequest<GrammarLessonDetailDto>(`/grammar/lessons/${slug}`),
  saveGrammarProgress: (body: {
    lessonId: number;
    completed?: boolean;
    quizScore?: number;
    quizTotal?: number;
  }) =>
    apiRequest<GrammarProgressResultDto>('/grammar/progress', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // TOEIC Grammar Roadmap (15 lessons + 3 checkpoints)
  getGrammarRoadmap: () => apiRequest<RoadmapOverviewDto>('/grammar/roadmap'),
  getGrammarRoadmapLesson: (slug: string) => apiRequest<RoadmapLessonDetailDto>(`/grammar/roadmap/lessons/${slug}`),
  getGrammarRoadmapCheckpoint: (stageKey: string) =>
    apiRequest<RoadmapCheckpointDetailDto>(`/grammar/roadmap/checkpoints/${stageKey}`),
  saveGrammarRoadmapProgress: (body: {
    itemType: 'LESSON' | 'CHECKPOINT';
    itemKey: string;
    completed?: boolean;
    score?: number;
    totalQuestions?: number;
  }) =>
    apiRequest<RoadmapProgressResultDto>('/grammar/roadmap/progress', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Global Floating Notes Notebook
  getNotes: (q?: string) => {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return apiRequest<UserNoteDto[]>(`/notes${qs}`);
  },
  createNote: (body: {
    title?: string;
    content?: string;
    color?: string;
    pinned?: boolean;
    pagePath?: string;
    pageLabel?: string;
  }) => apiRequest<UserNoteDto>('/notes', { method: 'POST', body: JSON.stringify(body) }),
  updateNote: (
    id: number,
    body: {
      title?: string;
      content?: string;
      color?: string;
      pinned?: boolean;
      pagePath?: string;
      pageLabel?: string;
    }
  ) => apiRequest<UserNoteDto>(`/notes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteNote: (id: number) => apiRequest<void>(`/notes/${id}`, { method: 'DELETE' }),

  // Analytics & Daily Activity
  getAnalytics: () => apiRequest<AnalyticsOverviewDto>('/analytics/overview'),
  getActivityHeatmap: (year?: number | null) => {
    const qs = year != null ? `?year=${year}` : '';
    return apiRequest<ActivityHeatmapDto>(`/analytics/activity${qs}`);
  },
  dailyCheckIn: () => apiRequest<void>('/analytics/checkin', { method: 'POST' }),

  // Admin
  adminOverview: () => apiRequest<AdminOverviewDto>('/admin/overview'),
  adminTests: () => apiRequest<TestSummaryDto[]>('/admin/tests'),
  adminUpdateTest: (testId: number, body: { title?: string; durationMinutes?: number; published?: boolean }) =>
    apiRequest<TestSummaryDto>(`/admin/tests/${testId}`, { method: 'PUT', body: JSON.stringify(body) }),
  adminUploadAudio: (testId: number, file: File, partNumber?: number) => {
    const fd = new FormData();
    fd.append('file', file);
    const qs = partNumber ? `?partNumber=${partNumber}` : '';
    return apiRequest<TestSummaryDto>(`/admin/tests/${testId}/audio${qs}`, { method: 'POST', body: fd });
  },
  adminUsers: () => apiRequest<UserDto[]>('/admin/users'),
  adminUpdateUser: (userId: number, body: { role: string; enabled: boolean }) =>
    apiRequest<UserDto>(`/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(body) }),
};
