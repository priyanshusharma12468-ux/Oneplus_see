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
          transition={{ duration: 0.28 }}
          aria-hidden="true"
        >
          <div className="osee-edge-glow-ring-mask">
            <div className="osee-edge-glow-ring" />
          </div>
          <div className="osee-edge-glow-ring-mask osee-edge-glow-ring-mask--soft">
            <div className="osee-edge-glow-ring osee-edge-glow-ring--reverse" />
          </div>
          <div className="osee-edge-glow-bloom" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
