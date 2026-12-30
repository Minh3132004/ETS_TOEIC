import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MOTION, MotionOverrides } from './tokens';
import { Check, Loader2, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';

/* ============================================================================
 * 1. PhationButton — tactile press (scale 0.96, 160ms) with optional async state
 * ========================================================================== */
interface PhationButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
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
    primary: 'bg-blue-700 text-white hover:bg-blue-800 shadow-sm shadow-blue-700/15',
    secondary: 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 hover:border-slate-300',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm shadow-red-600/15',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-600/15',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5 min-h-[32px]',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2 min-h-[40px]',
    lg: 'px-6 py-3 text-base rounded-xl gap-2.5 min-h-[46px]',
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
      className={`inline-flex items-center justify-center font-semibold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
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
  values?: MotionOverrides;
}

export function SegmentedPill<T extends string | number>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
  values,
}: SegmentedPillProps<T>) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl ${className}`}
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
            className={`relative px-3.5 py-1.5 text-sm font-medium rounded-lg cursor-pointer transition-colors min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {active && (
              <motion.span
                layoutId={reduce ? undefined : layoutId}
                transition={reduce ? { duration: m.reducedFadeMs / 1000 } : m.snap}
                className="absolute inset-0 bg-white rounded-lg shadow-sm border border-slate-200/70"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{opt.label}</span>
              {opt.badge !== undefined && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
                    active ? 'bg-blue-50 text-blue-700' : 'bg-slate-200/70 text-slate-600'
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
 * 4. StaggerGrid / StaggerItem — y 18px + fade, 400ms enter, 40ms stagger capped 400ms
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
 * 5. SheetModal — accessible modal/sheet (620ms up, 450ms down, Esc + scrim + focus)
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
            className="fixed inset-0 bg-slate-950/20 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.98 }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 1, y: 0, scale: 1, transition: { duration: m.sheetUpMs / 1000, ease: m.sheetUpCurve } }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                : { opacity: 0, y: 28, scale: 0.98, transition: { duration: m.sheetDownMs / 1000, ease: m.move } }
            }
            className={`relative z-10 w-full ${maxWidthClass} bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col outline-none`}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{title}</h3>
                {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 6. Flashcard3D — tactile 3D flip on `soft` spring (170/22/1) + Space/Enter parity
 * ========================================================================== */
interface Flashcard3DProps {
  flipped: boolean;
  onToggle: () => void;
  front: React.ReactNode;
  back: React.ReactNode;
  values?: MotionOverrides;
}

export function Flashcard3D({ flipped, onToggle, front, back, values }: Flashcard3DProps) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onToggle();
    }
  };

  if (reduce) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={handleKeyDown}
        aria-pressed={flipped}
        className="w-full min-h-[320px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-2xl"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={flipped ? 'back' : 'front'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: m.reducedFadeMs / 1000 } }}
            exit={{ opacity: 0, transition: { duration: m.reducedFadeMs / 1000 } }}
            className="w-full min-h-[320px] bg-white border border-slate-200 rounded-2xl shadow-sm p-8 flex flex-col justify-between"
          >
            {flipped ? back : front}
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={handleKeyDown}
      aria-pressed={flipped}
      className="perspective-1000 w-full min-h-[340px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-2xl"
    >
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={m.soft}
        className="relative w-full min-h-[340px] preserve-3d"
      >
        <div className="absolute inset-0 backface-hidden bg-white border border-slate-200 rounded-2xl shadow-sm p-8 flex flex-col justify-between">
          {front}
        </div>
        <div className="absolute inset-0 backface-hidden rotate-y-180 bg-gradient-to-br from-blue-50/70 via-white to-sky-50/60 border border-blue-200/80 rounded-2xl shadow-sm p-8 flex flex-col justify-between overflow-y-auto">
          {back}
        </div>
      </motion.div>
    </div>
  );
}

/* ============================================================================
 * 7. ToastStack — Phation pop-in / critically damped close-out stack
 * ========================================================================== */
export function ToastStack() {
  const { toasts, dismiss } = useToastStore();
  const reduce = useReducedMotion();

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const styleMap = {
            success: 'bg-emerald-950 text-emerald-50 border-emerald-800',
            error: 'bg-red-950 text-red-50 border-red-800',
            info: 'bg-slate-900 text-slate-50 border-slate-700',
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
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium ${styleMap[t.type]}`}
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
