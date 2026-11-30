import { motion, useReducedMotion } from 'framer-motion';
import { Bell, LogOut, Monitor, Moon, Shield, Sun, User } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../components/Modal.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useTheme } from '../context/themeContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { pageVariants } from '../utils/motion.js';

export default function ProfilePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { user, profile, isAuthenticated, signOut, updatePreferences } = useAuth();
  const { theme, setTheme } = useTheme();
  const { notify } = useNotifications();

  const [fullName, setFullName] = useState(
    profile?.full_name || user?.user_metadata?.full_name || ''
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.preferences?.notifications ?? true
  );
  const [saveHistory, setSaveHistory] = useState(profile?.preferences?.saveHistory ?? true);
  const [saving, setSaving] = useState(false);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      notify({ title: 'Updated locally', message: 'Sign in to sync profile settings.', type: 'info' });
      return;
    }

    setSaving(true);
    try {
      await updatePreferences({
        full_name: fullName.trim() || undefined,
        preferences: {
          theme,
          notifications: notificationsEnabled,
          saveHistory,
        },
      });
      notify({ title: 'Preferences saved', type: 'success' });
    } catch (err) {
      notify({ title: 'Could not save preferences', message: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleThemeChange = async (nextTheme) => {
    setTheme(nextTheme);
    if (isAuthenticated) {
      try {
        await updatePreferences({ preferences: { theme: nextTheme } });
      } catch {
        // Local theme already applied
      }
    }
  };

  const handleConfirmSignOut = async () => {
    await signOut();
    setSignOutModalOpen(false);
    notify({ title: 'Signed out', type: 'info' });
    navigate('/auth');
  };

  return (
    <motion.div
      className="page-stack"
      style={{ maxWidth: 720 }}
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <header className="page-header">
        <h1 className="page-title">Profile & Settings</h1>
        <p className="page-subtitle">Manage your account, appearance, notifications, and privacy.</p>
      </header>

      {/* Account Card */}
      <form
        onSubmit={handleSaveProfile}
        className="card"
        style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '9999px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <User size={22} color="var(--text-primary)" />
          </div>
          <div>
            <div style={{ fontWeight: 650, fontSize: 16 }}>
              {fullName || user?.email || 'Local Preview User'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {user?.email || 'Not signed in'}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="profile-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Display Name
          </label>
          <input
            id="profile-name"
            type="text"
            className="input-field"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your name"
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Account Preferences'}
          </button>
        </div>
      </form>

      {/* Theme Preferences */}
      <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600 }}>Theme Preference</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleThemeChange(id)}
              className={`btn ${theme === id ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Notifications & Privacy */}
      <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Bell size={18} color="var(--text-secondary)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Toast & Scan Alerts</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
                Show completion and status alerts inside the workspace.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
            aria-label="Enable notifications"
            style={{ width: 18, height: 18 }}
          />
        </div>

        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Shield size={18} color="var(--text-secondary)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Private Scan History</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
                Store scan images in private user-scoped buckets protected by RLS.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={saveHistory}
            onChange={(e) => setSaveHistory(e.target.checked)}
            aria-label="Enable private scan history"
            style={{ width: 18, height: 18 }}
          />
        </div>
      </section>

      {/* Sign Out */}
      <section className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>
            {isAuthenticated ? 'Sign Out' : 'Exit Preview'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
            End your current session on this device.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => setSignOutModalOpen(true)}
        >
          <LogOut size={15} />
          <span>{isAuthenticated ? 'Sign out' : 'Leave preview'}</span>
        </button>
      </section>

      <Modal
        open={signOutModalOpen}
        onClose={() => setSignOutModalOpen(false)}
        title="Sign out of OSee AI?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSignOutModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmSignOut}>
              Sign out
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Your saved scans and conversation history remain safely stored in your account.
        </p>
      </Modal>
    </motion.div>
  );
}
