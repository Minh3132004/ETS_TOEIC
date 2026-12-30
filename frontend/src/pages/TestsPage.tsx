import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Headphones,
  Play,
  Search,
  SlidersHorizontal,
  Trophy,
  VolumeX,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS, SHARED_SCORING } from '@/config/shared';
import { TestSummaryDto } from '@/types';
import { MOTION } from '@/motion/tokens';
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
  const reduce = useReducedMotion();
  const pushToast = useToastStore((s) => s.push);

  const initialYear = searchParams.get('year') ? Number(searchParams.get('year')) : 0;
  const [year, setYear] = useState<number>(initialYear);
  const [audioOnly, setAudioOnly] = useState(false);
  const [query, setQuery] = useState('');

  // Launch modal state
  const [selectedTest, setSelectedTest] = useState<TestSummaryDto | null>(null);
  const [mode, setMode] = useState<'FULL_TEST' | 'PRACTICE'>('FULL_TEST');
  const [selectedParts, setSelectedParts] = useState<number[]>([5, 6, 7]);
  const [customMinutes, setCustomMinutes] = useState<number>(0);
  const [starting, setStarting] = useState(false);

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ['tests', year || 'all', audioOnly],
    queryFn: () =>
      api.getTests({
        year: year || undefined,
        hasAudioOnly: audioOnly || undefined,
      }),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tests;
    return tests.filter(
      (t) => t.title.toLowerCase().includes(q) || String(t.year).includes(q) || `test ${t.testNumber}`.includes(q)
    );
  }, [tests, query]);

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
    setCustomMinutes(0);
  };

  const togglePart = (p: number) => {
    setSelectedParts((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p].sort((a, b) => a - b)));
  };

  const handleStart = async () => {
    if (!selectedTest) return;
    if (mode === 'PRACTICE' && selectedParts.length === 0) {
      pushToast('Vui lòng chọn ít nhất 1 Part để luyện tập', 'error');
      return;
    }
    setStarting(true);
    try {
      const session = await api.startAttempt({
        testId: selectedTest.id,
        mode,
        selectedParts: mode === 'FULL_TEST' ? [1, 2, 3, 4, 5, 6, 7] : selectedParts,
        timeLimitSeconds: mode === 'FULL_TEST' ? 7200 : customMinutes * 60,
      });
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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Kho đề thi ETS TOEIC 2019–2027</h1>
          <p className="text-sm text-[#525866] mt-1 leading-relaxed">
            Hiển thị{' '}
            <strong className="text-[#14161a] font-mono inline-flex align-baseline">
              <DigitRoll value={filtered.length} />
            </strong>{' '}
            bộ đề · Full Test 120 phút hoặc luyện từng Part.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm đề (VD: 2027, Test 05)..."
              className="pl-9 pr-3.5 py-2.5 sm:py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl w-full sm:w-64 text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9] focus:border-transparent"
            />
          </div>
          <button
            type="button"
            onClick={() => setAudioOnly((v) => !v)}
            className={`px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl text-sm font-medium border inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 ${
              audioOnly
                ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#147a4c] font-semibold'
                : 'bg-white border-[#e6e7eb] text-[#525866] hover:text-[#14161a] hover:bg-[#f6f7f9]'
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span>Chỉ đề có Audio</span>
          </button>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((test, idx) => (
            <StaggerItem key={test.id} index={Math.min(idx, 10)}>
              <SpotlightCard className="h-full">
                <div className="h-full p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#f2f3f5] text-[#14161a]">
                        ETS {test.year}
                      </span>
                      {test.hasAudio ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#147a4c]">
                          <Headphones className="w-3.5 h-3.5" />
                          {Object.keys(test.audioPartUrls || {}).length > 0 ? 'Full + Part Audio' : 'Đủ Audio'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#b45309]">
                          <VolumeX className="w-3.5 h-3.5" />
                          Chưa có Audio
                        </span>
                      )}
                    </div>

                    <h3 className="text-[17px] font-bold text-[#14161a] mt-3.5 leading-snug">{test.title}</h3>

                    <div className="flex flex-wrap items-center gap-3.5 text-xs text-[#6e7687] mt-2.5 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#9aa2b1]" />
                        {test.totalQuestions} câu
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#9aa2b1]" />
                        {test.durationMinutes}p
                      </span>
                      {test.bestScore != null && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1849a9]">
                          <Trophy className="w-3.5 h-3.5" />
                          {test.bestScore}/990
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-[#f0f1f4] flex items-center justify-between gap-2">
                    <span className="text-xs text-[#6e7687]">
                      {test.attemptCount > 0 ? `Đã làm ${test.attemptCount} lần` : 'Chưa làm'}
                    </span>
                    <PhationButton size="sm" variant="primary" onClick={() => openLauncher(test)}>
                      <Play className="w-3.5 h-3.5" />
                      <span>Vào làm bài</span>
                    </PhationButton>
                  </div>
                </div>
              </SpotlightCard>
            </StaggerItem>
          ))}
        </div>
      )}

      {/* Exam Mode Launcher SheetModal */}
      <SheetModal
        open={!!selectedTest}
        onClose={() => setSelectedTest(null)}
        title={selectedTest?.title || ''}
        subtitle="Chọn chế độ làm bài phù hợp với mục tiêu của bạn"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-5">
          <SegmentedPill
            layoutId="exam-launch-mode"
            value={mode}
            onChange={setMode}
            className="w-full grid grid-cols-2"
            options={[
              { value: 'FULL_TEST', label: 'Full Test (120 phút)' },
              { value: 'PRACTICE', label: 'Luyện tập theo Part' },
            ]}
          />

          {selectedTest && !selectedTest.hasAudio && (
            <div className="p-3.5 rounded-xl bg-[#fef7e6] border border-[#f5d896] text-xs text-[#7c3f04] leading-relaxed">
              <strong>Lưu ý:</strong> Đề thi này hiện chưa có file MP3 Listening (có thể tải bù ở trang Quản trị). Bạn nên chọn luyện <strong>Part 5, 6, 7 (Reading)</strong> hoặc vẫn làm Full Test rồi xem Transcript ở phần Review.
            </div>
          )}

          {mode === 'FULL_TEST' ? (
            <div className="p-4 rounded-xl bg-[#f8faff] border border-[#d6e4ff] text-sm text-[#272b33] space-y-2">
              <div className="font-bold text-[#14161a]">Mô phỏng phòng thi ETS chuẩn 100%</div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-[#525866]">
                <li>200 câu hỏi (Part 1–4 Listening + Part 5–7 Reading), giới hạn 120 phút.</li>
                <li>Tự động lưu nháp mỗi 15 giây, quy đổi điểm chuẩn thang 10–990 ngay khi nộp bài.</li>
                <li>Mở khóa toàn bộ dịch song ngữ, giải thích 3 bước và bảng từ vựng sau khi hoàn thành.</li>
              </ul>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-[#14161a] inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#1849a9]" /> Chọn các Part muốn luyện
                  </span>
                  <div className="flex gap-3 text-xs">
                    <button
                      type="button"
                      className="text-[#1849a9] font-semibold hover:underline cursor-pointer"
                      onClick={() => setSelectedParts([1, 2, 3, 4])}
                    >
                      Full Listening
                    </button>
                    <button
                      type="button"
                      className="text-[#1849a9] font-semibold hover:underline cursor-pointer"
                      onClick={() => setSelectedParts([5, 6, 7])}
                    >
                      Full Reading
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

              <div>
                <label className="block text-sm font-bold text-[#14161a] mb-1.5">
                  Giới hạn thời gian (chọn 0 nếu không giới hạn)
                </label>
                <div className="flex flex-wrap gap-2">
                  {[0, 15, 30, 45, 60, 75].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setCustomMinutes(min)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        customMinutes === min
                          ? 'bg-[#14161a] text-white border-[#14161a]'
                          : 'bg-white text-[#525866] border-[#e6e7eb] hover:bg-[#fafafa]'
                      }`}
                    >
                      {min === 0 ? 'Không giới hạn' : `${min} phút`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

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
