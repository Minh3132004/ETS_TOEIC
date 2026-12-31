import { Component, type ComponentType, type ErrorInfo, type ReactNode, lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Navbar } from '@/components/Navbar';
import { FloatingNotesWidget } from '@/components/FloatingNotesWidget';
import { ToastStack } from '@/motion/PhationPrimitives';
import { api } from '@/api/client';
import { bootstrapAuthSession } from '@/shared/api/httpClient';
import { useAuthStore } from '@/store/useAuthStore';
import { HomePage } from '@/pages/HomePage';

const CHUNK_RELOAD_KEY = 'ets-chunk-reload-v1';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg);
}

/**
 * Wraps React.lazy() to gracefully recover from stale hashed chunk URLs right after a deployment:
 * reloads once (guarded by sessionStorage to avoid infinite loops), and clears the guard on success.
 */
function lazyWithRetry<T extends ComponentType<any>>(importer: () => Promise<{ default: T }>) {
  return lazy(() =>
    importer()
      .then((mod) => {
        try {
          sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          // Ignore storage restrictions
        }
        return mod;
      })
      .catch((err) => {
        if (isChunkLoadError(err)) {
          try {
            if (sessionStorage.getItem(CHUNK_RELOAD_KEY) !== '1') {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // Fall through to ErrorBoundary if sessionStorage is unavailable
          }
        }
        throw err;
      })
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#fafafa] px-4">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#e6e7eb] p-6 sm:p-8 text-center shadow-sm space-y-4">
            <h1 className="text-lg font-bold text-[#14161a]">
              {this.state.isChunkError ? 'Ứng dụng vừa được cập nhật' : 'Đã xảy ra sự cố hiển thị'}
            </h1>
            <p className="text-sm text-[#525866] leading-relaxed">
              {this.state.isChunkError
                ? 'Phiên bản mới đã sẵn sàng. Vui lòng tải lại trang để tiếp tục học mượt mà.'
                : 'Trang gặp lỗi bất ngờ. Bạn có thể tải lại trang hoặc quay về trang chủ.'}
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.removeItem(CHUNK_RELOAD_KEY);
                  } catch {
                    // Ignore
                  }
                  window.location.reload();
                }}
                className="px-4 py-2 rounded-xl bg-[#14161a] text-white text-sm font-semibold hover:bg-[#2b2f38] transition cursor-pointer"
              >
                Tải lại trang
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/';
                }}
                className="px-4 py-2 rounded-xl border border-[#e6e7eb] bg-white text-[#14161a] text-sm font-medium hover:bg-[#f5f6f8] transition cursor-pointer"
              >
                Trang chủ
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TestsPage = lazyWithRetry(() => import('@/pages/TestsPage').then((m) => ({ default: m.TestsPage })));
const DictationPage = lazyWithRetry(() => import('@/pages/DictationPage').then((m) => ({ default: m.DictationPage })));
const GrammarPage = lazyWithRetry(() => import('@/pages/GrammarPage').then((m) => ({ default: m.GrammarPage })));
const ToeicGrammarLessonPage = lazyWithRetry(() =>
  import('@/pages/ToeicGrammarRoadmapPage').then((m) => ({ default: m.ToeicGrammarLessonPage }))
);
const ToeicGrammarCheckpointPage = lazyWithRetry(() =>
  import('@/pages/ToeicGrammarRoadmapPage').then((m) => ({ default: m.ToeicGrammarCheckpointPage }))
);
const ExamPage = lazyWithRetry(() => import('@/pages/ExamPage').then((m) => ({ default: m.ExamPage })));
const ReviewPage = lazyWithRetry(() => import('@/pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const VocabularyPage = lazyWithRetry(() => import('@/pages/VocabularyPage').then((m) => ({ default: m.VocabularyPage })));
const ProfilePage = lazyWithRetry(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazyWithRetry(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const AuthPage = lazyWithRetry(() => import('@/pages/AuthPage').then((m) => ({ default: m.AuthPage })));

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-4">
      <div className="h-8 w-48 rounded-xl bg-[#eceef2] animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-32 rounded-2xl bg-[#eceef2] animate-pulse" />
        <div className="h-32 rounded-2xl bg-[#eceef2] animate-pulse" />
        <div className="h-32 rounded-2xl bg-[#eceef2] animate-pulse hidden lg:block" />
      </div>
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function AppShell() {
  const { pathname } = useLocation();
  const isExam = pathname.startsWith('/exam/');
  const isAdminRoute = pathname.startsWith('/admin');
  const authReady = useAuthStore((s) => s.authReady);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isAdminUser = useAuthStore((s) => s.user?.role === 'ADMIN');
  const prevUserIdRef = useRef<number | null>(userId);

  // Restore RAM-only access token via HttpOnly refresh cookie once on initial load
  useEffect(() => {
    void bootstrapAuthSession();
  }, []);

  // Whenever auth identity changes (guest <-> user or switching accounts), wipe React Query cache
  // so stale guest data is never shown after login without a manual page reload.
  useEffect(() => {
    if (!authReady) return;
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      queryClient.clear();
    }
  }, [authReady, userId]);

  // Silently record today's login check-in (Asia/Ho_Chi_Minh) once per day per learner
  // so returning logged-in users automatically light up today's square on the heatmap.
  useEffect(() => {
    if (!authReady || !userId || isAdminUser) return;
    let todayKey: string;
    try {
      todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    } catch {
      todayKey = new Date().toISOString().slice(0, 10);
    }
    const storageKey = `toeic-checkin:${userId}:${todayKey}`;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage access errors in private mode
    }
    api.dailyCheckIn().catch(() => {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }
    });
  }, [authReady, userId, isAdminUser]);

  // Avoid flashing guest UI or redirecting /admin during the ~40ms cookie session restore on F5
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col bg-[#fafafa] text-[#14161a] overflow-x-clip">
        <main className="flex-1">
          <RouteFallback />
        </main>
      </div>
    );
  }

  // Dedicated standalone Admin portal: completely separated from learner UI (no learner navbar, bottom tabs, or notes)
  if (isAdminUser) {
    return (
      <div className="min-h-screen flex flex-col bg-[#fafafa] text-[#14161a] overflow-x-clip">
        <main className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#fafafa] text-[#14161a] overflow-x-clip ${
        isExam || isAdminRoute ? '' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-12'
      }`}
    >
      {!isAdminRoute && <Navbar />}
      <main className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/tests" element={<TestsPage />} />
            <Route path="/dictation" element={<DictationPage />} />
            <Route path="/dictation/:slug" element={<DictationPage />} />
            <Route path="/grammar" element={<GrammarPage />} />
            <Route path="/grammar/roadmap/:slug" element={<ToeicGrammarLessonPage />} />
            <Route path="/grammar/checkpoint/:stage" element={<ToeicGrammarCheckpointPage />} />
            <Route path="/grammar/:slug" element={<GrammarPage />} />
            <Route path="/exam/:attemptId" element={<ExamPage />} />
            <Route path="/review/:attemptId" element={<ReviewPage />} />
            <Route path="/vocabulary" element={<VocabularyPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/analytics" element={<Navigate to="/profile" replace />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/auth" element={<AuthPage />} />
          </Routes>
        </Suspense>
      </main>
      {!isAdminRoute && <FloatingNotesWidget />}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <AppShell />
            <ToastStack />
          </BrowserRouter>
        </MotionConfig>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
