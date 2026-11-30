import { Sparkles, Camera, FileText, Utensils, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { BottomNavigation } from './BottomNavigation.jsx';
import { Navbar } from './Navbar.jsx';
import { Sidebar } from './Sidebar.jsx';
import { ToastContainer } from './ToastContainer.jsx';

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showContextPanel, setShowContextPanel] = useState(true);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="app-main-wrapper">
        <Navbar
          showContextPanel={showContextPanel}
          onToggleContextPanel={() => setShowContextPanel((v) => !v)}
        />

        <div className="app-body-grid">
          <main className="app-content">
            <Outlet />
          </main>

          {showContextPanel && (
            <aside className="app-context-panel" aria-label="Assistant quick context">
              <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={16} color="var(--accent-lens)" />
                  <h2 style={{ fontSize: 14, fontWeight: 600 }}>OSee Intelligence</h2>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Each scan routes automatically to only the relevant specialized agents.
                </p>

                <ul style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Camera size={15} color="var(--text-tertiary)" />
                    <span>Vision & Product ID</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <FileText size={15} color="var(--text-tertiary)" />
                    <span>OCR & Structured Docs</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Utensils size={15} color="var(--text-tertiary)" />
                    <span>Food & Approx. Nutrition</span>
                  </li>
                  <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <ShieldCheck size={15} color="var(--text-tertiary)" />
                    <span>Verified Spec Research</span>
                  </li>
                </ul>

                <Link to="/scan" className="btn btn-primary" style={{ width: '100%' }}>
                  Launch Scanner
                </Link>
              </div>
            </aside>
          )}
        </div>
      </div>

      <BottomNavigation />
      <ToastContainer />
    </div>
  );
}
