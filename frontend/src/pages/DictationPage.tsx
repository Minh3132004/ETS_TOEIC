import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Keyboard,
  Languages,
  Lightbulb,
  ListChecks,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { resolveMediaUrl, SHARED_CONSTANTS } from '@/config/shared';
import { DictationBlank, DictationSegmentDto, DictationTestSummaryDto } from '@/types';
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

type DictationMode = 'FILL_BLANK' | 'FULL_TYPING';

const SPEEDS = [0.75, 0.9, 1, 1.15, 1.25];

function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'-]/g, '')
    .replace(/^[-']+|[-']+$/g, '');
}

function tokenizeSentence(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

interface DiffWord {
  expected: string;
  matched: boolean;
  typed?: string;
}

function gradeFullTyping(expectedText: string, typedText: string): { words: DiffWord[]; accuracy: number } {
  const expTokens = tokenizeSentence(expectedText);
  const expNorm = expTokens.map(normalizeWord);
  const gotTokens = tokenizeSentence(typedText);
  const gotNorm = gotTokens.map(normalizeWord);

  // Classic LCS alignment on normalized words so skipping one word doesn't cascade-fail the rest
  const n = expNorm.length;
  const m = gotNorm.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (expNorm[i] && expNorm[i] === gotNorm[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedIdx = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (expNorm[i] && expNorm[i] === gotNorm[j]) {
      matchedIdx.add(i);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  const words: DiffWord[] = expTokens.map((w, idx) => ({
    expected: w,
    matched: !expNorm[idx] || matchedIdx.has(idx),
  }));
  const meaningful = expNorm.filter(Boolean).length;
  const correct = words.filter((w, idx) => expNorm[idx] && w.matched).length;
  const accuracy = meaningful > 0 ? Math.round((correct / meaningful) * 100) : 100;
  return { words, accuracy };
}

interface TextPart {
  type: 'text' | 'blank';
  content: string;
  blankIndex?: number;
}

function buildBlankParts(textEn: string, blanks: DictationBlank[]): TextPart[] {
  if (!blanks || blanks.length === 0) {
    return [{ type: 'text', content: textEn }];
  }
  const sorted = [...blanks]
    .filter((b) => typeof b.start === 'number' && typeof b.end === 'number' && b.end > b.start && b.end <= textEn.length)
    .sort((a, b) => a.start - b.start);

  const parts: TextPart[] = [];
  let cursor = 0;
  let bIdx = 0;
  for (const b of sorted) {
    if (b.start < cursor) continue;
    if (b.start > cursor) {
      parts.push({ type: 'text', content: textEn.slice(cursor, b.start) });
    }
    parts.push({ type: 'blank', content: b.word || textEn.slice(b.start, b.end), blankIndex: bIdx++ });
    cursor = b.end;
  }
  if (cursor < textEn.length) {
    parts.push({ type: 'text', content: textEn.slice(cursor) });
  }
  return parts;
}

function speakWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US';
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore speech errors
  }
}

function DictationCatalogView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialYear = searchParams.get('year') ? Number(searchParams.get('year')) : 0;
  const [year, setYear] = useState<number>(initialYear);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ['dictation-tests', year || 'all'],
    queryFn: () => api.getDictationTests(year || undefined),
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Nghe chép chính tả</h1>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#1849a9]">
              <DigitRoll value={filtered.length} /> bộ đề
            </span>
          </div>
          <p className="text-sm text-[#525866]">
            Nghe chép từng câu Part 1–4 với 2 chế độ: điền từ hoặc chép cả câu.
          </p>
        </div>

        <div className="relative w-full md:w-44">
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

      <SegmentedPill
        layoutId="dictation-year-filter"
        scrollable
        options={yearOptions}
        value={year}
        onChange={handleSelectYear}
      />

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-[#eceef2] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center text-[#525866]">
          Chưa có bộ đề nghe chép khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {pagedTests.map((t: DictationTestSummaryDto, idx: number) => {
            const fillPct = t.totalSegments > 0 ? Math.round((t.completedFillBlank / t.totalSegments) * 100) : 0;
            const fullPct = t.totalSegments > 0 ? Math.round((t.completedFullTyping / t.totalSegments) * 100) : 0;
            return (
              <StaggerItem key={t.testId} index={Math.min(idx, 10)}>
                <SpotlightCard className="h-full">
                  <div className="h-full p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#f2f3f5] text-[#14161a]">
                          TOEIC {t.year}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1849a9] tabular-nums">
                          <Headphones className="w-3.5 h-3.5" />
                          {t.totalSegments} câu thoại
                        </span>
                      </div>

                      <h3 className="text-[16px] font-bold text-[#14161a] mt-3 leading-snug">
                        {t.title.replace(/^ETS\s+/i, '')}
                      </h3>

                      <div className="mt-3.5 space-y-2 text-[11.5px]">
                        <div>
                          <div className="flex justify-between text-[#525866] mb-1 tabular-nums">
                            <span>Bản thường (Điền từ)</span>
                            <span className="font-mono font-semibold text-[#14161a]">
                              {t.completedFillBlank}/{t.totalSegments} ({fillPct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
                            <div
                              className="h-full bg-[#1849a9] origin-left rounded-full"
                              style={{ transform: `scaleX(${Math.max(fillPct / 100, 0.02)})` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[#525866] mb-1 tabular-nums">
                            <span>Bản khó (Chép cả câu)</span>
                            <span className="font-mono font-semibold text-[#147a4c]">
                              {t.completedFullTyping}/{t.totalSegments} ({fullPct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
                            <div
                              className="h-full bg-[#147a4c] origin-left rounded-full"
                              style={{ transform: `scaleX(${Math.max(fullPct / 100, 0.02)})` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#f0f1f4] flex items-center justify-end">
                      <PhationButton size="sm" variant="primary" onClick={() => navigate(`/dictation/${t.slug}`)}>
                        <Keyboard className="w-3.5 h-3.5" />
                        <span>Luyện nghe chép</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </PhationButton>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </div>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
          pageSizeOptions={[12, 24, 48]}
          onPageSizeChange={setPageSize}
          itemLabel="đề nghe chép"
        />
        </div>
      )}
    </div>
  );
}

function DictationStudioView({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduce = useReducedMotion();
  const pushToast = useToastStore((s) => s.push);

  const [activePart, setActivePart] = useState<number>(1);
  const [mode, setMode] = useState<DictationMode>('FILL_BLANK');
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [uncompletedOnly, setUncompletedOnly] = useState(false);
  const [navModalOpen, setNavModalOpen] = useState(false);

  // Audio state
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [loop, setLoop] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [rate, setRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Answer state
  const [blankValues, setBlankValues] = useState<string[]>([]);
  const [typedSentence, setTypedSentence] = useState('');
  const [checked, setChecked] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [showVi, setShowVi] = useState(true);
  const [lastAccuracy, setLastAccuracy] = useState<number | null>(null);
  const [diffWords, setDiffWords] = useState<DiffWord[]>([]);
  const [localDone, setLocalDone] = useState<Record<string, boolean>>({});
  const blankInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const typingRef = useRef<HTMLTextAreaElement | null>(null);

  const { data: detail, isLoading, error } = useQuery({
    queryKey: ['dictation-detail', slug, activePart],
    queryFn: () => api.getDictationTest(slug, activePart),
    refetchOnWindowFocus: false,
  });

  const segments = useMemo(() => {
    const raw = detail?.segments || [];
    if (!uncompletedOnly) return raw;
    return raw.filter((s) => {
      const doneKey = `${s.id}:${mode}`;
      const isDone =
        localDone[doneKey] ?? (mode === 'FILL_BLANK' ? s.completedFillBlank : s.completedFullTyping);
      return !isDone;
    });
  }, [detail, uncompletedOnly, localDone, mode]);

  const current: DictationSegmentDto | undefined = segments[currentIdx] || segments[0];

  const effectiveMode: DictationMode = useMemo(() => {
    if (!current) return mode;
    if (mode === 'FILL_BLANK' && (!current.blanks || current.blanks.length === 0)) {
      return 'FULL_TYPING';
    }
    return mode;
  }, [current, mode]);

  const blankParts = useMemo(
    () => (current ? buildBlankParts(current.textEn, current.blanks || []) : []),
    [current]
  );

  const expectedBlanks = useMemo(
    () => blankParts.filter((p) => p.type === 'blank').map((p) => p.content),
    [blankParts]
  );

  // Reset exercise state when segment / part / mode changes
  useEffect(() => {
    if (!current) return;
    setBlankValues(new Array(expectedBlanks.length).fill(''));
    setTypedSentence('');
    setChecked(false);
    setShowAnswer(false);
    setLastAccuracy(null);
    setDiffWords([]);
    blankInputRefs.current = [];
  }, [current?.id, effectiveMode, expectedBlanks.length]);

  useEffect(() => {
    setCurrentIdx(0);
  }, [activePart, uncompletedOnly]);

  const audioSrc = resolveMediaUrl(current?.audioUrl);
  const autoPlayRef = useRef(autoPlay);
  const rateRef = useRef(rate);
  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);
  useEffect(() => {
    rateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  const playFromStart = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    el.currentTime = 0;
    el.playbackRate = rateRef.current;
    el.play().catch(() => setPlaying(false));
  }, [audioSrc]);

  // Load new segment audio cleanly on the persistent <audio> element & auto-play if enabled
  useEffect(() => {
    const el = audioRef.current;
    setPlaying(false);
    setBuffering(false);
    setAudioError(false);
    setCurrentTime(0);
    setDuration(0);
    if (!el) return;
    el.pause();
    if (!audioSrc) {
      el.removeAttribute('src');
      el.load();
      return;
    }
    el.src = audioSrc;
    el.load();
    el.playbackRate = rateRef.current;
    if (autoPlayRef.current) {
      setBuffering(true);
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setPlaying(false);
          setBuffering(false);
        });
      }
    }
  }, [audioSrc]);

  // Silently preload the next segment's audio while learner types current sentence (instant playback on Next)
  const nextAudioSrc = resolveMediaUrl(segments[currentIdx + 1]?.audioUrl);
  useEffect(() => {
    if (!nextAudioSrc || typeof window === 'undefined') return;
    const preloader = new Audio();
    preloader.preload = 'auto';
    preloader.src = nextAudioSrc;
    return () => {
      preloader.removeAttribute('src');
      preloader.load();
    };
  }, [nextAudioSrc]);

  const retryAudio = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    setAudioError(false);
    setBuffering(true);
    el.src = audioSrc;
    el.load();
    el.playbackRate = rateRef.current;
    el.play().catch(() => {
      setBuffering(false);
      setAudioError(true);
    });
  }, [audioSrc]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    if (el.paused) {
      el.playbackRate = rateRef.current;
      el.play().catch(() => setPlaying(false));
    } else {
      el.pause();
    }
  }, [audioSrc]);

  const goNext = useCallback(() => {
    if (currentIdx < segments.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else if (activePart < 4) {
      setActivePart((p) => p + 1);
      setCurrentIdx(0);
      pushToast(`Đã chuyển sang Part ${activePart + 1}`, 'info');
    } else {
      pushToast('Bạn đã hoàn thành toàn bộ các câu trong đề này!', 'success');
    }
  }, [currentIdx, segments.length, activePart, pushToast]);

  const goPrev = useCallback(() => {
    if (currentIdx > 0) setCurrentIdx((i) => i - 1);
  }, [currentIdx]);

  // Global keyboard shortcuts for fast dictation flow
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.code === 'Space') || (e.altKey && e.key.toLowerCase() === 'r')) {
        e.preventDefault();
        playFromStart();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playFromStart, goNext, goPrev]);

  const handleCheck = useCallback(async () => {
    if (!current) return;
    let accuracy = 0;
    let answerSnapshot = '';

    if (effectiveMode === 'FILL_BLANK') {
      const total = expectedBlanks.length;
      let correct = 0;
      expectedBlanks.forEach((exp, idx) => {
        if (normalizeWord(blankValues[idx] || '') === normalizeWord(exp)) {
          correct++;
        }
      });
      accuracy = total > 0 ? Math.round((correct / total) * 100) : 100;
      answerSnapshot = blankValues.join(' | ');
    } else {
      const res = gradeFullTyping(current.textEn, typedSentence);
      setDiffWords(res.words);
      accuracy = res.accuracy;
      answerSnapshot = typedSentence.trim();
    }

    setLastAccuracy(accuracy);
    setChecked(true);
    const completed = accuracy >= 80;
    if (completed) {
      setLocalDone((prev) => ({ ...prev, [`${current.id}:${mode}`]: true }));
    }

    try {
      await api.saveDictationProgress({
        segmentId: current.id,
        mode,
        completed,
        accuracyPercent: accuracy,
        lastAnswer: answerSnapshot,
      });
      queryClient.invalidateQueries({ queryKey: ['dictation-tests'] });
    } catch {
      // Guest without token or offline: still keep local session feedback smoothly
    }
  }, [current, effectiveMode, expectedBlanks, blankValues, typedSentence, mode, queryClient]);

  const handleHint = () => {
    if (!current) return;
    if (effectiveMode === 'FILL_BLANK') {
      const firstMissing = expectedBlanks.findIndex(
        (exp, idx) => normalizeWord(blankValues[idx] || '') !== normalizeWord(exp)
      );
      if (firstMissing === -1) return;
      const target = expectedBlanks[firstMissing];
      const cur = blankValues[firstMissing] || '';
      const nextVal = cur.length < 1 ? target.slice(0, Math.min(2, target.length)) : target;
      setBlankValues((prev) => {
        const copy = [...prev];
        copy[firstMissing] = nextVal;
        return copy;
      });
      blankInputRefs.current[firstMissing]?.focus();
    } else {
      const expWords = tokenizeSentence(current.textEn);
      const curWords = tokenizeSentence(typedSentence);
      if (curWords.length < expWords.length) {
        const nextWord = expWords[curWords.length];
        setTypedSentence((prev) => (prev.trim() ? `${prev.trim()} ${nextWord} ` : `${nextWord} `));
        typingRef.current?.focus();
      }
    }
  };

  // Group segments by questionStart for compact Navigator
  const groupedNav = useMemo(() => {
    const map = new Map<string, { title: string; items: { seg: DictationSegmentDto; idx: number }[] }>();
    segments.forEach((seg, idx) => {
      const key = seg.questionStart === seg.questionEnd ? `${seg.questionStart}` : `${seg.questionStart}–${seg.questionEnd}`;
      if (!map.has(key)) {
        map.set(key, { title: `Câu ${key}`, items: [] });
      }
      map.get(key)!.items.push({ seg, idx });
    });
    return Array.from(map.values());
  }, [segments]);

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-[#525866]">
        Đang tải dữ liệu nghe chép chính tả...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[#c4332b] font-semibold">{(error as Error)?.message || 'Không tìm thấy đề nghe chép'}</p>
        <PhationButton onClick={() => navigate('/dictation')}>Quay lại danh sách Nghe chép</PhationButton>
      </div>
    );
  }

  const partCounts = detail.partSegmentCounts || {};
  const completedInPart = (detail.segments || []).filter((s) => {
    const key = `${s.id}:${mode}`;
    return localDone[key] ?? (mode === 'FILL_BLANK' ? s.completedFillBlank : s.completedFullTyping);
  }).length;
  const totalInPart = (detail.segments || []).length;
  const currentImg = resolveMediaUrl(current?.imageUrl);
  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Studio Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/dictation"
              className="w-9 h-9 rounded-xl bg-white border border-[#e6e7eb] hover:border-[#cfd4de] flex items-center justify-center text-[#525866] hover:text-[#14161a] shrink-0"
              aria-label="Quay lại danh sách nghe chép"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-extrabold text-[#14161a] truncate">
                Nghe chép · {detail.title.replace(/^ETS\s+/i, '')}
              </h1>
              <div className="text-xs text-[#6e7687] tabular-nums">
                Part {activePart}: đã đạt <strong className="text-[#147a4c]">{completedInPart}/{totalInPart}</strong> câu
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setNavModalOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white border border-[#e6e7eb] text-xs font-semibold text-[#14161a] cursor-pointer shrink-0 tabular-nums"
          >
            <ListChecks className="w-4 h-4 text-[#1849a9]" />
            <span>
              {currentIdx + 1}/{segments.length}
            </span>
          </button>
        </div>

        <SegmentedPill
          layoutId="dictation-mode-pill"
          scrollable
          className="w-full sm:w-auto"
          value={mode}
          onChange={(m) => setMode(m)}
          options={[
            { value: 'FILL_BLANK' as DictationMode, label: 'Bản thường (Điền từ)' },
            { value: 'FULL_TYPING' as DictationMode, label: 'Bản khó (Chép cả câu)' },
          ]}
        />
      </div>

      {/* Part Tabs */}
      <SegmentedPill
        layoutId="dictation-part-tabs"
        scrollable
        value={activePart}
        onChange={setActivePart}
        options={[1, 2, 3, 4].map((p) => ({
          value: p,
          label: `Part ${p}`,
          badge: partCounts[String(p)] || 0,
        }))}
      />

      {/* Persistent single <audio> element outside AnimatePresence so segment transitions never desync play/pause */}
      <audio
        ref={audioRef}
        loop={loop}
        preload="auto"
        onPlay={() => {
          setPlaying(true);
          setAudioError(false);
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onEnded={() => {
          setBuffering(false);
          if (!loop) setPlaying(false);
        }}
        onError={() => {
          setPlaying(false);
          setBuffering(false);
          if (audioSrc) setAudioError(true);
        }}
        onAbort={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      {!current ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center space-y-3">
          <CheckCircle2 className="w-10 h-10 text-[#147a4c] mx-auto" />
          <p className="font-bold text-[#14161a]">
            {uncompletedOnly ? 'Bạn đã hoàn thành hết các câu trong Part này!' : 'Part này chưa có dữ liệu câu thoại.'}
          </p>
          {uncompletedOnly && (
            <PhationButton variant="secondary" size="sm" onClick={() => setUncompletedOnly(false)}>
              Hiện lại tất cả câu
            </PhationButton>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Practice Workspace */}
          <div className="lg:col-span-8 space-y-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.id}-${effectiveMode}`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={
                  reduce
                    ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                    : { opacity: 1, y: 0, transition: { duration: MOTION.smallMs / 1000, ease: MOTION.enter } }
                }
                exit={
                  reduce
                    ? { opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                    : { opacity: 0, y: -6, transition: { duration: 0.16, ease: MOTION.exit } }
                }
                className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-6 shadow-[0_12px_32px_-24px_rgba(16,24,40,0.16)] space-y-4 sm:space-y-5"
              >
                {/* Segment Metadata Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#f0f1f4]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#14161a] text-white font-mono text-xs font-semibold">
                      Part {current.partNumber} ·{' '}
                      {current.questionStart === current.questionEnd
                        ? `Câu ${current.questionStart}`
                        : `Câu ${current.questionStart}–${current.questionEnd}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {(localDone[`${current.id}:${mode}`] ??
                      (mode === 'FILL_BLANK' ? current.completedFillBlank : current.completedFullTyping)) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e9f7ee] text-[#147a4c] text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã hoàn thành
                      </span>
                    )}
                  </div>
                </div>

                {/* Audio Controls Bar — crisp 2-row layout on phones, single row on sm+ */}
                <div className="rounded-xl bg-[#fafafa] border border-[#e6e7eb] p-3 sm:p-3.5 space-y-2.5 sm:space-y-0">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <motion.button
                        type="button"
                        onClick={audioError ? retryAudio : togglePlay}
                        whileTap={
                          reduce
                            ? undefined
                            : { scale: 0.92, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                        }
                        className={`w-11 h-11 sm:w-10 sm:h-10 rounded-full text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs ${
                          audioError ? 'bg-[#c4332b] hover:bg-[#a62922]' : 'bg-[#1849a9] hover:bg-[#143b8a]'
                        }`}
                        aria-label={audioError ? 'Thử tải lại âm thanh' : playing ? 'Tạm dừng' : 'Phát câu này'}
                      >
                        {buffering ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : audioError ? (
                          <RefreshCw className="w-4 h-4" />
                        ) : playing ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ml-0.5" />
                        )}
                      </motion.button>

                      <button
                        type="button"
                        onClick={playFromStart}
                        title="Nghe lại từ đầu (Ctrl+Space hoặc Alt+R)"
                        className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-white border border-[#e6e7eb] hover:border-[#cfd4de] text-xs font-semibold text-[#14161a] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Nghe lại</span>
                      </button>

                      <div className="flex-1 min-w-[60px] h-1.5 rounded-full bg-[#e6e7eb] overflow-hidden">
                        <div
                          className="h-full bg-[#1849a9] origin-left"
                          style={{ transform: `scaleX(${progressRatio})` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#eceef2] shrink-0">
                      <button
                        type="button"
                        onClick={() => setRate((r) => SPEEDS[(SPEEDS.indexOf(r) + 1) % SPEEDS.length])}
                        className="flex-1 sm:flex-none px-2.5 py-2 sm:py-1.5 rounded-lg bg-white border border-[#e6e7eb] text-xs font-mono font-semibold text-[#14161a] cursor-pointer tabular-nums text-center"
                        title="Tốc độ phát"
                      >
                        {rate}x
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoop((v) => !v)}
                        className={`flex-1 sm:flex-none justify-center px-2.5 py-2 sm:py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          loop
                            ? 'bg-[#eef4ff] border-[#1849a9] text-[#1849a9]'
                            : 'bg-white border-[#e6e7eb] text-[#525866]'
                        }`}
                        title="Lặp lại câu hiện tại"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Lặp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoPlay((v) => !v)}
                        className={`flex-1 sm:flex-none px-2.5 py-2 sm:py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors text-center ${
                          autoPlay
                            ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#147a4c]'
                            : 'bg-white border-[#e6e7eb] text-[#525866]'
                        }`}
                        title="Tự phát khi chuyển câu"
                      >
                        Tự phát
                      </button>
                    </div>
                  </div>
                  {audioError && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#fdecec] border border-[#f5b4b0] text-xs text-[#991b1b]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        Không tải được audio câu này do mạng gián đoạn.
                      </span>
                      <button
                        type="button"
                        onClick={retryAudio}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#f5b4b0] font-semibold hover:bg-[#fff5f5] cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Optional Part 1 Photo / Part 3-4 Graphic */}
                {currentImg && (
                  <div className="rounded-xl border border-[#e6e7eb] bg-[#fafafa] p-2.5 flex justify-center">
                    <img
                      src={currentImg}
                      alt={`Visual Q${current.questionStart}`}
                      className="max-h-56 object-contain rounded-lg"
                    />
                  </div>
                )}

                {/* Exercise Area: Mode 1 (Fill Blanks) vs Mode 2 (Full Typing) */}
                {effectiveMode === 'FILL_BLANK' ? (
                  <div className="p-4 sm:p-5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] text-[16px] sm:text-[17px] leading-[2.4] text-[#14161a] font-medium">
                    {blankParts.map((part, pIdx) => {
                      if (part.type === 'text') {
                        return <span key={pIdx}>{part.content}</span>;
                      }
                      const bIdx = part.blankIndex!;
                      const val = blankValues[bIdx] || '';
                      const isRight = checked && normalizeWord(val) === normalizeWord(part.content);
                      const isWrong = checked && !isRight;
                      const widthCh = Math.max(part.content.length + 2, 7);

                      return (
                        <span key={pIdx} className="inline-flex flex-col items-center align-baseline mx-1">
                          <input
                            ref={(el) => {
                              blankInputRefs.current[bIdx] = el;
                            }}
                            type="text"
                            autoComplete="off"
                            spellCheck={false}
                            value={val}
                            onChange={(e) => {
                              const next = e.target.value;
                              setBlankValues((prev) => {
                                const copy = [...prev];
                                copy[bIdx] = next;
                                return copy;
                              });
                              if (checked) setChecked(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (bIdx < expectedBlanks.length - 1) {
                                  blankInputRefs.current[bIdx + 1]?.focus();
                                } else if (!checked) {
                                  handleCheck();
                                } else {
                                  goNext();
                                }
                              }
                            }}
                            style={{ width: `${widthCh}ch`, maxWidth: '100%' }}
                            placeholder={`${bIdx + 1}`}
                            className={`px-2 py-0.5 text-center font-semibold rounded-lg border-2 outline-none transition-colors text-[15px] leading-snug max-w-full ${
                              isRight
                                ? 'bg-[#e9f7ee] border-[#147a4c] text-[#147a4c]'
                                : isWrong
                                ? 'bg-[#fdecec] border-[#c4332b] text-[#c4332b]'
                                : 'bg-white border-[#cfd4de] focus:border-[#1849a9] text-[#14161a]'
                            }`}
                          />
                          {isWrong && (
                            <span className="text-[11.5px] font-bold text-[#147a4c] leading-tight mt-0.5">
                              {part.content}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <textarea
                      ref={typingRef}
                      rows={3}
                      value={typedSentence}
                      onChange={(e) => {
                        setTypedSentence(e.target.value);
                        if (checked) setChecked(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (!checked) handleCheck();
                          else goNext();
                        }
                      }}
                      placeholder="Nghe kỹ và chép lại toàn bộ câu tiếng Anh bạn nghe được..."
                      className="w-full p-4 rounded-xl bg-white border-2 border-[#e6e7eb] focus:border-[#1849a9] outline-none text-[15px] leading-relaxed text-[#14161a]"
                    />
                    {checked && diffWords.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-2">
                        <div className="text-xs font-bold text-[#525866]">So sánh từng từ:</div>
                        <div className="flex flex-wrap gap-1.5 text-sm font-semibold">
                          {diffWords.map((dw, idx) => (
                            <span
                              key={idx}
                              className={`px-2 py-0.5 rounded-md ${
                                dw.matched
                                  ? 'bg-[#e9f7ee] text-[#147a4c]'
                                  : 'bg-[#fdecec] text-[#c4332b] ring-1 ring-[#f5b4b0]'
                              }`}
                            >
                              {dw.expected}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PhationButton variant="primary" size="sm" onClick={handleCheck}>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Kiểm tra</span>
                    </PhationButton>
                    <PhationButton variant="secondary" size="sm" onClick={handleHint}>
                      <Lightbulb className="w-4 h-4 text-[#b45309]" />
                      <span>Gợi ý</span>
                    </PhationButton>
                    <PhationButton variant="ghost" size="sm" onClick={() => setShowAnswer((v) => !v)}>
                      {showAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      <span>{showAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
                    </PhationButton>
                  </div>

                  {lastAccuracy !== null && (
                    <span
                      className={`text-xs font-mono font-bold px-3 py-1 rounded-full ${
                        lastAccuracy >= 80
                          ? 'bg-[#e9f7ee] text-[#147a4c]'
                          : lastAccuracy >= 50
                          ? 'bg-[#fef7e6] text-[#b45309]'
                          : 'bg-[#fdecec] text-[#c4332b]'
                      }`}
                    >
                      Chính xác {lastAccuracy}%
                    </span>
                  )}
                </div>

                {/* Revealed Transcript + Translation + Key Vocab */}
                {(checked || showAnswer) && (
                  <div className="rounded-xl bg-[#eef4ff]/60 border border-[#c7d7fe] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1849a9]">
                        <Sparkles className="w-3.5 h-3.5" /> Đáp án &amp; Bản dịch
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowVi((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1849a9] cursor-pointer"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        <span>{showVi ? 'Ẩn dịch' : 'Hiện dịch'}</span>
                      </button>
                    </div>
                    <p className="text-[15px] font-bold text-[#14161a] leading-relaxed">{current.textEn}</p>
                    {showVi && current.textVi && (
                      <p className="text-sm text-[#1e3a8a] font-medium leading-relaxed">{current.textVi}</p>
                    )}

                    {current.vocab && current.vocab.length > 0 && (
                      <div className="pt-2.5 border-t border-[#c7d7fe]/70 space-y-1.5">
                        <div className="text-[11px] font-bold text-[#525866]">Từ vựng trong câu này:</div>
                        <div className="flex flex-wrap gap-2">
                          {current.vocab.map((v, vi) => (
                            <button
                              key={vi}
                              type="button"
                              onClick={() => speakWord(v.word)}
                              title="Bấm để nghe phát âm"
                              className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#dbe6fe] hover:border-[#1849a9] text-xs text-left cursor-pointer transition-colors max-w-full break-words"
                            >
                              <Volume2 className="w-3 h-3 text-[#1849a9] shrink-0" />
                              <strong className="text-[#14161a]">{v.word}</strong>
                              {v.ipa && <span className="text-[#6e7687] font-mono text-[11px]">{v.ipa}</span>}
                              {v.meaningVi && <span className="text-[#525866]">— {v.meaningVi}</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Prev / Next Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-[#f0f1f4]">
                  <PhationButton variant="secondary" size="sm" disabled={currentIdx === 0} onClick={goPrev}>
                    <ChevronLeft className="w-4 h-4" />
                    <span>Câu trước</span>
                  </PhationButton>
                  <PhationButton variant="primary" size="sm" onClick={goNext}>
                    <span>{currentIdx < segments.length - 1 ? 'Câu tiếp theo' : 'Sang Part tiếp'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </PhationButton>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Desktop Question / Segment Navigator */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-20 bg-white border border-[#e6e7eb] rounded-2xl p-4 max-h-[calc(100vh-7rem)] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#f0f1f4]">
              <span className="text-sm font-bold text-[#14161a]">Danh sách câu thoại</span>
              <button
                type="button"
                onClick={() => setUncompletedOnly((v) => !v)}
                className={`text-[11px] font-semibold px-2 py-1 rounded-lg border cursor-pointer ${
                  uncompletedOnly
                    ? 'bg-[#eef4ff] border-[#1849a9] text-[#1849a9]'
                    : 'bg-white border-[#e6e7eb] text-[#525866]'
                }`}
              >
                {uncompletedOnly ? 'Chỉ chưa làm' : 'Tất cả'}
              </button>
            </div>

            <div className="space-y-3.5">
              {groupedNav.map((grp) => (
                <div key={grp.title}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e7687] mb-1.5">
                    {grp.title}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.items.map(({ seg, idx }) => {
                      const active = idx === currentIdx;
                      const isDone =
                        localDone[`${seg.id}:${mode}`] ??
                        (mode === 'FILL_BLANK' ? seg.completedFillBlank : seg.completedFullTyping);
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={() => setCurrentIdx(idx)}
                          className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#14161a] text-white border-[#14161a]'
                              : isDone
                              ? 'bg-[#e9f7ee] text-[#147a4c] border-[#9fd7b5]'
                              : 'bg-white text-[#525866] border-[#e6e7eb] hover:border-[#1849a9]'
                          }`}
                        >
                          {seg.label && seg.label.startsWith('(') ? seg.label : seg.segmentIndex}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Navigator Modal */}
      <SheetModal
        open={navModalOpen}
        onClose={() => setNavModalOpen(false)}
        title={`Danh sách câu thoại · Part ${activePart}`}
      >
        <div className="space-y-4">
          {groupedNav.map((grp) => (
            <div key={grp.title}>
              <div className="text-xs font-bold text-[#6e7687] mb-1.5">{grp.title}</div>
              <div className="flex flex-wrap gap-2">
                {grp.items.map(({ seg, idx }) => {
                  const active = idx === currentIdx;
                  const isDone =
                    localDone[`${seg.id}:${mode}`] ??
                    (mode === 'FILL_BLANK' ? seg.completedFillBlank : seg.completedFullTyping);
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => {
                        setCurrentIdx(idx);
                        setNavModalOpen(false);
                      }}
                      className={`min-w-[38px] h-9 px-2.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                        active
                          ? 'bg-[#14161a] text-white border-[#14161a]'
                          : isDone
                          ? 'bg-[#e9f7ee] text-[#147a4c] border-[#9fd7b5]'
                          : 'bg-white text-[#525866] border-[#e6e7eb]'
                      }`}
                    >
                      {seg.label && seg.label.startsWith('(') ? seg.label : seg.segmentIndex}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </SheetModal>
    </div>
  );
}

export function DictationPage() {
  const { slug } = useParams();
  if (slug) {
    return <DictationStudioView slug={slug} />;
  }
  return <DictationCatalogView />;
}
