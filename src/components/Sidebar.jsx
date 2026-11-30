import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Home,
  MessageSquare,
  ScanLine,
  User,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { OseeLogo } from './OseeLogo.jsx';

const SIDEBAR_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/scan', label: 'Scanner', icon: ScanLine },
  { to: '/chat', label: 'AI Chat', icon: MessageSquare },
  { to: '/library', label: 'Library', icon: FolderOpen },
  { to: '/profile', label: 'Profile & Settings', icon: User },
];

export function Sidebar({ collapsed, onToggleCollapse }) {
  return (
    <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Primary sidebar">
      <div className="sidebar-header">
        <OseeLogo size={28} showWordmark={!collapsed} />
        <button
          type="button"
          onClick={onToggleCollapse}
          className="btn btn-ghost btn-icon"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>

      <nav className="sidebar-nav">
        {SIDEBAR_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={collapsed ? label : undefined}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <Icon size={18} strokeWidth={1.9} style={{ flexShrink: 0 }} />
            {!collapsed && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      {!collapsed && (
        <div className="sidebar-footer">
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', paddingInline: 8 }}>
            Multi-agent visual engine
          </div>
        </div>
      )}
    </aside>
  );
}
