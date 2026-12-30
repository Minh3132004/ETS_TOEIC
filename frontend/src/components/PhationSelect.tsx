import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { MOTION } from '@/motion/tokens';

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

interface PhationSelectProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  minWidth: number;
  openUp: boolean;
}

export function PhationSelect<T extends string | number>({
  value,
  onChange,
  options,
  placeholder = 'Chọn...',
  ariaLabel,
  className = '',
  size = 'md',
  align = 'left',
}: PhationSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const reduce = useReducedMotion();

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(256, options.length * 40 + 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < estimatedHeight + 12 && spaceAbove > spaceBelow;

    const minWidth = Math.max(rect.width, 120);
    const next: MenuCoords = {
      minWidth,
      openUp,
    };

    if (openUp) {
      next.bottom = Math.max(8, window.innerHeight - rect.top + 6);
    } else {
      next.top = Math.max(8, rect.bottom + 6);
    }

    if (align === 'right') {
      next.right = Math.max(8, window.innerWidth - rect.right);
    } else {
      const maxLeft = Math.max(8, window.innerWidth - Math.min(280, minWidth) - 8);
      next.left = Math.min(Math.max(8, rect.left), maxLeft);
    }

    setCoords(next);
  }, [align, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => updatePosition();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = options.findIndex((o) => o.value === value);
        setFocusIdx(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleToggle();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusIdx((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusIdx((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (focusIdx >= 0 && focusIdx < options.length) {
        onChange(options[focusIdx].value);
        setOpen(false);
      }
    }
  };

  const menu =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                initial={
                  reduce
                    ? { opacity: 0 }
                    : { opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.98 }
                }
                animate={
                  reduce
                    ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                    : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: MOTION.enter } }
                }
                exit={
                  reduce
                    ? { opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                    : { opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98, transition: { duration: 0.13, ease: MOTION.exit } }
                }
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  right: coords.right,
                  minWidth: coords.minWidth,
                }}
                className="z-[100] w-max max-w-[min(300px,calc(100vw-16px))] max-h-64 overflow-y-auto overscroll-contain rounded-xl bg-white border border-[#e6e7eb] p-1 shadow-[0_14px_34px_-12px_rgba(16,24,40,0.22),0_2px_6px_rgba(16,24,40,0.06)]"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isFocused = idx === focusIdx;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setFocusIdx(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 rounded-lg text-left text-sm cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#eef4ff] text-[#1849a9] font-semibold'
                          : isFocused
                          ? 'bg-[#f4f5f7] text-[#14161a]'
                          : 'text-[#272b33] hover:bg-[#f4f5f7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate leading-snug">{opt.label}</div>
                        {opt.hint && <div className="text-[11px] text-[#6e7687] truncate">{opt.hint}</div>}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-[#1849a9] shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={`w-full inline-flex items-center justify-between gap-2.5 rounded-xl border bg-white text-[#14161a] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] ${
          open
            ? 'border-[#1849a9] ring-2 ring-[#1849a9]/15'
            : 'border-[#e6e7eb] hover:border-[#cfd4de] hover:bg-[#fafafa]'
        } ${size === 'sm' ? 'px-3 py-1.5 text-xs min-h-[34px]' : 'px-3.5 py-2 text-sm min-h-[40px]'}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#6e7687] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#1849a9]' : ''
          }`}
        />
      </button>
      {menu}
    </div>
  );
}
