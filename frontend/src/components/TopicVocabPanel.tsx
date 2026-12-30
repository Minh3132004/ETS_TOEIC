import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Lightbulb,
  Plus,
  Search,
  Volume2,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS } from '@/config/shared';
import { TopicVocabItemDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { speakWord } from '@/components/VocabCardTable';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';
import { DigitRoll, PhationButton } from '@/motion/PhationPrimitives';

function bandBadgeClass(band: string): string {
  if (band.startsWith('450')) return 'bg-[#e9f7ee] text-[#147a4c] border-[#bfe8cd]';
  if (band.startsWith('650')) return 'bg-[#eef4ff] text-[#1849a9] border-[#c7d7fe]';
  return 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]';
}

export function TopicVocabPanel() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [topicId, setTopicId] = useState('');
  const [band, setBand] = useState('');
  const [cefr, setCefr] = useState('');
  const [query, setQuery] = useState('');
  const [unlearnedOnly, setUnlearnedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(18);
  const [addingTopic, setAddingTopic] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['vocab-topics', topicId, band, cefr, query, unlearnedOnly],
    queryFn: () =>
      api.getTopicVocab({
        topic: topicId || undefined,
        band: band || undefined,
        cefr: cefr || undefined,
        q: query.trim() || undefined,
        unlearnedOnly: unlearnedOnly || undefined,
      }),
  });

  useEffect(() => {
    setPage(1);
  }, [topicId, band, cefr, query, unlearnedOnly, pageSize]);

  const items = data?.items || [];
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const pagedItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  );

  const topicOptions = useMemo(() => {
    const base = [{ value: '', label: 'Tất cả 25 chủ đề' }];
    if (!data?.topics) return base;
    return [
      ...base,
      ...data.topics.map((t) => ({
        value: t.topicId,
        label: `${t.topicOrder}. ${t.titleVi} (${t.total})`,
        hint: t.titleEn,
      })),
    ];
  }, [data?.topics]);

  const handleToggleMastered = async (item: TopicVocabItemDto) => {
    try {
      await api.toggleTopicVocabMastered(item.id);
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể cập nhật tiến độ', 'error');
    }
  };

  const handleSaveWord = async (item: TopicVocabItemDto) => {
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu từ vào Sổ từ của tôi', 'info');
      navigate('/auth');
      return;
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
        toeicTip: item.mnemonicTip || `${item.topicTitleVi} · Band ${item.targetBand}`,
      });
      pushToast(`Đã lưu "${item.word}" vào Sổ từ của tôi`, 'success');
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu từ', 'error');
    }
  };

  const handleAddWholeTopic = async () => {
    if (!topicId) return;
    if (!user) {
      pushToast('Vui lòng đăng nhập để lưu bộ từ vào Sổ từ của tôi', 'info');
      navigate('/auth');
      return;
    }
    setAddingTopic(true);
    try {
      const res = await api.addTopicVocabToFlashcards(topicId);
      pushToast(`Đã thêm ${res.addedCount} từ mới vào Sổ từ của tôi`, 'success');
      queryClient.invalidateQueries({ queryKey: ['vocab-topics'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể nạp chủ đề', 'error');
    } finally {
      setAddingTopic(false);
    }
  };

  const totalCount = data?.totalCount || 2245;
  const masteredCount = data?.masteredCount || 0;
  const progressPct = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Slim Progress + Filters Card */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 text-xs text-[#525866] tabular-nums">
            <span>
              Đã thuộc{' '}
              <strong className="text-[#147a4c]">
                <DigitRoll value={masteredCount} />/{totalCount.toLocaleString('vi-VN')}
              </strong>{' '}
              ({progressPct}%)
            </span>
            <div className="w-24 h-1.5 rounded-full bg-[#eef0f4] overflow-hidden hidden sm:block">
              <div
                className="h-full bg-[#147a4c] origin-left rounded-full"
                style={{ transform: `scaleX(${Math.max(progressPct / 100, masteredCount > 0 ? 0.03 : 0)})` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {topicId && (
              <PhationButton size="sm" variant="secondary" loading={addingTopic} onClick={handleAddWholeTopic}>
                <Plus className="w-3.5 h-3.5" />
                <span>Lưu cả chủ đề</span>
              </PhationButton>
            )}
            <button
              type="button"
              onClick={() => setUnlearnedOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                unlearnedOnly
                  ? 'bg-[#eef4ff] border-[#1849a9] text-[#1849a9]'
                  : 'bg-white border-[#e6e7eb] text-[#525866] hover:border-[#cfd4de]'
              }`}
            >
              Chưa thuộc
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm từ..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-2">
            <PhationSelect
              value={topicId}
              onChange={(v) => setTopicId(String(v))}
              ariaLabel="Chọn chủ đề"
              className="w-full lg:w-56"
              options={topicOptions}
            />
            <PhationSelect
              value={band}
              onChange={(v) => setBand(String(v))}
              ariaLabel="Chọn mục tiêu điểm"
              className="w-full lg:w-32"
              options={[
                { value: '', label: 'Mọi Band' },
                { value: '450+', label: 'Band 450+' },
                { value: '650+', label: 'Band 650+' },
                { value: '800+', label: 'Band 800+' },
              ]}
            />
            <PhationSelect
              value={cefr}
              onChange={(v) => setCefr(String(v))}
              ariaLabel="Chọn cấp độ"
              align="right"
              className="w-full lg:w-36"
              options={[
                { value: '', label: 'Mọi cấp độ' },
                ...SHARED_CONSTANTS.cefrLevels.map((lvl) => ({ value: lvl, label: lvl })),
              ]}
            />
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-48 bg-[#eceef2] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center space-y-3">
          <p className="text-sm text-[#525866]">Không có từ vựng nào khớp bộ lọc hiện tại.</p>
          <PhationButton
            size="sm"
            variant="secondary"
            onClick={() => {
              setTopicId('');
              setBand('');
              setCefr('');
              setQuery('');
              setUnlearnedOnly(false);
            }}
          >
            Đặt lại bộ lọc
          </PhationButton>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pagedItems.map((item) => (
              <div
                key={item.id}
                className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors ${
                  item.mastered ? 'border-[#bfe8cd] bg-[#f8fdf9]' : 'border-[#e6e7eb]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-base text-[#14161a]">{item.word}</span>
                        <span
                          className={`text-[10.5px] font-mono font-bold px-1.5 py-0.5 rounded border ${bandBadgeClass(
                            item.targetBand
                          )}`}
                        >
                          {item.targetBand}
                        </span>
                        {item.cefrLevel && (
                          <span className="text-[10.5px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#525866]">
                            {item.cefrLevel}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6e7687] font-mono mt-0.5">
                        {item.partOfSpeech} {item.ipa}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakWord(item.word, 'en-US')}
                      title="Nghe phát âm"
                      className="p-1.5 rounded-lg bg-[#eef4ff] text-[#1849a9] hover:bg-[#dbe6fe] cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-[11px] font-semibold text-[#1849a9]">{item.topicTitleVi}</div>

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
            page={page}
            totalPages={totalPages}
            totalItems={items.length}
            pageSize={pageSize}
            onPageChange={setPage}
            pageSizeOptions={[18, 36, 72]}
            onPageSizeChange={setPageSize}
            itemLabel="từ vựng"
          />
        </>
      )}
    </div>
  );
}
