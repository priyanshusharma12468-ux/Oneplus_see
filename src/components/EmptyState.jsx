export function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div
      className="card"
      style={{
        padding: '36px 22px',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
      }}
    >
      {Icon && (
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: '9999px',
            background: 'var(--bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-secondary)',
          }}
        >
          <Icon size={22} />
        </div>
      )}
      <h3 style={{ fontSize: 16, fontWeight: 600 }}>{title}</h3>
      {description && (
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 400 }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
