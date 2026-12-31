import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Plus,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { TopicSummaryDto, TopicVocabItemDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { speakWord } from '@/components/VocabCardTable';
import { PaginationBar } from '@/components/PaginationBar';
import { DigitRoll, PhationButton, SpotlightCard, StaggerItem } from '@/motion/PhationPrimitives';

export function TopicVocabPanel() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [topicPage, setTopicPage] = useState(1);
  const [topicPageSize, setTopicPageSize] = useState(12);
  const [wordPage, setWordPage] = useState(1);
  const [wordPageSize, setWordPageSize] = useState(18);
  const [addingTopic, setAddingTopic] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vocab-topics', selectedTopicId || 'catalog'],
    queryFn: () =>
      api.getTopicVocab({
        topic: selectedTopicId || undefined,
        includeItems: Boolean(selectedTopicId),
      }),
    staleTime: 60_000,
  });

  const topics: TopicSummaryDto[] = data?.topics || [];
  const items: TopicVocabItemDto[] = data?.items || [];

  useEffect(() => {
    setWordPage(1);
  }, [selectedTopicId, wordPageSize]);

  useEffect(() => {
    setTopicPage(1);
  }, [topicPageSize]);

  const pagedTopics = useMemo(
    () => topics.slice((topicPage - 1) * topicPageSize, topicPage * topicPageSize),
    [topics, topicPage, topicPageSize]
  );

  const pagedItems = useMemo(
    () => items.slice((wordPage - 1) * wordPageSize, wordPage * wordPageSize),
    [items, wordPage, wordPageSize]
  );

  const selectedTopicIdx = topics.findIndex((t) => t.topicId === selectedTopicId);
  const selectedTopic = selectedTopicIdx >= 0 ? topics[selectedTopicIdx] : null;
  const prevTopic = selectedTopicIdx > 0 ? topics[selectedTopicIdx - 1] : null;
  const nextTopic =
    selectedTopicIdx >= 0 && selectedTopicIdx < topics.length - 1 ? topics[selectedTopicIdx + 1] : null;

  const openTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleMastered = async (item: TopicVocabItemDto) => {
    const qKey = ['vocab-topics', selectedTopicId || 'catalog'] as const;
    const prev = queryClient.getQueryData<typeof data>(qKey);
    const nextMastered = !item.mastered;
    const delta = nextMastered ? 1 : -1;
    if (prev) {
      queryClient.setQueryData(qKey, {
        ...prev,
        masteredCount: Math.max(0, prev.masteredCount + delta),
        topics: prev.topics.map((t) =>
          t.topicId === item.topicId ? { ...t, mastered: Math.max(0, t.mastered + delta) } : t
        ),
        items: prev.items.map((it) => (it.id === item.id ? { ...it, mastered: nextMastered } : it)),
      });
    }
    queryClient.setQueryData<typeof data>(['vocab-topics', 'catalog'], (old) =>
      old
        ? {
            ...old,
            masteredCount: Math.max(0, old.masteredCount + delta),
            topics: old.topics.map((t) =>
              t.topicId === item.topicId ? { ...t, mastered: Math.max(0, t.mastered + delta) } : t
            ),
          }
        : old
    );
    api.toggleTopicVocabMastered(item.id).catch((e: any) => {
      if (prev) queryClient.setQueryData(qKey, prev);
      queryClient.invalidateQueries({ queryKey: ['vocab-topics', 'catalog'] });
      pushToast(e?.message || 'Không thể cập nhật tiến độ', 'error');
    });
  };

  const handleSaveWord = async (item: TopicVocabItemDto) => {
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu từ vào Sổ từ của tôi', 'info');
      navigate('/auth');
      return;
    }
    const qKey = ['vocab-topics', selectedTopicId || 'catalog'] as const;
    const prev = queryClient.getQueryData<typeof data>(qKey);
    if (prev) {
      queryClient.setQueryData(qKey, {
        ...prev,
        items: prev.items.map((it) => (it.id === item.id ? { ...it, savedToFlashcards: true } : it)),
      });
    }
    try {
      await api.saveVocab({
        word: item.word,
        partOfSpeech: item.partOfSpeech,
        cefrLevel: item.cefrLevel || undefined,
        ipaUs: item.ipa,
        ipaUk: item.ipa,
        meaningVi: item.meaningVi,
        exampleEn: item.examples?.[0] || undefined,
        toeicTip: item.mnemonicTip || item.topicTitleVi,
      });
      pushToast(`Đã lưu "${item.word}" vào Sổ từ của tôi`, 'success');
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      if (prev) queryClient.setQueryData(qKey, prev);
      pushToast(e.message || 'Không thể lưu từ', 'error');
    }
  };

  const handleAddWholeTopic = async () => {
    if (!selectedTopicId) return;
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu bộ từ vào Sổ từ của tôi', 'info');
      navigate('/auth');
      return;
    }
    setAddingTopic(true);
    try {
      const res = await api.addTopicVocabToFlashcards(selectedTopicId);
      pushToast(`Đã thêm ${res.addedCount} từ mới vào Sổ từ của tôi`, 'success');
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu chủ đề', 'error');
    } finally {
      setAddingTopic(false);
    }
  };

  const totalCount = data?.totalCount || 2245;
  const masteredCount = data?.masteredCount || 0;
  const progressPct = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  /* ==========================================================================
     VIEW 1: 25 Topics Grid — tap any topic to open its full vocabulary list
     ========================================================================== */
  if (!selectedTopicId) {
    return (
      <div className="space-y-4">
        <div className="px-4 py-2.5 rounded-xl bg-white border border-[#e6e7eb] flex items-center justify-between gap-3 text-xs text-[#525866] tabular-nums">
          <span>
            Đã thuộc{' '}
            <strong className="text-[#147a4c]">
              <DigitRoll value={masteredCount} />/{totalCount.toLocaleString('vi-VN')}
            </strong>{' '}
            ({progressPct}%)
          </span>
          <div className="w-24 h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
            <div
              className="h-full bg-[#147a4c] origin-left rounded-full"
              style={{ transform: `scaleX(${Math.max(progressPct / 100, masteredCount > 0 ? 0.03 : 0)})` }}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl bg-[#eceef2] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {pagedTopics.map((topic, idx) => {
                const tPct = topic.total > 0 ? Math.round((topic.mastered / topic.total) * 100) : 0;
                return (
                  <StaggerItem key={topic.topicId} index={Math.min(idx, 10)}>
                    <SpotlightCard className="h-full">
                      <button
                        type="button"
                        onClick={() => openTopic(topic.topicId)}
                        className="w-full h-full text-left p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-xl bg-[#f2f3f5] border border-[#e6e7eb] text-[#14161a] font-mono font-semibold text-xs flex items-center justify-center shrink-0 group-hover:bg-[#14161a] group-hover:text-white group-hover:border-[#14161a] transition-colors duration-200 tabular-nums">
                            {String(topic.topicOrder).padStart(2, '0')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-[#14161a] text-[15px] leading-snug truncate">
                              {topic.titleVi}
                            </h3>
                            <div className="text-xs text-[#6e7687] truncate mt-0.5">{topic.titleEn}</div>
                            <div className="mt-2 flex items-center gap-2">
                              <div className="flex-1 max-w-[110px] h-1 rounded-full bg-[#eef0f4] overflow-hidden">
                                <div
                                  className="h-full bg-[#147a4c] origin-left rounded-full"
                                  style={{ transform: `scaleX(${tPct / 100})` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono text-[#6e7687] tabular-nums shrink-0">
                                {topic.mastered}/{topic.total}
                              </span>
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#9aa2b1] group-hover:text-[#14161a] group-hover:translate-x-0.5 transition-all duration-200 shrink-0" />
                      </button>
                    </SpotlightCard>
                  </StaggerItem>
                );
              })}
            </div>

            <PaginationBar
              page={topicPage}
              totalPages={Math.max(1, Math.ceil(topics.length / topicPageSize))}
              totalItems={topics.length}
              pageSize={topicPageSize}
              onPageChange={setTopicPage}
              pageSizeOptions={[12, 25]}
              onPageSizeChange={setTopicPageSize}
              itemLabel="chủ đề"
            />
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
     VIEW 2: Full Vocabulary List for the Selected Topic (zero filter bar)
     ========================================================================== */
  return (
    <div className="space-y-4">
      {/* Topic Detail Header */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => openTopic('')}
            aria-label="Quay lại danh sách 25 chủ đề"
            className="w-9 h-9 rounded-xl bg-[#fafafa] border border-[#e6e7eb] hover:border-[#cfd4de] text-[#525866] hover:text-[#14161a] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[#14161a] truncate">
              {selectedTopic ? `${selectedTopic.topicOrder}. ${selectedTopic.titleVi}` : 'Từ vựng chủ đề'}
            </h2>
            {selectedTopic && (
              <div className="text-xs text-[#6e7687] tabular-nums mt-0.5">
                {selectedTopic.titleEn} · Đã thuộc{' '}
                <strong className="text-[#147a4c]">
                  {selectedTopic.mastered}/{selectedTopic.total}
                </strong>{' '}
                từ
              </div>
            )}
          </div>
        </div>

        <PhationButton
          size="sm"
          variant="secondary"
          className="w-full sm:w-auto shrink-0"
          loading={addingTopic}
          onClick={handleAddWholeTopic}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Lưu cả chủ đề</span>
        </PhationButton>
      </div>

      {/* Full Vocabulary Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 bg-[#eceef2] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedItems.map((item) => (
              <div
                key={item.id}
                className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors ${
                  item.mastered ? 'border-[#bfe8cd] bg-[#f8fdf9]' : 'border-[#e6e7eb]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-base text-[#14161a]">{item.word}</div>
                      <div className="text-xs text-[#6e7687] font-mono mt-0.5">
                        {item.partOfSpeech} {item.ipa}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakWord(item.word, 'en-US')}
                      title="Nghe phát âm"
                      className="p-2 rounded-lg bg-[#eef4ff] text-[#1849a9] hover:bg-[#dbe6fe] cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-sm font-semibold text-[#14161a]">{item.meaningVi}</p>

                  {item.examples && item.examples.length > 0 && (
                    <div className="space-y-1 pt-0.5">
                      {item.examples.slice(0, 2).map((ex, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => speakWord(ex, 'en-US')}
                          title="Bấm để nghe câu ví dụ"
                          className="block w-full text-left text-xs text-[#525866] hover:text-[#1849a9] leading-relaxed cursor-pointer transition-colors"
                        >
                          ▸ {ex}
                        </button>
                      ))}
                    </div>
                  )}

                  {item.mnemonicTip && (
                    <div className="text-[11.5px] text-[#78350f] bg-[#fef7e6] border border-[#fde68a] rounded-xl px-2.5 py-1.5 flex items-start gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-[#b45309] shrink-0 mt-0.5" />
                      <span>{item.mnemonicTip}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[#f0f1f4] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleMastered(item)}
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                      item.mastered
                        ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#147a4c]'
                        : 'bg-white border-[#e6e7eb] text-[#525866] hover:border-[#147a4c] hover:text-[#147a4c]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{item.mastered ? 'Đã thuộc' : 'Đánh dấu thuộc'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveWord(item)}
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                      item.savedToFlashcards
                        ? 'bg-[#e9f7ee] border-[#9fd7b5] text-[#147a4c]'
                        : 'bg-white border-[#e6e7eb] text-[#525866] hover:border-[#1849a9] hover:text-[#1849a9]'
                    }`}
                  >
                    {item.savedToFlashcards ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    )}
                    <span>{item.savedToFlashcards ? 'Đã lưu' : 'Lưu thẻ'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={wordPage}
            totalPages={Math.max(1, Math.ceil(items.length / wordPageSize))}
            totalItems={items.length}
            pageSize={wordPageSize}
            onPageChange={setWordPage}
            pageSizeOptions={[18, 36, 72]}
            onPageSizeChange={setWordPageSize}
            itemLabel="từ vựng"
          />
        </div>
      )}

      {/* Prev / Next Topic Footer */}
      <div className="pt-3 border-t border-[#e6e7eb] grid grid-cols-1 sm:grid-cols-2 gap-3">
        {prevTopic ? (
          <button
            type="button"
            onClick={() => openTopic(prevTopic.topicId)}
            className="flex items-center gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors text-left cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-[#6e7687] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#6e7687]">Chủ đề trước</div>
              <div className="text-sm font-bold text-[#14161a] truncate">
                {prevTopic.topicOrder}. {prevTopic.titleVi}
              </div>
            </div>
          </button>
        ) : (
          <div />
        )}

        {nextTopic && (
          <button
            type="button"
            onClick={() => openTopic(nextTopic.topicId)}
            className="flex items-center justify-end gap-3 p-3.5 rounded-xl border border-[#e6e7eb] hover:border-[#1849a9] bg-white transition-colors text-right cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#6e7687]">Chủ đề tiếp theo</div>
              <div className="text-sm font-bold text-[#14161a] truncate">
                {nextTopic.topicOrder}. {nextTopic.titleVi}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#6e7687] shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
