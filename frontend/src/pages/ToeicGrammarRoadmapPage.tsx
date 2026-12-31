import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookMarked,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { MOTION } from '@/motion/tokens';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.trim());
    u.lang = 'en-US';
    u.rate = 0.94;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

function bandClass(band: string): string {
  if (band.startsWith('450')) return 'bg-[#e9f7ee] text-[#147a4c] border-[#bfe8cd]';
  if (band.startsWith('650')) return 'bg-[#eef4ff] text-[#1849a9] border-[#c7d7fe]';
  return 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]';
}

function renderHighlightedSlots(text: string) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-[#eef4ff] border border-[#c7d7fe] text-[#1849a9] font-bold text-[12px]"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormulaBreakdown({ formula, variant = 'rule' }: { formula: string; variant?: 'hero' | 'rule' }) {
  const items = formula
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) return null;

  const isCompactGrid =
    items.length >= 2 && items.every((item) => item.length <= 68);

  return (
    <div
      className={
        variant === 'hero'
          ? 'rounded-2xl bg-[#f7f9fc] border border-[#e3e8f2] p-3.5 sm:p-4 space-y-2.5'
          : 'rounded-xl bg-[#fafafa] border border-[#eceef2] p-3 space-y-2'
      }
    >
      {variant === 'hero' && (
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1849a9]">
          Công thức cốt lõi
        </div>
      )}

      <div className={isCompactGrid ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-2'}>
        {items.map((raw, idx) => {
          const isWarning = /^KHÔNG\b/i.test(raw);
          const arrowIdx = raw.indexOf('→');
          const hasArrow = arrowIdx > 0 && raw.indexOf('→', arrowIdx + 1) === -1;

          // Detect leading Vietnamese label like "Loại 1:", "dấu hiệu:", "số ít:", "bị động:"
          const colonMatch = !hasArrow ? raw.match(/^([^:]{2,34}):\s+(.+)$/) : null;

          if (isWarning) {
            return (
              <div
                key={idx}
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#fdecec] border border-[#f5b4b0] text-xs sm:text-[13px] text-[#991b1b] font-semibold leading-snug"
              >
                <span className="shrink-0 font-bold">✗</span>
                <span>{renderHighlightedSlots(raw)}</span>
              </div>
            );
          }

          if (hasArrow) {
            const left = raw.slice(0, arrowIdx).trim();
            const right = raw.slice(arrowIdx + 1).trim();
            return (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] leading-snug"
              >
                <span className="text-[#272b33] font-medium break-words min-w-0">{renderHighlightedSlots(left)}</span>
                <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                  <ArrowRight className="w-3.5 h-3.5 text-[#9aa2b1] shrink-0" />
                  <span className="px-2 py-0.5 rounded-lg bg-[#eef4ff] text-[#1849a9] font-bold break-words">
                    {renderHighlightedSlots(right)}
                  </span>
                </span>
              </div>
            );
          }

          if (colonMatch) {
            return (
              <div
                key={idx}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] leading-snug"
              >
                <span className="px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#14161a] font-bold text-[11.5px] shrink-0">
                  {colonMatch[1]}
                </span>
                <span className="text-[#1849a9] font-semibold">{renderHighlightedSlots(colonMatch[2])}</span>
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="flex items-start gap-2 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] font-semibold text-[#14161a] leading-snug"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#1849a9] mt-1.5 shrink-0" />
              <span>{renderHighlightedSlots(raw)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   1. Roadmap Catalog (Embedded inside GrammarPage under "Lộ trình TOEIC")
   ============================================================================ */
export function ToeicGrammarRoadmapCatalog() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['grammar-roadmap'],
    queryFn: api.getGrammarRoadmap,
    staleTime: 10 * 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-52 rounded-2xl bg-[#eceef2] animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data || data.stages.length === 0) {
    return (
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-10 text-center text-sm text-[#525866]">
        Chưa có dữ liệu lộ trình ngữ pháp TOEIC.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact Summary Bar */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#525866] tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Đã học:{' '}
            <strong className="text-[#147a4c]">
              <DigitRoll value={data.completedLessons} />/{data.totalLessons}
            </strong>{' '}
            bài
          </span>
          <span>
            Checkpoint vượt qua:{' '}
            <strong className="text-[#1849a9]">
              <DigitRoll value={data.passedCheckpoints} />/{data.totalCheckpoints}
            </strong>
          </span>
        </div>
        <span className="text-[#6e7687]">3 chặng mục tiêu: 450+ · 650+ · 800+</span>
      </div>

      {/* 3 Stages */}
      {data.stages.map((stage) => (
        <section key={stage.stageKey} className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-md border ${bandClass(
                  stage.targetBand
                )}`}
              >
                {stage.targetBand}
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-[#14161a]">
                Chặng {stage.stageOrder} · {stage.stageTitle}
              </h2>
            </div>
            <span className="text-xs font-mono text-[#6e7687] tabular-nums">
              {stage.completedLessons}/{stage.totalLessons} bài xong
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stage.lessons.map((lesson, idx) => {
              const freqTotal = Math.round(lesson.perTestP5 + lesson.perTestP6);
              return (
                <StaggerItem key={lesson.slug} index={Math.min(idx, 6)}>
                  <SpotlightCard className="h-full">
                    <div
                      onClick={() => navigate(`/grammar/roadmap/${lesson.slug}`)}
                      role="link"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/grammar/roadmap/${lesson.slug}`);
                        }
                      }}
                      className="h-full p-5 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-semibold text-[#6e7687]">
                            Bài {lesson.globalOrder} · {lesson.minutes} phút
                          </span>
                          {lesson.completed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#147a4c] bg-[#e9f7ee] px-2 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Đã học</span>
                            </span>
                          ) : freqTotal > 0 ? (
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866]">
                              ~{freqTotal} câu/đề
                            </span>
                          ) : null}
                        </div>

                        <h3 className="text-[15.5px] font-bold text-[#14161a] leading-snug">{lesson.title}</h3>
                        <p className="text-xs text-[#525866] leading-relaxed line-clamp-2">{lesson.tagline}</p>
                      </div>

                      <div className="pt-3 border-t border-[#f0f1f4] flex items-center justify-between text-xs">
                        <span className="text-[#6e7687] tabular-nums">
                          {lesson.rulesCount} quy tắc · Part 5 &amp; 6
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1849a9]">
                          <span>Học bài</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </SpotlightCard>
                </StaggerItem>
              );
            })}
          </div>

          {/* Stage Checkpoint Banner */}
          {stage.checkpoint && (
            <div className="bg-white border border-[#c7d7fe] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-[#eef4ff]/60 to-white">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1849a9] text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm sm:text-base text-[#14161a]">
                      {stage.checkpoint.title}
                    </span>
                    {stage.checkpoint.passed && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#e9f7ee] text-[#147a4c]">
                        <CheckCircle2 className="w-3 h-3" />
                        Đạt {stage.checkpoint.bestScore}/{stage.checkpoint.totalQuestions}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#525866] mt-0.5 tabular-nums">
                    {stage.checkpoint.totalQuestions} câu trắc nghiệm Part 5 tổng hợp · Mốc đạt ≥{' '}
                    <strong>
                      {stage.checkpoint.passScore}/{stage.checkpoint.totalQuestions}
                    </strong>
                  </p>
                </div>
              </div>

              <PhationButton
                size="sm"
                className="w-full sm:w-auto"
                variant={stage.checkpoint.passed ? 'secondary' : 'primary'}
                onClick={() => navigate(`/grammar/checkpoint/${stage.checkpoint!.stageKey}`)}
              >
                <span>{stage.checkpoint.passed ? 'Làm lại Checkpoint' : 'Làm Checkpoint'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </PhationButton>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/* ============================================================================
   2. Visual Diagram Renderer (slots | matrix | timeline | contrast | decision)
   ============================================================================ */
function PedagogyVisualCard({ visual }: { visual: Record<string, any> }) {
  if (!visual || !visual.kind) return null;

  const toneBadge = (tone?: string) => {
    switch (tone) {
      case 'subject':
        return 'bg-[#eef4ff] border-[#c7d7fe] text-[#1849a9]';
      case 'verb':
        return 'bg-[#fdecec] border-[#f5b4b0] text-[#c4332b]';
      case 'object':
      case 'complement':
        return 'bg-[#e9f7ee] border-[#bfe8cd] text-[#147a4c]';
      default:
        return 'bg-[#f2f3f5] border-[#e6e7eb] text-[#14161a]';
    }
  };

  return (
    <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div>
        <h3 className="text-sm sm:text-base font-extrabold text-[#14161a]">{visual.title}</h3>
        {visual.caption && <p className="text-xs text-[#525866] mt-0.5">{visual.caption}</p>}
      </div>

      {visual.kind === 'slots' && Array.isArray(visual.rows) && (
        <div className="space-y-3">
          {visual.rows.map((row: any, rIdx: number) => (
            <div key={rIdx} className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f1f4] space-y-2">
              {row.label && <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e7687]">{row.label}</div>}
              <div className="flex flex-wrap gap-2">
                {(row.tokens || []).map((tk: any, tIdx: number) => (
                  <div
                    key={tIdx}
                    className={`px-3 py-1.5 rounded-xl border text-xs ${toneBadge(tk.tone)}`}
                  >
                    <div className="font-bold text-[13px]">{tk.text}</div>
                    {tk.role && <div className="text-[10.5px] opacity-85">{tk.role}</div>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {visual.kind === 'matrix' && Array.isArray(visual.headers) && (
        <div className="overflow-x-auto rounded-xl border border-[#e6e7eb]">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[#f5f7fb] border-b border-[#e6e7eb]">
                {visual.headers.map((h: string, i: number) => (
                  <th key={i} className="px-3.5 py-2.5 font-bold text-[#14161a] whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {(visual.rows || []).map((r: string[], rIdx: number) => (
                <tr key={rIdx} className="hover:bg-[#fafafa]">
                  {r.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2.5 align-top ${
                        cIdx === 0 ? 'font-bold text-[#14161a]' : 'text-[#525866]'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visual.kind === 'timeline' && Array.isArray(visual.points) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visual.points.map((pt: any, i: number) => (
            <div key={i} className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-[#1849a9]">{pt.label}</span>
                <span className="text-xs font-bold text-[#14161a]">{pt.tense}</span>
              </div>
              {pt.cues && <div className="text-xs font-mono text-[#b45309] bg-[#fef7e6] px-2 py-1 rounded-lg">{pt.cues}</div>}
              {pt.example && (
                <button
                  type="button"
                  onClick={() => speakEnglish(pt.example)}
                  className="text-xs text-[#272b33] hover:text-[#1849a9] text-left cursor-pointer"
                >
                  ▸ {pt.example}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {visual.kind === 'contrast' && Array.isArray(visual.pairs) && (
        <div className="overflow-x-auto rounded-xl border border-[#e6e7eb]">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[#f5f7fb] border-b border-[#e6e7eb]">
                <th className="px-3.5 py-2.5 font-bold text-[#147a4c]">{visual.leftTitle || 'Đúng / Chuẩn TOEIC'}</th>
                <th className="px-3.5 py-2.5 font-bold text-[#c4332b]">{visual.rightTitle || 'Dễ nhầm'}</th>
                <th className="px-3.5 py-2.5 font-bold text-[#14161a]">Nghĩa / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {visual.pairs.map((p: any, i: number) => (
                <tr key={i}>
                  <td className="px-3.5 py-2.5 font-semibold text-[#147a4c]">{p.left}</td>
                  <td className="px-3.5 py-2.5 text-[#c4332b]">{p.right}</td>
                  <td className="px-3.5 py-2.5 text-[#525866]">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visual.kind === 'decision' && Array.isArray(visual.steps) && (
        <div className="space-y-2.5">
          {visual.steps.map((st: any, i: number) => (
            <div key={i} className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-1.5">
              <div className="font-bold text-sm text-[#14161a]">{st.ask}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {st.yes && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#e9f7ee] text-[#14532d]">{st.yes}</div>
                )}
                {st.no && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#eef4ff] text-[#1e3a8a]">{st.no}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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

  const p5Score = lesson.practice.filter((q) => p5Answers[q.id] === q.correctAnswer).length;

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
          {(lesson.perTestP5 > 0 || lesson.perTestP6 > 0) && (
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866]">
              ~{Math.round(lesson.perTestP5 + lesson.perTestP6)} câu/đề (P5: {Math.round(lesson.perTestP5)} · P6:{' '}
              {Math.round(lesson.perTestP6)})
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
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                        isRight
                          ? 'bg-[#e9f7ee]/70 border-[#bfe8cd] text-[#14532d]'
                          : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
                      }`}
                    >
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Part 6 Contextual Mini Passage */}
          {part6Mini && (
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#14161a]">
                  {part6Mini.title || 'Thực hành Part 6 (Điền đoạn văn)'}
                </h2>
                {Object.keys(p6Answers).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setP6Answers({})}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] px-2.5 py-1 rounded-lg border border-[#e6e7eb] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Làm lại
                  </button>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#fafafa] border border-[#e6e7eb] text-sm leading-relaxed text-[#14161a] whitespace-pre-line">
                {part6Mini.passage}
              </div>

              <div className="space-y-3">
                {(part6Mini.blanks || []).map((bl: any) => {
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
                              onClick={() => setP6Answers((prev) => ({ ...prev, [bl.id]: letter }))}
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
                <div key={i} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 text-[#1849a9] shrink-0" />
                    <h3 className="text-sm sm:text-base font-bold text-[#14161a]">{tip.title}</h3>
                  </div>
                  {tip.shortSummary && <p className="text-xs font-semibold text-[#1849a9]">{tip.shortSummary}</p>}
                  {tip.content && <p className="text-sm text-[#525866] leading-relaxed">{tip.content}</p>}
                </div>
              ))}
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
  }, [stage]);

  const correctCount = useMemo(() => {
    if (!cp) return 0;
    return cp.questions.filter((q) => answers[q.id] === q.correctAnswer).length;
  }, [cp, answers]);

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
        <div
          className={`rounded-2xl p-5 border flex flex-wrap items-center justify-between gap-4 ${
            passedNow
              ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#14532d]'
              : 'bg-[#fef7e6] border-[#fde68a] text-[#78350f]'
          }`}
        >
          <div className="space-y-1">
            <div className="text-lg font-extrabold">
              Kết quả: {correctCount}/{cp.questions.length} câu đúng —{' '}
              {passedNow ? 'ĐẠT CHECKPOINT!' : 'CHƯA ĐẠT MỐC CHẶNG'}
            </div>
            <p className="text-xs opacity-90">
              {passedNow
                ? 'Bạn đã nắm chắc kiến thức chặng này và sẵn sàng chuyển sang chặng tiếp theo.'
                : `Cần đạt ít nhất ${cp.passScore}/${cp.questions.length} câu. Hãy xem lời giải bên dưới rồi thử lại nhé.`}
            </p>
          </div>
          <PhationButton
            size="sm"
            variant="secondary"
            onClick={() => {
              setAnswers({});
              setSubmitted(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Làm lại</span>
          </PhationButton>
        </div>
      )}

      <div className="space-y-4">
        {cp.questions.map((q, idx) => {
          const picked = answers[q.id];
          const isRight = submitted && picked === q.correctAnswer;
          const hintOpen = showHintIds.has(q.id);

          return (
            <div key={q.id} className="bg-white border border-[#e6e7eb] rounded-2xl p-5 space-y-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#14161a] text-white">
                    Câu {idx + 1}
                  </span>
                  {q.grammarTag && (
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
