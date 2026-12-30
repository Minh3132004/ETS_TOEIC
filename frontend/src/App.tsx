import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Navbar } from '@/components/Navbar';
import { FloatingNotesWidget } from '@/components/FloatingNotesWidget';
import { ToastStack } from '@/motion/PhationPrimitives';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { HomePage } from '@/pages/HomePage';
import { TestsPage } from '@/pages/TestsPage';
import { DictationPage } from '@/pages/DictationPage';
import { GrammarPage } from '@/pages/GrammarPage';
import { ToeicGrammarCheckpointPage, ToeicGrammarLessonPage } from '@/pages/ToeicGrammarRoadmapPage';
import { ExamPage } from '@/pages/ExamPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { VocabularyPage } from '@/pages/VocabularyPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { AdminPage } from '@/pages/AdminPage';
import { AuthPage } from '@/pages/AuthPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function AppShell() {
  const { pathname } = useLocation();
  const isExam = pathname.startsWith('/exam/');
  const isAdminRoute = pathname.startsWith('/admin');
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isAdminUser = useAuthStore((s) => s.user?.role === 'ADMIN');
  const prevUserIdRef = useRef<number | null>(userId);

  // Whenever auth identity changes (guest <-> user or switching accounts), wipe React Query cache
  // so stale guest data is never shown after login without a manual page reload.
  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      queryClient.clear();
    }
  }, [userId]);

  // Silently record today's login check-in (Asia/Ho_Chi_Minh) once per day per learner
  // so returning logged-in users automatically light up today's square on the heatmap.
  useEffect(() => {
    if (!userId || isAdminUser) return;
    let todayKey = '';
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
  }, [userId, isAdminUser]);

  // Dedicated standalone Admin portal: completely separated from learner UI (no learner navbar, bottom tabs, or notes)
  if (isAdminUser) {
    return (
      <div className="min-h-screen flex flex-col bg-[#fafafa] text-[#14161a] overflow-x-clip">
        <main className="flex-1">
          <Routes>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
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
      </main>
      {!isAdminRoute && <FloatingNotesWidget />}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <AppShell />
          <ToastStack />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
