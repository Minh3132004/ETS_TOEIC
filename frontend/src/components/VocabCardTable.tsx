import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BookmarkCheck, BookmarkPlus, Lightbulb, Volume2 } from 'lucide-react';
import { VocabEntryDto } from '@/types';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';

export function speakWord(word: string, accent: 'en-US' | 'en-GB' = 'en-US') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = accent;
  u.rate = 0.92;
  window.speechSynthesis.speak(u);
}

const CEFR_BADGE: Record<string, string> = {
  A1: 'bg-slate-100 text-slate-700',
  A2: 'bg-sky-50 text-sky-700',
  B1: 'bg-blue-50 text-blue-700',
  B2: 'bg-indigo-50 text-indigo-700',
  C1: 'bg-purple-50 text-purple-700',
  C2: 'bg-rose-50 text-rose-700',
};

export function VocabCardTable({ items }: { items: VocabEntryDto[] }) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [savedSet, setSavedSet] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.savedByUser).map((i) => i.word.toLowerCase()))
  );
  const [savingWord, setSavingWord] = useState<string | null>(null);

  if (!items || items.length === 0) return null;

  const handleSave = async (v: VocabEntryDto) => {
    if (!user) {
      pushToast('Đăng nhập để lưu từ vựng vào Sổ Flashcard cá nhân', 'info');
      return;
    }
    setSavingWord(v.word);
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
      setSavedSet((prev) => new Set(prev).add(v.word.toLowerCase()));
      queryClient.invalidateQueries({ queryKey: ['vocab-stats'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-notebook-page'] });
      queryClient.invalidateQueries({ queryKey: ['vocab-due'] });
      pushToast(`Đã lưu "${v.word}" vào Sổ từ vựng`, 'success');
    } catch (e: any) {
      pushToast(e.message || 'Không thể lưu từ vựng', 'error');
    } finally {
      setSavingWord(null);
    }
  };

  return (
    <div className="mt-4 border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Từ vựng trọng tâm ({items.length})
        </span>
      </div>
      <div className="divide-y divide-slate-100">
        {items.map((v, idx) => {
          const isSaved = savedSet.has(v.word.toLowerCase());
          return (
            <div key={`${v.id}-${idx}`} className="p-4 hover:bg-slate-50/50 transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900">{v.word}</span>
                  {v.partOfSpeech && (
                    <span className="text-xs font-medium text-slate-500 italic">{v.partOfSpeech}</span>
                  )}
                  {v.cefrLevel && (
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${CEFR_BADGE[v.cefrLevel] || 'bg-slate-100 text-slate-700'}`}>
                      {v.cefrLevel}
                    </span>
                  )}
                  {v.ipaUs && (
                    <button
                      type="button"
                      onClick={() => speakWord(v.word, 'en-US')}
                      title="Nghe phát âm Anh-Mỹ"
                      className="inline-flex items-center gap-1 text-xs font-mono text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>US {v.ipaUs}</span>
                    </button>
                  )}
                  {v.ipaUk && v.ipaUk !== v.ipaUs && (
                    <button
                      type="button"
                      onClick={() => speakWord(v.word, 'en-GB')}
                      title="Nghe phát âm Anh-Anh"
                      className="inline-flex items-center gap-1 text-xs font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>UK {v.ipaUk}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={savingWord === v.word}
                  onClick={() => handleSave(v)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                    isSaved
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                  <span>{isSaved ? 'Đã lưu' : 'Lưu Flashcard'}</span>
                </button>
              </div>

              <p className="text-sm font-semibold text-slate-800 mt-1.5">{v.meaningVi}</p>

              {(v.exampleEn || v.exampleVi) && (
                <div className="mt-2 pl-3 border-l-2 border-blue-200 text-xs space-y-0.5">
                  {v.exampleEn && <p className="text-slate-700">{v.exampleEn}</p>}
                  {v.exampleVi && <p className="text-blue-800/90">{v.exampleVi}</p>}
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {v.collocations && (
                  <div className="bg-slate-50 rounded-lg p-2 border border-slate-100">
                    <div className="font-bold text-slate-500 mb-0.5">Cụm từ</div>
                    <div className="text-slate-700 whitespace-pre-line">{v.collocations}</div>
                  </div>
                )}
                {v.synonyms && (
                  <div className="bg-emerald-50/50 rounded-lg p-2 border border-emerald-100">
                    <div className="font-bold text-emerald-700 mb-0.5">Đồng nghĩa</div>
                    <div className="text-slate-700 whitespace-pre-line">{v.synonyms}</div>
                  </div>
                )}
                {v.antonyms && (
                  <div className="bg-rose-50/50 rounded-lg p-2 border border-rose-100">
                    <div className="font-bold text-rose-700 mb-0.5">Trái nghĩa</div>
                    <div className="text-slate-700 whitespace-pre-line">{v.antonyms}</div>
                  </div>
                )}
                {v.wordFamily && (
                  <div className="bg-indigo-50/50 rounded-lg p-2 border border-indigo-100">
                    <div className="font-bold text-indigo-700 mb-0.5">Họ từ</div>
                    <div className="text-slate-700 whitespace-pre-line">{v.wordFamily}</div>
                  </div>
                )}
              </div>

              {v.toeicTip && (
                <div className="mt-2.5 flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/70 text-xs text-amber-950">
                  <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Mẹo TOEIC:</strong> {v.toeicTip}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
