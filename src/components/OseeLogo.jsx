export function OseeLogo({ size = 28, showWordmark = true }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="9" fill="var(--accent-primary)" />
        <circle cx="16" cy="16" r="7" stroke="var(--text-inverse)" strokeWidth="2.2" />
        <circle cx="16" cy="16" r="2.5" fill="var(--accent-lens)" />
        <path
          d="M8.5 10.5V8.5H10.5M21.5 8.5H23.5V10.5M23.5 21.5V23.5H21.5M10.5 23.5H8.5V21.5"
          stroke="var(--text-inverse)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontWeight: 650,
            fontSize: 16,
            letterSpacing: '-0.02em',
            color: 'var(--text-primary)',
          }}
        >
          Luminous <span style={{ color: 'var(--text-tertiary)', fontWeight: 500 }}>AI</span>
        </span>
      )}
    </span>
  );
}
