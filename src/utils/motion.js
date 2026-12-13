export const MOTION_EASE = [0.22, 1, 0.36, 1];

export const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.17, ease: MOTION_EASE },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.14, ease: MOTION_EASE },
  },
};

export const cardVariants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: MOTION_EASE },
  },
};

export const modalBackdropVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.16 } },
  exit: { opacity: 0, transition: { duration: 0.14 } },
};

export const modalPanelVariants = {
  initial: { opacity: 0, scale: 0.97, y: 6, rotateX:-6, transformPerspective:800 },
  animate: { opacity: 1, scale: 1, y: 0, rotateX:0, transition: { duration: 0.16, ease: MOTION_EASE } },
  exit: { opacity: 0, scale: 0.98, y: 6, transition: { duration: 0.15 } },
};

export const sheetPanelVariants = {
  initial: { y: '100%' },
  animate: { y: 0, transition: { duration: 0.2, ease: MOTION_EASE } },
  exit: { y: '100%', transition: { duration: 0.2, ease: MOTION_EASE } },
};

export const chatMessageVariants = {
  initial: { opacity: 0, y: 8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: MOTION_EASE } },
};
