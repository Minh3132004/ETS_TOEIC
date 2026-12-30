import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { MOTION } from '@/motion/tokens';
import { PhationSelect } from '@/components/PhationSelect';

interface PaginationBarProps {
  /** 1-indexed current page */
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  pageSizeOptions?: number[];
  onPageSizeChange?: (nextSize: number) => void;
  itemLabel?: string;
  scrollToTop?: boolean;
}

function buildPageList(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  pageSizeOptions,
  onPageSizeChange,
  scrollToTop = true,
}: PaginationBarProps) {
  const reduce = useReducedMotion();

  const safeTotalPages = Math.max(1, totalPages);
  const hasPageSize = Boolean(pageSizeOptions && onPageSizeChange);

  if (totalItems === 0 || (safeTotalPages <= 1 && !hasPageSize)) return null;

  const safePage = Math.max(1, Math.min(page, safeTotalPages));
  const pageList = buildPageList(safePage, safeTotalPages);

  const go = (p: number) => {
    const clamped = Math.max(1, Math.min(p, safeTotalPages));
    if (clamped === safePage) return;
    onPageChange(clamped);
    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    }
  };

  return (
    <div
      className={`flex flex-col sm:flex-row items-center gap-3 pt-2 ${
        hasPageSize && safeTotalPages > 1 ? 'justify-between' : 'justify-center'
      }`}
    >
      {hasPageSize && pageSizeOptions && onPageSizeChange && (
        <PhationSelect
          size="sm"
          ariaLabel="Số mục mỗi trang"
          value={pageSize}
          onChange={(val) => onPageSizeChange(Number(val))}
          options={pageSizeOptions.map((n) => ({ value: n, label: `${n} / trang` }))}
        />
      )}

      {safeTotalPages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-1.5 sm:gap-1 max-w-full">
          <motion.button
            type="button"
            disabled={safePage <= 1}
            onClick={() => go(safePage - 1)}
            whileTap={
              reduce || safePage <= 1
                ? undefined
                : { scale: 0.94, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
            }
            aria-label="Trang trước"
            className="h-10 sm:h-9 px-3 sm:px-2.5 rounded-xl border border-[#e6e7eb] bg-white text-[#14161a] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#fafafa] hover:border-[#cfd4de] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trước</span>
          </motion.button>

          {/* Compact mobile indicator so pagination never overflows narrow phones */}
          <span className="sm:hidden px-3 h-10 inline-flex items-center justify-center rounded-xl bg-[#f2f3f5] text-xs font-mono font-semibold text-[#14161a] tabular-nums">
            {safePage} / {safeTotalPages}
          </span>

          {/* Full numbered strip on tablet & desktop */}
          <div className="hidden sm:flex items-center gap-1">
            {pageList.map((entry, i) =>
              entry === 'ellipsis' ? (
                <span key={`e-${i}`} className="w-8 text-center text-xs text-[#9aa2b1] select-none">
                  …
                </span>
              ) : (
                <motion.button
                  key={entry}
                  type="button"
                  onClick={() => go(entry)}
                  whileTap={
                    reduce
                      ? undefined
                      : { scale: 0.93, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
                  }
                  aria-current={entry === safePage ? 'page' : undefined}
                  className={`min-w-[36px] h-9 px-2 rounded-xl text-xs font-mono font-semibold border cursor-pointer tabular-nums transition-colors ${
                    entry === safePage
                      ? 'bg-[#14161a] text-white border-[#14161a] shadow-2xs'
                      : 'bg-white text-[#525866] border-[#e6e7eb] hover:border-[#cfd4de] hover:text-[#14161a]'
                  }`}
                >
                  {entry}
                </motion.button>
              )
            )}
          </div>

          <motion.button
            type="button"
            disabled={safePage >= safeTotalPages}
            onClick={() => go(safePage + 1)}
            whileTap={
              reduce || safePage >= safeTotalPages
                ? undefined
                : { scale: 0.94, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }
            }
            aria-label="Trang sau"
            className="h-10 sm:h-9 px-3 sm:px-2.5 rounded-xl border border-[#e6e7eb] bg-white text-[#14161a] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#fafafa] hover:border-[#cfd4de] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <span>Sau</span>
            <ChevronRight className="w-4 h-4" />
          </motion.button>
        </nav>
      )}
    </div>
  );
}
