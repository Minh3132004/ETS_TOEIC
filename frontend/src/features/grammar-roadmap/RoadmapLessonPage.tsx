import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { MOTION } from '@/motion/tokens';
import { PhationButton, SegmentedPill } from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';
import {
  bandClass,
  FormulaBreakdown,
  PedagogyVisualCard,
  speakEnglish,
} from '@/features/grammar-roadmap/RoadmapShared';

/* ============================================================================
   3. Full Interactive Roadmap Lesson Page (/grammar/roadmap/:slug)
   ============================================================================ */
export function ToeicGrammarLessonPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduce = useReducedMotion();
  const pushToast = useToastStore((s) => s.push);

  const [activeTab, setActiveTab] = useState<'rules' | 'traps' | 'practice' | 'summary'>('rules');
  const [savingDone, setSavingDone] = useState(false);

  // Interactive states
  const [microAnswers, setMicroAnswers] = useState<Record<number, string>>({});
  const [trapAnswers, setTrapAnswers] = useState<Record<number, string>>({});
  const [p5Answers, setP5Answers] = useState<Record<string, string>>({});
  const [p6Answers, setP6Answers] = useState<Record<string, string>>({});
  const [showP6Trans, setShowP6Trans] = useState(false);

  const { data: lesson, isLoading, error } = useQuery({
    queryKey: ['grammar-roadmap-lesson', slug],
    queryFn: () => api.getGrammarRoadmapLesson(slug),
    enabled: Boolean(slug),
    staleTime: 15 * 60_000,
  });

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setActiveTab('rules');
    setMicroAnswers({});
    setTrapAnswers({});
    setP5Answers({});
    setP6Answers({});
    setShowP6Trans(false);
  }, [slug]);

  const handleToggleDone = async () => {
    if (!lesson || savingDone) return;
    setSavingDone(true);
    try {
      const next = !lesson.completed;
      await api.saveGrammarRoadmapProgress({
        itemType: 'LESSON',
        itemKey: lesson.slug,
        completed: next,
      });
      queryClient.invalidateQueries({ queryKey: ['grammar-roadmap-lesson', slug] });
      queryClient.invalidateQueries({ queryKey: ['grammar-roadmap'] });
      pushToast(next ? 'Đã đánh dấu hoàn thành bài học' : 'Đã bỏ đánh dấu hoàn thành', 'success');
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu tiến độ', 'error');
    } finally {
      setSavingDone(false);
    }
  };

  const handleChooseP5 = async (qId: string, letter: string) => {
    if (!lesson || p5Answers[qId]) return;
    const next = { ...p5Answers, [qId]: letter };
    setP5Answers(next);
    if (Object.keys(next).length === lesson.practice.length && lesson.practice.length > 0) {
      const score = lesson.practice.filter((q) => next[q.id] === q.correctAnswer).length;
      try {
        await api.saveGrammarRoadmapProgress({
          itemType: 'LESSON',
          itemKey: lesson.slug,
          completed: score >= Math.ceil(lesson.practice.length * 0.6) ? true : undefined,
          score,
          totalQuestions: lesson.practice.length,
        });
        queryClient.invalidateQueries({ queryKey: ['grammar-roadmap-lesson', slug] });
        queryClient.invalidateQueries({ queryKey: ['grammar-roadmap'] });
      } catch {
        // silent
      }
    }
  };

  const handleChooseP6 = async (blankId: string, letter: string) => {
    if (!lesson || p6Answers[blankId]) return;
    const blanks: any[] = lesson.pedagogy?.part6Mini?.blanks || [];
    const next = { ...p6Answers, [blankId]: letter };
    setP6Answers(next);
    if (blanks.length > 0 && Object.keys(next).length === blanks.length) {
      const score = blanks.filter((b) => next[b.id] === b.correctAnswer).length;
      try {
        await api.saveGrammarRoadmapProgress({
          itemType: 'PART6',
          itemKey: lesson.slug,
          completed: score >= Math.ceil(blanks.length * 0.6),
          score,
          totalQuestions: blanks.length,
        });
      } catch {
        // silent
      }
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-10 w-64 rounded-xl bg-[#eceef2] animate-pulse" />
        <div className="h-96 rounded-2xl bg-[#eceef2] animate-pulse" />
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[#c4332b] font-semibold">{(error as Error)?.message || 'Không tìm thấy bài học'}</p>
        <PhationButton onClick={() => navigate('/grammar')}>Quay lại Ngữ pháp</PhationButton>
      </div>
    );
  }

  const sheet = lesson.sheet || {};
  const ped = lesson.pedagogy || {};
  const keyRules: any[] = sheet.keyRules || [];
  const ruleGoodBad: any[] = ped.ruleGoodBad || [];
  const ruleChecks: any[] = ped.ruleChecks || [];
  const trapChallenges: any[] = ped.trapChallenges || [];
  const part6Mini: any = ped.part6Mini || null;
  const solvingSteps: any[] = sheet.solvingSteps || [];
  const commonTraps: any[] = sheet.commonTraps || [];
  const suffixes: any[] = sheet.suffixes || [];
  const practiceRuleMap: Record<string, number> = ped.practiceRuleMap || {};
  const targetPaceSec: number | undefined = typeof ped.targetPaceSec === 'number' ? ped.targetPaceSec : undefined;
  const relatedGrammarLinks: Array<{ slug: string; title: string }> = Array.isArray(ped.relatedGrammarLinks)
    ? ped.relatedGrammarLinks
    : [];

  const p5Score = lesson.practice.filter((q) => p5Answers[q.id] === q.correctAnswer).length;
  const p6Blanks: any[] = part6Mini?.blanks || [];
  const p6Score = p6Blanks.filter((b) => p6Answers[b.id] === b.correctAnswer).length;
  const freqRaw = lesson.perTestP5 + lesson.perTestP6;
  const fmtFreq = (n: number) => (n > 0 && n < 0.75 ? '<1' : String(Math.round(n)));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      {/* Top Breadcrumb + Complete Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/grammar"
            className="w-9 h-9 rounded-xl bg-white border border-[#e6e7eb] hover:border-[#cfd4de] flex items-center justify-center text-[#525866] hover:text-[#14161a] shrink-0"
            aria-label="Quay lại lộ trình ngữ pháp"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6e7687] min-w-0">
            <Link to="/grammar" className="hover:text-[#14161a] font-medium">
              Lộ trình TOEIC
            </Link>
            <span>/</span>
            <span className="truncate">
              Chặng {lesson.stageOrder} · {lesson.stageTitle}
            </span>
          </div>
        </div>

        <PhationButton
          size="sm"
          variant={lesson.completed ? 'secondary' : 'primary'}
          loading={savingDone}
          onClick={handleToggleDone}
        >
          <CheckCircle2 className={`w-4 h-4 ${lesson.completed ? 'text-[#147a4c]' : ''}`} />
          <span>{lesson.completed ? 'Đã hoàn thành' : 'Đánh dấu đã học'}</span>
        </PhationButton>
      </div>

      {/* Lesson Hero Header */}
      <header className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-3 shadow-[0_12px_32px_-24px_rgba(16,24,40,0.16)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-md border ${bandClass(lesson.targetBand)}`}>
            {lesson.targetBand}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[#6e7687]">
            <Clock className="w-3.5 h-3.5" /> {lesson.minutes} phút
          </span>
          {freqRaw > 0 && (
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866]">
              {freqRaw < 0.75 ? '<1' : `~${Math.round(freqRaw)}`} câu/đề (P5: {fmtFreq(lesson.perTestP5)} · P6:{' '}
              {fmtFreq(lesson.perTestP6)})
            </span>
          )}
          {targetPaceSec && (
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#1849a9]">
              Mục tiêu ~{targetPaceSec}s/câu
            </span>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a] leading-tight">{lesson.title}</h1>
        {lesson.tagline && <p className="text-sm text-[#525866] leading-relaxed">{lesson.tagline}</p>}

        {lesson.ruleFormula && <FormulaBreakdown formula={lesson.ruleFormula} variant="hero" />}
      </header>

      {/* 4 Interactive Stage Tabs */}
      <SegmentedPill
        layoutId="roadmap-lesson-tabs"
        scrollable
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'rules', label: '1. Quy tắc & Sơ đồ', badge: keyRules.length },
          { value: 'traps', label: '2. Phá bẫy', badge: trapChallenges.length },
          { value: 'practice', label: '3. Thực hành P5–P6', badge: lesson.practice.length + (part6Mini ? 1 : 0) },
          { value: 'summary', label: '4. Mẹo & Tóm tắt' },
        ]}
      />

      {/* TAB 1: Rules, Visual Diagram, Wrong/Right, Micro-Checks */}
      {activeTab === 'rules' && (
        <div className="space-y-5">
          {ped.visual && <PedagogyVisualCard visual={ped.visual} />}

          {suffixes.length > 0 && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#14161a]">Đuôi từ loại cần thuộc</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {suffixes.map((sf, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-1">
                    <div className="text-xs font-bold text-[#1849a9]">{sf.category}</div>
                    <div className="text-xs font-mono font-semibold text-[#14161a]">{sf.endings}</div>
                    <div className="text-[11.5px] text-[#525866]">{sf.examples}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {keyRules.map((rule, idx) => {
            const gb = ruleGoodBad[idx];
            const mc = ruleChecks[idx];
            const mcPicked = microAnswers[idx];

            return (
              <div key={idx} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
                <div className="space-y-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#14161a]">{rule.title}</h2>
                  {rule.formula && <FormulaBreakdown formula={rule.formula} variant="rule" />}
                  {rule.explanation && <p className="text-sm text-[#2c313c] leading-relaxed">{rule.explanation}</p>}
                </div>

                {Array.isArray(rule.examples) && rule.examples.length > 0 && (
                  <div className="space-y-1.5 pl-3 border-l-2 border-[#dbe6fe]">
                    {rule.examples.map((ex: any, eIdx: number) => {
                      const en = typeof ex === 'string' ? ex : ex.en || ex.sentence || '';
                      const vi = typeof ex === 'string' ? '' : ex.vi || ex.translation || '';
                      return (
                        <div key={eIdx} className="text-sm">
                          <button
                            type="button"
                            onClick={() => speakEnglish(en)}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#14161a] hover:text-[#1849a9] text-left cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#1849a9] shrink-0" />
                            <span>{en}</span>
                          </button>
                          {vi && <div className="text-xs text-[#525866] italic pl-5">{vi}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}

                {gb && (
                  <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] p-3.5 space-y-1.5 text-xs sm:text-sm">
                    <div className="flex items-baseline gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[#fdecec] text-[#c4332b] font-bold text-[11px] shrink-0">
                        ✗ SAI
                      </span>
                      <span className="line-through text-[#7f1d1d]">{gb.wrong}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[#e9f7ee] text-[#147a4c] font-bold text-[11px] shrink-0">
                        ✓ ĐÚNG
                      </span>
                      <span className="font-semibold text-[#14161a]">{gb.right}</span>
                    </div>
                    {gb.why && <p className="text-xs text-[#525866] pt-0.5">{gb.why}</p>}
                  </div>
                )}

                {mc && (
                  <div className="rounded-xl bg-[#eef4ff]/50 border border-[#c7d7fe] p-4 space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1849a9] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Kiểm tra nhanh 10 giây
                    </div>
                    <p className="text-sm font-semibold text-[#14161a]">{mc.prompt}</p>
                    {mc.question && <p className="text-xs text-[#525866]">{mc.question}</p>}
                    <div className="flex flex-wrap gap-2">
                      {(mc.options || []).map((opt: any) => {
                        const chosen = mcPicked === opt.key;
                        const isRight = opt.key === mc.correctKey;
                        let cls = 'bg-white border-[#cfd4de] text-[#14161a] hover:border-[#1849a9]';
                        if (mcPicked) {
                          if (isRight) cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                          else if (chosen) cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                          else cls = 'bg-white/60 border-[#e6e7eb] text-[#9aa2b1]';
                        }
                        return (
                          <motion.button
                            key={opt.key}
                            type="button"
                            disabled={Boolean(mcPicked)}
                            onClick={() => setMicroAnswers((prev) => ({ ...prev, [idx]: opt.key }))}
                            whileTap={
                              reduce || mcPicked
                                ? undefined
                                : { scale: 0.96, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                            }
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold text-left transition-colors ${
                              mcPicked ? 'cursor-default' : 'cursor-pointer'
                            } ${cls}`}
                          >
                            <span className="font-mono font-bold mr-1">({opt.key})</span>
                            <span>{opt.text}</span>
                            {opt.vi && <span className="opacity-75 ml-1">· {opt.vi}</span>}
                          </motion.button>
                        );
                      })}
                    </div>
                    <AnimatePresence initial={false}>
                      {mcPicked && (
                        <motion.div
                          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 5 }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            transition: { duration: (reduce ? MOTION.reducedFadeMs : MOTION.smallMs) / 1000, ease: MOTION.enter },
                          }}
                          className={`text-xs rounded-lg px-3 py-2 border ${
                            mcPicked === mc.correctKey
                              ? 'bg-[#e9f7ee] border-[#bfe8cd] text-[#14532d]'
                              : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                          }`}
                        >
                          <strong>{mcPicked === mc.correctKey ? 'Chính xác! ' : `Đáp án đúng là (${mc.correctKey}). `}</strong>
                          {mcPicked !== mc.correctKey && mc.wrongFeedback?.[mcPicked] && (
                            <span className="mr-1">{mc.wrongFeedback[mcPicked]}</span>
                          )}
                          {mc.whyRight}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end">
            <PhationButton onClick={() => setActiveTab('traps')}>
              <span>Sang bước 2: Phá bẫy</span>
              <ArrowRight className="w-4 h-4" />
            </PhationButton>
          </div>
        </div>
      )}

      {/* TAB 2: Trap Challenges */}
      {activeTab === 'traps' && (
        <div className="space-y-4">
          {trapChallenges.map((tc, idx) => {
            const picked = trapAnswers[idx];
            const isRight = picked === tc.correctKey;
            return (
              <div key={idx} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3.5 shadow-2xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#fef7e6] text-[#b45309] border border-[#fde68a]">
                    <ShieldAlert className="w-3 h-3" />
                    Bẫy #{idx + 1}
                  </span>
                </div>
                <p className="text-sm sm:text-[15px] font-bold text-[#14161a] leading-relaxed">{tc.prompt}</p>
                <div className="space-y-2">
                  {(tc.options || []).map((opt: any) => {
                    const chosen = picked === opt.key;
                    const rightOpt = opt.key === tc.correctKey;
                    let cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#14161a] hover:border-[#1849a9]';
                    if (picked) {
                      if (rightOpt) cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                      else if (chosen) cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                      else cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#9aa2b1]';
                    }
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={Boolean(picked)}
                        onClick={() => setTrapAnswers((prev) => ({ ...prev, [idx]: opt.key }))}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium text-left flex items-center gap-2 transition-colors ${
                          picked ? 'cursor-default' : 'cursor-pointer'
                        } ${cls}`}
                      >
                        <span className="font-mono font-bold text-xs">({opt.key})</span>
                        <span className="flex-1">{opt.text}</span>
                        {picked && rightOpt && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        {picked && chosen && !rightOpt && <XCircle className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {picked && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                      isRight
                        ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                        : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                    }`}
                  >
                    <strong>{isRight ? 'Chuẩn rồi! ' : `Đáp án đúng là (${tc.correctKey}). `}</strong>
                    {tc.explain}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end">
            <PhationButton onClick={() => setActiveTab('practice')}>
              <span>Sang bước 3: Thực hành Part 5 &amp; 6</span>
              <ArrowRight className="w-4 h-4" />
            </PhationButton>
          </div>
        </div>
      )}

      {/* TAB 3: Part 5 & Part 6 Practice */}
      {activeTab === 'practice' && (
        <div className="space-y-6">
          {/* Part 5 */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#14161a]">
                Thực hành Part 5 ({lesson.practice.length} câu)
              </h2>
              {Object.keys(p5Answers).length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-[#eef4ff] text-[#1849a9]">
                    Đúng {p5Score}/{lesson.practice.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setP5Answers({})}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] px-2.5 py-1 rounded-lg border border-[#e6e7eb] bg-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Làm lại
                  </button>
                </div>
              )}
            </div>

            {lesson.practice.map((q, qIdx) => {
              const picked = p5Answers[q.id];
              const isRight = picked === q.correctAnswer;
              return (
                <div key={q.id} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3.5 shadow-2xs">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm sm:text-[15px] font-semibold text-[#14161a] leading-relaxed">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#f2f3f5] text-[#525866] mr-2">
                        Câu {qIdx + 1}
                      </span>
                      {q.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakEnglish(q.text.replace(/_{2,}/g, q.options[q.correctAnswer] || ''))}
                      title="Nghe câu hoàn chỉnh"
                      className="p-1.5 rounded-lg bg-[#eef4ff] text-[#1849a9] hover:bg-[#dbe6fe] cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(q.options).map(([letter, text]) => {
                      const chosen = picked === letter;
                      const rightOpt = letter === q.correctAnswer;
                      let cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#14161a] hover:border-[#1849a9]';
                      if (picked) {
                        if (rightOpt) cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                        else if (chosen) cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                        else cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#9aa2b1]';
                      }
                      return (
                        <button
                          key={letter}
                          type="button"
                          disabled={Boolean(picked)}
                          onClick={() => handleChooseP5(q.id, letter)}
                          className={`px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-left flex items-center gap-2 transition-colors ${
                            picked ? 'cursor-default' : 'cursor-pointer'
                          } ${cls}`}
                        >
                          <span className="font-mono text-xs font-bold">({letter})</span>
                          <span className="flex-1">{text}</span>
                          {picked && rightOpt && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                          {picked && chosen && !rightOpt && <XCircle className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {picked && (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border space-y-1.5 ${
                        isRight
                          ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                          : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                      }`}
                    >
                      {typeof practiceRuleMap[q.id] === 'number' && keyRules[practiceRuleMap[q.id]] && (
                        <div className="font-bold text-[11px] uppercase tracking-wide opacity-80">
                          Áp dụng: {keyRules[practiceRuleMap[q.id]].title}
                        </div>
                      )}
                      <div>{q.explanation}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Part 6 Contextual Mini Passage */}
          {part6Mini && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#14161a]">
                  {part6Mini.title || 'Thực hành Part 6 (Điền đoạn văn)'}
                </h2>
                <div className="flex items-center gap-2">
                  {part6Mini.passageVi && (
                    <button
                      type="button"
                      onClick={() => setShowP6Trans((v) => !v)}
                      className="text-xs font-semibold text-[#1849a9] hover:bg-[#eef4ff] px-2.5 py-1 rounded-lg border border-[#c7d7fe] bg-white cursor-pointer"
                    >
                      {showP6Trans ? 'Ẩn bản dịch' : 'Xem bản dịch đoạn văn'}
                    </button>
                  )}
                  {Object.keys(p6Answers).length > 0 && (
                    <>
                      <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-[#eef4ff] text-[#1849a9]">
                        Đúng {p6Score}/{p6Blanks.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setP6Answers({})}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] px-2.5 py-1 rounded-lg border border-[#e6e7eb] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Làm lại
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#fafafa] border border-[#e6e7eb] text-sm leading-relaxed text-[#14161a] whitespace-pre-line">
                {part6Mini.passage}
              </div>

              {showP6Trans && part6Mini.passageVi && (
                <div className="p-3.5 rounded-xl bg-[#eef4ff]/60 border border-[#c7d7fe] text-xs sm:text-sm leading-relaxed text-[#1e3a8a] whitespace-pre-line">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1849a9] mb-1">
                    Bản dịch tham khảo
                  </div>
                  {part6Mini.passageVi}
                </div>
              )}

              <div className="space-y-3">
                {p6Blanks.map((bl: any) => {
                  const picked = p6Answers[bl.id];
                  const isRight = picked === bl.correctAnswer;
                  return (
                    <div key={bl.id} className="p-4 rounded-xl border border-[#e6e7eb] space-y-2.5">
                      <div className="text-xs font-bold text-[#1849a9]">Chỗ trống [{bl.blankNum}]</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(bl.options || {}).map(([letter, text]) => {
                          const chosen = picked === letter;
                          const rightOpt = letter === bl.correctAnswer;
                          let cls = 'bg-white border-[#e6e7eb] text-[#14161a] hover:border-[#1849a9]';
                          if (picked) {
                            if (rightOpt) cls = 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]';
                            else if (chosen) cls = 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]';
                            else cls = 'bg-[#fafafa] border-[#e6e7eb] text-[#9aa2b1]';
                          }
                          return (
                            <button
                              key={letter}
                              type="button"
                              disabled={Boolean(picked)}
                              onClick={() => handleChooseP6(bl.id, letter)}
                              className={`px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold text-left flex items-center gap-2 transition-colors ${
                                picked ? 'cursor-default' : 'cursor-pointer'
                              } ${cls}`}
                            >
                              <span className="font-mono text-xs font-bold">({letter})</span>
                              <span className="flex-1">{String(text)}</span>
                            </button>
                          );
                        })}
                      </div>
                      {picked && bl.explanation && (
                        <div
                          className={`rounded-lg px-3 py-2 text-xs leading-relaxed border ${
                            isRight
                              ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                              : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                          }`}
                        >
                          {bl.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Solving Steps, Common Traps, Tips */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
          {solvingSteps.length > 0 && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-extrabold text-[#14161a] flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[#1849a9]" />
                Quy trình giải nhanh
              </h2>
              <ol className="space-y-2 list-decimal pl-5 text-sm text-[#2c313c]">
                {solvingSteps.map((s, i) => (
                  <li key={i} className="leading-relaxed">
                    {typeof s === 'string' ? s : s.text || s.title}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {commonTraps.length > 0 && (
            <div className="bg-[#fef7e6] border border-[#fde68a] rounded-2xl p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-extrabold text-[#78350f] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#b45309]" />
                Bẫy hay gặp trong đề thi
              </h2>
              <ul className="space-y-2 list-disc pl-5 text-sm text-[#78350f]">
                {commonTraps.map((t, i) => (
                  <li key={i} className="leading-relaxed">
                    {typeof t === 'string' ? t : t.text || t.title}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {lesson.tips && lesson.tips.length > 0 && (
            <div className="space-y-3">
              {lesson.tips.map((tip, i) => (
                <div key={i} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-[#1849a9] shrink-0" />
                      <h3 className="text-sm sm:text-base font-bold text-[#14161a]">{tip.title}</h3>
                    </div>
                    {tip.targetBand && (
                      <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${bandClass(String(tip.targetBand))}`}>
                        {tip.targetBand}
                      </span>
                    )}
                  </div>
                  {tip.shortSummary && <p className="text-xs font-semibold text-[#1849a9]">{tip.shortSummary}</p>}
                  {tip.content && <p className="text-sm text-[#525866] leading-relaxed">{tip.content}</p>}
                  {tip.ruleFormula && <FormulaBreakdown formula={String(tip.ruleFormula)} variant="rule" />}
                  {tip.trapWarning && (
                    <div className="rounded-xl bg-[#fef7e6] border border-[#fde68a] px-3.5 py-2.5 text-xs text-[#78350f]">
                      <strong>Cảnh báo bẫy:</strong> {tip.trapWarning}
                    </div>
                  )}
                  {Array.isArray(tip.examples) && tip.examples.length > 0 && (
                    <div className="space-y-2">
                      {tip.examples.map((ex: any, eIdx: number) => (
                        <div key={eIdx} className="rounded-xl bg-[#fafafa] border border-[#eceef2] p-3 text-xs space-y-1">
                          {ex.context && <div className="font-semibold text-[#6e7687]">{ex.context}</div>}
                          {ex.incorrect && (
                            <div className="text-[#991b1b]">
                              <span className="font-bold mr-1">✗</span>
                              <span className="line-through">{ex.incorrect}</span>
                            </div>
                          )}
                          {ex.correct && (
                            <div className="text-[#14532d] font-semibold">
                              <span className="font-bold mr-1">✓</span>
                              <span>{ex.correct}</span>
                            </div>
                          )}
                          {ex.explanation && <div className="text-[#525866]">{ex.explanation}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {relatedGrammarLinks.length > 0 && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#14161a] flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[#1849a9]" />
                Đọc sâu thêm trong Kho Tra cứu ngữ pháp
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {relatedGrammarLinks.map((ref) => (
                  <Link
                    key={ref.slug}
                    to={`/grammar/${ref.slug}`}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-[#fafafa] hover:bg-[#eef4ff]/50 transition-colors text-xs font-semibold text-[#14161a]"
                  >
                    <span className="truncate">{ref.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#1849a9] shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prev / Next Navigation Footer */}
      <div className="pt-4 border-t border-[#e6e7eb] grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lesson.prevLesson ? (
          <Link
            to={`/grammar/roadmap/${lesson.prevLesson.slug}`}
            className="flex items-center gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4 text-[#6e7687] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#6e7687]">Bài trước</div>
              <div className="text-sm font-bold text-[#14161a] truncate">{lesson.prevLesson.title}</div>
            </div>
          </Link>
        ) : (
          <div />
        )}

        {lesson.nextLesson && (
          <Link
            to={`/grammar/roadmap/${lesson.nextLesson.slug}`}
            className="flex items-center justify-end gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors text-right"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#6e7687]">Bài tiếp theo</div>
              <div className="text-sm font-bold text-[#14161a] truncate">{lesson.nextLesson.title}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#6e7687] shrink-0" />
          </Link>
        )}
      </div>
    </div>
  );
}

