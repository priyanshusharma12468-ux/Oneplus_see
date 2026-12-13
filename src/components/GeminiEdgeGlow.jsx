import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export function GeminiEdgeGlow({ active }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className={`osee-edge-glow ${prefersReducedMotion ? 'reduced' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          aria-hidden="true"
        >
          <div className="osee-edge-glow-halo">
            <div className="osee-edge-glow-ring" />
          </div>
          <div className="osee-edge-glow-ring" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
