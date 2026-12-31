import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS } from '@/config/shared';
import { UserVocabDto, VocabEntryDto, VocabStatsDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { speakWord } from '@/components/VocabCardTable';
import { CommonVocab1000Panel } from '@/components/CommonVocab1000Panel';
import { TopicVocabPanel } from '@/components/TopicVocabPanel';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';
import {
  DigitRoll,
  Flashcard3D,
  PhationButton,
  SegmentedPill,
  SheetModal,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';

const CEFR_LABELS: Record<string, string> = {
  A1: 'A1 — Cơ bản',
  A2: 'A2 — Sơ cấp',
  B1: 'B1 — Trung cấp',
  B2: 'B2 — Trung cao cấp',
  C1: 'C1 — Cao cấp',
  C2: 'C2 — Thành thạo',
};

export function VocabularyPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [tab, setTab] = useState<'common1000' | 'topics25' | 'notebook' | 'dictionary'>('common1000');
  const [notebookMode, setNotebookMode] = useState<'list' | 'flashcards'>('list');

  // Dictionary by year (2-step card grid matching 25 Chủ đề)
  const [dictYear, setDictYear] = useState<number>(0);
  const [dictPage, setDictPage] = useState(0);
  const [dictPageSize, setDictPageSize] = useState(24);
  const [addingDictYear, setAddingDictYear] = useState(false);
  const [notebookPage, setNotebookPage] = useState(1);
  const [notebookPageSize, setNotebookPageSize] = useState(12);

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [swipeNonce, setSwipeNonce] = useState(0);
  const refillingRef = useRef(false);

  // Add custom word modal & clear-all confirmation
  const [addOpen, setAddOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newPos, setNewPos] = useState('n');
  const [newCefr, setNewCefr] = useState('B1');
  const [newExample, setNewExample] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const { data: stats } = useQuery({
    queryKey: ['vocab-stats'],
    queryFn: api.getVocabStats,
    enabled: !!user,
    staleTime: 30_000,
  });

  const { data: notebookPageData, isLoading: notebookLoading } = useQuery({
    queryKey: ['vocab-notebook', notebookPage, notebookPageSize],
    queryFn: () => api.getNotebookPage(notebookPage - 1, notebookPageSize),
    enabled: !!user && tab === 'notebook' && notebookMode === 'list',
    staleTime: 60_000,
  });

  const notebook = notebookPageData?.items || [];
  const notebookTotalItems = notebookPageData?.totalElements ?? stats?.totalSaved ?? 0;
  const notebookTotalPages = Math.max(1, notebookPageData?.totalPages ?? Math.ceil(notebookTotalItems / notebookPageSize));

  const { data: dueCards = [], isLoading: dueLoading } = useQuery({
    queryKey: ['vocab-due'],
    queryFn: () => api.getDueFlashcards(80),
    enabled: !!user && tab === 'notebook' && notebookMode === 'flashcards',
    staleTime: 60_000,
  });

  const { data: dictCollections = [], isLoading: dictCollectionsLoading } = useQuery({
    queryKey: ['collections'],
    queryFn: api.getCollections,
    enabled: tab === 'dictionary',
  });

  const { data: dictData, isLoading: dictLoading } = useQuery({
    queryKey: ['vocab-dictionary', dictYear, dictPage, dictPageSize],
    queryFn: () =>
      api.searchDictionary({
        year: dictYear,
        page: dictPage,
        size: dictPageSize,
      }),
    enabled: tab === 'dictionary' && dictYear > 0,
  });

  const openDictYear = (nextYear: number) => {
    setDictYear(nextYear);
    setDictPage(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dictYearIdx = dictCollections.findIndex((c) => c.year === dictYear);
  const prevDictCol = dictYearIdx > 0 ? dictCollections[dictYearIdx - 1] : null;
  const nextDictCol =
    dictYearIdx >= 0 && dictYearIdx < dictCollections.length - 1 ? dictCollections[dictYearIdx + 1] : null;

  const currentCard: UserVocabDto | undefined = dueCards[cardIdx] || dueCards[0];

  const handleRate = useCallback(
    (quality: number) => {
      if (!currentCard) return;
      const card = currentCard;
      const prevDue = queryClient.getQueryData<UserVocabDto[]>(['vocab-due']) || [];
      const prevStats = queryClient.getQueryData<VocabStatsDto>(['vocab-stats']);

      // 0ms optimistic state & cache update — zero blocking refetch for 2,000+ cards!
      setFlipped(false);
      setCardIdx(0);
      setSwipeNonce((n) => n + 1);

      let nextDueLength = prevDue.length;
      let nextDueNow = prevStats?.dueNow ?? prevDue.length;

      if (quality >= 3) {
        setReviewedCount((c) => c + 1);
        const nextDue = prevDue.filter((item) => item.id !== card.id);
        nextDueLength = nextDue.length;
        nextDueNow = Math.max(0, nextDueNow - 1);
        queryClient.setQueryData<UserVocabDto[]>(['vocab-due'], nextDue);
        if (prevStats) {
          queryClient.setQueryData<VocabStatsDto>(['vocab-stats'], {
            ...prevStats,
            dueNow: nextDueNow,
            mastered: prevStats.mastered + 1,
          });
        }
        queryClient.setQueriesData<{ items: UserVocabDto[]; page: number; size: number; totalElements: number; totalPages: number }>(
          { queryKey: ['vocab-notebook'] },
          (old) =>
            old
              ? {
                  ...old,
                  items: old.items.map((item) =>
                    item.id === card.id
                      ? { ...item, repetitions: Math.max(3, item.repetitions + 1), intervalDays: 36500 }
                      : item
                  ),
                }
              : old
        );
      } else {
        if (prevDue.length <= 1) {
          pushToast('Thẻ đã được giữ lại để bạn ôn tiếp', 'info');
        } else {
          const rest = prevDue.filter((item) => item.id !== card.id);
          queryClient.setQueryData<UserVocabDto[]>(['vocab-due'], [...rest, card]);
        }
      }

      // Persist asynchronously in background and seamlessly top up the 80-card batch when running low
      api
        .reviewFlashcard(card.id, quality)
        .then(() => {
          if (nextDueLength <= 12 && nextDueNow > nextDueLength && !refillingRef.current) {
            refillingRef.current = true;
            api
              .getDueFlashcards(80)
              .then((fresh) => {
                queryClient.setQueryData<UserVocabDto[]>(['vocab-due'], (cur = []) => {
                  const seen = new Set(cur.map((c) => c.id));
                  const additions = fresh.filter((c) => !seen.has(c.id));
                  return additions.length > 0 ? [...cur, ...additions] : cur;
                });
              })
              .catch(() => {})
              .finally(() => {
                refillingRef.current = false;
              });
          }
        })
        .catch((e: any) => {
          queryClient.setQueryData(['vocab-due'], prevDue);
          if (prevStats) queryClient.setQueryData(['vocab-stats'], prevStats);
          queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
          pushToast(e?.message || 'Không thể lưu kết quả ôn tập', 'error');
        });
    },
    [currentCard, queryClient, pushToast]
  );

  const handleSaveFromDict = async (v: VocabEntryDto) => {
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu từ vào sổ Flashcard', 'info');
      navigate('/auth');
      return;
    }
    try {
      await api.saveVocab({
        vocabEntryId: v.id,
        word: v.word,
        partOfSpeech: v.partOfSpeech,
        cefrLevel: v.cefrLevel,
        ipaUs: v.ipaUs,
        ipaUk: v.ipaUk,
        meaningVi: v.meaningVi || v.word,
        exampleEn: v.exampleEn,
        exampleVi: v.exampleVi,
        collocations: v.collocations,
        synonyms: v.synonyms,
        antonyms: v.antonyms,
        wordFamily: v.wordFamily,
        toeicTip: v.toeicTip,
      });
      pushToast(`Đã thêm "${v.word}" vào Sổ từ vựng`, 'success');
      queryClient.invalidateQueries({ queryKey: ['vocab-dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu từ', 'error');
    }
  };

  const handleAddWholeDictYear = async () => {
    if (!dictYear) return;
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu bộ từ vào Sổ từ của tôi', 'info');
      navigate('/auth');
      return;
    }
    setAddingDictYear(true);
    try {
      const res = await api.addDictionaryYearToFlashcards(dictYear);
      pushToast(
        res.addedCount > 0
          ? `Đã thêm ${res.addedCount.toLocaleString('vi-VN')} từ mới của TOEIC ${dictYear} vào Sổ từ của tôi`
          : `Toàn bộ từ của TOEIC ${dictYear} đã có trong Sổ từ của tôi`,
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['vocab-dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu bộ từ này', 'error');
    } finally {
      setAddingDictYear(false);
    }
  };

  const handleDeleteNotebook = async (id: number) => {
    try {
      await api.deleteVocab(id);
      pushToast('Đã xóa khỏi sổ từ vựng', 'info');
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
      queryClient.invalidateQueries({ queryKey: ['common-1000'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể xóa', 'error');
    }
  };

  const handleClearNotebook = async () => {
    setClearingAll(true);
    try {
      const res = await api.clearNotebook();
      setClearConfirmOpen(false);
      setNotebookPage(1);
      setCardIdx(0);
      setFlipped(false);
      pushToast(`Đã xóa toàn bộ ${res.deletedCount.toLocaleString('vi-VN')} từ trong Sổ từ của tôi`, 'info');
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
      queryClient.invalidateQueries({ queryKey: ['common-1000'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể xóa sổ từ vựng', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustom(true);
    try {
      await api.saveVocab({
        word: newWord,
        meaningVi: newMeaning,
        partOfSpeech: newPos,
        cefrLevel: newCefr,
        exampleEn: newExample,
      });
      pushToast(`Đã thêm "${newWord}" vào sổ từ vựng`, 'success');
      setAddOpen(false);
      setNewWord('');
      setNewMeaning('');
      setNewExample('');
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (err: any) {
      pushToast(err.message || 'Không thể lưu từ mới', 'error');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Từ vựng</h1>

        {user && (
          <PhationButton size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>Thêm từ</span>
          </PhationButton>
        )}
      </div>

      {/* Slim 1-line summary when logged in (replaces 4 bulky stat cards) */}
      {user && stats && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#e6e7eb] text-xs text-[#525866] tabular-nums">
          <span>
            Cần ôn: <strong className="text-[#b45309]"><DigitRoll value={stats.dueNow} /></strong>
          </span>
          <span>
            Đã lưu: <strong className="text-[#1849a9]"><DigitRoll value={stats.totalSaved} /></strong>
          </span>
          <span>
            Đã thuộc: <strong className="text-[#147a4c]"><DigitRoll value={stats.mastered} /></strong>
          </span>
        </div>
      )}

      {/* Mode Tabs — horizontal swipe strip on mobile */}
      <SegmentedPill
        layoutId="vocab-page-tabs"
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { value: 'common1000', label: '1000 Từ' },
          { value: 'topics25', label: '25 Chủ đề' },
          { value: 'notebook', label: 'Sổ từ của tôi' },
          { value: 'dictionary', label: 'Từ điển TOEIC' },
        ]}
      />

      {/* TAB 0: 1000 Common TOEIC Words (20 Units + 3D Flashcards + Mini Quiz) */}
      {tab === 'common1000' && <CommonVocab1000Panel />}

      {/* TAB 0.5: 25 TOEIC Topics (2,245 entries with examples & mnemonic tips) */}
      {tab === 'topics25' && <TopicVocabPanel />}

      {/* TAB 1: Personal Notebook + Smart 3D Flashcards (unified) */}
      {tab === 'notebook' && (
        <div className="space-y-4">
          {!user ? (
            <div className="max-w-xl mx-auto bg-white border border-[#e6e7eb] rounded-2xl p-8 sm:p-10 text-center space-y-4">
              <Sparkles className="w-10 h-10 text-[#1849a9] mx-auto" />
              <h2 className="text-xl font-bold text-[#14161a]">Đăng nhập để dùng Sổ từ của tôi</h2>
              <p className="text-sm text-[#525866]">
                Lưu các từ cần nhớ và ôn lại bằng thẻ lật 3D theo lịch nhắc thông minh.
              </p>
              <PhationButton onClick={() => navigate('/auth')}>Đăng nhập ngay</PhationButton>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedPill
                  layoutId="notebook-submode-tabs"
                  value={notebookMode}
                  onChange={setNotebookMode}
                  options={[
                    { value: 'list', label: 'Danh sách' },
                    { value: 'flashcards', label: 'Ôn thẻ 3D' },
                  ]}
                />

                {(stats ? stats.totalSaved > 0 : notebook.length > 0) && (
                  <PhationButton
                    size="sm"
                    variant="secondary"
                    className="text-[#c4332b] hover:bg-[#fdecec] hover:border-[#f5b4b0]"
                    onClick={() => setClearConfirmOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa toàn bộ</span>
                  </PhationButton>
                )}
              </div>

              {notebookMode === 'list' ? (
                notebookLoading ? (
                  <div className="bg-white border border-[#e6e7eb] rounded-2xl p-10 text-center text-sm text-[#6e7687]">
                    Đang tải sổ từ vựng...
                  </div>
                ) : notebook.length === 0 ? (
                  <div className="bg-white border border-[#e6e7eb] rounded-2xl p-10 text-center space-y-4">
                    <p className="text-sm text-[#525866]">
                      Bạn chưa lưu từ vựng nào. Hãy lưu từ trong <strong>1000 Từ</strong>, <strong>25 Chủ đề</strong> hoặc <strong>Từ điển TOEIC</strong>.
                    </p>
                    <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                      <PhationButton variant="secondary" className="w-full sm:w-auto" onClick={() => setTab('dictionary')}>
                        <BookOpen className="w-4 h-4" />
                        <span>Mở Từ điển TOEIC</span>
                      </PhationButton>
                      <PhationButton className="w-full sm:w-auto" onClick={() => setAddOpen(true)}>
                        <Plus className="w-4 h-4" />
                        <span>Thêm từ thủ công</span>
                      </PhationButton>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {notebook.map((item, idx) => {
                          const isMastered = item.repetitions >= 3 && item.intervalDays >= 14;
                          return (
                            <StaggerItem key={item.id} index={Math.min(idx, 10)}>
                              <div className="h-full bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-extrabold text-base sm:text-lg text-[#14161a]">{item.word}</div>
                                      <div className="text-xs text-[#6e7687] font-mono mt-0.5">
                                        {item.partOfSpeech} {item.ipaUs}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => speakWord(item.word, 'en-US')}
                                        className="p-1.5 rounded-lg text-[#1849a9] hover:bg-[#eef4ff] cursor-pointer"
                                      >
                                        <Volume2 className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteNotebook(item.id)}
                                        className="p-1.5 rounded-lg text-[#6e7687] hover:text-[#c4332b] hover:bg-[#fdecec] cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>

                                  <p className="text-sm font-semibold text-[#14161a] mt-2.5">{item.meaningVi}</p>
                                  {item.exampleEn && (
                                    <p className="text-xs text-[#525866] mt-2 italic border-l-2 border-[#c7d7fe] pl-2.5">
                                      {item.exampleEn}
                                    </p>
                                  )}
                                </div>

                                <div className="mt-4 pt-3 border-t border-[#f0f1f4] flex items-center justify-between text-[11px]">
                                  <span
                                    className={`font-bold px-2.5 py-0.5 rounded-full ${
                                      isMastered ? 'bg-[#e9f7ee] text-[#147a4c]' : 'bg-[#fef7e6] text-[#92400e]'
                                    }`}
                                  >
                                    {isMastered ? 'Đã thuộc' : 'Chưa thuộc'}
                                  </span>
                                </div>
                              </div>
                            </StaggerItem>
                          );
                        })}
                    </div>
                    <PaginationBar
                      page={notebookPage}
                      totalPages={notebookTotalPages}
                      totalItems={notebookTotalItems}
                      pageSize={notebookPageSize}
                      onPageChange={setNotebookPage}
                      pageSizeOptions={[12, 24, 48]}
                      onPageSizeChange={(n) => {
                        setNotebookPageSize(n);
                        setNotebookPage(1);
                      }}
                      itemLabel="từ đã lưu"
                    />
                  </div>
                )
              ) : (
                <div className="max-w-2xl mx-auto py-2 space-y-6">
                  {dueLoading ? (
                    <div className="bg-white border border-[#e6e7eb] rounded-2xl p-10 text-center text-sm text-[#6e7687]">
                      Đang tải bộ thẻ ôn tập...
                    </div>
                  ) : !currentCard ? (
                    <div className="bg-white border border-[#e6e7eb] rounded-2xl p-8 sm:p-10 text-center space-y-4">
                      <CheckCircle2 className="w-12 h-12 text-[#147a4c] mx-auto" />
                      <h2 className="text-xl font-extrabold text-[#14161a]">
                        {(stats?.totalSaved ?? notebook.length) === 0
                          ? 'Sổ từ của bạn đang trống'
                          : 'Bạn đã thuộc hết tất cả thẻ trong sổ!'}
                      </h2>
                      <p className="text-sm text-[#525866]">
                        {reviewedCount > 0
                          ? `Bạn vừa đánh dấu thuộc ${reviewedCount} từ trong phiên này.`
                          : 'Hãy lưu thêm từ từ Từ điển TOEIC, 1000 Từ hoặc 25 Chủ đề để ôn tiếp.'}
                      </p>
                      <div className="flex flex-col sm:flex-row justify-center gap-2.5 sm:gap-3">
                        <PhationButton variant="secondary" className="w-full sm:w-auto" onClick={() => setTab('dictionary')}>
                          <BookOpen className="w-4 h-4" />
                          <span>Mở Từ điển TOEIC</span>
                        </PhationButton>
                        <PhationButton className="w-full sm:w-auto" onClick={() => setAddOpen(true)}>
                          <Plus className="w-4 h-4" />
                          <span>Thêm từ thủ công</span>
                        </PhationButton>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs font-semibold text-[#6e7687]">
                        <span>
                          Còn {(stats?.dueNow ?? dueCards.length).toLocaleString('vi-VN')} thẻ cần ôn · Phiên này:{' '}
                          {reviewedCount} thẻ
                        </span>
                      </div>

                      <Flashcard3D
                        cardKey={`${currentCard.id}-${swipeNonce}`}
                        flipped={flipped}
                        onToggle={() => setFlipped((v) => !v)}
                        onSwipeLeft={() => handleRate(1)}
                        onSwipeRight={() => handleRate(5)}
                        front={
                          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-6">
                            {currentCard.partOfSpeech && (
                              <div className="text-xs font-semibold text-[#6e7687] italic">{currentCard.partOfSpeech}</div>
                            )}
                            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#14161a] tracking-tight break-words max-w-full">
                              {currentCard.word}
                            </h2>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakWord(currentCard.word, 'en-US');
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#dbe6fe] text-[#1849a9] text-xs font-mono font-semibold cursor-pointer"
                              >
                                <Volume2 className="w-4 h-4" />
                                <span>{currentCard.ipaUs || 'Nghe phát âm US'}</span>
                              </button>
                            </div>
                            <p className="text-xs text-[#9aa2b1] pt-4 inline-flex items-center gap-1.5">
                              <RotateCcw className="w-3.5 h-3.5" /> Chạm để xem nghĩa &amp; ví dụ
                            </p>
                          </div>
                        }
                        back={
                          <div className="space-y-4">
                            <div className="flex items-start justify-between gap-2 border-b border-[#dbe6fe] pb-3">
                              <div>
                                <div className="text-xs font-bold text-[#1849a9] uppercase">Nghĩa tiếng Việt</div>
                                <div className="text-2xl font-extrabold text-[#14161a] mt-0.5">{currentCard.meaningVi}</div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakWord(currentCard.word, 'en-US');
                                }}
                                className="p-2 rounded-xl bg-white border border-[#c7d7fe] text-[#1849a9] cursor-pointer"
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>
                            </div>

                            {(currentCard.exampleEn || currentCard.exampleVi) && (
                              <div className="text-sm space-y-1 bg-white/80 rounded-xl p-3.5 border border-[#dbe6fe]">
                                {currentCard.exampleEn && <p className="font-medium text-[#14161a]">{currentCard.exampleEn}</p>}
                                {currentCard.exampleVi && <p className="text-[#1849a9] text-xs">{currentCard.exampleVi}</p>}
                              </div>
                            )}

                            {(currentCard.collocations || currentCard.synonyms) && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {currentCard.collocations && (
                                  <div className="bg-white/80 rounded-xl p-2.5 border border-[#e6e7eb]">
                                    <div className="font-bold text-[#525866]">Cụm từ</div>
                                    <div className="text-[#272b33] whitespace-pre-line mt-0.5">{currentCard.collocations}</div>
                                  </div>
                                )}
                                {currentCard.synonyms && (
                                  <div className="bg-white/80 rounded-xl p-2.5 border border-[#e6e7eb]">
                                    <div className="font-bold text-[#147a4c]">Đồng nghĩa</div>
                                    <div className="text-[#272b33] whitespace-pre-line mt-0.5">{currentCard.synonyms}</div>
                                  </div>
                                )}
                              </div>
                            )}

                            {currentCard.toeicTip && (
                              <div className="flex items-start gap-2 text-xs bg-[#fef7e6] border border-[#fde68a] rounded-xl p-3 text-[#78350f]">
                                <Lightbulb className="w-4 h-4 text-[#b45309] shrink-0 mt-0.5" />
                                <span>{currentCard.toeicTip}</span>
                              </div>
                            )}
                          </div>
                        }
                      />

                      {/* 2-choice Review Controls — always active on both English & Vietnamese sides */}
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => handleRate(1)}
                            className="py-3 px-3 min-h-[58px] rounded-xl border border-[#f5b4b0] bg-white hover:bg-[#fdecec]/50 active:scale-[0.97] cursor-pointer transition-all text-center shadow-2xs"
                          >
                            <div className="font-bold text-sm text-[#c4332b]">← Chưa nhớ</div>
                            <div className="text-[11px] text-[#6e7687] mt-0.5">Đưa xuống cuối lượt ôn</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRate(5)}
                            className="py-3 px-3 min-h-[58px] rounded-xl border border-[#9fd7b5] bg-white hover:bg-[#e9f7ee]/60 active:scale-[0.97] cursor-pointer transition-all text-center shadow-2xs"
                          >
                            <div className="font-bold text-sm text-[#147a4c]">Đã thuộc →</div>
                            <div className="text-[11px] text-[#6e7687] mt-0.5">Hoàn thành từ này</div>
                          </button>
                        </div>
                        <p className="sm:hidden text-center text-[11px] text-[#9aa2b1]">
                          Vuốt trái: Chưa nhớ · Vuốt phải: Đã thuộc
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: TOEIC Dictionary — 2-step Year Card Grid -> Paginated Vocabulary List (matches 25 Chủ đề) */}
      {tab === 'dictionary' && (
        dictYear === 0 ? (
          <div className="space-y-4">
            {dictCollectionsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-2xl bg-[#eceef2] animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {dictCollections.map((col, idx) => (
                  <StaggerItem key={col.year} index={Math.min(idx, 9)}>
                    <SpotlightCard className="h-full">
                      <button
                        type="button"
                        onClick={() => openDictYear(col.year)}
                        className="w-full h-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-xl bg-[#f2f3f5] border border-[#e6e7eb] text-[#14161a] font-mono font-semibold text-sm flex items-center justify-center shrink-0 group-hover:bg-[#14161a] group-hover:text-white group-hover:border-[#14161a] transition-colors duration-200 tabular-nums">
                            {col.year}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-[#14161a] text-[15px] leading-snug truncate">
                              {col.title.replace(/^ETS\s+/i, '')}
                            </h3>
                            <div className="text-xs text-[#6e7687] mt-1 tabular-nums">
                              {col.testCount} đề
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#9aa2b1] group-hover:text-[#14161a] group-hover:translate-x-0.5 transition-all duration-200 shrink-0" />
                      </button>
                    </SpotlightCard>
                  </StaggerItem>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Year Detail Header */}
            <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => openDictYear(0)}
                  aria-label="Quay lại danh sách bộ năm"
                  className="w-9 h-9 rounded-xl bg-[#fafafa] border border-[#e6e7eb] hover:border-[#cfd4de] text-[#525866] hover:text-[#14161a] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#14161a] truncate">
                    Từ vựng TOEIC {dictYear}
                  </h2>
                  {dictData && (
                    <div className="text-xs text-[#6e7687] tabular-nums mt-0.5">
                      {dictData.totalElements.toLocaleString('vi-VN')} từ vựng
                    </div>
                  )}
                </div>
              </div>

              <PhationButton
                size="sm"
                variant="secondary"
                className="w-full sm:w-auto shrink-0"
                loading={addingDictYear}
                onClick={handleAddWholeDictYear}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Lưu cả bộ {dictYear}</span>
              </PhationButton>
            </div>

            {dictLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-44 bg-[#eceef2] rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(dictData?.items || []).map((v) => (
                    <div
                      key={v.id}
                      className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-extrabold text-base text-[#14161a]">{v.word}</div>
                            <div className="text-xs text-[#6e7687] font-mono mt-0.5">
                              {v.partOfSpeech} {v.ipaUs}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakWord(v.word, 'en-US')}
                            title="Nghe phát âm"
                            className="p-2 rounded-lg bg-[#eef4ff] text-[#1849a9] hover:bg-[#dbe6fe] cursor-pointer shrink-0"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-sm font-semibold text-[#14161a]">{v.meaningVi}</p>
                        {v.exampleEn && (
                          <button
                            type="button"
                            onClick={() => speakWord(v.exampleEn, 'en-US')}
                            title="Bấm để nghe câu ví dụ"
                            className="block w-full text-left text-xs text-[#525866] hover:text-[#1849a9] leading-relaxed line-clamp-2 cursor-pointer transition-colors"
                          >
                            ▸ {v.exampleEn}
                          </button>
                        )}
                        {v.toeicTip && (
                          <div className="text-[11.5px] text-[#78350f] bg-[#fef7e6] border border-[#fde68a] rounded-xl px-2.5 py-1.5 flex items-start gap-1.5">
                            <Lightbulb className="w-3.5 h-3.5 text-[#b45309] shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{v.toeicTip}</span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-[#f0f1f4] flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleSaveFromDict(v)}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                            v.savedByUser
                              ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#147a4c]'
                              : 'bg-white border-[#e6e7eb] text-[#525866] hover:border-[#1849a9] hover:text-[#1849a9]'
                          }`}
                        >
                          {v.savedByUser ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                          <span>{v.savedByUser ? 'Đã lưu' : 'Lưu thẻ'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {dictData && (
                  <PaginationBar
                    page={dictPage + 1}
                    totalPages={dictData.totalPages}
                    totalItems={dictData.totalElements}
                    pageSize={dictPageSize}
                    onPageChange={(p) => setDictPage(p - 1)}
                    pageSizeOptions={[24, 48, 72]}
                    onPageSizeChange={(n) => {
                      setDictPageSize(n);
                      setDictPage(0);
                    }}
                    itemLabel="từ vựng"
                  />
                )}

                {/* Prev / Next Year Footer */}
                <div className="pt-3 border-t border-[#e6e7eb] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {prevDictCol ? (
                    <button
                      type="button"
                      onClick={() => openDictYear(prevDictCol.year)}
                      className="flex items-center gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors text-left cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 text-[#6e7687] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#6e7687]">Bộ trước</div>
                        <div className="text-sm font-bold text-[#14161a] truncate">
                          {prevDictCol.title.replace(/^ETS\s+/i, '')}
                        </div>
                      </div>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextDictCol && (
                    <button
                      type="button"
                      onClick={() => openDictYear(nextDictCol.year)}
                      className="flex items-center justify-end gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors text-right cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[#6e7687]">Bộ tiếp theo</div>
                        <div className="text-sm font-bold text-[#14161a] truncate">
                          {nextDictCol.title.replace(/^ETS\s+/i, '')}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#6e7687] shrink-0" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )
      )}

      {/* Confirm Clear Entire Notebook Modal */}
      <SheetModal
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Xóa toàn bộ Sổ từ của tôi?"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#525866] leading-relaxed">
            Bạn sắp xóa toàn bộ <strong className="text-[#14161a]">{(stats?.totalSaved ?? notebook.length).toLocaleString('vi-VN')} từ</strong> trong Sổ từ của tôi. Thao tác này không thể hoàn tác.
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <PhationButton
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={() => setClearConfirmOpen(false)}
            >
              Hủy
            </PhationButton>
            <PhationButton
              variant="danger"
              className="w-full sm:w-auto"
              loading={clearingAll}
              onClick={handleClearNotebook}
            >
              <Trash2 className="w-4 h-4" />
              <span>Xóa toàn bộ</span>
            </PhationButton>
          </div>
        </div>
      </SheetModal>

      {/* Add Custom Word Modal */}
      <SheetModal open={addOpen} onClose={() => setAddOpen(false)} title="Thêm từ vào Sổ từ của tôi">
        <form onSubmit={handleAddCustom} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Từ vựng *</label>
              <input
                required
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="accommodate"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nghĩa tiếng Việt *</label>
              <input
                required
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
                placeholder="linh động đáp ứng, chứa được"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600 outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Từ loại</label>
              <input
                value={newPos}
                onChange={(e) => setNewPos(e.target.value)}
                placeholder="v, n, adj, phr.v"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Trình độ CEFR</label>
              <PhationSelect
                value={newCefr}
                onChange={(val) => setNewCefr(String(val))}
                ariaLabel="Trình độ CEFR"
                className="w-full"
                options={SHARED_CONSTANTS.cefrLevels.map((l) => ({ value: l, label: CEFR_LABELS[l] || l }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Câu ví dụ</label>
            <textarea
              rows={2}
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              placeholder="The hall can accommodate up to 300 guests."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <PhationButton variant="secondary" type="button" onClick={() => setAddOpen(false)}>
              Hủy
            </PhationButton>
            <PhationButton type="submit" loading={savingCustom}>
              Lưu vào Sổ từ
            </PhationButton>
          </div>
        </form>
      </SheetModal>
    </div>
  );
}
