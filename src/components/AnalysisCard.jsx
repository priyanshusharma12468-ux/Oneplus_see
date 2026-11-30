import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export function AnalysisCard({ title, icon: Icon, items = [], copyableText = null, badge = null }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!copyableText) return;
    try {
      await navigator.clipboard.writeText(copyableText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {Icon && <Icon size={17} color="var(--text-secondary)" />}
          <h3 style={{ fontSize: 15, fontWeight: 600 }}>{title}</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {badge}
          {copyableText && (
            <button
              type="button"
              onClick={handleCopy}
              className="btn btn-ghost"
              style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <dl style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: 0 }}>
          {items.map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                paddingBottom: idx < items.length - 1 ? 10 : 0,
                borderBottom: idx < items.length - 1 ? '1px solid var(--border-subtle)' : 'none',
              }}
            >
              <dt style={{ fontSize: 12, fontWeight: 550, color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{item.label}</span>
                {item.isEstimate && (
                  <span className="pill-badge pill-badge-warning" style={{ padding: '1px 7px', fontSize: 11 }}>
                    Approximate
                  </span>
                )}
              </dt>
              <dd style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
