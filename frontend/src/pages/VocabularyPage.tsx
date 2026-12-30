import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Lightbulb,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS } from '@/config/shared';
import { UserVocabDto, VocabEntryDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { speakWord } from '@/components/VocabCardTable';
import { CommonVocab1000Panel } from '@/components/CommonVocab1000Panel';
import {
  DigitRoll,
  Flashcard3D,
  PhationButton,
  SegmentedPill,
  SheetModal,
  StaggerItem,
} from '@/motion/PhationPrimitives';

export function VocabularyPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [tab, setTab] = useState<'common1000' | 'flashcards' | 'notebook' | 'dictionary'>('common1000');

  // Dictionary filters
  const [dictQuery, setDictQuery] = useState('');
  const [dictCefr, setDictCefr] = useState('');
  const [dictPart, setDictPart] = useState<number>(0);
  const [dictPage, setDictPage] = useState(0);

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  // Add custom word modal
  const [addOpen, setAddOpen] = useState(false);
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
  });

  const { data: notebook = [] } = useQuery({
    queryKey: ['vocab-notebook'],
    queryFn: api.getNotebook,
    enabled: !!user,
  });

  const { data: dueCards = [], refetch: refetchDue } = useQuery({
    queryKey: ['vocab-due'],
    queryFn: api.getDueFlashcards,
    enabled: !!user,
  });

  const { data: dictData, isLoading: dictLoading } = useQuery({
    queryKey: ['vocab-dictionary', dictQuery, dictCefr, dictPart, dictPage],
    queryFn: () =>
      api.searchDictionary({
        q: dictQuery || undefined,
        cefr: dictCefr || undefined,
        part: dictPart || undefined,
        page: dictPage,
        size: 24,
      }),
  });

  const currentCard: UserVocabDto | undefined = dueCards[cardIdx] || dueCards[0];

  const handleRate = useCallback(
    async (quality: number) => {
      if (!currentCard || ratingBusy) return;
      setRatingBusy(true);
      try {
        await api.reviewFlashcard(currentCard.id, quality);
        setFlipped(false);
        setReviewedCount((c) => c + 1);
        await Promise.all([
          refetchDue(),
          queryClient.invalidateQueries({ queryKey: ['vocab-stats'] }),
          queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] }),
        ]);
        setCardIdx(0);
      } catch (e: any) {
        pushToast(e.message || 'Không thể lưu kết quả ôn tập', 'error');
      } finally {
        setRatingBusy(false);
      }
    },
    [currentCard, ratingBusy, refetchDue, queryClient, pushToast]
  );

  // Keyboard shortcuts 1/2/3/4 when flashcard is flipped
  useEffect(() => {
    if (tab !== 'flashcards' || !flipped || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') handleRate(1);
      else if (e.key === '2') handleRate(3);
      else if (e.key === '3') handleRate(4);
      else if (e.key === '4') handleRate(5);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, flipped, currentCard, handleRate]);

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

  const handleDeleteNotebook = async (id: number) => {
    try {
      await api.deleteVocab(id);
      pushToast('Đã xóa khỏi sổ từ vựng', 'info');
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể xóa', 'error');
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Từ vựng TOEIC & Flashcard SM-2</h1>
          <p className="text-sm text-[#525866] mt-1">
            Tra cứu kho từ vựng ETS 2019–2027 (IPA, CEFR, đồng/trái nghĩa, mẹo thi) và ôn tập lặp lại ngắt quãng.
          </p>
        </div>

        {user && (
          <PhationButton size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>Thêm từ mới</span>
          </PhationButton>
        )}
      </div>

      {/* Stats Strip */}
      {user && stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {[
            { label: 'Cần ôn hôm nay', val: stats.dueNow, accent: 'text-amber-700 bg-amber-50 border-amber-200' },
            { label: 'Đã lưu trong sổ', val: stats.totalSaved, accent: 'text-blue-700 bg-blue-50 border-blue-200' },
            { label: 'Đã thuộc vững', val: stats.mastered, accent: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
            { label: 'Kho từ ETS', val: stats.dictionaryTotal, accent: 'text-slate-800 bg-white border-slate-200' },
          ].map((s, idx) => (
            <StaggerItem key={s.label} index={idx}>
              <div className={`rounded-2xl border p-4 ${s.accent}`}>
                <div className="text-xs font-bold uppercase tracking-wider opacity-80">{s.label}</div>
                <div className="text-2xl sm:text-3xl font-extrabold mt-1">
                  <DigitRoll value={s.val} />
                </div>
              </div>
            </StaggerItem>
          ))}
        </div>
      )}

      {/* Mode Tabs — horizontal swipe strip on mobile */}
      <SegmentedPill
        layoutId="vocab-page-tabs"
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { value: 'common1000', label: '1000 Từ Thông Dụng', badge: '20 bài' },
          { value: 'flashcards', label: 'Flashcard SM-2', badge: user ? dueCards.length : undefined },
          { value: 'notebook', label: 'Sổ của tôi', badge: user ? notebook.length : undefined },
          { value: 'dictionary', label: 'Từ điển ETS' },
        ]}
      />

      {/* TAB 0: 1000 Common TOEIC Words (20 Units + 3D Flashcards + Mini Quiz) */}
      {tab === 'common1000' && <CommonVocab1000Panel />}

      {/* TAB 1: SM-2 Flashcards */}
      {tab === 'flashcards' && (
        <div className="max-w-2xl mx-auto py-4 space-y-6">
          {!user ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-4">
              <Sparkles className="w-10 h-10 text-blue-600 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900">Đăng nhập để học Flashcard SM-2</h2>
              <p className="text-sm text-slate-600">
                Thuật toán Spaced Repetition (SM-2) tự động lên lịch nhắc lại từ khó đúng thời điểm trước khi bạn quên.
              </p>
              <PhationButton onClick={() => navigate('/auth')}>Đăng nhập ngay</PhationButton>
            </div>
          ) : !currentCard ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-xl font-extrabold text-slate-900">
                {notebook.length === 0
                  ? 'Sổ từ vựng của bạn đang trống'
                  : 'Tuyệt vời! Bạn đã ôn hết tất cả thẻ đến hạn hôm nay'}
              </h2>
              <p className="text-sm text-slate-600">
                {reviewedCount > 0
                  ? `Bạn vừa hoàn thành ${reviewedCount} lượt ôn tập trong phiên này.`
                  : 'Hãy lưu thêm từ từ kho Từ điển ETS hoặc từ trang Review sau mỗi bài thi.'}
              </p>
              <div className="flex justify-center gap-3">
                <PhationButton variant="secondary" onClick={() => setTab('dictionary')}>
                  <BookOpen className="w-4 h-4" />
                  <span>Khám phá kho từ ETS</span>
                </PhationButton>
                <PhationButton onClick={() => setAddOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Thêm từ thủ công</span>
                </PhationButton>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Còn {dueCards.length} thẻ cần ôn · Phiên này: {reviewedCount} thẻ</span>
                <span>Nhấn thẻ hoặc phím Space để lật</span>
              </div>

              <Flashcard3D
                flipped={flipped}
                onToggle={() => setFlipped((v) => !v)}
                front={
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-6">
                    <div className="flex items-center gap-2">
                      {currentCard.cefrLevel && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                          {currentCard.cefrLevel}
                        </span>
                      )}
                      {currentCard.partOfSpeech && (
                        <span className="text-xs font-semibold text-slate-500 italic">{currentCard.partOfSpeech}</span>
                      )}
                    </div>
                    <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">{currentCard.word}</h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakWord(currentCard.word, 'en-US');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-mono font-semibold cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>{currentCard.ipaUs || 'Nghe phát âm US'}</span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-400 pt-4 inline-flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5" /> Chạm để xem nghĩa & ví dụ
                    </p>
                  </div>
                }
                back={
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-blue-100 pb-3">
                      <div>
                        <div className="text-xs font-bold text-blue-700 uppercase">Nghĩa tiếng Việt</div>
                        <div className="text-2xl font-extrabold text-slate-900 mt-0.5">{currentCard.meaningVi}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakWord(currentCard.word, 'en-US');
                        }}
                        className="p-2 rounded-xl bg-white border border-blue-200 text-blue-700 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {(currentCard.exampleEn || currentCard.exampleVi) && (
                      <div className="text-sm space-y-1 bg-white/80 rounded-xl p-3.5 border border-blue-100">
                        {currentCard.exampleEn && <p className="font-medium text-slate-800">{currentCard.exampleEn}</p>}
                        {currentCard.exampleVi && <p className="text-blue-800 text-xs">{currentCard.exampleVi}</p>}
                      </div>
                    )}

                    {(currentCard.collocations || currentCard.synonyms) && (
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {currentCard.collocations && (
                          <div className="bg-white/80 rounded-xl p-2.5 border border-slate-200/70">
                            <div className="font-bold text-slate-500">Cụm từ</div>
                            <div className="text-slate-700 whitespace-pre-line mt-0.5">{currentCard.collocations}</div>
                          </div>
                        )}
                        {currentCard.synonyms && (
                          <div className="bg-white/80 rounded-xl p-2.5 border border-slate-200/70">
                            <div className="font-bold text-emerald-700">Đồng nghĩa</div>
                            <div className="text-slate-700 whitespace-pre-line mt-0.5">{currentCard.synonyms}</div>
                          </div>
                        )}
                      </div>
                    )}

                    {currentCard.toeicTip && (
                      <div className="flex items-start gap-2 text-xs bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950">
                        <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>{currentCard.toeicTip}</span>
                      </div>
                    )}
                  </div>
                }
              />

              {/* SM-2 Rating Controls */}
              <div className="space-y-2">
                <div className="text-center text-xs font-semibold text-slate-500">
                  {flipped ? 'Đánh giá mức độ ghi nhớ (phím 1–4):' : 'Lật thẻ trước khi đánh giá'}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {SHARED_CONSTANTS.sm2.ratings.map((r, i) => (
                    <button
                      key={r.code}
                      type="button"
                      disabled={!flipped || ratingBusy}
                      onClick={() => handleRate(r.quality)}
                      style={{ borderColor: flipped ? `${r.color}55` : undefined }}
                      className="py-3 px-1.5 sm:px-2 min-h-[52px] rounded-xl border bg-white hover:bg-[#fafafa] active:scale-[0.96] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-all text-center shadow-2xs"
                    >
                      <div style={{ color: r.color }} className="font-bold text-xs sm:text-sm">
                        {r.label}
                      </div>
                      <div className="hidden sm:block text-[11px] text-[#6e7687] mt-0.5">Phím {i + 1}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Personal Notebook */}
      {tab === 'notebook' && (
        <div className="space-y-4">
          {!user ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <p className="text-slate-600 font-medium">Đăng nhập để xem và quản lý Sổ từ vựng cá nhân.</p>
              <PhationButton onClick={() => navigate('/auth')}>Đăng nhập</PhationButton>
            </div>
          ) : notebook.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500">
              Bạn chưa lưu từ vựng nào. Hãy chuyển sang tab <strong>Kho từ điển ETS</strong> để thêm từ!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {notebook.map((item, idx) => {
                const isDue = new Date(item.nextReviewAt) <= new Date();
                return (
                  <StaggerItem key={item.id} index={Math.min(idx, 10)}>
                    <div className="h-full bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-lg text-slate-900">{item.word}</span>
                              {item.cefrLevel && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                                  {item.cefrLevel}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              {item.partOfSpeech} {item.ipaUs}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => speakWord(item.word, 'en-US')}
                              className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 cursor-pointer"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNotebook(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm font-semibold text-slate-800 mt-2.5">{item.meaningVi}</p>
                        {item.exampleEn && (
                          <p className="text-xs text-slate-600 mt-2 italic border-l-2 border-blue-200 pl-2.5">
                            {item.exampleEn}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          Ôn {item.repetitions} lần · Chu kỳ {item.intervalDays} ngày
                        </span>
                        <span
                          className={`font-bold px-2 py-0.5 rounded-full ${
                            isDue ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isDue ? 'Cần ôn ngay' : 'Đúng tiến độ'}
                        </span>
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Global ETS TOEIC Dictionary */}
      {tab === 'dictionary' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#e6e7eb] rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dictQuery}
                onChange={(e) => {
                  setDictQuery(e.target.value);
                  setDictPage(0);
                }}
                placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
                className="w-full pl-10 pr-4 py-2.5 sm:py-2 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <select
                value={dictCefr}
                onChange={(e) => {
                  setDictCefr(e.target.value);
                  setDictPage(0);
                }}
                className="text-sm font-medium bg-[#f2f3f5] border border-[#e6e7eb] rounded-xl px-3 py-2.5 sm:py-2 cursor-pointer"
              >
                <option value="">Mọi CEFR</option>
                {SHARED_CONSTANTS.cefrLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    CEFR {lvl}
                  </option>
                ))}
              </select>

              <select
                value={dictPart}
                onChange={(e) => {
                  setDictPart(Number(e.target.value));
                  setDictPage(0);
                }}
                className="text-sm font-medium bg-[#f2f3f5] border border-[#e6e7eb] rounded-xl px-3 py-2.5 sm:py-2 cursor-pointer"
              >
                <option value={0}>Mọi Part (1–7)</option>
                {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                  <option key={p} value={p}>
                    Part {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dictLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-44 bg-slate-200/70 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              <div className="text-xs text-slate-500 font-medium">
                Tìm thấy <strong>{dictData?.totalElements.toLocaleString('vi-VN') || 0}</strong> mục từ vựng trong bộ ETS 2019–2027
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(dictData?.items || []).map((v) => (
                  <div key={v.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-base text-slate-900">{v.word}</span>
                            {v.cefrLevel && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                {v.cefrLevel}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              Part {v.partNumber}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            {v.partOfSpeech} {v.ipaUs}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakWord(v.word, 'en-US')}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-sm font-semibold text-slate-800">{v.meaningVi}</p>
                      {v.exampleEn && (
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{v.exampleEn}</p>
                      )}
                      {v.toeicTip && (
                        <p className="text-[11px] text-amber-900 bg-amber-50 rounded-lg px-2.5 py-1.5 line-clamp-2">
                          <strong>Mẹo:</strong> {v.toeicTip}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleSaveFromDict(v)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer ${
                          v.savedByUser
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700'
                        }`}
                      >
                        {v.savedByUser ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                        <span>{v.savedByUser ? 'Đã lưu' : 'Lưu Flashcard'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {dictData && dictData.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <PhationButton
                    variant="secondary"
                    size="sm"
                    disabled={dictPage <= 0}
                    onClick={() => setDictPage((p) => Math.max(0, p - 1))}
                  >
                    ← Trang trước
                  </PhationButton>
                  <span className="text-xs font-bold text-slate-600 tabular-nums">
                    Trang {dictPage + 1} / {dictData.totalPages}
                  </span>
                  <PhationButton
                    variant="secondary"
                    size="sm"
                    disabled={dictPage + 1 >= dictData.totalPages}
                    onClick={() => setDictPage((p) => p + 1)}
                  >
                    Trang sau →
                  </PhationButton>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Add Custom Word Modal */}
      <SheetModal open={addOpen} onClose={() => setAddOpen(false)} title="Thêm từ vựng vào Sổ Flashcard">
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
              <select
                value={newCefr}
                onChange={(e) => setNewCefr(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {SHARED_CONSTANTS.cefrLevels.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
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
              Lưu vào Flashcard
            </PhationButton>
          </div>
        </form>
      </SheetModal>
    </div>
  );
}
