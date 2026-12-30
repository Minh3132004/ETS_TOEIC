import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Navbar } from '@/components/Navbar';
import { FloatingNotesWidget } from '@/components/FloatingNotesWidget';
import { ToastStack } from '@/motion/PhationPrimitives';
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
      <FloatingNotesWidget />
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
