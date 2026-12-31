import { memo, type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Grid,
  Highlighter,
  Save,
  Send,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { api } from '@/api/client';
import { getPartMeta, resolveMediaUrl, SHARED_CONSTANTS } from '@/config/shared';
import { GroupExamDto, HighlightRange, QuestionExamDto } from '@/types';
import { AudioPlayer } from '@/components/AudioPlayer';
import { InlineAudioPlayer } from '@/components/InlineAudioPlayer';
import { MOTION } from '@/motion/tokens';
import { DigitRoll, PhationButton, SegmentedPill, SheetModal } from '@/motion/PhationPrimitives';
import { useToastStore } from '@/store/useToastStore';
import { extractClosestMeaningTerms, renderPassageText } from '@/utils/passageHighlight';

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

function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Isolated wall-clock timer based on Date.now() so:
 * 1) Ticking never re-renders 200 question cards or Part 7 passages.
 * 2) Switching tabs or locking a phone screen never causes timer drift.
 */
const ExamTimer = memo(function ExamTimer({
  initialElapsed,
  timeLimitSeconds,
  running,
  elapsedRef,
  onTimeUp,
}: {
  initialElapsed: number;
  timeLimitSeconds: number;
  running: boolean;
  elapsedRef: MutableRefObject<number>;
  onTimeUp: () => void;
}) {
  const [elapsed, setElapsed] = useState(initialElapsed);
  const baseElapsedRef = useRef(initialElapsed);
  const wallStartRef = useRef(Date.now());
  const firedTimeUpRef = useRef(false);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  useEffect(() => {
    baseElapsedRef.current = initialElapsed;
    wallStartRef.current = Date.now();
    elapsedRef.current = initialElapsed;
    firedTimeUpRef.current = false;
    setElapsed(initialElapsed);
  }, [initialElapsed, elapsedRef]);

  useEffect(() => {
    if (!running) return;
    wallStartRef.current = Date.now();
    baseElapsedRef.current = elapsedRef.current;

    const syncNow = () => {
      const next = baseElapsedRef.current + Math.max(0, Math.floor((Date.now() - wallStartRef.current) / 1000));
      elapsedRef.current = next;
      setElapsed(next);
      if (timeLimitSeconds > 0 && next >= timeLimitSeconds && !firedTimeUpRef.current) {
        firedTimeUpRef.current = true;
        onTimeUpRef.current();
      }
    };

    const timer = window.setInterval(syncNow, 1000);
    const onVisible = () => {
      if (!document.hidden) syncNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running, timeLimitSeconds, elapsedRef]);

  const remainingSec = timeLimitSeconds > 0 ? Math.max(0, timeLimitSeconds - elapsed) : null;
  const isTimeLow = remainingSec !== null && remainingSec <= 300;

  return (
    <div
      className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 sm:gap-2 tabular-nums ${
        isTimeLow
          ? 'bg-[#fdecec] border-[#f5b4b0] text-[#c4332b]'
          : 'bg-[#f2f3f5] border-[#e6e7eb] text-[#14161a]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      <DigitRoll value={formatClock(remainingSec !== null ? remainingSec : elapsed)} />
    </div>
  );
});

const ExamQuestionCard = memo(function ExamQuestionCard({
  q,
  selected,
  isFlag,
  note,
  isNoteOpen,
  reduce,
  onSelectOption,
  onToggleFlag,
  onToggleNoteOpen,
  onChangeNote,
}: {
  q: QuestionExamDto;
  selected?: string;
  isFlag: boolean;
  note: string;
  isNoteOpen: boolean;
  reduce: boolean | null;
  onSelectOption: (qnum: number, letter: string) => void;
  onToggleFlag: (qnum: number) => void;
  onToggleNoteOpen: (qnum: number) => void;
  onChangeNote: (qnum: number, value: string) => void;
}) {
  const optLetters = q.partNumber === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
  const imgUrl = resolveMediaUrl(q.imageUrl);

  return (
    <div
      id={`q-card-${q.questionNumber}`}
      className={`bg-white border rounded-2xl p-4 sm:p-5 transition-colors ${
        selected ? 'border-[#c7d7fe] shadow-[0_1px_2px_rgba(24,73,169,0.06)]' : 'border-[#e6e7eb]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 flex-1">
          <span
            className={`w-8 h-8 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums transition-colors ${
              selected ? 'bg-[#14161a] text-white' : 'bg-[#f2f3f5] text-[#525866]'
            }`}
          >
            {q.questionNumber}
          </span>
          <div className="text-sm sm:text-[15px] font-semibold text-[#14161a] leading-relaxed pt-1">
            {q.questionText ||
              (q.partNumber === 1
                ? 'Nghe 4 câu mô tả và chọn đáp án đúng với bức ảnh.'
                : q.partNumber === 2
                ? 'Nghe câu hỏi và chọn câu phản hồi phù hợp nhất (A, B, C).'
                : `Chọn đáp án cho chỗ trống [${q.questionNumber}]`)}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFlag(q.questionNumber)}
            title="Đánh dấu xem lại"
            aria-label={`Đánh dấu câu ${q.questionNumber}`}
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              isFlag ? 'bg-amber-100 text-amber-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <Flag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleNoteOpen(q.questionNumber)}
            title="Ghi chú câu hỏi"
            aria-label={`Ghi chú câu ${q.questionNumber}`}
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              note
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <StickyNote className="w-4 h-4" />
          </button>
        </div>
      </div>

      {q.partNumber <= 2 && q.audioUrl && (
        <div className="mt-3">
          <InlineAudioPlayer audioUrl={q.audioUrl} label={`Nghe câu ${q.questionNumber}`} compact />
        </div>
      )}

      {imgUrl && (
        <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex justify-center">
          <img
            src={imgUrl}
            alt={`TOEIC Question ${q.questionNumber}`}
            loading="lazy"
            className="max-h-[340px] object-contain"
          />
        </div>
      )}

      <div
        className={`mt-3.5 grid gap-2 ${
          q.partNumber === 2 ? 'grid-cols-3' : q.partNumber === 1 ? 'grid-cols-4' : 'grid-cols-1'
        }`}
      >
        {optLetters.map((letter) => {
          const active = selected === letter;
          const optText = q.options?.[letter];
          return (
            <motion.button
              key={letter}
              type="button"
              whileTap={
                reduce
                  ? undefined
                  : { scale: 0.985, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
              }
              onClick={() => onSelectOption(q.questionNumber, letter)}
              className={`text-left ${
                q.partNumber <= 2 ? 'px-2 sm:px-3.5 justify-center' : 'px-3 sm:px-3.5 items-start'
              } py-3 sm:py-2.5 min-h-[46px] sm:min-h-0 rounded-xl border text-sm flex items-center gap-2.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#eef4ff] border-[#1849a9] text-[#14161a] font-semibold ring-1 ring-[#1849a9]'
                  : 'bg-white border-[#e6e7eb] text-[#272b33] hover:bg-[#fafafa] hover:border-[#cfd4de]'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 transition-colors ${
                  active ? 'bg-[#1849a9] text-white' : 'bg-[#f2f3f5] text-[#525866]'
                }`}
              >
                {letter}
              </span>
              {optText && <span className="leading-snug pt-0.5">{optText}</span>}
            </motion.button>
          );
        })}
      </div>

      {isNoteOpen && (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <textarea
            rows={2}
            value={note}
            onChange={(e) => onChangeNote(q.questionNumber, e.target.value)}
            placeholder="Ghi chú nhanh cho câu hỏi này..."
            className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}
    </div>
  );
});

/**
 * Memoized Part 6/7 passage pane so clicking answers on the right never re-parses
 * or re-renders highlighted passages on the left (keeps Part 7 locked at 60fps).
 */
const ReadingPassagePane = memo(function ReadingPassagePane({
  group,
  groupQuestions,
  highlights,
  isPart7,
  collapsed,
  onHighlight,
  onClearHighlights,
  onToggleCollapse,
}: {
  group: GroupExamDto;
  groupQuestions: QuestionExamDto[];
  highlights: HighlightRange[];
  isPart7: boolean;
  collapsed: boolean;
  onHighlight: (groupId: number) => void;
  onClearHighlights: (groupId: number) => void;
  onToggleCollapse: (groupId: number) => void;
}) {
  const focusTerms = useMemo(
    () => (isPart7 ? extractClosestMeaningTerms(groupQuestions) : []),
    [isPart7, groupQuestions]
  );

  const passages = useMemo(
    () => (group.passageEn || '').split('\n---\n').filter((p) => p.trim()),
    [group.passageEn]
  );

  return (
    <div className="xl:col-span-6 flex flex-col bg-[#fafafa] border-b xl:border-b-0 xl:border-r border-[#e6e7eb] xl:max-h-[75vh]">
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 sm:py-3 bg-[#fafafa] border-b border-[#e6e7eb]">
        <span className="text-xs font-bold text-[#1849a9] truncate">
          {group.instruction || `Questions ${group.questionStart}–${group.questionEnd}`}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onHighlight(group.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#e6e7eb] text-xs font-semibold text-[#14161a] hover:border-[#1849a9] cursor-pointer"
          >
            <Highlighter className="w-3.5 h-3.5 text-[#b45309]" />
            <span>Highlight</span>
          </button>
          {highlights.length > 0 && (
            <button
              type="button"
              onClick={() => onClearHighlights(group.id)}
              title="Xóa highlight đoạn này"
              className="p-1.5 rounded-lg text-[#6e7687] hover:text-[#c4332b] hover:bg-[#fdecec] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleCollapse(group.id)}
            className="xl:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-[#e6e7eb] text-xs font-semibold text-[#525866] cursor-pointer"
          >
            {collapsed ? (
              <>
                <span>Mở bài</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <span>Thu gọn</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="flex-1 min-h-0 p-3 sm:p-5 space-y-3 sm:space-y-4 max-h-[46dvh] xl:max-h-none overflow-y-auto overscroll-contain">
          {passages.map((pText, idx) => (
            <div
              key={idx}
              className="bg-white border border-[#e6e7eb] rounded-xl p-3.5 sm:p-5 text-[14px] leading-7 text-[#14161a] shadow-2xs break-words"
            >
              {passages.length > 1 && (
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#1849a9] mb-2">
                  Đoạn văn {idx + 1}
                </div>
              )}
              {renderPassageText(pText, highlights, focusTerms)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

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
  activeHighlightColorRef.current = activeHighlightColor;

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
  stateRef.current = { answers, flagged, notes, highlights };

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
  saveDraftRef.current = saveDraftNow;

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
        session?.mode === 'FULL_TEST'
          ? 'Đã nộp bài & chấm điểm thang 990!'
          : 'Đã nộp bài luyện tập & chấm độ chính xác!',
        'success'
      );
      navigate(`/review/${id}`, { replace: true });
    } catch (e: any) {
      pushToast(e.message || 'Nộp bài thất bại', 'error');
      setSubmitting(false);
    }
  }, [submitting, id, buildFullPayload, session?.mode, queryClient, pushToast, navigate]);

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
          <aside className="hidden lg:block lg:col-span-3 sticky top-36 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs max-h-[calc(100vh-10rem)] overflow-y-auto">
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
              <span className="font-bold text-slate-900 text-sm">Phiếu trả lời</span>
              <span className="text-xs font-bold text-blue-700 tabular-nums">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="space-y-4">
              {parts.map((p) => {
                const pQs = questionsByPart.get(p) || [];
                return (
                  <div key={p}>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Part {p}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {pQs.map((q) => {
                        const ans = answers[q.questionNumber];
                        const isFlag = flagged.has(q.questionNumber);
                        return (
                          <button
                            key={q.questionNumber}
                            type="button"
                            onClick={() => jumpToQuestion(q)}
                            className={`relative h-8 rounded-lg text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
                              ans
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                            }`}
                          >
                            {q.questionNumber}
                            {isFlag && (
                              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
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
      <SheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={`Phiếu trả lời (${answeredCount}/${questions.length})`}
      >
        <div className="space-y-4">
          {parts.map((p) => {
            const pQs = questionsByPart.get(p) || [];
            return (
              <div key={p}>
                <div className="text-xs font-bold text-slate-500 mb-2">Part {p}</div>
                <div className="grid grid-cols-6 gap-2">
                  {pQs.map((q) => {
                    const ans = answers[q.questionNumber];
                    const isFlag = flagged.has(q.questionNumber);
                    return (
                      <button
                        key={q.questionNumber}
                        type="button"
                        onClick={() => jumpToQuestion(q)}
                        className={`relative h-9 rounded-lg text-xs font-bold tabular-nums border cursor-pointer ${
                          ans
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {q.questionNumber}
                        {isFlag && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </SheetModal>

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
