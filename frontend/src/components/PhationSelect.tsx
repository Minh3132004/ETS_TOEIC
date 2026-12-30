import { useEffect, useId, useRef, useState } from 'react';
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
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const reduce = useReducedMotion();

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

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

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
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

      <AnimatePresence>
        {open && (
          <motion.div
            id={listboxId}
            role="listbox"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: MOTION.enter } }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.13, ease: MOTION.exit } }
            }
            className={`absolute z-50 mt-1.5 min-w-full w-max max-w-[min(280px,90vw)] max-h-64 overflow-y-auto rounded-xl bg-white border border-[#e6e7eb] p-1 shadow-[0_14px_34px_-12px_rgba(16,24,40,0.22),0_2px_6px_rgba(16,24,40,0.06)] ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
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
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-sm cursor-pointer transition-colors ${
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
      </AnimatePresence>
    </div>
  );
}
