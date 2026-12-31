import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Grid, Highlighter, Save, Send } from 'lucide-react';
import { api } from '@/api/client';
import { getPartMeta, resolveMediaUrl, SHARED_CONSTANTS } from '@/config/shared';
import { HighlightRange, QuestionExamDto } from '@/types';
import { AudioPlayer } from '@/components/AudioPlayer';
import { InlineAudioPlayer } from '@/components/InlineAudioPlayer';
import { MOTION } from '@/motion/tokens';
import { PhationButton, SegmentedPill, SheetModal } from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';
import { ExamTimer } from '@/features/exam/components/ExamTimer';
import { ExamQuestionCard } from '@/features/exam/components/ExamQuestionCard';
import { ReadingPassagePane } from '@/features/exam/components/ReadingPassagePane';
import { DesktopAnswerSheet, MobileAnswerSheetModal } from '@/features/exam/components/ExamAnswerSheet';

const EMPTY_HIGHLIGHTS: HighlightRange[] = [];

interface LocalDraftBackup {
  answers: Record<number, string>;
  flagged: number[];
  notes: Record<number, string>;
  highlights: Record<string, HighlightRange[]>;
  elapsedSeconds: number;
}

function getDraftStorageKey(attemptId: number): string {
  return `ets-exam-draft-v1:${attemptId}`;
}

export function ExamPage() {
  const { attemptId } = useParams();
  const id = Number(attemptId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduce = useReducedMotion();
  const pushToast = useToastStore((s) => s.push);

  const { data: session, isLoading, error } = useQuery({
    queryKey: ['attempt-session', id],
    queryFn: () => api.getAttempt(id),
    enabled: Number.isFinite(id),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [highlights, setHighlights] = useState<Record<string, HighlightRange[]>>({});
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>(SHARED_CONSTANTS.highlightColors[0].hex);
  const activeHighlightColorRef = useRef(activeHighlightColor);
  useEffect(() => {
    activeHighlightColorRef.current = activeHighlightColor;
  }, [activeHighlightColor]);

  const [initialElapsed, setInitialElapsed] = useState(0);
  const elapsedRef = useRef(0);
  const [activePart, setActivePart] = useState<number>(1);
  const [openNoteQ, setOpenNoteQ] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [collapsedPassages, setCollapsedPassages] = useState<Set<number>>(new Set());

  const initializedRef = useRef(false);
  const dirtyQuestionsRef = useRef<Set<number>>(new Set());
  const highlightsDirtyRef = useRef(false);
  const stateRef = useRef({ answers, flagged, notes, highlights });
  useEffect(() => {
    stateRef.current = { answers, flagged, notes, highlights };
  }, [answers, flagged, notes, highlights]);

  // Persist lightweight recovery snapshot into sessionStorage so accidental refresh never loses last 14s
  const writeSessionBackup = useCallback(() => {
    if (!Number.isFinite(id) || !initializedRef.current) return;
    try {
      const cur = stateRef.current;
      const snapshot: LocalDraftBackup = {
        answers: cur.answers,
        flagged: Array.from(cur.flagged),
        notes: cur.notes,
        highlights: cur.highlights,
        elapsedSeconds: elapsedRef.current,
      };
      sessionStorage.setItem(getDraftStorageKey(id), JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota / private browsing errors
    }
  }, [id]);

  // Hydrate draft state on load (merging any fresher local sessionStorage backup)
  useEffect(() => {
    if (!session || initializedRef.current) return;
    if (session.status === 'SUBMITTED') {
      navigate(`/review/${session.attemptId}`, { replace: true });
      return;
    }
    initializedRef.current = true;

    let initAnswers: Record<number, string> = session.savedAnswers || {};
    let initFlagged = new Set<number>(session.flaggedQuestions || []);
    let initNotes: Record<number, string> = session.notes || {};
    let initHighlights: Record<string, HighlightRange[]> =
      (session.highlights as Record<string, HighlightRange[]>) || {};
    let initElapsed = session.elapsedSeconds || 0;

    try {
      const rawBackup = sessionStorage.getItem(getDraftStorageKey(session.attemptId));
      if (rawBackup) {
        const parsed = JSON.parse(rawBackup) as Partial<LocalDraftBackup>;
        if (parsed && typeof parsed.elapsedSeconds === 'number' && parsed.elapsedSeconds >= initElapsed) {
          if (parsed.answers) {
            for (const [k, v] of Object.entries(parsed.answers)) {
              const qn = Number(k);
              if (initAnswers[qn] !== v) dirtyQuestionsRef.current.add(qn);
            }
            initAnswers = { ...initAnswers, ...parsed.answers };
          }
          if (Array.isArray(parsed.flagged)) {
            const nextFlagged = new Set(parsed.flagged);
            nextFlagged.forEach((qn) => {
              if (!initFlagged.has(qn)) dirtyQuestionsRef.current.add(qn);
            });
            initFlagged = nextFlagged;
          }
          if (parsed.notes) {
            for (const [k, v] of Object.entries(parsed.notes)) {
              const qn = Number(k);
              if (initNotes[qn] !== v) dirtyQuestionsRef.current.add(qn);
            }
            initNotes = { ...initNotes, ...parsed.notes };
          }
          if (parsed.highlights) {
            initHighlights = parsed.highlights;
            highlightsDirtyRef.current = true;
          }
          initElapsed = parsed.elapsedSeconds;
        }
      }
    } catch {
      // Ignore corrupt backup
    }

    setAnswers(initAnswers);
    setFlagged(initFlagged);
    setNotes(initNotes);
    setHighlights(initHighlights);
    setInitialElapsed(initElapsed);
    elapsedRef.current = initElapsed;
    if (session.selectedParts?.length) {
      setActivePart(session.selectedParts[0]);
    }
  }, [session, navigate]);

  // Keep sessionStorage backup fresh whenever answers/flags/notes/highlights change
  useEffect(() => {
    if (!initializedRef.current || !session || session.status !== 'IN_PROGRESS') return;
    writeSessionBackup();
  }, [answers, flagged, notes, highlights, session, writeSessionBackup]);

  // Warn before accidental tab close / F5 while exam is active
  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS' || submitting) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      writeSessionBackup();
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [session?.status, submitting, writeSessionBackup]);

  const buildFullPayload = useCallback(() => {
    const cur = stateRef.current;
    const qNums = new Set<number>([
      ...Object.keys(cur.answers).map(Number),
      ...Array.from(cur.flagged),
      ...Object.keys(cur.notes).map(Number),
    ]);
    return {
      elapsedSeconds: elapsedRef.current,
      answers: Array.from(qNums).map((qn) => ({
        questionNumber: qn,
        selectedAnswer: cur.answers[qn] ?? null,
        flagged: cur.flagged.has(qn),
        note: cur.notes[qn] ?? undefined,
      })),
      highlights: cur.highlights,
    };
  }, []);

  const buildDirtyPayload = useCallback(() => {
    const cur = stateRef.current;
    const dirtyNums = Array.from(dirtyQuestionsRef.current);
    return {
      elapsedSeconds: elapsedRef.current,
      answers: dirtyNums.map((qn) => ({
        questionNumber: qn,
        selectedAnswer: cur.answers[qn] ?? '',
        flagged: cur.flagged.has(qn),
        note: cur.notes[qn] ?? undefined,
      })),
      highlights: highlightsDirtyRef.current ? cur.highlights : undefined,
    };
  }, []);

  const saveDraftNow = useCallback(
    async (silent = true) => {
      if (!session || session.status !== 'IN_PROGRESS') return;

      // Silent 15s auto-save skips empty round-trips when nothing changed
      if (silent && dirtyQuestionsRef.current.size === 0 && !highlightsDirtyRef.current) {
        writeSessionBackup();
        return;
      }

      const dirtySnapshot = new Set(dirtyQuestionsRef.current);
      const sentHighlights = highlightsDirtyRef.current;
      const payload = silent ? buildDirtyPayload() : buildFullPayload();

      // Clear dirty markers BEFORE awaiting network I/O so any edits made while PUT /draft
      // is in-flight remain marked dirty for the next sync cycle (restored on failure).
      dirtySnapshot.forEach((qn) => dirtyQuestionsRef.current.delete(qn));
      if (sentHighlights || !silent) {
        highlightsDirtyRef.current = false;
      }

      setSaving(true);
      try {
        await api.saveDraft(id, payload);
        setLastSavedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        if (!silent) pushToast('Đã lưu nháp bài làm', 'success');
      } catch {
        dirtySnapshot.forEach((qn) => dirtyQuestionsRef.current.add(qn));
        if (sentHighlights) {
          highlightsDirtyRef.current = true;
        }
        if (!silent) pushToast('Không thể lưu nháp lúc này', 'error');
      } finally {
        setSaving(false);
      }
    },
    [session, id, buildDirtyPayload, buildFullPayload, writeSessionBackup, pushToast]
  );

  const saveDraftRef = useRef(saveDraftNow);
  useEffect(() => {
    saveDraftRef.current = saveDraftNow;
  }, [saveDraftNow]);

  const sessionMode = session?.mode;
  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.submitAttempt(id, buildFullPayload());
      try {
        sessionStorage.removeItem(getDraftStorageKey(id));
      } catch {
        // Ignore
      }
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['analytics-activity'] });
      queryClient.invalidateQueries({ queryKey: ['tests'] });
      queryClient.removeQueries({ queryKey: ['attempt-session', id] });
      pushToast(
        sessionMode === 'FULL_TEST'
          ? 'Đã nộp bài & chấm điểm thang 990!'
          : 'Đã nộp bài luyện tập & chấm độ chính xác!',
        'success'
      );
      navigate(`/review/${id}`, { replace: true });
    } catch (e: any) {
      pushToast(e.message || 'Nộp bài thất bại', 'error');
      setSubmitting(false);
    }
  }, [submitting, id, buildFullPayload, sessionMode, queryClient, pushToast, navigate]);

  // Periodic auto-save (every 15s from shared config) — only sends dirty diff
  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS') return;
    const timer = window.setInterval(() => {
      saveDraftRef.current(true);
    }, SHARED_CONSTANTS.autosaveIntervalMs);
    return () => window.clearInterval(timer);
  }, [session?.attemptId, session?.status]);

  const questions = session?.paper.questions || [];
  const groups = session?.paper.groups || [];
  const parts = session?.selectedParts || [];

  const questionsByPart = useMemo(() => {
    const map = new Map<number, QuestionExamDto[]>();
    for (const q of questions) {
      const list = map.get(q.partNumber);
      if (list) list.push(q);
      else map.set(q.partNumber, [q]);
    }
    return map;
  }, [questions]);

  const partQuestions = useMemo(
    () => questionsByPart.get(activePart) || [],
    [questionsByPart, activePart]
  );

  const partGroups = useMemo(
    () => groups.filter((g) => g.partNumber === activePart),
    [groups, activePart]
  );

  // Stable array reference per group so memoized ReadingPassagePane never invalidates on unrelated clicks
  const groupQuestionsById = useMemo(() => {
    const map = new Map<number, QuestionExamDto[]>();
    for (const g of partGroups) {
      map.set(
        g.id,
        partQuestions.filter(
          (q) => q.groupId === g.id || (q.questionNumber >= g.questionStart && q.questionNumber <= g.questionEnd)
        )
      );
    }
    return map;
  }, [partGroups, partQuestions]);

  const answeredCount = useMemo(
    () => Object.values(answers).filter(Boolean).length,
    [answers]
  );
  const hasListening = parts.some((p) => p <= 4);

  const selectOption = useCallback((qnum: number, letter: string) => {
    dirtyQuestionsRef.current.add(qnum);
    setAnswers((prev) => (prev[qnum] === letter ? prev : { ...prev, [qnum]: letter }));
  }, []);

  const toggleFlag = useCallback((qnum: number) => {
    dirtyQuestionsRef.current.add(qnum);
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qnum)) next.delete(qnum);
      else next.add(qnum);
      return next;
    });
  }, []);

  const toggleNoteOpen = useCallback((qnum: number) => {
    setOpenNoteQ((prev) => (prev === qnum ? null : qnum));
  }, []);

  const changeNote = useCallback((qnum: number, value: string) => {
    dirtyQuestionsRef.current.add(qnum);
    setNotes((prev) => ({ ...prev, [qnum]: value }));
  }, []);

  const togglePassageCollapse = useCallback((groupId: number) => {
    setCollapsedPassages((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const handleHighlightSelection = useCallback(
    (groupId: number) => {
      const sel = window.getSelection();
      const text = sel?.toString().trim();
      if (!text || text.length < 2) {
        pushToast('Bôi đen đoạn chữ trong bài đọc trước khi bấm Highlight', 'info');
        return;
      }
      highlightsDirtyRef.current = true;
      const key = String(groupId);
      const color = activeHighlightColorRef.current;
      setHighlights((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), { id: `${Date.now()}`, text, color }],
      }));
      sel?.removeAllRanges();
    },
    [pushToast]
  );

  const handleClearGroupHighlights = useCallback((groupId: number) => {
    highlightsDirtyRef.current = true;
    setHighlights((prev) => ({ ...prev, [String(groupId)]: [] }));
  }, []);

  const jumpToQuestion = (q: QuestionExamDto) => {
    setActivePart(q.partNumber);
    setSheetOpen(false);
    setTimeout(() => {
      document.getElementById(`q-card-${q.questionNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">
        Đang tải đề thi...
      </div>
    );
  }
  if (error || !session) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-red-600 font-semibold">{(error as Error)?.message || 'Không tìm thấy phiên làm bài'}</p>
        <PhationButton onClick={() => navigate('/tests')}>Quay lại kho đề</PhationButton>
      </div>
    );
  }

  const renderCard = (q: QuestionExamDto) => (
    <ExamQuestionCard
      key={q.questionNumber}
      q={q}
      selected={answers[q.questionNumber]}
      isFlag={flagged.has(q.questionNumber)}
      note={notes[q.questionNumber] || ''}
      isNoteOpen={openNoteQ === q.questionNumber}
      reduce={reduce}
      onSelectOption={selectOption}
      onToggleFlag={toggleFlag}
      onToggleNoteOpen={toggleNoteOpen}
      onChangeNote={changeNote}
    />
  );

  const completionRatio = questions.length > 0 ? answeredCount / questions.length : 0;

  return (
    <div className="min-h-screen bg-[#fafafa] pb-24 lg:pb-12">
      {/* Sticky Exam Control Header — 2 tidy rows on narrow phones, 1 row on sm+ */}
      <div className="sticky top-14 z-30 bg-white/95 backdrop-blur-md border-b border-[#e6e7eb]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0 flex items-center justify-between sm:block gap-2">
            <h1 className="font-bold text-[#14161a] text-[13.5px] sm:text-base leading-tight truncate">
              {session.paper.test.title}
            </h1>
            <div className="text-[11.5px] sm:text-xs text-[#6e7687] flex items-center gap-1.5 sm:gap-2 sm:mt-0.5 shrink-0">
              <span className="hidden sm:inline">{session.mode === 'FULL_TEST' ? 'Full Test' : 'Practice'}</span>
              <span className="hidden sm:inline">·</span>
              <span className="font-mono font-semibold text-[#1849a9] tabular-nums">
                {answeredCount}/{questions.length} câu
              </span>
              {lastSavedAt && <span className="hidden sm:inline text-[#147a4c]">· Đã lưu {lastSavedAt}</span>}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-2.5 shrink-0">
            <ExamTimer
              initialElapsed={initialElapsed}
              timeLimitSeconds={session.timeLimitSeconds}
              running={session.status === 'IN_PROGRESS'}
              elapsedRef={elapsedRef}
              onTimeUp={handleSubmit}
            />

            <div className="flex items-center gap-1.5 sm:gap-2">
              <PhationButton
                variant="secondary"
                size="sm"
                loading={saving}
                onClick={() => saveDraftNow(false)}
                aria-label="Lưu nháp"
              >
                <Save className="w-4 h-4" />
                <span>Lưu nháp</span>
              </PhationButton>

              <PhationButton variant="primary" size="sm" onClick={() => setSubmitModalOpen(true)}>
                <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Nộp bài</span>
              </PhationButton>
            </div>
          </div>
        </div>
        {/* Hairline animated completion bar (transform scaleX only) */}
        <div className="h-[2px] w-full bg-[#f0f1f4] overflow-hidden">
          <motion.div
            className="h-full bg-[#1849a9] origin-left"
            animate={{ scaleX: completionRatio }}
            transition={
              reduce
                ? { duration: 0.1 }
                : { duration: MOTION.smallMs / 1000, ease: MOTION.enter }
            }
          />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Audio Player for Listening Parts */}
        {hasListening && (
          <AudioPlayer
            audioFullUrl={session.paper.test.audioFullUrl}
            audioPartUrls={session.paper.test.audioPartUrls}
            hasQuestionAudio={session.paper.test.hasQuestionAudio}
            activePart={activePart}
            allowSeek={true}
          />
        )}

        {/* Part Navigation Tabs — swipeable strip on mobile */}
        <SegmentedPill
          layoutId="exam-active-part"
          scrollable
          value={activePart}
          onChange={setActivePart}
          options={parts.map((p) => {
            const pQs = questionsByPart.get(p) || [];
            const pAns = pQs.filter((q) => answers[q.questionNumber]).length;
            return {
              value: p,
              label: `Part ${p}`,
              badge: `${pAns}/${pQs.length}`,
            };
          })}
        />

        {/* Main Workspace + Right Answer Sheet */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 space-y-5">
            {/* Compact Part Title + Highlighter toolbar (Part 6–7 only) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="font-bold text-[#14161a] text-sm">{getPartMeta(activePart)?.titleVi}</div>
              {activePart >= 6 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <Highlighter className="w-3.5 h-3.5 text-[#1849a9]" />
                  {SHARED_CONSTANTS.highlightColors.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveHighlightColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      aria-label={`Highlight ${c.label}`}
                      className={`w-5 h-5 rounded-full border cursor-pointer ${
                        activeHighlightColor === c.hex ? 'border-[#14161a] ring-2 ring-[#1849a9]' : 'border-[#d5d8df]'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Part 1, 2, 5: Individual Question Cards */}
            {(activePart === 1 || activePart === 2 || activePart === 5) && (
              <div className="space-y-4">{partQuestions.map(renderCard)}</div>
            )}

            {/* Part 3, 4: Grouped 3-question sets + optional graphic */}
            {(activePart === 3 || activePart === 4) && (
              <div className="space-y-6">
                {partGroups.map((g) => {
                  const gQs = groupQuestionsById.get(g.id) || [];
                  const gImg = resolveMediaUrl(g.imageUrl);
                  return (
                    <div key={g.id} className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <span className="text-sm font-extrabold text-blue-700">
                          Questions {g.questionStart}–{g.questionEnd}
                        </span>
                        <span className="text-xs text-slate-500">{g.instruction}</span>
                      </div>
                      {g.audioUrl && (
                        <InlineAudioPlayer
                          audioUrl={g.audioUrl}
                          label={`Nghe đoạn ${g.questionStart}–${g.questionEnd}`}
                        />
                      )}
                      {gImg && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex justify-center">
                          <img src={gImg} alt={`Graphic ${g.questionStart}-${g.questionEnd}`} className="max-h-80 object-contain" />
                        </div>
                      )}
                      <div className="space-y-3.5">{gQs.map(renderCard)}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Part 6, 7: Split-pane Reading Passage (memoized) + Questions (memoized) */}
            {(activePart === 6 || activePart === 7) && (
              <div className="space-y-8">
                {partGroups.map((g) => {
                  const gQs = groupQuestionsById.get(g.id) || [];
                  const gHighlights = highlights[String(g.id)] || EMPTY_HIGHLIGHTS;

                  return (
                    <div
                      key={g.id}
                      className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 xl:grid-cols-12"
                    >
                      <ReadingPassagePane
                        group={g}
                        groupQuestions={gQs}
                        highlights={gHighlights}
                        isPart7={activePart === 7}
                        collapsed={collapsedPassages.has(g.id)}
                        onHighlight={handleHighlightSelection}
                        onClearHighlights={handleClearGroupHighlights}
                        onToggleCollapse={togglePassageCollapse}
                      />

                      {/* Right Questions Pane */}
                      <div className="xl:col-span-6 p-3 sm:p-5 space-y-3.5 sm:space-y-4 xl:max-h-[75vh] xl:overflow-y-auto">
                        {gQs.map(renderCard)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Next Part Quick Footer (Desktop only — mobile/tablet uses fixed thumb bottom bar) */}
            <div className="hidden lg:flex items-center justify-between pt-2">
              {parts.indexOf(activePart) > 0 ? (
                <PhationButton
                  variant="secondary"
                  onClick={() => {
                    setActivePart(parts[parts.indexOf(activePart) - 1]);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  ← Part {parts[parts.indexOf(activePart) - 1]}
                </PhationButton>
              ) : (
                <div />
              )}

              {parts.indexOf(activePart) < parts.length - 1 ? (
                <PhationButton
                  onClick={() => {
                    setActivePart(parts[parts.indexOf(activePart) + 1]);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Sang Part {parts[parts.indexOf(activePart) + 1]} →
                </PhationButton>
              ) : (
                <PhationButton variant="success" onClick={() => setSubmitModalOpen(true)}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Hoàn thành & Nộp bài</span>
                </PhationButton>
              )}
            </div>
          </div>

          {/* Sticky Desktop Answer Sheet */}
          <DesktopAnswerSheet
            parts={parts}
            questionsByPart={questionsByPart}
            answers={answers}
            flagged={flagged}
            answeredCount={answeredCount}
            totalQuestions={questions.length}
            onJump={jumpToQuestion}
          />
        </div>
      </div>

      {/* Thumb-friendly Fixed Mobile Exam Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-lg border-t border-[#e6e7eb] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-16px_rgba(16,24,40,0.18)]">
        <div className="flex items-center justify-between gap-2 max-w-2xl mx-auto">
          <PhationButton
            variant="secondary"
            size="sm"
            className="min-h-[40px] whitespace-nowrap"
            disabled={parts.indexOf(activePart) <= 0}
            onClick={() => {
              setActivePart(parts[parts.indexOf(activePart) - 1]);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            ← Part {parts.indexOf(activePart) > 0 ? parts[parts.indexOf(activePart) - 1] : activePart}
          </PhationButton>

          <PhationButton variant="secondary" size="sm" onClick={() => setSheetOpen(true)} className="flex-1 min-h-[40px]">
            <Grid className="w-4 h-4 text-[#1849a9]" />
            <span className="tabular-nums">
              Phiếu {answeredCount}/{questions.length}
            </span>
          </PhationButton>

          {parts.indexOf(activePart) < parts.length - 1 ? (
            <PhationButton
              variant="primary"
              size="sm"
              className="min-h-[40px] whitespace-nowrap"
              onClick={() => {
                setActivePart(parts[parts.indexOf(activePart) + 1]);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              Part {parts[parts.indexOf(activePart) + 1]} →
            </PhationButton>
          ) : (
            <PhationButton variant="success" size="sm" className="min-h-[40px] whitespace-nowrap" onClick={() => setSubmitModalOpen(true)}>
              Nộp bài
            </PhationButton>
          )}
        </div>
      </div>

      {/* Mobile Answer Sheet Modal */}
      <MobileAnswerSheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        parts={parts}
        questionsByPart={questionsByPart}
        answers={answers}
        flagged={flagged}
        answeredCount={answeredCount}
        totalQuestions={questions.length}
        onJump={jumpToQuestion}
      />

      {/* Confirm Submit Modal */}
      <SheetModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        title="Xác nhận nộp bài"
        subtitle={
          session.mode === 'FULL_TEST'
            ? 'Hệ thống sẽ chấm điểm thang 990 và mở khóa lời giải chi tiết song ngữ'
            : 'Hệ thống sẽ chấm độ chính xác và mở khóa lời giải chi tiết song ngữ'
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100">
              <div className="text-2xl font-extrabold text-blue-700 tabular-nums">{answeredCount}</div>
              <div className="text-xs text-slate-600 mt-0.5">Đã trả lời</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200">
              <div className="text-2xl font-extrabold text-slate-800 tabular-nums">
                {questions.length - answeredCount}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">Chưa làm</div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-2xl font-extrabold text-amber-700 tabular-nums">{flagged.size}</div>
              <div className="text-xs text-slate-600 mt-0.5">Đang gắn cờ</div>
            </div>
          </div>

          {questions.length - answeredCount > 0 && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Bạn vẫn còn <strong>{questions.length - answeredCount} câu chưa chọn đáp án</strong>. Bạn có chắc muốn nộp bài ngay bây giờ không?
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <PhationButton variant="secondary" onClick={() => setSubmitModalOpen(false)}>
              Tiếp tục làm bài
            </PhationButton>
            <PhationButton variant="primary" loading={submitting} onClick={handleSubmit}>
              <Send className="w-4 h-4" />
              <span>Nộp bài & Chấm điểm</span>
            </PhationButton>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
