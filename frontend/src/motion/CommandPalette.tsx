import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Command, Search } from 'lucide-react';
import { MOTION, MotionOverrides } from './tokens';

/* ============================================================================
 * 11. CommandPalette — Phation `command-palette` (⌘K / Ctrl+K quick jump)
 * ========================================================================== */
export interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  group: string;
  keywords?: string;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  items,
  values,
}: {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q) ||
        (it.hint || '').toLowerCase().includes(q) ||
        (it.keywords || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      setQuery('');
      const t = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(t);
    } else if (triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      filtered[activeIdx].action();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-4 sm:pt-[12vh] px-3 sm:px-4"
          onKeyDown={handleKeyDown}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }}
            exit={{ opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }}
            onClick={onClose}
            className="fixed inset-0 bg-[#14161a]/25 backdrop-blur-[3px]"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Đi tới nhanh"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 1, y: 0, scale: 1, transition: m.snap }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 0, y: -8, scale: 0.98, transition: { duration: 0.18, ease: m.exit } }
            }
            className="relative z-10 w-full max-w-lg bg-white rounded-2xl border border-[#e6e7eb] shadow-[0_24px_60px_-18px_rgba(16,24,40,0.32)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#f0f1f4]">
              <Search className="w-4 h-4 text-[#6e7687] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm năm đề (2027, 2026...), từ vựng, thống kê..."
                className="flex-1 text-sm text-[#14161a] placeholder:text-[#6e7687] outline-none bg-transparent"
              />
              <kbd className="text-[11px] font-mono text-[#6e7687] px-1.5 py-0.5 rounded bg-[#f2f3f5] border border-[#e6e7eb]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[55dvh] sm:max-h-[340px] overflow-y-auto overscroll-contain p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#6e7687]">
                  Không tìm thấy mục phù hợp.
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        item.action();
                        onClose();
                      }}
                      className={`relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                        active ? 'text-[#14161a]' : 'text-[#525866]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={reduce ? undefined : 'cmd-palette-active'}
                          transition={reduce ? { duration: 0.1 } : m.snap}
                          className="absolute inset-0 rounded-xl bg-[#f2f3f5]"
                        />
                      )}
                      <div className="relative z-10 min-w-0">
                        <div className="text-sm font-semibold truncate">{item.label}</div>
                        <div className="text-xs text-[#6e7687] truncate">
                          {item.group}
                          {item.hint ? ` · ${item.hint}` : ''}
                        </div>
                      </div>
                      <ArrowRight
                        className={`relative z-10 w-4 h-4 shrink-0 transition-opacity ${
                          active ? 'opacity-100 text-[#1849a9]' : 'opacity-0'
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-[#f0f1f4] bg-[#fafafa] flex items-center justify-between text-[11px] text-[#6e7687]">
              <span className="inline-flex items-center gap-1.5">
                <Command className="w-3 h-3" /> Dùng ↑ ↓ để chọn · Enter để mở
              </span>
              <span className="font-mono">TOEIC</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

