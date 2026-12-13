import { motion, useReducedMotion } from 'framer-motion';

export function TypingIndicator({ label = 'Luminous AI is thinking' }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="chat-bubble-row assistant"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div
        className="chat-bubble"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '12px 16px' }}
      >
        {[0, 1, 2].map((dot) => (
          <motion.span
            key={dot}
            style={{
              width: 6,
              height: 6,
              borderRadius: '9999px',
              background: 'var(--text-tertiary)',
              display: 'inline-block',
            }}
            animate={
              prefersReducedMotion
                ? undefined
                : { opacity: [0.35, 1, 0.35], y: [0, -3, 0] }
            }
            transition={{
              duration: 0.9,
              repeat: Infinity,
              delay: dot * 0.16,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>
    </div>
  );
}
