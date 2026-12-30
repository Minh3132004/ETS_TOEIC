import { SHARED_TOKENS } from '@/config/shared';

type CubicBezier = [number, number, number, number];
type SpringDef = {
  type: 'spring';
  stiffness: number;
  damping: number;
  mass: number;
};

function toSpring(s: { stiffness: number; damping: number; mass: number }): SpringDef {
  return { type: 'spring', stiffness: s.stiffness, damping: s.damping, mass: s.mass };
}

/**
 * Phation Standard v1.0 motion tokens derived directly from shared/config/design-tokens.json.
 * Durations are stored as millisecond numbers with `Ms` suffix (§7 Code conventions)
 * and converted to seconds at the call site (`/ 1000`).
 */
export const MOTION = {
  // Curves (cubic-bezier)
  enter: SHARED_TOKENS.motion.curves.enter as CubicBezier,
  move: SHARED_TOKENS.motion.curves.move as CubicBezier,
  fade: SHARED_TOKENS.motion.curves.fade as CubicBezier,
  exit: SHARED_TOKENS.motion.curves.exit as CubicBezier,
  overshoot: SHARED_TOKENS.motion.curves.overshoot as CubicBezier,
  sheetUpCurve: [0.2, 0.9, 0.25, 1] as CubicBezier,

  // Springs (k / c / m)
  snap: toSpring(SHARED_TOKENS.motion.springs.snap), // controls, pills, rolls (420/32/1)
  pop: toSpring(SHARED_TOKENS.motion.springs.pop), // badges, ticks, small reveals (400/20/1)
  soft: toSpring(SHARED_TOKENS.motion.springs.soft), // card flips, large surfaces (170/22/1)
  follow: toSpring(SHARED_TOKENS.motion.springs.follow), // pointer/scrub following (420/34/0.6)
  bounce: toSpring(SHARED_TOKENS.motion.springs.bounce), // max 1 celebration per screen (160/14/1)
  close: toSpring(SHARED_TOKENS.motion.springs.close), // critically damped ζ >= 1 (220/30/1)

  // Durations (ms)
  microPressMs: SHARED_TOKENS.motion.durationsMs.microPress,
  labelOutMs: SHARED_TOKENS.motion.durationsMs.labelOut,
  reducedFadeMs: SHARED_TOKENS.motion.durationsMs.reducedFade,
  smallMs: SHARED_TOKENS.motion.durationsMs.small,
  listArriveMs: SHARED_TOKENS.motion.durationsMs.listArrive,
  accordionMs: SHARED_TOKENS.motion.durationsMs.medium,
  sheetUpMs: SHARED_TOKENS.motion.durationsMs.sheetUp,
  sheetDownMs: SHARED_TOKENS.motion.durationsMs.sheetDown,
  cardHoverMs: SHARED_TOKENS.motion.durationsMs.cardHover,
  staggerItemMs: SHARED_TOKENS.motion.durationsMs.staggerItem,
  staggerGroupMs: SHARED_TOKENS.motion.durationsMs.staggerGroup,
  maxStaggerMs: SHARED_TOKENS.motion.durationsMs.maxStagger,
  digitStaggerMs: 50,
} as const;

export type MotionOverrides = Partial<typeof MOTION>;
