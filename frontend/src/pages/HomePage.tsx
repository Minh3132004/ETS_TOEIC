import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Headphones,
  Highlighter,
  Layers,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_SCORING } from '@/config/shared';
import { MOTION } from '@/motion/tokens';
import {
  CapabilitiesAccordion,
  DigitRoll,
  HighlighterDraw,
  MaskRise,
  MilestoneRing,
  PhationButton,
  SegmentedPill,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { speakWord } from '@/components/VocabCardTable';
import { useAuthStore } from '@/store/useAuthStore';

const SAMPLE_QUESTION = {
  number: 114,
  part: 'Part 5 · Incomplete Sentences',
  stem: 'All travel reimbursement forms must be submitted ______ ten business days of returning from the conference.',
  stemVi: 'Tất cả biểu mẫu hoàn chi phí công tác phải được nộp trong vòng 10 ngày làm việc sau khi trở về từ hội nghị.',
  correct: 'A',
  options: [
    { key: 'A', text: 'within', vi: 'trong vòng (khoảng thời gian)' },
    { key: 'B', text: 'among', vi: 'giữa (từ 3 đối tượng trở lên)' },
    { key: 'C', text: 'between', vi: 'giữa (2 đối tượng)' },
    { key: 'D', text: 'during', vi: 'trong suốt (đi với danh từ sự kiện)' },
  ],
  explanation:
    'Sau chỗ trống là mốc khoảng thời gian "ten business days". Giới từ "within + khoảng thời gian" diễn tả hạn chót hoàn thành; "during" đi với sự kiện cụ thể nên loại.',
};

export function HomePage() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const { user } = useAuthStore();

  // Interactive Hero sample question state
  const [pickedOpt, setPickedOpt] = useState<string | null>(null);
  const [demoHighlighted, setDemoHighlighted] = useState(true);

  // Interactive 7-Part Blueprint state
  const [partSection, setPartSection] = useState<'ALL' | 'LISTENING' | 'READING'>('ALL');
  const [openPart, setOpenPart] = useState<number | null>(1);

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ['collections'],
    queryFn: api.getCollections,
  });

  const { data: analytics } = useQuery({
    queryKey: ['analytics'],
    queryFn: api.getAnalytics,
  });

  const totalTests = collections.reduce((s, c) => s + c.testCount, 0);
  const totalAudio = collections.reduce((s, c) => s + c.audioReadyCount, 0);
  const displayScore = analytics?.highestScore ?? user?.targetScore ?? 750;

  const visibleParts = SHARED_SCORING.parts.filter((p) =>
    partSection === 'ALL' ? true : p.section === partSection
  );

  return (
    <div className="space-y-12 sm:space-y-20 pb-10 sm:pb-16">
      {/* ====================================================================
       * 1. EDITORIAL HERO — 3-second clarity + Live interactive ETS preview
       * ==================================================================== */}
      <section className="relative border-b border-[#e6e7eb] bg-[#fafafa] studio-grid-bg overflow-x-clip">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-10 sm:pt-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-12 items-start">
            {/* Left: Typographic Opening */}
            <div className="lg:col-span-7 min-w-0 space-y-4 sm:space-y-6 pt-1">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#525866]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1849a9] shrink-0" />
                <span>
                  <span className="font-mono">ETS TOEIC 2019–2027</span> · {totalTests || 85} bộ đề chuẩn
                </span>
              </div>

              <h1 className="text-[28px] sm:text-[46px] lg:text-[52px] font-extrabold text-[#14161a] tracking-[-0.03em] leading-[1.15] sm:leading-[1.12]">
                <MaskRise delayIndex={0}>Luyện đề chuẩn ETS.</MaskRise>
                <MaskRise delayIndex={1}>
                  <HighlighterDraw color="rgba(24, 73, 169, 0.12)" delayMs={280}>
                    Chấm điểm 990
                  </HighlighterDraw>
                  , hiểu từng câu.
                </MaskRise>
              </h1>

              <p className="text-[15px] sm:text-[17px] text-[#525866] max-w-xl leading-[1.65]">
                Thi thử 120 phút giống phòng thi thật hoặc tách riêng từng Part 1–7. Nộp bài xem ngay dịch song ngữ, dẫn chứng paraphrase và ôn lại bằng Flashcard SM-2.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
                <PhationButton size="lg" variant="primary" className="w-full sm:w-auto" onClick={() => navigate('/tests')}>
                  <span>Vào kho {totalTests || 85} đề thi</span>
                  <ArrowRight className="w-4 h-4" />
                </PhationButton>
                <PhationButton size="lg" variant="secondary" className="w-full sm:w-auto" onClick={() => navigate('/vocabulary')}>
                  <BookOpen className="w-4 h-4 text-[#525866]" />
                  <span>1.000 từ cốt lõi & Flashcard</span>
                </PhationButton>
              </div>

              {/* Quiet typographic facts strip (replaces boxed KPI grid in hero) */}
              <div className="pt-6 border-t border-[#e6e7eb] grid grid-cols-2 sm:grid-cols-4 gap-5">
                <div>
                  <div className="text-2xl font-extrabold text-[#14161a]">
                    <DigitRoll value={totalTests || 85} />
                  </div>
                  <div className="text-xs text-[#6e7687] mt-1">Đề ETS 2019–2027</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#14161a]">
                    <DigitRoll value={totalAudio} />
                  </div>
                  <div className="text-xs text-[#6e7687] mt-1">Đề sẵn Audio MP3</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#14161a]">
                    <DigitRoll value={displayScore} />
                  </div>
                  <div className="text-xs text-[#6e7687] mt-1">
                    {analytics?.highestScore ? 'Điểm cao nhất' : 'Mục tiêu thang 990'}
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#14161a]">
                    <DigitRoll value={`${analytics?.overallAccuracyPercent ?? 0}%`} />
                  </div>
                  <div className="text-xs text-[#6e7687] mt-1">
                    Độ chính xác ({analytics?.totalAttempts ?? 0} bài)
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Working Interactive ETS Part 5 + Score Ring Studio Preview */}
            <StaggerItem index={1} className="lg:col-span-5 min-w-0">
              <div className="bg-white border border-[#e6e7eb] rounded-2xl shadow-[0_20px_48px_-28px_rgba(16,24,40,0.22)] overflow-hidden">
                {/* Studio card top bar */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#f0f1f4] bg-[#fafafa] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#14161a] text-white shrink-0">
                      Q{SAMPLE_QUESTION.number}
                    </span>
                    <span className="text-xs font-medium text-[#525866] truncate">{SAMPLE_QUESTION.part}</span>
                  </div>
                  <span className="text-xs font-medium text-[#1849a9] shrink-0">Thử chọn đáp án</span>
                </div>

                {/* Live Question Body */}
                <div className="p-5 space-y-4">
                  <p className="text-[14.5px] font-medium text-[#14161a] leading-relaxed">
                    {SAMPLE_QUESTION.stem}
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    {SAMPLE_QUESTION.options.map((opt) => {
                      const isPicked = pickedOpt === opt.key;
                      const isCorrect = opt.key === SAMPLE_QUESTION.correct;
                      const revealed = pickedOpt !== null;
                      let stateCls =
                        'bg-white border-[#e6e7eb] text-[#14161a] hover:border-[#b8c0ce] hover:bg-[#fafafa]';
                      if (revealed) {
                        if (isCorrect) stateCls = 'bg-[#e9f7ee] border-[#147a4c] text-[#0f3d26] font-semibold';
                        else if (isPicked) stateCls = 'bg-[#fdecec] border-[#c4332b] text-[#7a1c17]';
                        else stateCls = 'bg-[#fafafa] border-[#e6e7eb] text-[#6e7687]';
                      }

                      return (
                        <motion.button
                          key={opt.key}
                          type="button"
                          onClick={() => setPickedOpt(opt.key)}
                          whileTap={
                            reduce
                              ? undefined
                              : { scale: 0.96, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                          }
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${stateCls}`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md text-xs font-mono font-semibold flex items-center justify-center shrink-0 ${
                                revealed && isCorrect
                                  ? 'bg-[#147a4c] text-white'
                                  : revealed && isPicked
                                  ? 'bg-[#c4332b] text-white'
                                  : 'bg-[#f2f3f5] text-[#525866]'
                              }`}
                            >
                              {opt.key}
                            </span>
                            <span className="truncate">{opt.text}</span>
                          </span>
                          {revealed && isCorrect && (
                            <motion.span
                              initial={reduce ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
                              animate={
                                reduce
                                  ? { opacity: 1, transition: { duration: 0.15 } }
                                  : { scale: 1, opacity: 1, transition: MOTION.pop }
                              }
                            >
                              <Check className="w-4 h-4 text-[#147a4c] shrink-0" />
                            </motion.span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Instant 3-step explanation reveal */}
                  <AnimatePresence initial={false}>
                    {pickedOpt && (
                      <motion.div
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
                        animate={
                          reduce
                            ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                            : { opacity: 1, y: 0, transition: { duration: MOTION.smallMs / 1000, ease: MOTION.enter } }
                        }
                        exit={{ opacity: 0, transition: { duration: 0.15 } }}
                        className="rounded-xl bg-[#f8faff] border border-[#d6e4ff] p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#1849a9]">
                            {pickedOpt === SAMPLE_QUESTION.correct
                              ? 'Chính xác · Đáp án (A) within'
                              : 'Đáp án đúng là (A) within'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPickedOpt(null)}
                            className="text-[#525866] hover:text-[#14161a] font-medium cursor-pointer"
                          >
                            Chọn lại
                          </button>
                        </div>
                        <p className="text-[#525866] leading-relaxed">{SAMPLE_QUESTION.explanation}</p>
                        <p className="text-[#1849a9]/90 pt-1 border-t border-[#e5edff]">
                          Dịch: {SAMPLE_QUESTION.stemVi}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Bottom Score Milestone bar */}
                  <div className="pt-4 border-t border-[#f0f1f4] flex items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-[#14161a]">
                        {analytics?.highestScore ? 'Thành tích hiện tại' : 'Lộ trình mục tiêu 990'}
                      </div>
                      <p className="text-xs text-[#6e7687] leading-relaxed">
                        Quy đổi chính xác theo bảng điểm chuẩn ETS cho Listening & Reading.
                      </p>
                      <Link
                        to="/analytics"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1849a9] hover:underline pt-0.5"
                      >
                        <span>Xem phân tích theo Part</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <MilestoneRing
                      value={displayScore}
                      max={990}
                      size={88}
                      strokeWidth={7}
                      label="/ 990"
                    />
                  </div>
                </div>
              </div>
            </StaggerItem>
          </div>
        </div>
      </section>

      {/* ====================================================================
       * 2. ASYMMETRIC STUDIO CAPABILITIES (Replaces generic 3-card icon row)
       * ==================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">
            Thiết kế cho sự tập trung trong 120 phút làm bài
          </h2>
          <p className="text-sm sm:text-[15px] text-[#525866] mt-2 leading-relaxed">
            Mỗi công cụ bám sát thao tác thực tế khi luyện đề ETS — từ đọc hiểu hai cột, đánh dấu dẫn chứng tới ôn từ vựng theo chu kỳ quên.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Asymmetric Left (7 cols): Interactive Reading Split-Pane & Highlight Preview */}
          <SpotlightCard className="lg:col-span-7 p-6 sm:p-7">
            <div className="flex flex-col h-full justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-mono font-medium text-[#1849a9]">PART 6 – 7 · SPLIT-PANE</div>
                <h3 className="text-xl font-bold text-[#14161a]">
                  Đọc đoạn văn song song, bôi nhớ dẫn chứng trực tiếp
                </h3>
                <p className="text-sm text-[#525866] leading-relaxed max-w-xl">
                  Đoạn văn bên trái cuộn độc lập với câu hỏi bên phải, tự lưu nháp mỗi 15 giây, kèm bút nhớ 4 màu và cờ đánh dấu câu phân vân.
                </p>
              </div>

              {/* Interactive Paper Snippet */}
              <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#525866]">MEMO · Questions 176–180</span>
                  <button
                    type="button"
                    onClick={() => setDemoHighlighted((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      demoHighlighted
                        ? 'bg-[#fef7e6] border-[#f5d896] text-[#92400e]'
                        : 'bg-white border-[#e6e7eb] text-[#525866] hover:text-[#14161a]'
                    }`}
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>{demoHighlighted ? 'Đang bật Highlight' : 'Thử bôi vàng dẫn chứng'}</span>
                  </button>
                </div>
                <p className="text-[13.5px] text-[#272b33] leading-7">
                  Dear Staff, please note that the{' '}
                  <mark
                    className={`rounded px-1 transition-colors duration-300 ${
                      demoHighlighted ? 'bg-[#fde68a] text-[#14161a]' : 'bg-transparent text-inherit'
                    }`}
                  >
                    quarterly inventory audit has been rescheduled to Friday at 9:00 A.M.
                  </mark>{' '}
                  Department leads must confirm attendance prior to Wednesday noon.
                </p>
              </div>
            </div>
          </SpotlightCard>

          {/* Asymmetric Right (5 cols): Interactive Vocabulary & SM-2 Preview */}
          <SpotlightCard className="lg:col-span-5 p-6 sm:p-7">
            <div className="flex flex-col h-full justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#147a4c]">Từ vựng · SM-2</div>
                <h3 className="text-xl font-bold text-[#14161a]">
                  1.000 từ cốt lõi & Flashcard lặp lại ngắt quãng
                </h3>
                <p className="text-sm text-[#525866] leading-relaxed">
                  Lưu từ mới ngay từ trang giải thích chi tiết. Hệ thống lên lịch nhắc ôn đúng lúc trước khi bạn quên.
                </p>
              </div>

              <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-[#14161a]">reimbursement</span>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#eef4ff] text-[#1849a9] font-semibold">
                        B2
                      </span>
                    </div>
                    <div className="text-xs font-mono text-[#6e7687] mt-0.5">n · /ˌriː.ɪmˈbɜːrs.mənt/</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakWord('reimbursement', 'en-US')}
                    aria-label="Nghe phát âm reimbursement"
                    className="p-2 rounded-lg bg-white border border-[#e6e7eb] hover:border-[#1849a9] text-[#1849a9] cursor-pointer transition-colors"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-sm font-medium text-[#272b33]">khoản hoàn trả chi phí công tác</div>
                <div className="grid grid-cols-4 gap-1.5 pt-1 text-center text-xs">
                  {[
                    { k: 'Quên', t: '10p', c: 'text-[#c4332b]' },
                    { k: 'Khó', t: '1d', c: 'text-[#b45309]' },
                    { k: 'Tốt', t: '6d', c: 'text-[#1849a9]' },
                    { k: 'Dễ', t: '15d', c: 'text-[#147a4c]' },
                  ].map((r) => (
                    <div key={r.k} className="rounded-lg bg-white border border-[#e6e7eb] py-1.5">
                      <div className={`font-semibold ${r.c}`}>{r.k}</div>
                      <div className="font-mono text-[#6e7687] text-[11px]">{r.t}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </section>

      {/* ====================================================================
       * 3. YEAR COLLECTIONS EXPLORER (2019–2027)
       * ==================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">
              Bộ đề ETS theo năm (2019–2027)
            </h2>
            <p className="text-sm text-[#525866] mt-1">
              Chọn năm xuất bản để mở danh sách đề thi đầy đủ 200 câu và Audio MP3.
            </p>
          </div>
          <Link
            to="/tests"
            className="text-sm font-semibold text-[#1849a9] hover:text-[#143b8a] inline-flex items-center gap-1.5 group"
          >
            <span>Xem toàn bộ kho đề</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-[#eceef2] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {collections.map((col, idx) => {
              const audioRatio = col.testCount > 0 ? col.audioReadyCount / col.testCount : 0;
              return (
                <StaggerItem key={col.year} index={idx}>
                  <SpotlightCard className="h-full">
                    <Link
                      to={`/tests?year=${col.year}`}
                      className="block p-5 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-12 rounded-xl bg-[#f2f3f5] border border-[#e6e7eb] text-[#14161a] font-mono font-semibold text-sm flex items-center justify-center group-hover:bg-[#14161a] group-hover:text-white group-hover:border-[#14161a] transition-colors duration-200">
                            {col.year}
                          </div>
                          <div>
                            <h3 className="font-bold text-[#14161a] text-[15.5px] leading-snug">
                              {col.title}
                            </h3>
                            <p className="text-xs text-[#6e7687] mt-0.5 tabular-nums">
                              {col.testCount} đề thi · 200 câu/đề
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#9aa2b1] group-hover:text-[#14161a] group-hover:translate-x-0.5 transition-all duration-200 shrink-0 mt-1" />
                      </div>

                      {/* Audio readiness bar */}
                      <div className="mt-5 pt-3.5 border-t border-[#f0f1f4] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#525866]">
                            <Headphones className="w-3.5 h-3.5 text-[#147a4c]" />
                            <span className="tabular-nums">
                              Audio {col.audioReadyCount}/{col.testCount} đề
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#6e7687]">
                            <Layers className="w-3.5 h-3.5" /> 7 Parts
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-[#f0f1f4] overflow-hidden">
                          <div
                            className={`h-full origin-left rounded-full ${
                              audioRatio === 1
                                ? 'bg-[#147a4c]'
                                : audioRatio > 0
                                ? 'bg-[#b45309]'
                                : 'bg-[#d5d8df]'
                            }`}
                            style={{ transform: `scaleX(${Math.max(audioRatio, 0.04)})` }}
                          />
                        </div>
                      </div>
                    </Link>
                  </SpotlightCard>
                </StaggerItem>
              );
            })}
          </div>
        )}
      </section>

      {/* ====================================================================
       * 4. INTERACTIVE 7-PART TOEIC BLUEPRINT (Phation CapabilitiesAccordion)
       * ==================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">
              Cấu trúc chuẩn ETS (200 câu · 120 phút)
            </h2>
            <p className="text-sm text-[#525866] mt-1">
              Bấm vào từng phần để xem phân bổ câu hỏi và thời gian khuyến nghị.
            </p>
          </div>
          <SegmentedPill
            layoutId="home-blueprint-section"
            scrollable
            value={partSection}
            onChange={(val) => {
              setPartSection(val);
              const first = SHARED_SCORING.parts.find((p) => (val === 'ALL' ? true : p.section === val));
              setOpenPart(first ? first.partNumber : null);
            }}
            options={[
              { value: 'ALL', label: 'Tất cả 7 Parts' },
              { value: 'LISTENING', label: 'Listening', badge: '45p' },
              { value: 'READING', label: 'Reading', badge: '75p' },
            ]}
          />
        </div>

        <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {visibleParts.map((p) => (
            <CapabilitiesAccordion
              key={p.partNumber}
              open={openPart === p.partNumber}
              onToggle={() => setOpenPart(openPart === p.partNumber ? null : p.partNumber)}
              header={
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#14161a] shrink-0">
                      Part {p.partNumber}
                    </span>
                    <span className="font-bold text-[14.5px] sm:text-[15px] text-[#14161a] truncate">
                      {p.titleVi}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 sm:gap-4 text-xs text-[#6e7687] tabular-nums pl-0.5 sm:pl-0">
                    <span>
                      Câu {p.questionStart}–{p.questionEnd}
                    </span>
                    <span>{p.questionCount} câu</span>
                    <span
                      className={`font-semibold ${
                        p.section === 'LISTENING' ? 'text-[#1849a9]' : 'text-[#147a4c]'
                      }`}
                    >
                      {p.section === 'LISTENING' ? 'Listening' : 'Reading'}
                    </span>
                  </div>
                </div>
              }
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#525866]">
                <p className="leading-relaxed max-w-2xl">{p.descriptionVi}</p>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-[#6e7687] tabular-nums">
                    Gợi ý: ~{p.recommendedMinutes} phút
                  </span>
                  <PhationButton size="sm" variant="secondary" onClick={() => navigate('/tests')}>
                    Luyện Part {p.partNumber}
                  </PhationButton>
                </div>
              </div>
            </CapabilitiesAccordion>
          ))}
        </div>
      </section>
    </div>
  );
}
