import { memo } from 'react';
import { motion } from 'motion/react';
import { Flag, StickyNote } from 'lucide-react';
import { resolveMediaUrl } from '@/config/shared';
import { QuestionExamDto } from '@/types';
import { InlineAudioPlayer } from '@/components/InlineAudioPlayer';
import { MOTION } from '@/motion/tokens';

export const ExamQuestionCard = memo(function ExamQuestionCard({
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
              note ? 'bg-blue-50 text-blue-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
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
