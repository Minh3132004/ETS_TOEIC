import React, { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { Check, X } from 'lucide-react';
import { MOTION, MotionOverrides } from './tokens';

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

