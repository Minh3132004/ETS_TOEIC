import { BrowserRouter, Route, Routes } from 'react-router-dom';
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

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-slate-50">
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
            <footer className="border-t border-slate-200/80 bg-white py-6 text-center text-xs text-slate-500">
              ETS TOEIC Studio · Trọn bộ ETS 2019–2027 · Spring Boot + PostgreSQL + React TypeScript + Phation Standard v1.0
            </footer>
          </div>
          <ToastStack />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
