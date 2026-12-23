import { MessageSquare, PanelRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/authContextValue.js';
import { OseeLogo } from './OseeLogo.jsx';

export function Navbar({ showContextPanel, onToggleContextPanel }) {
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  return (
    <header className="app-navbar">
      <Link to="/" aria-label="Luminous AI Home" style={{ display: 'inline-flex', alignItems: 'center' }}>
        <OseeLogo size={28} />
      </Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Link
          to="/chat"
          className={`btn ${location.pathname.startsWith('/chat') ? 'btn-primary' : 'btn-secondary'}`}
          style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
        >
          <MessageSquare size={15} />
          <span>Ask Luminous</span>
        </Link>

        {typeof onToggleContextPanel === 'function' && (
          <button
            type="button"
            onClick={onToggleContextPanel}
            className="btn btn-ghost btn-icon"
            aria-label={showContextPanel ? 'Hide assistant panel' : 'Show assistant panel'}
            title="Toggle context panel"
            style={{ display: 'none' }}
            data-desktop-panel-toggle
          >
            <PanelRight size={18} />
          </button>
        )}

        {isAuthenticated && user?.email && (
          <Link
            to="/profile"
            aria-label="Open profile"
            style={{
              width: 34,
              height: 34,
              borderRadius: '9999px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-primary)',
            }}
          >
            {user.email.slice(0, 2).toUpperCase()}
          </Link>
        )}
      </div>
    </header>
  );
}
