import { memo, useMemo } from 'react';
import { ChevronDown, ChevronUp, Highlighter, Trash2 } from 'lucide-react';
import { GroupExamDto, HighlightRange, QuestionExamDto } from '@/types';
import { extractClosestMeaningTerms, renderPassageText } from '@/utils/passageHighlight';

/**
 * Memoized Part 6/7 passage pane so clicking answers on the right never re-parses
 * or re-renders highlighted passages on the left (keeps Part 7 locked at 60fps).
 */
export const ReadingPassagePane = memo(function ReadingPassagePane({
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
