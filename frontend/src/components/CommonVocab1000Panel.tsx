import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  RotateCcw,
  Search,
  Shuffle,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { CommonVocabItemDto } from '@/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { speakWord } from '@/components/VocabCardTable';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';
import {
  DigitRoll,
  Flashcard3D,
  PhationButton,
  SegmentedPill,
} from '@/motion/PhationPrimitives';

const GUEST_MASTERED_KEY = 'ets_toeic_common1000_mastered';

function loadGuestMastered(): Set<number> {
  try {
    const raw = localStorage.getItem(GUEST_MASTERED_KEY);
    if (raw) return new Set(JSON.parse(raw));
  } catch {}
  return new Set();
}

interface QuizQuestion {
  item: CommonVocabItemDto;
  choices: { id: number; meaningVi: string }[];
}

function buildQuiz(pool: CommonVocabItemDto[], count = 12): QuizQuestion[] {
  if (pool.length < 4) return [];
  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(count, pool.length));
  return shuffled.map((item) => {
    const distractors = pool
      .filter((x) => x.id !== item.id && x.meaningVi !== item.meaningVi)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const choices = [item, ...distractors]
      .map((x) => ({ id: x.id, meaningVi: x.meaningVi }))
      .sort(() => Math.random() - 0.5);
    return { item, choices };
  });
}

export function CommonVocab1000Panel() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [selectedUnit, setSelectedUnit] = useState<number>(1);
  const [subMode, setSubMode] = useState<'list' | 'flashcard' | 'quiz'>('list');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState('');
  const [unlearnedOnly, setUnlearnedOnly] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(20);
  const [guestMastered, setGuestMastered] = useState<Set<number>>(loadGuestMastered);
  const [addingUnit, setAddingUnit] = useState(false);

  // Instant Flashcard Deck state
  const [deckIndex, setDeckIndex] = useState(0);
  const [deckFlipped, setDeckFlipped] = useState(false);
  const [deckOrder, setDeckOrder] = useState<number[] | null>(null);
  const [deckSwipeNonce, setDeckSwipeNonce] = useState(0);

  // Mini Quiz state
  const [quizQs, setQuizQs] = useState<QuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizPicked, setQuizPicked] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizWrong, setQuizWrong] = useState<CommonVocabItemDto[]>([]);

  const debouncedSearch = useDebouncedValue(search, 300);

  const { data, isLoading } = useQuery({
    queryKey: ['common-1000', selectedUnit, debouncedSearch, posFilter, unlearnedOnly],
    queryFn: ({ signal }) =>
      api.getCommon1000(
        {
          unit: selectedUnit > 0 ? selectedUnit : undefined,
          q: debouncedSearch || undefined,
          pos: posFilter || undefined,
          unlearnedOnly: user && unlearnedOnly ? true : undefined,
        },
        signal
      ),
    staleTime: 5 * 60_000,
  });

  const items = useMemo(() => {
    const raw = data?.items || [];
    const mapped = raw.map((it) => ({
      ...it,
      mastered: user ? it.mastered : guestMastered.has(it.id),
    }));
    if (!user && unlearnedOnly) {
      return mapped.filter((it) => !it.mastered);
    }
    return mapped;
  }, [data, user, guestMastered, unlearnedOnly]);

  const totalMastered = user ? (data?.masteredCount ?? 0) : guestMastered.size;
  const totalCount = data?.totalCount ?? 1000;
  const progressPct = totalCount > 0 ? Math.round((totalMastered / totalCount) * 100) : 0;

  const deckItems = useMemo(() => {
    if (!deckOrder) return items;
    const byId = new Map(items.map((x) => [x.id, x]));
    const ordered = deckOrder.map((id) => byId.get(id)).filter(Boolean) as CommonVocabItemDto[];
    return ordered.length === items.length ? ordered : items;
  }, [items, deckOrder]);

  const currentDeckCard = deckItems[deckIndex] || deckItems[0];

  const handleToggleMastered = async (item: CommonVocabItemDto) => {
    if (!user) {
      setGuestMastered((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        localStorage.setItem(GUEST_MASTERED_KEY, JSON.stringify(Array.from(next)));
        return next;
      });
      return;
    }
    const qKey = ['common-1000', selectedUnit, debouncedSearch, posFilter, unlearnedOnly] as const;
    const prev = queryClient.getQueryData<typeof data>(qKey);
    const nextMastered = !item.mastered;
    if (prev) {
      queryClient.setQueryData(qKey, {
        ...prev,
        masteredCount: Math.max(0, prev.masteredCount + (nextMastered ? 1 : -1)),
        items: prev.items.map((it) => (it.id === item.id ? { ...it, mastered: nextMastered } : it)),
      });
    }
    api.toggleCommonMastered(item.id).catch((e: any) => {
      if (prev) queryClient.setQueryData(qKey, prev);
      pushToast(e?.message || 'Không thể cập nhật tiến độ', 'error');
    });
  };

  const handleSaveSingleToSm2 = async (item: CommonVocabItemDto) => {
    if (!user) {
      pushToast('Đăng nhập để lưu từ này vào Thẻ ghi nhớ', 'info');
      navigate('/auth');
      return;
    }
    try {
      await api.saveVocab({
        word: item.word,
        partOfSpeech: item.partOfSpeech,
        ipaUs: item.ipa,
        ipaUk: item.ipa,
        meaningVi: item.meaningVi,
        toeicTip: `1000 từ TOEIC thông dụng nhất · Bài ${item.unit} (#${item.rank})`,
      });
      pushToast(`Đã lưu "${item.word}" vào Thẻ ghi nhớ`, 'success');
      queryClient.invalidateQueries({ queryKey: ['common-1000'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu từ', 'error');
    }
  };

  const handleBulkAddUnit = async () => {
    if (!user) {
      pushToast('Đăng nhập để lưu trọn bộ 50 từ vào Thẻ ghi nhớ', 'info');
      navigate('/auth');
      return;
    }
    if (selectedUnit <= 0) return;
    setAddingUnit(true);
    try {
      const res = await api.addCommonUnitToFlashcards(selectedUnit);
      pushToast(`Đã thêm ${res.addedCount} từ mới của Bài ${selectedUnit} vào Thẻ ghi nhớ!`, 'success');
      queryClient.invalidateQueries({ queryKey: ['common-1000'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể thêm bài vào Thẻ ghi nhớ', 'error');
    } finally {
      setAddingUnit(false);
    }
  };

  useEffect(() => {
    setListPage(1);
  }, [selectedUnit, debouncedSearch, posFilter, unlearnedOnly, listPageSize]);

  const startQuiz = (sourcePool?: CommonVocabItemDto[]) => {
    const pool = sourcePool && sourcePool.length >= 4 ? sourcePool : items;
    const qs = buildQuiz(pool, Math.min(15, pool.length));
    setQuizQs(qs);
    setQuizIdx(0);
    setQuizPicked(null);
    setQuizScore(0);
    setQuizWrong([]);
    setSubMode('quiz');
  };

  return (
    <div className="space-y-4">
      {/* Compact Unit Selector + Inline Progress Bar (no giant intro banner) */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-bold text-[#14161a] inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1849a9]" /> 20 Bài học
            </span>
            <span className="text-[#6e7687] tabular-nums">
              Đã thuộc <strong className="text-[#147a4c]"><DigitRoll value={totalMastered} />/{totalCount}</strong> ({progressPct}%)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedUnit(0);
              setDeckIndex(0);
              setDeckOrder(null);
            }}
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
              selectedUnit === 0
                ? 'bg-[#14161a] text-white border-[#14161a]'
                : 'bg-[#fafafa] text-[#525866] border-[#e6e7eb] hover:text-[#14161a]'
            }`}
          >
            Tất cả
          </button>
        </div>

        <div className="h-1 rounded-full bg-[#f0f1f4] overflow-hidden">
          <div
            className="h-full origin-left bg-[#147a4c] rounded-full transition-transform duration-300"
            style={{ transform: `scaleX(${Math.max(progressPct / 100, 0.01)})` }}
          />
        </div>

        <div className="flex overflow-x-auto no-scrollbar snap-x gap-2 pb-1 sm:grid sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-10 sm:overflow-visible">
          {(data?.units || []).map((u) => {
            const active = selectedUnit === u.unit;
            const pct = u.total > 0 ? Math.round((u.mastered / u.total) * 100) : 0;
            return (
              <button
                key={u.unit}
                type="button"
                onClick={() => {
                  setSelectedUnit(u.unit);
                  setDeckIndex(0);
                  setDeckFlipped(false);
                  setDeckOrder(null);
                  if (subMode === 'quiz') setSubMode('list');
                }}
                className={`snap-start shrink-0 w-[108px] sm:w-auto p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                  active
                    ? 'bg-[#eef4ff] border-[#1849a9] ring-1 ring-[#1849a9]'
                    : 'bg-[#fafafa] border-[#e6e7eb] hover:border-[#cfd4de] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${active ? 'text-blue-800' : 'text-slate-900'}`}>
                    Bài {u.unit}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    {u.letterRange}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                  #{u.startRank}–{u.endRank}
                </div>
                {user && (
                  <div className="h-1 rounded-full bg-slate-200 mt-1.5 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Switcher + Bulk Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedPill
          layoutId="common-1000-submode"
          scrollable
          value={subMode}
          onChange={(val) => {
            if (val === 'quiz') startQuiz();
            else setSubMode(val);
          }}
          options={[
            { value: 'list', label: 'Danh sách từ', badge: items.length },
            { value: 'flashcard', label: 'Thẻ lật 3D' },
            { value: 'quiz', label: 'Trắc nghiệm nhanh' },
          ]}
        />

        {selectedUnit > 0 && (
          <PhationButton size="sm" variant="secondary" className="w-full sm:w-auto" loading={addingUnit} onClick={handleBulkAddUnit}>
            <BookmarkPlus className="w-4 h-4 text-[#1849a9]" />
            <span>Lưu cả Bài {selectedUnit} vào Thẻ ghi nhớ</span>
          </PhationButton>
        )}
      </div>

      {/* SUBMODE 1: LIST */}
      {subMode === 'list' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#e6e7eb] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm từ..."
                className="w-full pl-10 pr-4 py-2 text-sm border border-[#e6e7eb] rounded-xl focus:ring-2 focus:ring-[#1849a9] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <PhationSelect
                value={posFilter}
                onChange={(val) => setPosFilter(String(val))}
                ariaLabel="Lọc theo loại từ"
                className="w-full sm:w-44"
                options={[
                  { value: '', label: 'Tất cả loại từ' },
                  { value: 'n', label: 'Danh từ (n)' },
                  { value: 'v', label: 'Động từ (v)' },
                  { value: 'adj', label: 'Tính từ (adj)' },
                  { value: 'adv', label: 'Trạng từ (adv)' },
                  { value: 'prep', label: 'Giới từ (prep)' },
                ]}
              />

              <button
                type="button"
                onClick={() => setUnlearnedOnly((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  unlearnedOnly
                    ? 'bg-[#fef7e6] border-[#f5d896] text-[#92400e]'
                    : 'bg-white border-[#e6e7eb] text-[#525866] hover:bg-[#fafafa]'
                }`}
              >
                {unlearnedOnly ? 'Đang lọc: Chưa thuộc' : 'Chưa thuộc'}
              </button>
            </div>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-[#525866]">Đang tải danh sách từ vựng...</div>
          ) : (
            <div className="space-y-4">
            <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-2xs">
              {/* Mobile Card List (Zero horizontal scroll on phones) */}
              <div className="md:hidden divide-y divide-[#f0f1f4]">
                {items.slice((listPage - 1) * listPageSize, listPage * listPageSize).map((it) => (
                  <div
                    key={it.id}
                    className={`p-4 space-y-2.5 transition-colors ${
                      it.mastered ? 'bg-[#e9f7ee]/45' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-semibold text-[#6e7687] tabular-nums">
                            #{it.rank}
                          </span>
                          <span className="font-bold text-[#14161a] text-base">{it.word}</span>
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#525866] italic">
                            {it.partOfSpeech}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(it.word, 'en-US')}
                          className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-mono text-[#1849a9] bg-[#eef4ff] px-2.5 py-1 rounded-lg cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{it.ipa || 'Nghe phát âm'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleMastered(it)}
                          className={`inline-flex items-center gap-1 px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                            it.mastered
                              ? 'bg-[#147a4c] border-[#147a4c] text-white'
                              : 'bg-white border-[#e6e7eb] text-[#525866]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{it.mastered ? 'Đã thuộc' : 'Thuộc'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveSingleToSm2(it)}
                          aria-label="Lưu vào Thẻ ghi nhớ"
                          className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center cursor-pointer ${
                            it.savedToFlashcards
                              ? 'bg-[#eef4ff] border-[#c7d7fe] text-[#1849a9]'
                              : 'bg-white border-[#e6e7eb] text-[#525866]'
                          }`}
                        >
                          {it.savedToFlashcards ? (
                            <BookmarkCheck className="w-4 h-4" />
                          ) : (
                            <BookmarkPlus className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[#272b33] font-medium leading-snug">{it.meaningVi}</p>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-14">STT</th>
                      <th className="px-4 py-3">Từ vựng & Phiên âm</th>
                      <th className="px-4 py-3 w-24">Loại từ</th>
                      <th className="px-4 py-3">Nghĩa tiếng Việt</th>
                      <th className="px-4 py-3 text-right w-48">Học tập</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.slice((listPage - 1) * listPageSize, listPage * listPageSize).map((it) => (
                      <tr
                        key={it.id}
                        className={`transition-colors ${
                          it.mastered ? 'bg-emerald-50/35 hover:bg-emerald-50/60' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-4 py-3 text-xs font-bold text-slate-400 tabular-nums">#{it.rank}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-slate-900 text-[15px]">{it.word}</span>
                            <button
                              type="button"
                              onClick={() => speakWord(it.word, 'en-US')}
                              title="Nghe phát âm"
                              className="inline-flex items-center gap-1 text-xs font-mono text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{it.ipa || 'Nghe'}</span>
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 italic">
                            {it.partOfSpeech}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-800 font-medium">{it.meaningVi}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleMastered(it)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                                it.mastered
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-700'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{it.mastered ? 'Đã thuộc' : 'Thuộc'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveSingleToSm2(it)}
                              title="Lưu vào Thẻ ghi nhớ"
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                it.savedToFlashcards
                                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                                  : 'bg-white border-slate-200 text-slate-500 hover:border-blue-400 hover:text-blue-700'
                              }`}
                            >
                              {it.savedToFlashcards ? (
                                <BookmarkCheck className="w-4 h-4" />
                              ) : (
                                <BookmarkPlus className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {items.length === 0 && (
                <div className="p-10 text-center text-sm text-slate-500">Không có từ nào khớp bộ lọc.</div>
              )}
            </div>
            <PaginationBar
              page={listPage}
              totalPages={Math.max(1, Math.ceil(items.length / listPageSize))}
              totalItems={items.length}
              pageSize={listPageSize}
              onPageChange={setListPage}
              pageSizeOptions={[10, 20, 50]}
              onPageSizeChange={setListPageSize}
              itemLabel="từ"
            />
            </div>
          )}
        </div>
      )}

      {/* SUBMODE 2: INSTANT 3D FLASHCARD DECK FOR SELECTED UNIT */}
      {subMode === 'flashcard' && currentDeckCard && (
        <div className="max-w-2xl mx-auto py-3 space-y-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>
              Thẻ {deckIndex + 1} / {deckItems.length} · #{currentDeckCard.rank} (Bài {currentDeckCard.unit})
            </span>
            <button
              type="button"
              onClick={() => {
                setDeckOrder([...items].map((x) => x.id).sort(() => Math.random() - 0.5));
                setDeckIndex(0);
                setDeckFlipped(false);
                pushToast('Đã trộn ngẫu nhiên thứ tự thẻ!', 'info');
              }}
              className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> Trộn thẻ
            </button>
          </div>

          <Flashcard3D
            cardKey={`${currentDeckCard.id}-${deckSwipeNonce}`}
            flipped={deckFlipped}
            onToggle={() => setDeckFlipped((v) => !v)}
            onSwipeLeft={() => {
              if (currentDeckCard.mastered) handleToggleMastered(currentDeckCard);
              setDeckFlipped(false);
              setDeckIndex((i) => (i + 1 < deckItems.length ? i + 1 : 0));
              setDeckSwipeNonce((n) => n + 1);
            }}
            onSwipeRight={() => {
              if (!currentDeckCard.mastered) handleToggleMastered(currentDeckCard);
              setDeckFlipped(false);
              setDeckIndex((i) => (i + 1 < deckItems.length ? i + 1 : 0));
              setDeckSwipeNonce((n) => n + 1);
            }}
            front={
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-8">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                  #{currentDeckCard.rank} · {currentDeckCard.partOfSpeech}
                </span>
                <h3 className="text-2xl sm:text-4xl font-extrabold text-slate-900 break-words max-w-full">
                  {currentDeckCard.word}
                </h3>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakWord(currentDeckCard.word, 'en-US');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-mono font-semibold cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{currentDeckCard.ipa || 'Nghe phát âm'}</span>
                </button>
                <span className="text-xs text-slate-400 inline-flex items-center gap-1 pt-3">
                  <RotateCcw className="w-3.5 h-3.5" /> Chạm để xem nghĩa
                </span>
              </div>
            }
            back={
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-8">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Nghĩa tiếng Việt</span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
                  {currentDeckCard.meaningVi}
                </h3>
                <div className="text-sm font-mono text-slate-500">
                  {currentDeckCard.word} ({currentDeckCard.partOfSpeech}) · {currentDeckCard.ipa}
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(currentDeckCard.word, 'en-US');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-blue-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Nghe US
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(currentDeckCard.word, 'en-GB');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Nghe UK
                  </button>
                </div>
              </div>
            }
          />

          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="grid grid-cols-2 sm:contents gap-2.5 order-2 sm:order-none">
                <PhationButton
                  variant="secondary"
                  className="w-full sm:w-auto sm:order-1"
                  disabled={deckIndex === 0}
                  onClick={() => {
                    setDeckFlipped(false);
                    setDeckIndex((i) => Math.max(0, i - 1));
                    setDeckSwipeNonce((n) => n + 1);
                  }}
                >
                  <ChevronLeft className="w-4 h-4" /> Trước
                </PhationButton>

                <PhationButton
                  className="w-full sm:w-auto sm:order-3"
                  disabled={deckIndex + 1 >= deckItems.length}
                  onClick={() => {
                    setDeckFlipped(false);
                    setDeckIndex((i) => Math.min(deckItems.length - 1, i + 1));
                    setDeckSwipeNonce((n) => n + 1);
                  }}
                >
                  Tiếp <ChevronRight className="w-4 h-4" />
                </PhationButton>
              </div>

              <PhationButton
                className="w-full sm:w-auto order-1 sm:order-2"
                variant={currentDeckCard.mastered ? 'success' : 'secondary'}
                onClick={() => handleToggleMastered(currentDeckCard)}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{currentDeckCard.mastered ? 'Đã thuộc từ này' : 'Đánh dấu Đã thuộc'}</span>
              </PhationButton>
            </div>
            <p className="sm:hidden text-center text-[11px] text-[#9aa2b1]">
              Vuốt trái: Chưa nhớ · Vuốt phải: Đã thuộc
            </p>
          </div>
        </div>
      )}

      {/* SUBMODE 3: INSTANT 4-CHOICE MINI QUIZ */}
      {subMode === 'quiz' && (
        <div className="max-w-2xl mx-auto py-3">
          {quizQs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500">
              Cần ít nhất 4 từ trong bộ lọc hiện tại để tạo Mini Quiz.
            </div>
          ) : quizIdx >= quizQs.length ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-5 shadow-xs">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h3 className="text-2xl font-extrabold text-slate-900">Hoàn thành Mini Quiz!</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Bạn trả lời đúng <strong className="text-blue-700">{quizScore}/{quizQs.length}</strong> câu (
                  {Math.round((quizScore / quizQs.length) * 100)}%)
                </p>
              </div>

              {quizWrong.length > 0 && (
                <div className="text-left bg-rose-50/70 border border-rose-200 rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-extrabold text-rose-800 uppercase">
                    Các từ cần xem lại ({quizWrong.length})
                  </div>
                  <div className="divide-y divide-rose-100">
                    {quizWrong.map((w) => (
                      <div key={w.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                        <div>
                          <strong className="text-slate-900">{w.word}</strong>{' '}
                          <span className="text-xs font-mono text-slate-500">{w.ipa}</span>
                          <div className="text-xs text-slate-700">{w.meaningVi}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(w.word, 'en-US')}
                          className="p-1.5 rounded-lg bg-white text-blue-700 cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3">
                <PhationButton onClick={() => startQuiz()}>Làm lượt Quiz mới</PhationButton>
                <PhationButton variant="secondary" onClick={() => setSubMode('list')}>
                  Quay về danh sách
                </PhationButton>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span className="inline-flex items-center gap-1.5 text-blue-700">
                  <HelpCircle className="w-4 h-4" /> Câu {quizIdx + 1} / {quizQs.length}
                </span>
                <span className="tabular-nums text-emerald-700">Đúng: {quizScore}</span>
              </div>

              <div className="text-center space-y-2 py-2">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 italic">
                  {quizQs[quizIdx].item.partOfSpeech}
                </span>
                <h3 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                  {quizQs[quizIdx].item.word}
                </h3>
                <button
                  type="button"
                  onClick={() => speakWord(quizQs[quizIdx].item.word, 'en-US')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-50 text-blue-700 text-xs font-mono font-semibold cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{quizQs[quizIdx].item.ipa || 'Nghe phát âm'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {quizQs[quizIdx].choices.map((ch, idx) => {
                  const isCorrect = ch.id === quizQs[quizIdx].item.id;
                  const isPicked = quizPicked === ch.id;
                  let cls = 'bg-white border-slate-200 hover:border-blue-400 text-slate-800';
                  if (quizPicked !== null) {
                    if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold';
                    else if (isPicked) cls = 'bg-rose-50 border-rose-400 text-rose-950';
                    else cls = 'bg-slate-50 border-slate-200 text-slate-400';
                  }
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={quizPicked !== null}
                      onClick={() => {
                        setQuizPicked(ch.id);
                        if (isCorrect) setQuizScore((s) => s + 1);
                        else setQuizWrong((prev) => [...prev, quizQs[quizIdx].item]);
                      }}
                      className={`text-left px-4 py-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default transition-all ${cls}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {['A', 'B', 'C', 'D'][idx]}
                        </span>
                        <span>{ch.meaningVi}</span>
                      </div>
                      {quizPicked !== null && isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                      {quizPicked !== null && isPicked && !isCorrect && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {quizPicked !== null && (
                <div className="flex justify-end">
                  <PhationButton
                    onClick={() => {
                      setQuizPicked(null);
                      setQuizIdx((i) => i + 1);
                    }}
                  >
                    {quizIdx + 1 >= quizQs.length ? 'Xem kết quả' : 'Câu tiếp theo →'}
                  </PhationButton>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
