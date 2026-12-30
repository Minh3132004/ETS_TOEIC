import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Navbar } from '@/components/Navbar';
import { ToastStack } from '@/motion/PhationPrimitives';
import { HomePage } from '@/pages/HomePage';
import { TestsPage } from '@/pages/TestsPage';
import { ExamPage } from '@/pages/ExamPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { VocabularyPage } from '@/pages/VocabularyPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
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

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#fafafa] text-[#14161a] overflow-x-clip ${
        isExam ? '' : 'pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0'
      }`}
    >
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tests" element={<TestsPage />} />
          <Route path="/exam/:attemptId" element={<ExamPage />} />
          <Route path="/review/:attemptId" element={<ReviewPage />} />
          <Route path="/vocabulary" element={<VocabularyPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </main>
      {!isExam && (
        <footer className="border-t border-[#e6e7eb] bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-7 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#6e7687] text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="font-mono font-semibold text-[#14161a]">ETS TOEIC Studio</span>
              <span>·</span>
              <span>Trọn bộ ETS 2019–2027 chuẩn thang 990</span>
            </div>
            <div className="hidden sm:flex text-xs text-[#6e7687] items-center gap-1.5">
              <span>Phation Standard v1.0</span>
              <span>·</span>
              <span>Nhấn</span>
              <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#f2f3f5] border border-[#e6e7eb] text-[#14161a]">
                ⌘K
              </kbd>
              <span>để tìm nhanh</span>
            </div>
          </div>
        </footer>
      )}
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
