import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Camera,
  Check,
  Monitor,
  Moon,
  Pencil,
  ScanLine,
  Sparkles,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../components/Modal.jsx';
import { useTheme } from '../context/themeContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { pageVariants } from '../utils/motion.js';
import { loadUserPreferences, saveUserPreferences } from '../utils/preferences.js';

const DEFAULT_MODES = [
  { id: 'vision', label: 'Object encyclopedia' },
  { id: 'food', label: 'Nutrition analysis' },
  { id: 'ocr', label: 'Scan documents' },
  { id: 'auto', label: 'Auto detect' },
];

function getInitials(name) {
  const parts = (name || 'OSee').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || 'OS').slice(0, 2).toUpperCase();
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { theme, setTheme } = useTheme();
  const { notify } = useNotifications();
  const { scans, deleteScan } = useScans();

  const [prefs, setPrefs] = useState(() => loadUserPreferences());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(prefs.displayName);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const updatePref = (patch, toastTitle = null) => {
    const next = saveUserPreferences(patch);
    setPrefs(next);
    if (toastTitle) {
      notify({ title: toastTitle, type: 'success' });
    }
  };

  const handleSaveName = (e) => {
    e.preventDefault();
    const cleaned = nameDraft.trim() || 'OSee User';
    setNameDraft(cleaned);
    updatePref({ displayName: cleaned }, 'Profile updated');
    setEditingName(false);
  };

  const handleClearHistory = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await Promise.all(scans.map((s) => deleteScan(s.id).catch(() => {})));
      setClearModalOpen(false);
      notify({ title: 'Scan history cleared', type: 'info' });
    } finally {
      setClearing(false);
    }
  };

  return (
    <motion.div
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      {/* Top Header */}
      <header style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          style={{ width: 34, height: 34, minHeight: 34 }}
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          aria-label="Go back"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.025em' }}>Profile</h1>
      </header>

      {/* Hero Identity & Session Overview Card */}
      <section className="card" style={{ padding: 18, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="osee-avatar-ring">
            <div className="osee-avatar-inner">{getInitials(prefs.displayName)}</div>
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {editingName ? (
              <form onSubmit={handleSaveName} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  autoFocus
                  className="input-field"
                  style={{ minHeight: 36, padding: '0 10px', borderRadius: 10, fontSize: 14 }}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={40}
                  aria-label="Display name"
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-icon"
                  style={{ width: 36, height: 36, minHeight: 36, borderRadius: 10 }}
                  aria-label="Save name"
                >
                  <Check size={15} />
                </button>
              </form>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: 17,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {prefs.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  aria-label="Edit display name"
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 9999,
                    background: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Pencil size={12} />
                </button>
              </div>
            )}
            <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)', marginTop: 2 }}>
              OSee Visual Intelligence
            </div>
          </div>
        </div>

        {/* Compact Stats Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div className="osee-profile-stat">
            <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Session Scans</span>
            <span style={{ fontSize: 16, fontWeight: 700 }}>{scans.length}</span>
          </div>
          <div className="osee-profile-stat">
            <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>AI Engine</span>
            <span style={{ fontSize: 13.5, fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={13} color="var(--accent-lens)" />
              Gemini Vision
            </span>
          </div>
        </div>
      </section>

      {/* Appearance Segment */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          Appearance
        </div>
        <div className="osee-segmented">
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'Auto', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              className={`osee-segmented-btn ${theme === id ? 'active' : ''}`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Scanner Preferences Grouped Card */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          Scanner Preferences
        </div>

        {/* Default Lens Mode */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon">
              <ScanLine size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Default Lens</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Mode on launch</div>
            </div>
          </div>

          <select
            value={prefs.defaultMode}
            onChange={(e) => updatePref({ defaultMode: e.target.value }, 'Default lens updated')}
            aria-label="Default lens mode"
            className="input-field"
            style={{ width: 'auto', minHeight: 36, padding: '0 10px', borderRadius: 10, fontSize: 13 }}
          >
            {DEFAULT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Auto-start Camera */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon">
              <Camera size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Auto-open Camera</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Start viewfinder on launch</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoStartCamera}
            aria-label="Toggle auto-open camera"
            className={`osee-switch ${prefs.autoStartCamera ? 'on' : ''}`}
            onClick={() => updatePref({ autoStartCamera: !prefs.autoStartCamera })}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Instant Scan on Upload */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon">
              <Zap size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Instant Scan</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Analyze immediately on photo pick</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoScanUpload}
            aria-label="Toggle instant scan on upload"
            className={`osee-switch ${prefs.autoScanUpload ? 'on' : ''}`}
            onClick={() => updatePref({ autoScanUpload: !prefs.autoScanUpload })}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>
      </section>

      {/* Clear History Action */}
      <button
        type="button"
        className="card"
        disabled={scans.length === 0}
        onClick={() => setClearModalOpen(true)}
        style={{
          padding: '14px 16px',
          borderRadius: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: scans.length > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)',
          opacity: scans.length > 0 ? 1 : 0.65,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>
          <Trash2 size={16} />
          <span>Clear Scan History</span>
        </span>
        <span style={{ fontSize: 12.5 }}>{scans.length} items</span>
      </button>

      <Modal
        open={clearModalOpen}
        onClose={() => !clearing && setClearModalOpen(false)}
        title="Clear all scan history?"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setClearModalOpen(false)}
              disabled={clearing}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleClearHistory}
              disabled={clearing}
            >
              {clearing ? 'Clearing...' : 'Clear all'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          This removes all {scans.length} scans from your current session history.
        </p>
      </Modal>
    </motion.div>
  );
}
