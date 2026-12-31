import { memo, type MutableRefObject, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { DigitRoll } from '@/motion/PhationPrimitives';

function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Isolated wall-clock timer based on Date.now() so:
 * 1) Ticking never re-renders 200 question cards or Part 7 passages.
 * 2) Switching tabs or locking a phone screen never causes timer drift.
 */
export const ExamTimer = memo(function ExamTimer({
  initialElapsed,
  timeLimitSeconds,
  running,
  elapsedRef,
  onTimeUp,
}: {
  initialElapsed: number;
  timeLimitSeconds: number;
  running: boolean;
  elapsedRef: MutableRefObject<number>;
  onTimeUp: () => void;
}) {
  const [elapsed, setElapsed] = useState(initialElapsed);
  const baseElapsedRef = useRef(initialElapsed);
  const wallStartRef = useRef(Date.now());
  const firedTimeUpRef = useRef(false);
  const onTimeUpRef = useRef(onTimeUp);
  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  }, [onTimeUp]);

  useEffect(() => {
    baseElapsedRef.current = initialElapsed;
    wallStartRef.current = Date.now();
    elapsedRef.current = initialElapsed;
    firedTimeUpRef.current = false;
    setElapsed(initialElapsed);
  }, [initialElapsed, elapsedRef]);

  useEffect(() => {
    if (!running) return;
    wallStartRef.current = Date.now();
    baseElapsedRef.current = elapsedRef.current;

    const syncNow = () => {
      const next = baseElapsedRef.current + Math.max(0, Math.floor((Date.now() - wallStartRef.current) / 1000));
      elapsedRef.current = next;
      setElapsed(next);
      if (timeLimitSeconds > 0 && next >= timeLimitSeconds && !firedTimeUpRef.current) {
        firedTimeUpRef.current = true;
        onTimeUpRef.current();
      }
    };

    const timer = window.setInterval(syncNow, 1000);
    const onVisible = () => {
      if (!document.hidden) syncNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [running, timeLimitSeconds, elapsedRef]);

  const remainingSec = timeLimitSeconds > 0 ? Math.max(0, timeLimitSeconds - elapsed) : null;
  const isTimeLow = remainingSec !== null && remainingSec <= 300;

  return (
    <div
      className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 sm:gap-2 tabular-nums ${
        isTimeLow
          ? 'bg-[#fdecec] border-[#f5b4b0] text-[#c4332b]'
          : 'bg-[#f2f3f5] border-[#e6e7eb] text-[#14161a]'
      }`}
    >
      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      <DigitRoll value={formatClock(remainingSec !== null ? remainingSec : elapsed)} />
    </div>
  );
});
