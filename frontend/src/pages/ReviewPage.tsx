import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Languages,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { getPartMeta, getScoreBand, resolveMediaUrl } from '@/config/shared';
import { extractClosestMeaningTerms, renderPassageText } from '@/utils/passageHighlight';
import { GroupReviewDto, QuestionReviewDto } from '@/types';
import { AudioPlayer } from '@/components/AudioPlayer';
import { InlineAudioPlayer } from '@/components/InlineAudioPlayer';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';
import { VocabCardTable } from '@/components/VocabCardTable';
import { DigitRoll, MilestoneRing, PhationButton, SegmentedPill, StaggerItem } from '@/motion/PhationPrimitives';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} phút ${s} giây`;
}

export function ReviewPage() {
  const { attemptId } = useParams();
  const id = Number(attemptId);

  const [statusFilter, setStatusFilter] = useState<'all' | 'wrong' | 'correct' | 'blank' | 'flagged'>('all');
  const [partFilter, setPartFilter] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [showVi, setShowVi] = useState(true);
  const [openVocab, setOpenVocab] = useState<Set<number>>(new Set());

  const { data: review, isLoading, error } = useQuery({
    queryKey: ['attempt-review', id],
    queryFn: () => api.getAttemptReview(id),
    enabled: Number.isFinite(id),
    staleTime: Infinity,
  });

  const groupMap = useMemo(() => {
    const m = new Map<number, GroupReviewDto>();
    review?.groups.forEach((g) => m.set(g.id, g));
    return m;
  }, [review]);

  const filteredQuestions = useMemo(() => {
    if (!review) return [];
    return review.questions.filter((q) => {
      if (partFilter !== 0 && q.partNumber !== partFilter) return false;
      if (statusFilter === 'wrong') return Boolean(q.selectedAnswer) && !q.isCorrect;
      if (statusFilter === 'correct') return Boolean(q.isCorrect);
      if (statusFilter === 'blank') return !q.selectedAnswer;
      if (statusFilter === 'flagged') return q.flagged;
      return true;
    });
  }, [review, partFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, partFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const pagedQuestions = useMemo(
    () => filteredQuestions.slice((page - 1) * pageSize, page * pageSize),
    [filteredQuestions, page, pageSize]
  );

  const toggleVocab = (qn: number) => {
    setOpenVocab((prev) => {
      const next = new Set(prev);
      if (next.has(qn)) next.delete(qn);
      else next.add(qn);
      return next;
    });
  };

  if (isLoading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">Đang tải báo cáo chi tiết...</div>;
  }
  if (error || !review) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-red-600 font-semibold">{(error as Error)?.message || 'Không tìm thấy bài làm'}</p>
        <Link to="/tests" className="text-blue-700 font-semibold hover:underline">
          ← Quay lại kho đề
        </Link>
      </div>
    );
  }

  const { attempt, test } = review;
  const isFullTest = attempt.mode === 'FULL_TEST';
  const selectedPartSet = new Set(attempt.selectedParts || []);
  const hasFullListening = [1, 2, 3, 4].every((p) => selectedPartSet.has(p));
  const hasFullReading = [5, 6, 7].every((p) => selectedPartSet.has(p));
  const band = getScoreBand(attempt.totalScore);
  const accuracy =
    attempt.totalQuestions > 0 ? Math.round((attempt.totalCorrect / attempt.totalQuestions) * 1000) / 10 : 0;
  const wrongCount = review.questions.filter((q) => q.selectedAnswer && !q.isCorrect).length;
  const blankCount = review.questions.filter((q) => !q.selectedAnswer).length;
  const flaggedCount = review.questions.filter((q) => q.flagged).length;

  // Track which group banner has already been rendered in this filtered list
  const renderedGroups = new Set<number>();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          to="/tests"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-700 self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại kho đề</span>
        </Link>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
          <PhationButton variant="secondary" size="sm" className="w-full sm:w-auto" onClick={() => setShowVi((v) => !v)}>
            <Languages className="w-4 h-4" />
            <span className="truncate">{showVi ? 'Ẩn dịch' : 'Hiện dịch'}</span>
          </PhationButton>
          <Link to="/profile" className="w-full sm:w-auto">
            <PhationButton variant="primary" size="sm" className="w-full sm:w-auto">
              Xem thống kê
            </PhationButton>
          </Link>
        </div>
      </div>

      {/* Score Summary Card */}
      <StaggerItem index={0}>
        <section className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-6 lg:p-8 shadow-[0_12px_32px_-24px_rgba(16,24,40,0.18)] space-y-5 sm:space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#f2f3f5] text-[#14161a]">
                  {isFullTest ? 'FULL TEST' : 'PRACTICE'}
                </span>
                {isFullTest ? (
                  <span
                    style={{ backgroundColor: `${band.color}16`, color: band.color }}
                    className="text-xs font-bold px-2.5 py-1 rounded-lg"
                  >
                    {band.level} · {band.label}
                  </span>
                ) : (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#1849a9]">
                    Part {attempt.selectedParts.join(', ')}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">{test.title}</h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#6e7687] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> {formatElapsed(attempt.elapsedSeconds)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#147a4c]" />
                  Đúng {attempt.totalCorrect}/{attempt.totalQuestions} câu ({accuracy}%)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 shrink-0 w-full lg:w-auto">
              {isFullTest ? (
                <>
                  <MilestoneRing
                    value={attempt.totalScore}
                    max={990}
                    size={108}
                    strokeWidth={8}
                    color="#1849a9"
                    label="/ 990"
                  />
                  <div className="grid grid-cols-2 gap-3 w-full sm:w-auto">
                    <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-4 py-3 text-center sm:min-w-[112px]">
                      <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Listening</div>
                      <div className="text-2xl font-extrabold text-[#14161a] mt-1">
                        <DigitRoll value={attempt.listeningScore} />
                      </div>
                      <div className="text-[11px] text-[#1849a9] tabular-nums mt-0.5">
                        {attempt.listeningCorrect} đúng
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-3 sm:px-4 py-3 text-center sm:min-w-[112px]">
                      <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Reading</div>
                      <div className="text-2xl font-extrabold text-[#14161a] mt-1">
                        <DigitRoll value={attempt.readingScore} />
                      </div>
                      <div className="text-[11px] text-[#147a4c] tabular-nums mt-0.5">
                        {attempt.readingCorrect} đúng
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <MilestoneRing
                    value={Math.round(accuracy)}
                    max={100}
                    size={108}
                    strokeWidth={8}
                    color={accuracy >= 80 ? '#147a4c' : accuracy >= 55 ? '#1849a9' : '#d97706'}
                    label="% đúng"
                  />
                  <div className="grid grid-cols-2 gap-3 w-full sm:w-auto">
                    {hasFullListening ? (
                      <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-4 py-3 text-center sm:min-w-[112px]">
                        <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Listening</div>
                        <div className="text-2xl font-extrabold text-[#14161a] mt-1">
                          <DigitRoll value={attempt.listeningScore} />
                        </div>
                        <div className="text-[11px] text-[#1849a9] tabular-nums mt-0.5">
                          {attempt.listeningCorrect}/100 đúng
                        </div>
                      </div>
                    ) : null}
                    {hasFullReading ? (
                      <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-3 sm:px-4 py-3 text-center sm:min-w-[112px]">
                        <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Reading</div>
                        <div className="text-2xl font-extrabold text-[#14161a] mt-1">
                          <DigitRoll value={attempt.readingScore} />
                        </div>
                        <div className="text-[11px] text-[#147a4c] tabular-nums mt-0.5">
                          {attempt.readingCorrect}/100 đúng
                        </div>
                      </div>
                    ) : null}
                    {!(hasFullListening && hasFullReading) && (
                      <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-4 py-3 text-center sm:min-w-[112px]">
                        <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Câu đúng</div>
                        <div className="text-2xl font-extrabold text-[#147a4c] mt-1">
                          <DigitRoll value={attempt.totalCorrect} />
                        </div>
                        <div className="text-[11px] text-[#6e7687] tabular-nums mt-0.5">
                          / {attempt.totalQuestions} câu
                        </div>
                      </div>
                    )}
                    {!hasFullListening && !hasFullReading && (
                      <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] px-3 sm:px-4 py-3 text-center sm:min-w-[112px]">
                        <div className="text-[11px] font-mono font-semibold text-[#525866] uppercase">Sai / Bỏ</div>
                        <div className="text-2xl font-extrabold text-[#b45309] mt-1">
                          <DigitRoll value={wrongCount + blankCount} />
                        </div>
                        <div className="text-[11px] text-[#6e7687] tabular-nums mt-0.5">
                          {wrongCount} sai · {blankCount} bỏ
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Part Breakdown Bars */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-5 border-t border-[#f0f1f4]">
            {attempt.selectedParts.map((p) => {
              const st = attempt.partBreakdown?.[String(p)] || { correct: 0, total: 0 };
              const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPartFilter(partFilter === p ? 0 : p)}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    partFilter === p
                      ? 'border-[#1849a9] bg-[#eef4ff]/70'
                      : 'border-[#e6e7eb] bg-[#fafafa] hover:bg-[#f2f3f5]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#14161a]">
                    <span className="font-mono">Part {p}</span>
                    <span className="tabular-nums text-[#1849a9]">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#e6e7eb] mt-2 overflow-hidden">
                    <div
                      className={`h-full origin-left rounded-full ${
                        pct >= 80 ? 'bg-[#147a4c]' : pct >= 55 ? 'bg-[#1849a9]' : 'bg-[#b45309]'
                      }`}
                      style={{ transform: `scaleX(${Math.max(pct / 100, 0.03)})` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#6e7687] mt-1.5 tabular-nums">
                    {st.correct}/{st.total} đúng
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </StaggerItem>

      {/* Audio Replay */}
      {attempt.selectedParts.some((p) => p <= 4) && (
        <AudioPlayer
          audioFullUrl={test.audioFullUrl}
          audioPartUrls={test.audioPartUrls}
          hasQuestionAudio={test.hasQuestionAudio}
          allowSeek={true}
        />
      )}

      {/* Filter Bar — swipeable pills + full-width Part select on mobile */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#e6e7eb] rounded-2xl p-3 sm:p-3.5">
        <SegmentedPill
          layoutId="review-status-filter"
          scrollable
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Tất cả', badge: review.questions.length },
            { value: 'wrong', label: 'Làm sai', badge: wrongCount },
            { value: 'correct', label: 'Làm đúng', badge: attempt.totalCorrect },
            { value: 'blank', label: 'Bỏ trống', badge: blankCount },
            { value: 'flagged', label: 'Gắn cờ', badge: flaggedCount },
          ]}
        />

        <PhationSelect
          value={partFilter}
          onChange={(v) => setPartFilter(Number(v))}
          ariaLabel="Lọc theo Part"
          align="right"
          className="w-full sm:w-56 shrink-0"
          options={[
            { value: 0, label: 'Tất cả các Part' },
            ...attempt.selectedParts.map((p) => ({
              value: p,
              label: getPartMeta(p)?.titleVi || `Part ${p}`,
            })),
          ]}
        />
      </div>

      {/* Question-by-Question Deep Review */}
      <div className="space-y-5">
        {pagedQuestions.map((q: QuestionReviewDto) => {
          const group = q.groupId ? groupMap.get(q.groupId) : undefined;
          const showGroupHeader = group && !renderedGroups.has(group.id);
          if (group && showGroupHeader) renderedGroups.add(group.id);

          const optLetters = q.partNumber === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
          const enOptions =
            q.partNumber <= 2 && Object.keys(q.transcriptOptionsEn || {}).length > 0
              ? q.transcriptOptionsEn
              : q.options;
          const enStem = q.partNumber === 2 ? q.transcriptQuestionEn || q.questionText : q.questionText;
          const qImg = resolveMediaUrl(q.imageUrl);
          const gImg = resolveMediaUrl(group?.imageUrl);
          const vocabExpanded = openVocab.has(q.questionNumber);

          return (
            <div key={q.questionNumber} className="space-y-3">
              {showGroupHeader && group && (
                <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
                    <span className="text-sm font-extrabold text-sky-300">
                      {group.instruction || `Questions ${group.questionStart}–${group.questionEnd}`}
                    </span>
                    <span className="text-xs text-slate-400">
                      {group.partNumber <= 4 ? 'Transcript hội thoại / bài nói song ngữ' : 'Bài đọc song ngữ'}
                    </span>
                  </div>

                  {group.audioUrl && (
                    <InlineAudioPlayer
                      audioUrl={group.audioUrl}
                      label={`Nghe lại đoạn ${group.questionStart}–${group.questionEnd}`}
                      dark
                    />
                  )}

                  {gImg && (
                    <div className="bg-white rounded-xl p-3 flex justify-center">
                      <img src={gImg} alt={`Graphic ${group.questionStart}-${group.questionEnd}`} className="max-h-72 object-contain" />
                    </div>
                  )}

                  <div className={`grid gap-4 ${showVi && group.passageVi ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                    {group.passageEn && (() => {
                      const focusTerms =
                        group.partNumber === 7
                          ? extractClosestMeaningTerms(
                              review.questions.filter(
                                (rq) =>
                                  rq.groupId === group.id ||
                                  (rq.questionNumber >= group.questionStart && rq.questionNumber <= group.questionEnd)
                              )
                            )
                          : [];
                      return (
                        <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 text-sm leading-7 text-slate-100 whitespace-pre-line">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400 mb-2">
                            English {group.partNumber <= 4 ? 'Transcript' : 'Passage'}
                          </div>
                          {renderPassageText(
                            group.passageEn.replace(/\n---\n/g, '\n\n━━━━━━━━━━\n\n'),
                            [],
                            focusTerms,
                            true
                          )}
                        </div>
                      );
                    })()}
                    {showVi && group.passageVi && (
                      <div className="bg-blue-950/60 border border-blue-800/60 rounded-xl p-4 text-sm leading-7 text-blue-100 whitespace-pre-line">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                          Dịch tiếng Việt
                        </div>
                        {group.passageVi}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div
                className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-2xs break-words ${
                  q.isCorrect
                    ? 'border-emerald-200'
                    : q.selectedAnswer
                    ? 'border-rose-200'
                    : 'border-slate-200'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    <span
                      className={`w-9 h-9 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                        q.isCorrect
                          ? 'bg-emerald-600 text-white'
                          : q.selectedAnswer
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {q.questionNumber}
                    </span>
                    <div className="space-y-1">
                      <div className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {enStem || `Câu ${q.questionNumber} (Part ${q.partNumber})`}
                      </div>
                      {showVi && q.questionTextVi && (
                        <div className="text-sm text-blue-800 font-medium">{q.questionTextVi}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-xs font-bold">
                    {q.flagged && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700">
                        <Flag className="w-3.5 h-3.5" /> Gắn cờ
                      </span>
                    )}
                    {q.isCorrect ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" /> Chính xác ({q.correctAnswer})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700">
                        <XCircle className="w-4 h-4" />
                        {q.selectedAnswer ? `Chọn ${q.selectedAnswer} · Đúng: ${q.correctAnswer}` : `Chưa làm · Đúng: ${q.correctAnswer}`}
                      </span>
                    )}
                  </div>
                </div>

                {q.partNumber <= 2 && q.audioUrl && (
                  <div className="mt-3">
                    <InlineAudioPlayer audioUrl={q.audioUrl} label={`Nghe lại câu ${q.questionNumber}`} compact />
                  </div>
                )}

                {qImg && (
                  <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex justify-center">
                    <img src={qImg} alt={`Photo Q${q.questionNumber}`} className="max-h-72 object-contain" />
                  </div>
                )}

                {/* Bilingual Options */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {optLetters.map((letter) => {
                    const isAns = q.correctAnswer === letter;
                    const isUserWrong = q.selectedAnswer === letter && !isAns;
                    return (
                      <div
                        key={letter}
                        className={`p-3 rounded-xl border text-sm flex items-start gap-2.5 ${
                          isAns
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                            : isUserWrong
                            ? 'bg-rose-50 border-rose-300 text-rose-950'
                            : 'bg-slate-50/60 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                            isAns
                              ? 'bg-emerald-600 text-white'
                              : isUserWrong
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {letter}
                        </span>
                        <div className="space-y-0.5">
                          <div className="font-semibold leading-snug">{enOptions?.[letter] || `(${letter})`}</div>
                          {showVi && q.optionsVi?.[letter] && (
                            <div className="text-xs text-blue-900/90 leading-snug">{q.optionsVi[letter]}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* User personal note if present */}
                {q.note && (
                  <div className="mt-3 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Ghi chú của bạn:</strong> {q.note}
                  </div>
                )}

                {/* Detailed Explanation */}
                {q.explanationVi && (() => {
                  const rawLines = q.explanationVi.split('\n').map((l) => l.trim()).filter(Boolean);
                  const isStructured =
                    rawLines.length >= 2 &&
                    rawLines[0].startsWith('Dạng câu:') &&
                    rawLines.some((l) => l.startsWith('✓ (') || l.startsWith('✕ ('));

                  if (isStructured) {
                    const typeLabel = rawLines[0].replace(/^Dạng câu:\s*/i, '');
                    const items = rawLines.slice(1).map((line) => {
                      const m = line.match(/^([✓✕])\s*\(([A-D])\):\s*(.+)$/);
                      if (!m) return { kind: 'other' as const, letter: '', text: line };
                      return {
                        kind: m[1] === '✓' ? ('correct' as const) : ('wrong' as const),
                        letter: m[2],
                        text: m[3],
                      };
                    });

                    // Put user's own wrong choice FIRST so they immediately see why they fell for the trap
                    const userPickedWrong = !q.isCorrect && Boolean(q.selectedAnswer);
                    const ordered = userPickedWrong
                      ? [
                          ...items.filter((it) => it.letter === q.selectedAnswer),
                          ...items.filter((it) => it.kind === 'correct' && it.letter !== q.selectedAnswer),
                          ...items.filter((it) => it.kind !== 'correct' && it.letter !== q.selectedAnswer),
                        ]
                      : items;

                    return (
                      <div className="mt-4 p-3.5 sm:p-4 rounded-xl bg-slate-50/80 border border-slate-200/90 text-[13.5px] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-800">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Giải thích</span>
                          </div>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                            {typeLabel}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {ordered.map((it, idx) => {
                            const isMine = userPickedWrong && it.letter === q.selectedAnswer;
                            if (isMine) {
                              return (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2 px-2.5 py-2 rounded-lg bg-rose-50 border-l-2 border-rose-500 text-rose-950"
                                >
                                  <span className="font-mono font-bold text-xs text-rose-700 shrink-0 mt-0.5">
                                    ✕ {it.letter}
                                  </span>
                                  <span className="leading-snug flex-1">
                                    <span className="inline-block text-[10.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 mr-1.5 rounded bg-rose-600 text-white align-middle">
                                      Bạn chọn
                                    </span>
                                    {it.text}
                                  </span>
                                </div>
                              );
                            }
                            if (it.kind === 'correct') {
                              return (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50/80 border-l-2 border-emerald-500 text-emerald-950"
                                >
                                  <span className="font-mono font-bold text-xs text-emerald-700 shrink-0 mt-0.5">
                                    ✓ {it.letter}
                                  </span>
                                  <span className="leading-snug flex-1">{it.text}</span>
                                </div>
                              );
                            }
                            return (
                              <div
                                key={idx}
                                className="flex items-start gap-2 px-2.5 py-1 text-slate-600 text-[13px]"
                              >
                                <span className="font-mono font-semibold text-xs text-slate-400 shrink-0 mt-0.5">
                                  ✕ {it.letter}
                                </span>
                                <span className="leading-snug flex-1">{it.text}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const userPickedWrong = !q.isCorrect && Boolean(q.selectedAnswer);
                  const wrongRe = userPickedWrong
                    ? new RegExp(`(^|\\s|["'“”])\\(${q.selectedAnswer}\\)(\\s|:|,|\\.|—|-|$)`)
                    : null;

                  return (
                    <div className="mt-4 p-4 rounded-xl bg-blue-50/60 border border-blue-200/70 text-sm text-slate-800 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-800 mb-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Giải thích & Dẫn chứng chi tiết</span>
                      </div>
                      <div className="space-y-1.5 leading-relaxed text-[13.5px]">
                        {rawLines.map((line, lineIdx) => {
                          const highlightsUserMistake = Boolean(wrongRe && wrongRe.test(line));
                          return (
                            <div
                              key={lineIdx}
                              className={
                                highlightsUserMistake
                                  ? 'px-2.5 py-1.5 rounded-lg bg-rose-50/90 border-l-2 border-rose-500 text-rose-950'
                                  : undefined
                              }
                            >
                              {highlightsUserMistake && (
                                <span className="inline-block text-[10.5px] font-bold uppercase tracking-wide px-1.5 py-0.5 mr-1.5 rounded bg-rose-600 text-white align-middle">
                                  Bạn chọn ({q.selectedAnswer})
                                </span>
                              )}
                              {line.split(/(\*\*.*?\*\*)/g).map((seg, i) =>
                                seg.startsWith('**') && seg.endsWith('**') ? (
                                  <strong key={i} className="text-blue-950">
                                    {seg.slice(2, -2)}
                                  </strong>
                                ) : (
                                  <span key={i}>{seg}</span>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Collapsible Vocabulary Table */}
                {q.vocab && q.vocab.length > 0 && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => toggleVocab(q.questionNumber)}
                      className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 hover:text-blue-800 px-3 py-1.5 rounded-lg bg-blue-50/80 hover:bg-blue-100 cursor-pointer transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {vocabExpanded ? 'Thu gọn' : 'Xem'} {q.vocab.length} từ vựng trọng tâm & Mẹo TOEIC
                      </span>
                      {vocabExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {vocabExpanded && <VocabCardTable items={q.vocab} />}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredQuestions.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500">
            Không có câu hỏi nào khớp với bộ lọc hiện tại.
          </div>
        )}

        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={filteredQuestions.length}
          pageSize={pageSize}
          onPageChange={setPage}
          pageSizeOptions={[10, 20, 50]}
          onPageSizeChange={setPageSize}
          itemLabel="câu hỏi"
        />
      </div>
    </div>
  );
}
