import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  type PanInfo,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { MOTION, MotionOverrides } from './tokens';
import { ArrowRight, Check, ChevronDown, Command, Loader2, Search, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';

/* ============================================================================
 * 1. PhationButton — tactile press (scale 0.96, 160ms) with async state
 * ========================================================================== */
interface PhationButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'brand' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  succeeded?: boolean;
  values?: MotionOverrides;
}

export function PhationButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  succeeded = false,
  values,
  className = '',
  children,
  disabled,
  ...rest
}: PhationButtonProps) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  const variantClasses: Record<string, string> = {
    primary:
      'bg-[#14161a] text-white hover:bg-[#272b33] shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.12)]',
    brand:
      'bg-[#1849a9] text-white hover:bg-[#143b8a] shadow-[0_1px_2px_rgba(24,73,169,0.22),inset_0_1px_0_rgba(255,255,255,0.14)]',
    secondary:
      'bg-white text-[#14161a] border border-[#e6e7eb] hover:bg-[#f6f7f9] hover:border-[#d5d8df] shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
    ghost: 'bg-transparent text-[#525866] hover:text-[#14161a] hover:bg-[#f2f3f5]',
    danger: 'bg-[#c4332b] text-white hover:bg-[#a92821] shadow-[0_1px_2px_rgba(196,51,43,0.18)]',
    success: 'bg-[#147a4c] text-white hover:bg-[#0f623d] shadow-[0_1px_2px_rgba(20,122,76,0.18)]',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5 min-h-[34px]',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2 min-h-[40px]',
    lg: 'px-5 py-3 text-[15px] rounded-xl gap-2 min-h-[46px]',
  };

  return (
    <motion.button
      whileTap={
        disabled || loading || reduce
          ? undefined
          : { scale: 0.96, transition: { duration: m.microPressMs / 1000, ease: m.fade } }
      }
      whileHover={
        disabled || loading || reduce
          ? undefined
          : { y: -1, transition: { duration: m.cardHoverMs / 1000, ease: m.enter } }
      }
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] focus-visible:ring-offset-2 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...(rest as any)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: m.labelOutMs / 1000, ease: m.fade } }}
            exit={{ opacity: 0, transition: { duration: m.labelOutMs / 1000, ease: m.fade } }}
            className="inline-flex items-center gap-2"
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang xử lý...</span>
          </motion.span>
        ) : succeeded ? (
          <motion.span
            key="ok"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000 } }
                : { opacity: 1, scale: 1, transition: m.pop }
            }
            exit={{ opacity: 0, transition: { duration: m.labelOutMs / 1000 } }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>Hoàn tất</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: m.labelOutMs / 1000, ease: m.fade } }}
            exit={{ opacity: 0, transition: { duration: m.labelOutMs / 1000, ease: m.fade } }}
            className="inline-flex items-center gap-2"
          >
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/* ============================================================================
 * 2. SegmentedPill — shared layoutId active pill on `snap` spring (420/32/1)
 * ========================================================================== */
export interface PillOption<T extends string | number> {
  value: T;
  label: string;
  badge?: string | number;
}

interface SegmentedPillProps<T extends string | number> {
  options: PillOption<T>[];
  value: T;
  onChange: (val: T) => void;
  layoutId: string;
  className?: string;
  scrollable?: boolean;
  fullWidth?: boolean;
  values?: MotionOverrides;
}

export function SegmentedPill<T extends string | number>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
  scrollable = false,
  fullWidth = false,
  values,
}: SegmentedPillProps<T>) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  return (
    <div
      role="tablist"
      style={
        fullWidth
          ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
          : undefined
      }
      className={`p-1 bg-[#f2f3f5] border border-[#e6e7eb] rounded-xl gap-1 ${
        fullWidth
          ? 'grid w-full items-center'
          : scrollable
          ? 'flex flex-nowrap items-center overflow-x-auto no-scrollbar max-w-full'
          : 'inline-flex flex-wrap items-center'
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative px-3.5 py-2 sm:py-1.5 text-[13.5px] font-medium rounded-lg cursor-pointer transition-colors min-h-[38px] sm:min-h-[34px] whitespace-nowrap ${
              fullWidth ? 'w-full flex items-center justify-center' : 'shrink-0'
            } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] ${
              active ? 'text-[#14161a] font-semibold' : 'text-[#525866] hover:text-[#14161a]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={reduce ? undefined : layoutId}
                transition={reduce ? { duration: m.reducedFadeMs / 1000 } : m.snap}
                className="absolute inset-0 bg-white rounded-lg ph-pill-shadow"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
              <span>{opt.label}</span>
              {opt.badge !== undefined && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                    active ? 'bg-[#eef4ff] text-[#1849a9]' : 'bg-[#e6e7eb]/80 text-[#525866]'
                  }`}
                >
                  {opt.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 3. DigitRoll — rolling numeric display on `snap` spring, 50ms stagger (§3)
 * ========================================================================== */
export function DigitRoll({
  value,
  className = '',
  values,
}: {
  value: number | string;
  className?: string;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const chars = String(value).split('');

  return (
    <span className={`inline-flex overflow-hidden tabular-nums leading-none ${className}`} aria-label={String(value)}>
      {chars.map((ch, idx) => (
        <span key={idx} className="relative inline-block overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${idx}-${ch}`}
              initial={reduce ? { opacity: 0 } : { y: '85%', opacity: 0 }}
              animate={
                reduce
                  ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000 } }
                  : {
                      y: '0%',
                      opacity: 1,
                      transition: { ...m.snap, delay: (idx * m.digitStaggerMs) / 1000 },
                    }
              }
              exit={
                reduce
                  ? { opacity: 0, transition: { duration: m.reducedFadeMs / 1000 } }
                  : { y: '-85%', opacity: 0, transition: { duration: m.labelOutMs / 1000, ease: m.exit } }
              }
              className="inline-block"
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/* ============================================================================
 * 4. MaskRise — Phation `mask-rise` headline line reveal (y: 110% -> 0%)
 * ========================================================================== */
export function MaskRise({
  children,
  delayIndex = 0,
  className = '',
  values,
}: {
  children: React.ReactNode;
  delayIndex?: number;
  className?: string;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const delaySec = (delayIndex * m.maskLineStaggerMs) / 1000;

  return (
    <span className={`block overflow-hidden pb-[0.08em] -mb-[0.08em] ${className}`}>
      <motion.span
        className="block"
        initial={reduce ? { opacity: 0 } : { y: '110%', opacity: 0.01 }}
        animate={
          reduce
            ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
            : { y: '0%', opacity: 1, transition: { duration: m.maskRiseMs / 1000, ease: m.enter, delay: delaySec } }
        }
      >
        {children}
      </motion.span>
    </span>
  );
}

/* ============================================================================
 * 5. HighlighterDraw — Phation `highlighter-draw` study marker sweep (scaleX)
 * ========================================================================== */
export function HighlighterDraw({
  children,
  color = 'rgba(24, 73, 169, 0.13)',
  delayMs = 260,
  className = '',
  values,
}: {
  children: React.ReactNode;
  color?: string;
  delayMs?: number;
  className?: string;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  return (
    <span className={`relative inline-block px-1 -mx-0.5 ${className}`}>
      <motion.span
        aria-hidden="true"
        style={{ backgroundColor: color, transformOrigin: 'left center' }}
        initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
        animate={
          reduce
            ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
            : {
                scaleX: 1,
                transition: { duration: m.highlightDrawMs / 1000, ease: m.enter, delay: delayMs / 1000 },
              }
        }
        className="absolute inset-x-0 bottom-[0.06em] top-[0.14em] rounded-[6px] pointer-events-none"
      />
      <span className="relative z-10">{children}</span>
    </span>
  );
}

/* ============================================================================
 * 6. SpotlightCard — Phation `spotlight-border` quiet pointer hairline card
 * ========================================================================== */
interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}

export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(24, 73, 169, 0.08)',
}: SpotlightCardProps) {
  const reduce = useReducedMotion();
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const background = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduce) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-300);
    mouseY.set(-300);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`group relative overflow-hidden rounded-2xl bg-white border border-[#e6e7eb] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-26px_rgba(16,24,40,0.16)] transition-colors duration-200 hover:border-[#cfd4de] ${className}`}
    >
      {!reduce && (
        <motion.div
          aria-hidden="true"
          style={{ background }}
          className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/* ============================================================================
 * 7. MilestoneRing — Phation `milestone-ring` SVG progress ring + DigitRoll
 * ========================================================================== */
export function MilestoneRing({
  value,
  max = 990,
  size = 112,
  strokeWidth = 8,
  color = '#1849a9',
  trackColor = '#e9ebef',
  label,
  sublabel,
  values,
}: {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const targetOffset = circumference * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduce ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={
            reduce
              ? { duration: m.reducedFadeMs / 1000, ease: m.fade }
              : { duration: m.ringDrawMs / 1000, ease: m.enter }
          }
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <div className="text-xl font-extrabold text-[#14161a] leading-none">
          <DigitRoll value={value} />
        </div>
        {label && <div className="text-[11px] font-semibold text-[#525866] mt-1 leading-none">{label}</div>}
        {sublabel && <div className="text-[10.5px] text-[#6e7687] mt-0.5 leading-none">{sublabel}</div>}
      </div>
    </div>
  );
}

/* ============================================================================
 * 8. CapabilitiesAccordion — Phation `capabilities-accordion` expandable row
 * ========================================================================== */
export function CapabilitiesAccordion({
  open,
  onToggle,
  header,
  children,
  className = '',
  values,
}: {
  open: boolean;
  onToggle: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  return (
    <div className={`border-b border-[#e6e7eb] last:border-b-0 ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-4 py-4 px-5 text-left cursor-pointer hover:bg-[#fafafa] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
      >
        <div className="flex-1 min-w-0">{header}</div>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={
            reduce
              ? { duration: m.reducedFadeMs / 1000 }
              : { duration: m.listArriveMs / 1000, ease: m.enter }
          }
          className="w-7 h-7 rounded-lg bg-[#f2f3f5] text-[#525866] flex items-center justify-center shrink-0"
        >
          <ChevronDown className="w-4 h-4" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 1, height: 'auto', transition: { duration: m.accordionMs / 1000, ease: m.enter } }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 0, height: 0, transition: { duration: (m.accordionMs * 0.7) / 1000, ease: m.move } }
            }
            className="overflow-hidden"
          >
            <div className="px-5 pb-4 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================================
 * 9. StaggerItem — y 18px + fade, 400ms enter, 40ms stagger capped 400ms
 * ========================================================================== */
export function StaggerItem({
  index = 0,
  className = '',
  children,
  values,
}: {
  index?: number;
  className?: string;
  children: React.ReactNode;
  values?: MotionOverrides;
}) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const delaySec = Math.min(index * m.staggerItemMs, m.maxStaggerMs) / 1000;

  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
      animate={
        reduce
          ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
          : { opacity: 1, y: 0, transition: { duration: m.listArriveMs / 1000, ease: m.enter, delay: delaySec } }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ============================================================================
 * 10. SheetModal — accessible modal/sheet (620ms up, 450ms down, Esc + focus)
 * ========================================================================== */
interface SheetModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  values?: MotionOverrides;
}

export function SheetModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
  values,
}: SheetModalProps) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => panelRef.current?.focus(), 40);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    } else if (triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }}
            exit={{ opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }}
            onClick={onClose}
            className="fixed inset-0 bg-[#14161a]/25 backdrop-blur-[3px]"
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 36, scale: 0.985 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 1, y: 0, scale: 1, transition: { duration: m.sheetUpMs / 1000, ease: m.sheetUpCurve } }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 0, y: 24, scale: 0.985, transition: { duration: m.sheetDownMs / 1000, ease: m.move } }
            }
            className={`relative z-10 w-full ${maxWidthClass} bg-white rounded-t-2xl sm:rounded-2xl shadow-[0_24px_48px_-20px_rgba(16,24,40,0.28)] border border-[#e6e7eb] max-h-[88dvh] flex flex-col outline-none`}
          >
            {/* Mobile bottom-sheet grab handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-[#d5d8df]" />
            </div>
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-3.5 sm:py-4 border-b border-[#f0f1f4] shrink-0">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-[#14161a] leading-snug">{title}</h3>
                {subtitle && <p className="text-xs sm:text-sm text-[#525866] mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="p-2 -mr-1 rounded-lg text-[#525866] hover:bg-[#f2f3f5] hover:text-[#14161a] cursor-pointer transition-colors shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 sm:px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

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

/* ============================================================================
 * 12. Flashcard3D — tactile 3D flip (`soft`) + micro-tilt (`follow`)
 *     + Quizlet-style horizontal swipe (left = Chưa nhớ, right = Đã thuộc)
 * ========================================================================== */
interface Flashcard3DProps {
  flipped: boolean;
  onToggle: () => void;
  front: React.ReactNode;
  back: React.ReactNode;
  cardKey?: string | number;
  swipeDisabled?: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  swipeLeftLabel?: string;
  swipeRightLabel?: string;
  values?: MotionOverrides;
}

const SWIPE_THRESHOLD_PX = 85;
const SWIPE_FLICK_VELOCITY = 420;
const SWIPE_FLICK_MIN_OFFSET = 36;

export function Flashcard3D({
  flipped,
  onToggle,
  front,
  back,
  cardKey,
  swipeDisabled = false,
  onSwipeLeft,
  onSwipeRight,
  swipeLeftLabel = 'Chưa nhớ',
  swipeRightLabel = 'Đã thuộc',
  values,
}: Flashcard3DProps) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const swipeEnabled = Boolean(onSwipeLeft || onSwipeRight) && !swipeDisabled;

  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, m.follow);
  const tiltY = useSpring(tiltYRaw, m.follow);

  const x = useMotionValue(0);
  const cardOpacity = useMotionValue(1);
  const enterScale = useMotionValue(1);
  const enterY = useMotionValue(0);

  const dragRotate = useTransform(x, [-220, 0, 220], [-10, 0, 10]);
  const leftTintOpacity = useTransform(x, [-135, -18], [1, 0]);
  const rightTintOpacity = useTransform(x, [18, 135], [0, 1]);
  const leftBadgeOpacity = useTransform(x, [-105, -24], [1, 0]);
  const rightBadgeOpacity = useTransform(x, [24, 105], [0, 1]);
  const leftBadgeScale = useTransform(x, [-105, -24], [1, 0.9]);
  const rightBadgeScale = useTransform(x, [24, 105], [0.9, 1]);

  const didDragRef = useRef(false);
  const draggingRef = useRef(false);
  const exitingRef = useRef(false);
  const firstMountRef = useRef(true);

  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    exitingRef.current = false;
    didDragRef.current = false;
    x.stop();
    cardOpacity.stop();
    enterScale.stop();
    enterY.stop();
    x.set(0);
    if (reduce) {
      cardOpacity.set(0);
      enterScale.set(1);
      enterY.set(0);
      animate(cardOpacity, 1, { duration: m.reducedFadeMs / 1000, ease: m.fade });
    } else {
      cardOpacity.set(0);
      enterScale.set(0.96);
      enterY.set(10);
      animate(cardOpacity, 1, { duration: m.cardSwipeEnterMs / 1000, ease: m.enter });
      animate(enterScale, 1, { duration: m.cardSwipeEnterMs / 1000, ease: m.enter });
      animate(enterY, 0, { duration: m.cardSwipeEnterMs / 1000, ease: m.enter });
    }
  }, [cardKey, reduce]);

  // Recover card cleanly if an async swipe callback failed without advancing cardKey
  useEffect(() => {
    if (!swipeDisabled && exitingRef.current) {
      exitingRef.current = false;
      x.set(0);
      cardOpacity.set(1);
      enterScale.set(1);
      enterY.set(0);
    }
  }, [swipeDisabled, cardKey]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onToggle();
    }
  };

  const handleClick = () => {
    if (didDragRef.current || exitingRef.current) {
      didDragRef.current = false;
      return;
    }
    onToggle();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse' || draggingRef.current || exitingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    tiltYRaw.set(px * 6);
    tiltXRaw.set(-py * 5);
  };

  const handlePointerLeave = () => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  const handleDragStart = () => {
    draggingRef.current = true;
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  const handleDrag = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 8) {
      didDragRef.current = true;
    }
  };

  const handleDragEnd = async (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    draggingRef.current = false;
    if (exitingRef.current) return;
    const offsetX = info.offset.x;
    const velocityX = info.velocity.x;

    const commitLeft =
      Boolean(onSwipeLeft) &&
      (offsetX <= -SWIPE_THRESHOLD_PX ||
        (velocityX <= -SWIPE_FLICK_VELOCITY && offsetX <= -SWIPE_FLICK_MIN_OFFSET));
    const commitRight =
      Boolean(onSwipeRight) &&
      (offsetX >= SWIPE_THRESHOLD_PX ||
        (velocityX >= SWIPE_FLICK_VELOCITY && offsetX >= SWIPE_FLICK_MIN_OFFSET));

    if (commitLeft || commitRight) {
      exitingRef.current = true;
      const dir = commitRight ? 1 : -1;
      if (reduce) {
        await animate(cardOpacity, 0, { duration: m.reducedFadeMs / 1000, ease: m.fade });
      } else {
        await Promise.all([
          animate(x, dir * 360, { duration: m.cardSwipeExitMs / 1000, ease: m.exit }),
          animate(cardOpacity, 0, { duration: m.cardSwipeExitMs / 1000, ease: m.exit }),
        ]);
      }
      if (commitRight) onSwipeRight?.();
      else onSwipeLeft?.();
      return;
    }

    // Snap back gently when swipe wasn't committed
    animate(x, 0, reduce ? { duration: m.reducedFadeMs / 1000, ease: m.fade } : m.snap);
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 60);
  };

  const swipeOverlays = swipeEnabled ? (
    <>
      {/* Left = Chưa nhớ tint & stamp */}
      {onSwipeLeft && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ opacity: leftTintOpacity }}
            className="pointer-events-none absolute inset-0 z-20 rounded-2xl border-2 border-[#e0524c] bg-[#fdecec]/25"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: leftBadgeOpacity, scale: reduce ? 1 : leftBadgeScale }}
            className="pointer-events-none absolute top-4 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#c4332b] text-white text-xs font-extrabold tracking-wide shadow-md"
          >
            <X className="w-3.5 h-3.5" />
            <span>{swipeLeftLabel}</span>
          </motion.div>
        </>
      )}

      {/* Right = Đã thuộc tint & stamp */}
      {onSwipeRight && (
        <>
          <motion.div
            aria-hidden="true"
            style={{ opacity: rightTintOpacity }}
            className="pointer-events-none absolute inset-0 z-20 rounded-2xl border-2 border-[#147a4c] bg-[#e9f7ee]/30"
          />
          <motion.div
            aria-hidden="true"
            style={{ opacity: rightBadgeOpacity, scale: reduce ? 1 : rightBadgeScale }}
            className="pointer-events-none absolute top-4 left-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#147a4c] text-white text-xs font-extrabold tracking-wide shadow-md"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{swipeRightLabel}</span>
          </motion.div>
        </>
      )}
    </>
  ) : null;

  if (reduce) {
    return (
      <div className="relative overflow-x-clip py-1">
        <motion.div
          role="button"
          tabIndex={0}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          aria-pressed={flipped}
          drag={swipeEnabled ? 'x' : false}
          dragDirectionLock
          dragElastic={0.85}
          dragMomentum={false}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          style={{ x, opacity: cardOpacity, touchAction: 'pan-y' }}
          className="relative w-full min-h-[290px] sm:min-h-[320px] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] rounded-2xl"
        >
          {swipeOverlays}
          <AnimatePresence mode="wait">
            <motion.div
              key={flipped ? 'back' : 'front'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: m.reducedFadeMs / 1000 } }}
              exit={{ opacity: 0, transition: { duration: m.reducedFadeMs / 1000 } }}
              className="w-full min-h-[290px] sm:min-h-[320px] bg-white border border-[#e6e7eb] rounded-2xl shadow-[0_12px_32px_-20px_rgba(16,24,40,0.18)] p-5 sm:p-8 flex flex-col justify-between"
            >
              {flipped ? back : front}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative overflow-x-clip pt-1 pb-3">
      {/* Subtle stacked paper card deck depth behind active card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-1 h-6 rounded-b-2xl bg-white border border-[#e6e7eb] opacity-70"
      />
      <motion.div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-pressed={flipped}
        drag={swipeEnabled ? 'x' : false}
        dragDirectionLock
        dragElastic={0.88}
        dragMomentum={false}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        style={{
          x,
          rotate: swipeEnabled ? dragRotate : 0,
          opacity: cardOpacity,
          scale: enterScale,
          y: enterY,
          touchAction: 'pan-y',
          willChange: 'transform, opacity',
        }}
        className="perspective-1000 relative w-full min-h-[300px] sm:min-h-[340px] cursor-pointer select-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] rounded-2xl"
      >
        {swipeOverlays}
        <motion.div
          style={{ rotateX: tiltX, rotateY: tiltY }}
          className="w-full min-h-[300px] sm:min-h-[340px] preserve-3d"
        >
          <motion.div
            key={cardKey ?? 'single-card'}
            initial={{ rotateY: 0 }}
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={m.soft}
            style={{ willChange: 'transform' }}
            className="relative w-full min-h-[300px] sm:min-h-[340px] preserve-3d"
          >
            <div
              style={{ transform: 'translateZ(0)' }}
              className="absolute inset-0 backface-hidden bg-white border border-[#e6e7eb] rounded-2xl shadow-[0_14px_34px_-22px_rgba(16,24,40,0.2)] p-5 sm:p-8 flex flex-col justify-between"
            >
              {front}
            </div>
            <div
              style={{ transform: 'rotateY(180deg) translateZ(0)' }}
              className="absolute inset-0 backface-hidden bg-[#f8faff] border border-[#c7d7fe] rounded-2xl shadow-[0_14px_34px_-22px_rgba(24,73,169,0.22)] p-5 sm:p-8 flex flex-col justify-between overflow-y-auto overscroll-contain"
            >
              {back}
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/* ============================================================================
 * 13. ToastStack — Phation pop-in / critically damped close-out stack
 * ========================================================================== */
export function ToastStack() {
  const { toasts, dismiss } = useToastStore();
  const reduce = useReducedMotion();

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-20 inset-x-0 md:inset-x-auto md:right-5 z-[60] flex flex-col gap-2 max-w-sm mx-auto md:mx-0 w-full pointer-events-none px-4 md:px-0">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const styleMap = {
            success: 'bg-[#0f2419] text-[#eef5f0] border-[#1f4d35]',
            error: 'bg-[#2a1211] text-[#fdecec] border-[#5c2320]',
            info: 'bg-[#14161a] text-[#fafafa] border-[#2c303a]',
          };
          return (
            <motion.div
              key={t.id}
              layout={!reduce}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
              animate={
                reduce
                  ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                  : { opacity: 1, y: 0, scale: 1, transition: MOTION.pop }
              }
              exit={
                reduce
                  ? { opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                  : { opacity: 0, y: 10, scale: 0.96, transition: MOTION.close }
              }
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-[0_18px_40px_-16px_rgba(0,0,0,0.35)] text-sm font-medium ${styleMap[t.type]}`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="opacity-70 hover:opacity-100 cursor-pointer p-1"
                aria-label="Đóng thông báo"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
