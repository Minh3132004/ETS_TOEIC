import { QuestionExamDto } from '@/types';
import { SheetModal } from '@/motion/PhationPrimitives';

interface AnswerSheetProps {
  parts: number[];
  questionsByPart: Map<number, QuestionExamDto[]>;
  answers: Record<number, string>;
  flagged: Set<number>;
  answeredCount: number;
  totalQuestions: number;
  onJump: (q: QuestionExamDto) => void;
}

export function DesktopAnswerSheet({
  parts,
  questionsByPart,
  answers,
  flagged,
  answeredCount,
  totalQuestions,
  onJump,
}: AnswerSheetProps) {
  return (
    <aside className="hidden lg:block lg:col-span-3 sticky top-36 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs max-h-[calc(100vh-10rem)] overflow-y-auto">
      <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
        <span className="font-bold text-slate-900 text-sm">Phiếu trả lời</span>
        <span className="text-xs font-bold text-blue-700 tabular-nums">
          {answeredCount}/{totalQuestions}
        </span>
      </div>

      <div className="space-y-4">
        {parts.map((p) => {
          const pQs = questionsByPart.get(p) || [];
          return (
            <div key={p}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Part {p}</div>
              <div className="grid grid-cols-5 gap-1.5">
                {pQs.map((q) => {
                  const ans = answers[q.questionNumber];
                  const isFlag = flagged.has(q.questionNumber);
                  return (
                    <button
                      key={q.questionNumber}
                      type="button"
                      onClick={() => onJump(q)}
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
  );
}

export function MobileAnswerSheetModal({
  open,
  onClose,
  parts,
  questionsByPart,
  answers,
  flagged,
  answeredCount,
  totalQuestions,
  onJump,
}: AnswerSheetProps & { open: boolean; onClose: () => void }) {
  return (
    <SheetModal open={open} onClose={onClose} title={`Phiếu trả lời (${answeredCount}/${totalQuestions})`}>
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
                      onClick={() => onJump(q)}
                      className={`relative h-9 rounded-lg text-xs font-bold tabular-nums border cursor-pointer ${
                        ans ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'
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
  );
}
