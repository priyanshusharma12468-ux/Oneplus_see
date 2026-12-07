import { useReducedMotion } from 'framer-motion';

/**
 * Live animated ColorOS OSee 4-point rainbow sparkle icon shown while analyzing/loading.
 */
export function AnimatedOseeSparkle({ size = 46, label = '', subtleText = false }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className={`osee-live-sparkle-wrap ${prefersReducedMotion ? 'reduced' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="osee-live-sparkle-aura" aria-hidden="true" />
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className="osee-live-sparkle-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="oseeRainbowStroke" x1="8%" y1="8%" x2="92%" y2="92%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="22%" stopColor="#f59e0b" />
            <stop offset="46%" stopColor="#22c55e" />
            <stop offset="70%" stopColor="#06b6d4" />
            <stop offset="86%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <path
          d="M32 7C33.8 7 35.1 17.5 38.6 22.8C42.2 28.2 57 30.2 57 32C57 33.8 42.2 35.8 38.6 41.2C35.1 46.5 33.8 57 32 57C30.2 57 28.9 46.5 25.4 41.2C21.8 35.8 7 33.8 7 32C7 30.2 21.8 28.2 25.4 22.8C28.9 17.5 30.2 7 32 7Z"
          stroke="url(#oseeRainbowStroke)"
          strokeWidth="3.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      {label && (
        <span
          className="osee-live-sparkle-label"
          style={subtleText ? { color: '#9ca3af' } : undefined}
        >
          {label}
        </span>
      )}
    </div>
  );
}
