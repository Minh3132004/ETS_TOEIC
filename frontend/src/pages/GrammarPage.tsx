import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { GrammarLessonSummaryDto, GrammarQuizItem } from '@/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { MOTION } from '@/motion/tokens';
import { PaginationBar } from '@/components/PaginationBar';
import { PhationSelect } from '@/components/PhationSelect';
import { ToeicGrammarRoadmapCatalog } from '@/pages/ToeicGrammarRoadmapPage';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';

const CEFR_OPTIONS = [
  { value: '', label: 'Mọi cấp độ' },
  { value: 'A1', label: 'A1 — Cơ bản' },
  { value: 'A2', label: 'A2 — Sơ cấp' },
  { value: 'B1', label: 'B1 — Trung cấp' },
  { value: 'B2', label: 'B2 — Trung cao cấp' },
  { value: 'C1', label: 'C1 — Cao cấp' },
];

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  basic: 'Cơ bản',
  tenses: 'Các thì',
  advanced: 'Nâng cao',
  'confused-words': 'Từ hay nhầm lẫn',
};

function cefrBadgeClass(level: string): string {
  switch (level.toUpperCase()) {
    case 'A1':
      return 'bg-[#e9f7ee] text-[#147a4c] border-[#bfe8cd]';
    case 'A2':
      return 'bg-[#ecfdf5] text-[#0f766e] border-[#a7f3d0]';
    case 'B1':
      return 'bg-[#eef4ff] text-[#1849a9] border-[#c7d7fe]';
    case 'B2':
      return 'bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]';
    case 'C1':
    case 'C2':
      return 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]';
    default:
      return 'bg-[#f2f3f5] text-[#525866] border-[#e6e7eb]';
  }
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/^▸\s*/, '').trim());
    u.lang = 'en-US';
    u.rate = 0.94;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore speech synthesis errors
  }
}

function GrammarCatalogView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialView = searchParams.get('view') === 'all' ? 'all' : 'roadmap';
  const [viewMode, setViewMode] = useState<'roadmap' | 'all'>(initialView);
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [cefr, setCefr] = useState(searchParams.get('cefr') || '');
  const [query, setQuery] = useState('');
  const [uncompletedOnly, setUncompletedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const handleViewChange = (next: 'roadmap' | 'all') => {
    setViewMode(next);
    const sp = new URLSearchParams(searchParams);
    if (next === 'roadmap') sp.delete('view');
    else sp.set('view', 'all');
    setSearchParams(sp, { replace: true });
  };

  const debouncedQuery = useDebouncedValue(query, 300);

  const { data, isLoading } = useQuery({
    queryKey: ['grammar-overview', category, cefr, debouncedQuery, uncompletedOnly],
    queryFn: ({ signal }) =>
      api.getGrammarLessons(
        {
          category: category || undefined,
          cefr: cefr || undefined,
          q: debouncedQuery.trim() || undefined,
          uncompletedOnly: uncompletedOnly || undefined,
        },
        signal
      ),
    enabled: viewMode === 'all',
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    setPage(1);
  }, [category, cefr, debouncedQuery, uncompletedOnly, pageSize]);

  const lessons = data?.lessons || [];
  const totalPages = Math.max(1, Math.ceil(lessons.length / pageSize));
  const pagedLessons = useMemo(
    () => lessons.slice((page - 1) * pageSize, page * pageSize),
    [lessons, page, pageSize]
  );

  const categoryOptions = useMemo(() => {
    const base = [{ value: '', label: 'Tất cả' }];
    if (!data?.categories) return base;
    return [
      ...base,
      ...data.categories.map((c) => ({
        value: c.slug,
        label: CATEGORY_SHORT_LABELS[c.slug] || c.title,
      })),
    ];
  }, [data]);

  const handleCategoryChange = (nextCat: string) => {
    setCategory(nextCat);
    const next = new URLSearchParams(searchParams);
    if (!nextCat) next.delete('category');
    else next.set('category', nextCat);
    setSearchParams(next, { replace: true });
  };

  const handleCefrChange = (nextCefr: string) => {
    setCefr(nextCefr);
    const next = new URLSearchParams(searchParams);
    if (!nextCefr) next.delete('cefr');
    else next.set('cefr', nextCefr);
    setSearchParams(next, { replace: true });
  };

  const totalLessons = data?.totalLessons || 149;
  const completedCount = data?.completedCount || 0;
  const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-9 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Ngữ pháp TOEIC</h1>

        <SegmentedPill
          layoutId="grammar-view-switcher"
          scrollable
          className="w-full md:w-auto"
          value={viewMode}
          onChange={handleViewChange}
          options={[
            { value: 'roadmap', label: 'Lộ trình TOEIC' },
            { value: 'all', label: 'Tra cứu ngữ pháp' },
          ]}
        />
      </div>

      {viewMode === 'roadmap' ? (
        <ToeicGrammarRoadmapCatalog />
      ) : (
        <>
          {/* Compact progress indicator for reference grammar lessons */}
          <div className="px-4 py-2.5 rounded-xl bg-white border border-[#e6e7eb] flex items-center justify-between gap-3.5">
            <div className="text-xs text-[#525866] tabular-nums">
              Đã hoàn thành{' '}
              <strong className="text-[#147a4c]">
                <DigitRoll value={completedCount} />/{totalLessons}
              </strong>{' '}
              bài ({progressPct}%)
            </div>
            <div className="w-24 h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
              <div
                className="h-full bg-[#147a4c] origin-left rounded-full"
                style={{ transform: `scaleX(${Math.max(progressPct / 100, completedCount > 0 ? 0.04 : 0)})` }}
              />
            </div>
          </div>

          {/* Category tabs */}
      <SegmentedPill
        layoutId="grammar-cat-tabs"
        scrollable
        value={category}
        onChange={handleCategoryChange}
        options={categoryOptions}
      />

      {/* Search + CEFR Select + Uncompleted Filter */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm chủ đề..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9] focus:border-transparent"
          />
        </div>

        <div className="flex items-center gap-2 sm:ml-auto">
          <PhationSelect
            value={cefr}
            onChange={(val) => handleCefrChange(String(val))}
            ariaLabel="Lọc theo cấp độ"
            className="flex-1 sm:flex-none sm:w-48"
            options={CEFR_OPTIONS}
          />

          <button
            type="button"
            onClick={() => setUncompletedOnly((v) => !v)}
            className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
              uncompletedOnly
                ? 'bg-[#eef4ff] border-[#1849a9] text-[#1849a9]'
                : 'bg-white border-[#e6e7eb] text-[#525866] hover:border-[#cfd4de] hover:text-[#14161a]'
            }`}
          >
            Chưa học
          </button>
        </div>
      </div>

      {/* Lessons Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-[#eceef2] animate-pulse" />
          ))}
        </div>
      ) : lessons.length === 0 ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center space-y-3">
          <p className="text-sm text-[#525866]">Không tìm thấy bài ngữ pháp khớp bộ lọc hiện tại.</p>
          <PhationButton
            size="sm"
            variant="secondary"
            onClick={() => {
              handleCategoryChange('');
              handleCefrChange('');
              setQuery('');
              setUncompletedOnly(false);
            }}
          >
            Đặt lại bộ lọc
          </PhationButton>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedLessons.map((lesson: GrammarLessonSummaryDto, idx: number) => (
              <StaggerItem key={lesson.id} index={Math.min(idx, 10)}>
                <SpotlightCard className="h-full">
                  <div
                    onClick={() => navigate(`/grammar/${lesson.slug}`)}
                    role="link"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/grammar/${lesson.slug}`);
                      }
                    }}
                    className="h-full p-5 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border ${cefrBadgeClass(
                              lesson.cefrLevel
                            )}`}
                          >
                            {lesson.cefrLevel}
                          </span>
                          <span className="text-[11.5px] text-[#6e7687] truncate">
                            {CATEGORY_SHORT_LABELS[lesson.categorySlug] || lesson.categoryTitle} · Bài {lesson.lessonOrder}
                          </span>
                        </div>
                        {lesson.completed && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#147a4c] bg-[#e9f7ee] px-2 py-0.5 rounded-full shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{lesson.bestQuizScore > 0 ? `${lesson.bestQuizScore}/${lesson.quizCount}` : 'Xong'}</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-[15.5px] font-bold text-[#14161a] leading-snug line-clamp-2">
                          {lesson.titleVi}
                        </h3>
                        {lesson.titleEn && (
                          <p className="text-xs text-[#6e7687] font-medium mt-0.5 truncate">{lesson.titleEn}</p>
                        )}
                      </div>

                      {lesson.summary && (
                        <p className="text-xs text-[#525866] leading-relaxed line-clamp-2">{lesson.summary}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#f0f1f4] flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 text-[#6e7687] tabular-nums">
                        <HelpCircle className="w-3.5 h-3.5 text-[#1849a9]" />
                        {lesson.quizCount} câu kiểm tra
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1849a9]">
                        <span>Học ngay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>
            ))}
          </div>

          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={lessons.length}
            pageSize={pageSize}
            onPageChange={setPage}
            pageSizeOptions={[12, 24, 48]}
            onPageSizeChange={setPageSize}
            itemLabel="bài ngữ pháp"
          />
        </div>
      )}
        </>
      )}
    </div>
  );
}

function GrammarQuizSection({
  lessonId,
  sectionNum,
  quizzes,
  onCompleted,
}: {
  lessonId: number;
  sectionNum: string;
  quizzes: GrammarQuizItem[];
  onCompleted: (score: number, total: number) => void;
}) {
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submittedAll, setSubmittedAll] = useState(false);

  useEffect(() => {
    setSelected({});
    setSubmittedAll(false);
  }, [lessonId]);

  const answeredCount = Object.keys(selected).length;
  const correctCount = useMemo(
    () => quizzes.filter((q) => selected[q.index] === q.correctIndex).length,
    [quizzes, selected]
  );

  const handleChoose = (q: GrammarQuizItem, optIdx: number) => {
    if (selected[q.index] !== undefined) return;
    const next = { ...selected, [q.index]: optIdx };
    setSelected(next);
    if (Object.keys(next).length === quizzes.length && !submittedAll) {
      setSubmittedAll(true);
      const score = quizzes.filter((item) => next[item.index] === item.correctIndex).length;
      onCompleted(score, quizzes.length);
    }
  };

  const handleReset = () => {
    setSelected({});
    setSubmittedAll(false);
  };

  if (!quizzes || quizzes.length === 0) return null;

  return (
    <section id="quiz" className="scroll-mt-24 pt-6 border-t border-[#e6e7eb] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-[19px] font-extrabold text-[#14161a]">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#1849a9] text-white font-mono text-xs font-bold">
            {sectionNum}
          </span>
          <span>Kiểm tra nhanh</span>
        </h2>

        <div className="flex items-center gap-2.5">
          {answeredCount > 0 && (
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-[#eef4ff] text-[#1849a9] tabular-nums">
              Đúng {correctCount}/{quizzes.length}
            </span>
          )}
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] px-2.5 py-1 rounded-lg border border-[#e6e7eb] bg-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3.5">
        {quizzes.map((q) => {
          const picked = selected[q.index];
          const isAnswered = picked !== undefined;
          const isCorrect = picked === q.correctIndex;

          return (
            <div
              key={q.index}
              className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-[0_6px_20px_-16px_rgba(16,24,40,0.12)]"
            >
              <div className="flex items-start gap-2.5 text-[15px] font-semibold text-[#14161a] leading-relaxed grammar-quiz-q">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866] mt-0.5 shrink-0">
                  {q.index}
                </span>
                <div dangerouslySetInnerHTML={{ __html: q.questionHtml }} />
              </div>

              <div className="flex flex-wrap gap-2">
                {q.options.map((opt, optIdx) => {
                  const chosen = picked === optIdx;
                  const rightOpt = optIdx === q.correctIndex;
                  let cls =
                    'bg-[#fafafa] border-[#e6e7eb] text-[#14161a] hover:border-[#1849a9] hover:bg-[#eef4ff]/50';
                  if (isAnswered) {
                    if (rightOpt) {
                      cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                    } else if (chosen && !rightOpt) {
                      cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                    } else {
                      cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#9aa2b1] opacity-70';
                    }
                  }

                  return (
                    <motion.button
                      key={optIdx}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleChoose(q, optIdx)}
                      whileTap={
                        reduce || isAnswered
                          ? undefined
                          : { scale: 0.96, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                      }
                      className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition-colors inline-flex items-center gap-1.5 ${
                        isAnswered ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      {isAnswered && rightOpt && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      {isAnswered && chosen && !rightOpt && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                      <span>{opt}</span>
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence initial={false}>
                {isAnswered && (
                  <motion.div
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={
                      reduce
                        ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                        : { opacity: 1, y: 0, transition: { duration: MOTION.smallMs / 1000, ease: MOTION.enter } }
                    }
                    exit={{ opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }}
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                      isCorrect
                        ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                        : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                    }`}
                  >
                    <span className="font-bold mr-1">
                      {isCorrect ? 'Chính xác!' : `Đáp án đúng: "${q.options[q.correctIndex]}".`}
                    </span>
                    {q.explanationHtml && (
                      <span dangerouslySetInnerHTML={{ __html: q.explanationHtml }} />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {submittedAll && (
        <div className="rounded-2xl bg-[#eef4ff] border border-[#c7d7fe] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#1849a9]" />
            <div className="text-sm text-[#14161a]">
              Bạn đạt{' '}
              <strong className="text-[#1849a9]">
                {correctCount}/{quizzes.length}
              </strong>{' '}
              câu đúng! {correctCount * 100 / quizzes.length >= 60 ? 'Bài học đã được đánh dấu hoàn thành.' : 'Hãy xem lại giải thích và thử làm lại nhé.'}
            </div>
          </div>
          <PhationButton size="sm" variant="secondary" onClick={handleReset}>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Làm lại</span>
          </PhationButton>
        </div>
      )}
    </section>
  );
}

function GrammarLessonDetailView({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [savingDone, setSavingDone] = useState(false);

  const { data: lesson, isLoading, error } = useQuery({
    queryKey: ['grammar-lesson', slug],
    queryFn: () => api.getGrammarLesson(slug),
    staleTime: 15 * 60_000,
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [slug]);

  const handleToggleComplete = async () => {
    if (!lesson || savingDone) return;
    setSavingDone(true);
    try {
      const next = !lesson.completed;
      await api.saveGrammarProgress({ lessonId: lesson.id, completed: next });
      queryClient.invalidateQueries({ queryKey: ['grammar-lesson', slug] });
      queryClient.invalidateQueries({ queryKey: ['grammar-overview'] });
      pushToast(next ? 'Đã đánh dấu hoàn thành bài học' : 'Đã bỏ đánh dấu hoàn thành', 'success');
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu tiến độ', 'error');
    } finally {
      setSavingDone(false);
    }
  };

  const handleQuizComplete = async (score: number, total: number) => {
    if (!lesson) return;
    try {
      await api.saveGrammarProgress({
        lessonId: lesson.id,
        quizScore: score,
        quizTotal: total,
      });
      queryClient.invalidateQueries({ queryKey: ['grammar-lesson', slug] });
      queryClient.invalidateQueries({ queryKey: ['grammar-overview'] });
    } catch {
      // keep local quiz score visible smoothly
    }
  };

  const handleArticleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const exEl = target?.closest('.ex-en');
    if (exEl && exEl.textContent) {
      speakEnglish(exEl.textContent);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <div className="h-10 w-64 rounded-xl bg-[#eceef2] animate-pulse" />
        <div className="h-96 rounded-2xl bg-[#eceef2] animate-pulse" />
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[#c4332b] font-semibold">
          {(error as Error)?.message || 'Không tìm thấy bài ngữ pháp'}
        </p>
        <PhationButton onClick={() => navigate('/grammar')}>Quay lại danh sách Ngữ pháp</PhationButton>
      </div>
    );
  }

  const tocItems = [
    ...(lesson.sections || []),
    ...(lesson.quizzes && lesson.quizzes.length > 0
      ? [{ id: 'quiz', num: String((lesson.sections?.length || 6) + 1), title: 'Kiểm tra nhanh' }]
      : []),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to={`/grammar?view=all&category=${lesson.categorySlug}`}
            className="w-9 h-9 rounded-xl bg-white border border-[#e6e7eb] hover:border-[#cfd4de] flex items-center justify-center text-[#525866] hover:text-[#14161a] shrink-0"
            aria-label="Quay lại danh sách ngữ pháp"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6e7687] min-w-0">
            <Link to="/grammar?view=all" className="hover:text-[#14161a] font-medium">
              Ngữ pháp
            </Link>
            <span>/</span>
            <Link
              to={`/grammar?view=all&category=${lesson.categorySlug}`}
              className="hover:text-[#14161a] font-medium truncate"
            >
              {lesson.categoryTitle}
            </Link>
            <span className="font-mono">
              · Bài {lesson.lessonOrder}/{lesson.categoryTotal}
            </span>
          </div>
        </div>

        <PhationButton
          size="sm"
          variant={lesson.completed ? 'secondary' : 'primary'}
          loading={savingDone}
          onClick={handleToggleComplete}
        >
          <CheckCircle2 className={`w-4 h-4 ${lesson.completed ? 'text-[#147a4c]' : ''}`} />
          <span>{lesson.completed ? 'Đã hoàn thành' : 'Đánh dấu đã học'}</span>
        </PhationButton>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Mobile Horizontal Quick-Jump TOC Strip */}
        {tocItems.length > 0 && (
          <nav
            aria-label="Mục lục nhanh"
            className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4"
          >
            {tocItems.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#e6e7eb] text-xs font-semibold text-[#525866] active:border-[#1849a9] active:text-[#1849a9]"
              >
                {sec.num && <span className="font-mono text-[#1849a9]">{sec.num}.</span>}
                <span>{sec.title}</span>
              </a>
            ))}
          </nav>
        )}

        {/* Main Editorial Article + Interactive Quiz */}
        <article className="lg:col-span-9 min-w-0 bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-8 shadow-[0_12px_32px_-24px_rgba(16,24,40,0.16)] space-y-6 overflow-x-hidden">
          <header className="pb-5 border-b border-[#f0f1f4] space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-md border ${cefrBadgeClass(
                  lesson.cefrLevel
                )}`}
              >
                {lesson.cefrLevel}
              </span>
              <span className="text-xs font-medium text-[#525866]">{lesson.categoryTitle}</span>
              {lesson.bestQuizScore > 0 && (
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#e9f7ee] text-[#147a4c]">
                  Điểm kiểm tra: {lesson.bestQuizScore}/{lesson.quizTotal}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a] leading-tight">
              {lesson.titleVi}
            </h1>
            {lesson.titleEn && (
              <p className="text-base text-[#6e7687] font-medium">{lesson.titleEn}</p>
            )}
            <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#6e7687] pt-1">
              <Volume2 className="w-3.5 h-3.5 text-[#1849a9]" />
              <span>Mẹo: bấm trực tiếp vào bất kỳ câu ví dụ tiếng Anh nào để nghe phát âm.</span>
            </div>
          </header>

          {/* Theory HTML Content */}
          <div
            className="grammar-article"
            onClick={handleArticleClick}
            dangerouslySetInnerHTML={{ __html: lesson.contentHtml }}
          />

          {/* Interactive Quick-Check Quiz */}
          <GrammarQuizSection
            lessonId={lesson.id}
            sectionNum={String((lesson.sections?.length || 6) + 1)}
            quizzes={lesson.quizzes || []}
            onCompleted={handleQuizComplete}
          />

          {/* Previous / Next Lesson Navigation */}
          <div className="pt-6 border-t border-[#e6e7eb] grid grid-cols-1 sm:grid-cols-2 gap-3">
            {lesson.prevLesson ? (
              <Link
                to={`/grammar/${lesson.prevLesson.slug}`}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-[#fafafa] hover:bg-[#eef4ff]/40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-[#6e7687] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#6e7687]">Bài trước</div>
                  <div className="text-sm font-bold text-[#14161a] truncate">{lesson.prevLesson.titleVi}</div>
                </div>
              </Link>
            ) : (
              <div />
            )}

            {lesson.nextLesson && (
              <Link
                to={`/grammar/${lesson.nextLesson.slug}`}
                className="flex items-center justify-end gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-[#fafafa] hover:bg-[#eef4ff]/40 transition-colors text-right"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#6e7687]">Bài tiếp theo</div>
                  <div className="text-sm font-bold text-[#14161a] truncate">{lesson.nextLesson.titleVi}</div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6e7687] shrink-0" />
              </Link>
            )}
          </div>
        </article>

        {/* Sticky Desktop Table of Contents */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-20 space-y-4">
          <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#6e7687]">
              <BookMarked className="w-3.5 h-3.5 text-[#1849a9]" />
              <span>Mục lục bài học</span>
            </div>
            <nav aria-label="Mục lục" className="space-y-1">
              {tocItems.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#525866] hover:text-[#1849a9] hover:bg-[#eef4ff]/60 transition-colors"
                >
                  {sec.num && (
                    <span className="font-mono text-[11px] font-bold text-[#1849a9] w-4 shrink-0">
                      {sec.num}.
                    </span>
                  )}
                  <span className="truncate">{sec.title}</span>
                </a>
              ))}
            </nav>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function GrammarPage() {
  const { slug } = useParams();
  if (slug) {
    return <GrammarLessonDetailView slug={slug} />;
  }
  return <GrammarCatalogView />;
}
