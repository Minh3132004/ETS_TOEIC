import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  Clock,
  Infinity as InfinityIcon,
  Keyboard,
  Play,
  Search,
  Trophy,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS, SHARED_SCORING } from '@/config/shared';
import { TestSummaryDto } from '@/types';
import { MOTION } from '@/motion/tokens';
import { PaginationBar } from '@/components/PaginationBar';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SheetModal,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';

export function TestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduce = useReducedMotion();
  const pushToast = useToastStore((s) => s.push);

  const initialYear = searchParams.get('year') ? Number(searchParams.get('year')) : 0;
  const [year, setYear] = useState<number>(initialYear);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Launch modal state
  const [selectedTest, setSelectedTest] = useState<TestSummaryDto | null>(null);
  const [mode, setMode] = useState<'FULL_TEST' | 'PRACTICE'>('FULL_TEST');
  const [selectedParts, setSelectedParts] = useState<number[]>([5, 6, 7]);
  const [minutesInput, setMinutesInput] = useState<string>('120');
  const [unlimited, setUnlimited] = useState<boolean>(false);
  const [starting, setStarting] = useState(false);

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ['tests', year || 'all'],
    queryFn: () =>
      api.getTests({
        year: year || undefined,
      }),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tests;
    return tests.filter(
      (t) => t.title.toLowerCase().includes(q) || String(t.year).includes(q) || `test ${t.testNumber}`.includes(q)
    );
  }, [tests, query]);

  useEffect(() => {
    setPage(1);
  }, [year, query, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedTests = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  );

  const yearOptions = [
    { value: 0, label: 'Tất cả' },
    ...[...SHARED_CONSTANTS.years].reverse().map((y) => ({ value: y, label: String(y) })),
  ];

  const handleSelectYear = (y: number) => {
    setYear(y);
    if (y === 0) searchParams.delete('year');
    else searchParams.set('year', String(y));
    setSearchParams(searchParams, { replace: true });
  };

  const openLauncher = (test: TestSummaryDto) => {
    setSelectedTest(test);
    if (test.hasAudio) {
      setMode('FULL_TEST');
      setSelectedParts([1, 2, 3, 4, 5, 6, 7]);
    } else {
      setMode('PRACTICE');
      setSelectedParts([5, 6, 7]);
    }
    setMinutesInput('120');
    setUnlimited(false);
  };

  const parsedMinutes = Math.floor(Number(minutesInput));

  const togglePart = (p: number) => {
    setSelectedParts((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p].sort((a, b) => a - b)));
  };

  const handleStart = async () => {
    if (!selectedTest) return;
    if (mode === 'PRACTICE' && selectedParts.length === 0) {
      pushToast('Vui lòng chọn ít nhất 1 Part để luyện tập', 'error');
      return;
    }
    if (!unlimited && (!Number.isFinite(parsedMinutes) || parsedMinutes < 1)) {
      pushToast('Vui lòng nhập số phút hợp lệ (tối thiểu 1 phút) hoặc chọn Không giới hạn', 'error');
      return;
    }
    setStarting(true);
    try {
      const session = await api.startAttempt({
        testId: selectedTest.id,
        mode,
        selectedParts: mode === 'FULL_TEST' ? [1, 2, 3, 4, 5, 6, 7] : selectedParts,
        timeLimitSeconds: unlimited ? 0 : parsedMinutes * 60,
      });
      // Seed React Query cache so ExamPage renders 200 questions immediately (0ms, zero duplicate fetch)
      queryClient.setQueryData(['attempt-session', session.attemptId], session);
      setSelectedTest(null);
      navigate(`/exam/${session.attemptId}`);
    } catch (e: any) {
      pushToast(e.message || 'Không thể khởi tạo bài thi', 'error');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Kho đề</h1>
          <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866]">
            <DigitRoll value={filtered.length} /> đề
          </span>
        </div>

        <div className="relative w-full sm:w-44">
          <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm đề..."
            className="pl-9 pr-3 py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl w-full text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9] focus:border-transparent"
          />
        </div>
      </div>

      {/* Year Filter Pills — horizontal swipe strip on mobile */}
      <SegmentedPill
        layoutId="tests-year-filter"
        scrollable
        options={yearOptions}
        value={year}
        onChange={handleSelectYear}
      />

      {/* Tests Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-[#eceef2] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center">
          <p className="text-[#525866] font-medium">Không tìm thấy bộ đề phù hợp với bộ lọc hiện tại.</p>
        </div>
      ) : (
        <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {pagedTests.map((test, idx) => (
            <StaggerItem key={test.id} index={Math.min(idx, 10)}>
              <SpotlightCard className="h-full">
                <div className="h-full p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#f2f3f5] text-[#14161a]">
                        TOEIC {test.year}
                      </span>
                      <span className="text-xs font-mono text-[#6e7687] tabular-nums">
                        {test.totalQuestions} câu
                      </span>
                    </div>

                    <h3 className="text-[16px] font-bold text-[#14161a] mt-3 leading-snug">
                      {test.title.replace(/^ETS\s+/i, '')}
                    </h3>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#f0f1f4] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[#6e7687] tabular-nums">
                      {test.bestScore != null ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1849a9]">
                          <Trophy className="w-3.5 h-3.5" />
                          {test.bestScore}/990
                        </span>
                      ) : test.attemptCount > 0 ? (
                        <span>Đã làm {test.attemptCount} lần</span>
                      ) : (
                        <span />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 ml-auto">
                      {test.hasDictation && (
                        <PhationButton
                          size="sm"
                          variant="secondary"
                          onClick={() => navigate(`/dictation/${test.slug}`)}
                          title="Luyện nghe chép chính tả"
                        >
                          <Keyboard className="w-3.5 h-3.5 text-[#1849a9]" />
                          <span>Nghe chép</span>
                        </PhationButton>
                      )}
                      <PhationButton size="sm" variant="primary" onClick={() => openLauncher(test)}>
                        <Play className="w-3.5 h-3.5" />
                        <span>Làm bài</span>
                      </PhationButton>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </div>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
          pageSizeOptions={[12, 24, 48]}
          onPageSizeChange={setPageSize}
          itemLabel="đề"
        />
        </div>
      )}

      {/* Exam Mode Launcher SheetModal */}
      <SheetModal
        open={!!selectedTest}
        onClose={() => setSelectedTest(null)}
        title={selectedTest?.title.replace(/^ETS\s+/i, '') || ''}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <SegmentedPill
            layoutId="exam-launch-mode"
            fullWidth
            value={mode}
            onChange={setMode}
            options={[
              { value: 'FULL_TEST', label: 'Full Test' },
              { value: 'PRACTICE', label: 'Luyện theo Part' },
            ]}
          />

          {selectedTest && !selectedTest.hasAudio && (
            <div className="p-3 rounded-xl bg-[#fef7e6] border border-[#f5d896] text-xs text-[#7c3f04]">
              Đề này chưa có Audio Listening — phù hợp luyện Part 5, 6, 7.
            </div>
          )}

          {mode === 'FULL_TEST' ? (
            <div className="px-4 py-3 rounded-xl bg-[#fafafa] border border-[#e6e7eb] text-xs text-[#525866] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="font-semibold text-[#14161a]">Full 7 Parts (Listening + Reading)</span>
              <span className="font-mono tabular-nums">
                200 câu · {unlimited ? 'Không giới hạn' : `${Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? parsedMinutes : 120} phút`}
              </span>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-[#14161a]">Chọn Part</span>
                <div className="flex gap-3 text-xs">
                  <button
                    type="button"
                    className="text-[#1849a9] font-semibold hover:underline cursor-pointer"
                    onClick={() => setSelectedParts([1, 2, 3, 4])}
                  >
                    Listening (1–4)
                  </button>
                  <button
                    type="button"
                    className="text-[#1849a9] font-semibold hover:underline cursor-pointer"
                    onClick={() => setSelectedParts([5, 6, 7])}
                  >
                    Reading (5–7)
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SHARED_SCORING.parts.map((p) => {
                  const checked = selectedParts.includes(p.partNumber);
                  return (
                    <motion.button
                      key={p.partNumber}
                      type="button"
                      onClick={() => togglePart(p.partNumber)}
                      whileTap={
                        reduce
                          ? undefined
                          : { scale: 0.97, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                      }
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#eef4ff] border-[#1849a9] ring-1 ring-[#1849a9]'
                          : 'bg-white border-[#e6e7eb] hover:bg-[#fafafa]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-[#14161a]">{p.titleVi}</span>
                        <span className="text-xs font-mono font-semibold text-[#525866] tabular-nums">
                          {p.questionCount} câu
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6e7687] mt-0.5 tabular-nums">
                        Câu {p.questionStart}–{p.questionEnd} · ~{p.recommendedMinutes}p
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Duration Input + Unlimited Button (shared for Full Test & Practice) */}
          <div className="space-y-2">
            <label htmlFor="exam-duration-input" className="block text-xs font-bold text-[#14161a]">
              Thời gian làm bài
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
              <div className="relative flex-1">
                <Clock className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="exam-duration-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={600}
                  value={unlimited ? '' : minutesInput}
                  placeholder={unlimited ? 'Không giới hạn' : 'Mặc định 120'}
                  onFocus={() => {
                    if (unlimited) {
                      setUnlimited(false);
                      if (!minutesInput || Number(minutesInput) < 1) setMinutesInput('120');
                    }
                  }}
                  onChange={(e) => {
                    setUnlimited(false);
                    setMinutesInput(e.target.value);
                  }}
                  className={`w-full pl-9 pr-14 py-2.5 sm:py-2 text-sm rounded-xl border outline-none transition-colors tabular-nums ${
                    unlimited
                      ? 'bg-[#fafafa] border-[#e6e7eb] text-[#6e7687]'
                      : 'bg-white border-[#cfd4de] text-[#14161a] font-semibold focus:border-[#1849a9] focus:ring-2 focus:ring-[#1849a9]/20'
                  }`}
                />
                {!unlimited && (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#6e7687] pointer-events-none">
                    phút
                  </span>
                )}
              </div>

              <motion.button
                type="button"
                onClick={() => {
                  setUnlimited((prev) => {
                    const next = !prev;
                    if (!next && (!minutesInput || Number(minutesInput) < 1)) {
                      setMinutesInput('120');
                    }
                    return next;
                  });
                }}
                whileTap={
                  reduce
                    ? undefined
                    : { scale: 0.96, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                }
                aria-pressed={unlimited}
                className={`w-full sm:w-auto justify-center px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[38px] rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  unlimited
                    ? 'bg-[#14161a] text-white border-[#14161a]'
                    : 'bg-white text-[#525866] border-[#e6e7eb] hover:border-[#cfd4de] hover:text-[#14161a]'
                }`}
              >
                <InfinityIcon className="w-4 h-4" />
                <span>Không giới hạn</span>
              </motion.button>
            </div>
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <PhationButton variant="secondary" className="w-full sm:w-auto" onClick={() => setSelectedTest(null)}>
              Hủy
            </PhationButton>
            <PhationButton variant="primary" className="w-full sm:w-auto" loading={starting} onClick={handleStart}>
              <Play className="w-4 h-4" />
              <span>Bắt đầu làm bài ngay</span>
            </PhationButton>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
