import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, HelpCircle, RotateCcw, XCircle } from 'lucide-react';
import { api } from '@/api/client';
import { PhationButton } from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';
import { bandClass } from '@/features/grammar-roadmap/RoadmapShared';

/* ============================================================================
   4. Stage Checkpoint Exam Page (/grammar/checkpoint/:stage)
   ============================================================================ */
export function ToeicGrammarCheckpointPage() {
  const { stage = 'foundation' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showHintIds, setShowHintIds] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [onlyWrong, setOnlyWrong] = useState(false);

  const { data: cp, isLoading, error } = useQuery({
    queryKey: ['grammar-checkpoint', stage],
    queryFn: () => api.getGrammarRoadmapCheckpoint(stage),
    enabled: Boolean(stage),
    staleTime: 15 * 60_000,
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setAnswers({});
    setShowHintIds(new Set());
    setSubmitted(false);
    setOnlyWrong(false);
  }, [stage]);

  const correctCount = useMemo(() => {
    if (!cp) return 0;
    return cp.questions.filter((q) => answers[q.id] === q.correctAnswer).length;
  }, [cp, answers]);

  const skillBreakdown = useMemo(() => {
    if (!cp || !submitted) return [];
    const buckets = new Map<string, { correct: number; total: number }>();
    for (const q of cp.questions) {
      const cat = (q.subCategory || 'Tổng hợp').trim();
      const cur = buckets.get(cat) || { correct: 0, total: 0 };
      cur.total += 1;
      if (answers[q.id] === q.correctAnswer) cur.correct += 1;
      buckets.set(cat, cur);
    }
    return Array.from(buckets.entries())
      .map(([category, { correct, total }]) => ({
        category,
        correct,
        total,
        pct: total > 0 ? Math.round((correct / total) * 100) : 0,
      }))
      .sort((a, b) => a.pct - b.pct || a.category.localeCompare(b.category));
  }, [cp, submitted, answers]);

  const handleSubmit = async () => {
    if (!cp) return;
    setSubmitted(true);
    const passed = correctCount >= cp.passScore;
    try {
      await api.saveGrammarRoadmapProgress({
        itemType: 'CHECKPOINT',
        itemKey: cp.stageKey,
        completed: passed,
        score: correctCount,
        totalQuestions: cp.questions.length,
      });
      queryClient.invalidateQueries({ queryKey: ['grammar-checkpoint', stage] });
      queryClient.invalidateQueries({ queryKey: ['grammar-roadmap'] });
      pushToast(
        passed
          ? `Xuất sắc! Bạn vượt qua Checkpoint (${correctCount}/${cp.questions.length})`
          : `Đạt ${correctCount}/${cp.questions.length} — cần ≥ ${cp.passScore} câu để qua chặng`,
        passed ? 'success' : 'info'
      );
    } catch {
      // keep local result visible
    }
  };

  if (isLoading) {
    return <div className="max-w-4xl mx-auto px-4 py-12 text-center text-[#525866]">Đang tải bài Checkpoint...</div>;
  }

  if (error || !cp) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[#c4332b] font-semibold">{(error as Error)?.message || 'Không tìm thấy Checkpoint'}</p>
        <PhationButton onClick={() => navigate('/grammar')}>Quay lại Ngữ pháp</PhationButton>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const passedNow = submitted && correctCount >= cp.passScore;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/grammar"
            className="w-9 h-9 rounded-xl bg-white border border-[#e6e7eb] hover:border-[#cfd4de] flex items-center justify-center text-[#525866] hover:text-[#14161a]"
            aria-label="Quay lại lộ trình ngữ pháp"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${bandClass(cp.targetBand)}`}>
                {cp.targetBand}
              </span>
              <span className="text-xs text-[#6e7687] tabular-nums">
                Đạt từ {cp.passScore}/{cp.questions.length} câu
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a] mt-0.5">{cp.title}</h1>
          </div>
        </div>

        <div className="text-xs font-mono font-semibold px-3 py-1.5 rounded-xl bg-white border border-[#e6e7eb] tabular-nums">
          Đã chọn {answeredCount}/{cp.questions.length}
        </div>
      </div>

      {submitted && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl p-5 border flex flex-wrap items-center justify-between gap-4 ${
              passedNow
                ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#14532d]'
                : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
            }`}
          >
            <div className="space-y-1">
              <div className="text-lg font-extrabold">
                Kết quả: {correctCount}/{cp.questions.length} câu đúng ({Math.round((correctCount / Math.max(1, cp.questions.length)) * 100)}%) —{' '}
                {passedNow ? 'ĐẠT CHECKPOINT!' : 'CHƯA ĐẠT MỐC CHẶNG'}
              </div>
              <p className="text-xs opacity-90">
                {passedNow
                  ? 'Bạn đã nắm chắc kiến thức chặng này và sẵn sàng chuyển sang bước tiếp theo.'
                  : `Cần đạt ít nhất ${cp.passScore}/${cp.questions.length} câu. Hãy xem lời giải bên dưới rồi thử lại nhé.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {correctCount < cp.questions.length && (
                <PhationButton
                  size="sm"
                  variant={onlyWrong ? 'primary' : 'secondary'}
                  onClick={() => setOnlyWrong((v) => !v)}
                >
                  <span>
                    {onlyWrong
                      ? 'Hiện tất cả câu'
                      : `Chỉ xem câu sai (${cp.questions.length - correctCount})`}
                  </span>
                </PhationButton>
              )}
              <PhationButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAnswers({});
                  setSubmitted(false);
                  setOnlyWrong(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm lại</span>
              </PhationButton>
            </div>
          </div>

          {skillBreakdown.length >= 2 && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#14161a]">
                  Phân tích điểm mạnh – điểm yếu theo chuyên đề
                </h2>
                <span className="text-[11px] text-[#6e7687]">
                  Sắp xếp từ mảng cần ôn ưu tiên nhất
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {skillBreakdown.map((item) => {
                  const barCls =
                    item.pct >= 80
                      ? 'bg-[#147a4c]'
                      : item.pct >= 60
                        ? 'bg-[#1849a9]'
                        : 'bg-[#c4332b]';
                  const badgeCls =
                    item.pct >= 80
                      ? 'text-[#147a4c]'
                      : item.pct >= 60
                        ? 'text-[#1849a9]'
                        : 'text-[#c4332b]';
                  return (
                    <div
                      key={item.category}
                      className="rounded-xl border border-[#eceef2] bg-[#fafafa] px-3.5 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#14161a] truncate">{item.category}</span>
                        <span className={`font-mono font-bold tabular-nums shrink-0 ${badgeCls}`}>
                          {item.correct}/{item.total} ({item.pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#e6e7eb] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barCls}`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-4">
        {cp.questions.map((q, idx) => {
          const picked = answers[q.id];
          const isRight = submitted && picked === q.correctAnswer;
          if (submitted && onlyWrong && isRight) return null;
          const hintOpen = showHintIds.has(q.id);

          return (
            <div key={q.id} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#14161a] text-white">
                    Câu {idx + 1}
                  </span>
                  {submitted && q.grammarTag && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#f2f3f5] text-[#525866]">
                      {q.grammarTag}
                    </span>
                  )}
                </div>

                {q.clueHint && !submitted && (
                  <button
                    type="button"
                    onClick={() =>
                      setShowHintIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(q.id)) next.delete(q.id);
                        else next.add(q.id);
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1849a9] hover:underline cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{hintOpen ? 'Ẩn gợi ý' : 'Gợi ý'}</span>
                  </button>
                )}
              </div>

              <p className="text-sm sm:text-[15px] font-semibold text-[#14161a] leading-relaxed">{q.text}</p>

              {hintOpen && !submitted && q.clueHint && (
                <div className="text-xs text-[#78350f] bg-[#fef7e6] border border-[#fde68a] rounded-xl px-3 py-2">
                  <strong>Gợi ý:</strong> {q.clueHint}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(q.options || {}).map(([letter, text]) => {
                  const chosen = picked === letter;
                  const rightOpt = letter === q.correctAnswer;
                  let cls = chosen
                    ? 'bg-[#eef4ff] border-[#1849a9] text-[#1849a9] ring-1 ring-[#1849a9]'
                    : 'bg-[#fafafa] border-[#e6e7eb] text-[#14161a] hover:border-[#1849a9]';

                  if (submitted) {
                    if (rightOpt) cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                    else if (chosen) cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                    else cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#9aa2b1]';
                  }

                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={submitted}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: letter }))}
                      className={`px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-left flex items-center gap-2 transition-colors ${
                        submitted ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      <span className="font-mono text-xs font-bold">({letter})</span>
                      <span className="flex-1">{text}</span>
                      {submitted && rightOpt && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      {submitted && chosen && !rightOpt && <XCircle className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {submitted && q.explanation && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border space-y-1 ${
                    isRight
                      ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                      : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                  }`}
                  dangerouslySetInnerHTML={{ __html: q.explanation }}
                />
              )}
            </div>
          );
        })}
      </div>

      {!submitted && (
        <div className="flex justify-end pt-2">
          <PhationButton size="lg" className="w-full sm:w-auto" onClick={handleSubmit} disabled={answeredCount === 0}>
            <CheckCircle2 className="w-4 h-4" />
            <span>Nộp bài &amp; chấm điểm ({answeredCount}/{cp.questions.length})</span>
          </PhationButton>
        </div>
      )}
    </div>
  );
}
