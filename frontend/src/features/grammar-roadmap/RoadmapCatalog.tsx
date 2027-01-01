import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Award, CheckCircle2 } from 'lucide-react';
import { api } from '@/api/client';
import { DigitRoll, PhationButton, SpotlightCard, StaggerItem } from '@/motion/PhationPrimitives';
import { bandClass } from '@/features/grammar-roadmap/RoadmapShared';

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
        <span className="text-[#6e7687]">
          {data.stages.length} chặng mục tiêu: {data.stages.map((s) => s.targetBand).join(' · ')}
        </span>
      </div>

      {/* Stages */}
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
              const freqRaw = lesson.perTestP5 + lesson.perTestP6;
              const freqLabel =
                freqRaw <= 0
                  ? null
                  : freqRaw < 0.75
                    ? '<1 câu/đề'
                    : `~${Math.round(freqRaw)} câu/đề`;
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
                          ) : freqLabel ? (
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#525866]">
                              {freqLabel}
                            </span>
                          ) : null}
                        </div>

                        <h3 className="text-[15.5px] font-bold text-[#14161a] leading-snug">{lesson.title}</h3>
                        <p className="text-xs text-[#525866] leading-relaxed line-clamp-2">{lesson.tagline}</p>
                      </div>

                      <div className="pt-3 border-t border-[#f0f1f4] flex items-center justify-between text-xs">
                        <span className="text-[#6e7687] tabular-nums">
                          {lesson.rulesCount} quy tắc · {lesson.practiceCount} câu luyện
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
            <div
              className={`bg-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r to-white border ${
                stage.checkpoint.totalQuestions >= 30
                  ? 'border-[#fde68a] from-[#fef7e6]/70'
                  : 'border-[#c7d7fe] from-[#eef4ff]/60'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 ${
                    stage.checkpoint.totalQuestions >= 30 ? 'bg-[#b45309]' : 'bg-[#1849a9]'
                  }`}
                >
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
                <span>
                  {stage.checkpoint.passed
                    ? 'Làm lại Checkpoint'
                    : stage.checkpoint.totalQuestions >= 30
                      ? 'Làm Đề Tốt Nghiệp'
                      : 'Làm Checkpoint'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </PhationButton>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

