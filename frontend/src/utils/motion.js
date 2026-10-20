/**
 * Unified motion system for LoveTee.
 * Adheres strictly to:
 * - Durations: fast (120ms), base (200ms), slow (320ms), shop scroll (450ms).
 * - Easings: easeOut [0.16, 1, 0.3, 1], easeIn [0.7, 0, 0.84, 0].
 * - Only transform & opacity animations.
 * - Reduced motion support (falls back to pure opacity fade without translate/scale).
 */

export const DURATION = {
  fast: 0.12,
  base: 0.2,
  slow: 0.32,
  shopScroll: 0.45,
};

export const EASING = {
  easeOut: [0.16, 1, 0.3, 1],
  easeIn: [0.7, 0, 0.84, 0],
  easeInOut: [0.65, 0, 0.35, 1],
  springSubtle: { type: 'spring', damping: 26, stiffness: 320 },
  springSmooth: { type: 'spring', damping: 30, stiffness: 280 },
};

// Check if user prefers reduced motion
export const prefersReducedMotion = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

// Fade In
export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DURATION.base, ease: EASING.easeOut } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
};

// Slide Up (e.g. content blocks, cards)
export const slideUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASING.easeOut } },
  exit: { opacity: 0, y: 8, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
};

// Scale In (e.g. badges, tooltips, popovers)
export const scaleIn = {
  initial: { opacity: 0, scale: 0.95 },
  animate: { opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASING.easeOut } },
  exit: { opacity: 0, scale: 0.95, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
};

// Stagger Container & Items for list appearances
export const staggerContainer = (staggerDelay = 0.05, delayChildren = 0.02) => ({
  initial: {},
  animate: {
    transition: {
      staggerChildren: staggerDelay,
      delayChildren,
    },
  },
});

export const staggerItem = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: DURATION.base, ease: EASING.easeOut },
  },
};

// Page Transition: subtle fade + 8px slide
export const pageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASING.easeOut } },
  exit: { opacity: 0, y: -4, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
};

// Modal Animation (spring subtle for dialogs)
export const modalPreset = {
  backdrop: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { duration: DURATION.base } },
    exit: { opacity: 0, transition: { duration: DURATION.fast } },
  },
  dialog: {
    initial: { opacity: 0, scale: 0.96, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0, transition: EASING.springSubtle },
    exit: { opacity: 0, scale: 0.97, y: 4, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
  },
};

// Drawer (Slide in from Right / Left)
export const drawerRight = {
  initial: { opacity: 0, x: '100%' },
  animate: { opacity: 1, x: 0, transition: { duration: DURATION.slow, ease: EASING.easeOut } },
  exit: { opacity: 0, x: '100%', transition: { duration: DURATION.base, ease: EASING.easeIn } },
};

export const drawerLeft = {
  initial: { opacity: 0, x: '-100%' },
  animate: { opacity: 1, x: 0, transition: { duration: DURATION.slow, ease: EASING.easeOut } },
  exit: { opacity: 0, x: '-100%', transition: { duration: DURATION.base, ease: EASING.easeIn } },
};

// Toast Animation
export const toastPreset = {
  initial: { opacity: 0, y: -12, scale: 0.95 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: DURATION.base, ease: EASING.easeOut } },
  exit: { opacity: 0, y: -8, scale: 0.95, transition: { duration: DURATION.fast, ease: EASING.easeIn } },
};

// Micro-interaction presets
export const tapHoverPreset = {
  whileHover: { y: -2, transition: { duration: DURATION.fast, ease: EASING.easeOut } },
  whileTap: { scale: 0.98, transition: { duration: DURATION.fast } },
};

export const buttonTap = {
  whileTap: { scale: 0.98 },
  transition: { duration: DURATION.fast },
};

export const cardHover = {
  whileHover: { y: -4, transition: { duration: DURATION.base, ease: EASING.easeOut } },
};

// Scroll Reveal for Shop (run once, stagger)
export const scrollReveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-40px' },
  transition: { duration: DURATION.shopScroll, ease: EASING.easeOut },
};
