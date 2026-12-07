import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Crop,
  Download,
  Heart,
  Languages,
  MessageSquareText,
  Monitor,
  Moon,
  Pencil,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Volume2,
  Wand2,
  Zap,
} from 'lucide-react';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback.js';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../components/Modal.jsx';
import { useTheme } from '../context/themeContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { apiFetch } from '../services/apiClient.js';
import { pageVariants } from '../utils/motion.js';
import { LANGUAGE_OPTIONS, LENS_MODE_OPTIONS } from '../utils/oseeOptions.js';
import {
  loadUserPreferences,
  resetUserPreferences,
  saveUserPreferences,
} from '../utils/preferences.js';

const PROFILE_LENS_CHOICES = LENS_MODE_OPTIONS.filter((item) => item.id !== 'electronics');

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
  const {
    scans,
    clearAllScans,
    savedScanIdSet,
    likedScanIdSet,
    importantScanIdSet,
  } = useScans();

  const [prefs, setPrefs] = useState(() => loadUserPreferences());
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(prefs.displayName);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [lensSheetOpen, setLensSheetOpen] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [healthStatus, setHealthStatus] = useState({ state: 'checking', geminiConfigured: null });

  useEffect(() => {
    let active = true;
    apiFetch('/api/health')
      .then((res) => {
        if (!active) return;
        setHealthStatus({
          state: res?.status === 'ok' ? 'online' : 'degraded',
          geminiConfigured: Boolean(res?.integrations?.geminiConfigured),
        });
      })
      .catch(() => {
        if (active) {
          setHealthStatus({ state: 'offline', geminiConfigured: false });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const collectionStats = useMemo(() => {
    let saved = 0;
    let liked = 0;
    let important = 0;
    for (const scan of scans) {
      const sid = scan.id || scan.scanId;
      if (savedScanIdSet.has(sid)) saved += 1;
      if (likedScanIdSet.has(sid)) liked += 1;
      if (importantScanIdSet.has(sid)) important += 1;
    }
    return { total: scans.length, saved, liked, important };
  }, [scans, savedScanIdSet, likedScanIdSet, importantScanIdSet]);

  const activeLens =
    PROFILE_LENS_CHOICES.find((item) => item.id === prefs.defaultMode) || PROFILE_LENS_CHOICES[0];
  const ActiveLensIcon = activeLens.icon;

  const activeLanguage =
    LANGUAGE_OPTIONS.find((item) => item.id === prefs.defaultTranslateLanguage) || LANGUAGE_OPTIONS[0];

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
      await clearAllScans();
      setClearModalOpen(false);
      notify({ title: 'Scan history cleared', type: 'info' });
    } catch (err) {
      notify({ title: 'Clear failed', message: err.message, type: 'error' });
    } finally {
      setClearing(false);
    }
  };

  const handleExportHistoryJson = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      profileName: prefs.displayName,
      totalScans: scans.length,
      scans: scans.map((scan) => {
        const sid = scan.id || scan.scanId;
        return {
          id: sid,
          title: scan.title,
          category: scan.category,
          summary: scan.summary,
          details: scan.details || [],
          createdAt: scan.createdAt,
          tags: {
            saved: savedScanIdSet.has(sid),
            liked: likedScanIdSet.has(sid),
            important: importantScanIdSet.has(sid),
          },
        };
      }),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `osee-history-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    notify({ title: 'History backup exported', type: 'success' });
  };

  const handleResetPrefs = () => {
    const reset = resetUserPreferences();
    setPrefs(reset);
    setNameDraft(reset.displayName);
    notify({ title: 'Preferences reset to defaults', type: 'info' });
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
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 10px',
            borderRadius: 9999,
            fontSize: 11.5,
            fontWeight: 650,
            background: prefs.glanceEffectEnabled !== false ? '#ede9fe' : 'var(--bg-subtle)',
            color: prefs.glanceEffectEnabled !== false ? '#6d28d9' : 'var(--text-tertiary)',
          }}
        >
          <Wand2 size={12} />
          <span>{prefs.glanceEffectEnabled !== false ? 'Glance On' : 'Glance Off'}</span>
        </span>
      </header>

      {/* Hero Identity & Quick Collection Overview */}
      <section
        className="card osee-glance-hero"
        style={{ padding: 18, borderRadius: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="osee-avatar-ring osee-avatar-ring--animated">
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
                    fontWeight: 750,
                    fontSize: 18,
                    letterSpacing: '-0.02em',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 9999,
                  background: 'var(--accent-lens-soft)',
                  color: 'var(--accent-lens)',
                }}
              >
                <Sparkles size={11} />
                Gemini Vision
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                Personal Workspace
              </span>
            </div>
          </div>
        </div>

        {/* 4 Quick Collection Tiles */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 8,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {[
            { label: 'All', count: collectionStats.total, icon: Clock, bg: '#f2eefe', fg: '#6d28d9', tab: 'all' },
            { label: 'Saved', count: collectionStats.saved, icon: Bookmark, bg: '#eaf2ff', fg: '#1d4ed8', tab: 'saved' },
            { label: 'Liked', count: collectionStats.liked, icon: Heart, bg: '#fdeef3', fg: '#be185d', tab: 'liked' },
            { label: 'Important', count: collectionStats.important, icon: Star, bg: '#fef6e0', fg: '#b45309', tab: 'important' },
          ].map(({ label, count, icon: Icon, bg, fg, tab }) => (
            <motion.button
              key={label}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              onClick={() => navigate(tab === 'all' ? '/history' : `/history?tab=${tab}`)}
              style={{
                background: bg,
                borderRadius: 15,
                padding: '10px 6px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                boxShadow: '0 2px 8px rgba(17, 24, 39, 0.04)',
              }}
            >
              <Icon size={15} color={fg} />
              <span style={{ fontSize: 15.5, fontWeight: 750, color: '#111827', lineHeight: 1.1 }}>{count}</span>
              <span style={{ fontSize: 10.5, fontWeight: 600, color: '#4b5563' }}>{label}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Appearance & Glance Effect */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          Appearance & Effects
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

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* App-Wide Glance Effect Toggle + 2-Level Intensity Control */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="osee-setting-icon osee-setting-icon--purple">
                <Wand2 size={16} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Glance Effect</div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                  Frosted liquid glass &amp; ambient sheen app-wide
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={prefs.glanceEffectEnabled !== false}
              aria-label="Toggle app-wide Glance effect"
              className={`osee-switch ${prefs.glanceEffectEnabled !== false ? 'on' : ''}`}
              onClick={() => {
                const nextEnabled = prefs.glanceEffectEnabled === false;
                updatePref(
                  { glanceEffectEnabled: nextEnabled },
                  nextEnabled ? 'Glance effect enabled' : 'Glance effect turned off'
                );
              }}
            >
              <span className="osee-switch-thumb" />
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingLeft: 44,
              opacity: prefs.glanceEffectEnabled !== false ? 1 : 0.55,
              transition: 'opacity 160ms ease',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Glance Level
            </span>
            <div className="osee-segmented" style={{ minWidth: 168, padding: 3 }}>
              {[
                { id: 'soft', label: 'Soft' },
                { id: 'ultra', label: 'Ultra' },
              ].map(({ id, label }) => {
                const active =
                  prefs.glanceEffectEnabled !== false &&
                  (prefs.glanceLevel === 'soft' ? 'soft' : 'ultra') === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      updatePref(
                        { glanceEffectEnabled: true, glanceLevel: id },
                        `Glance set to ${label}`
                      )
                    }
                    className={`osee-segmented-btn ${active ? 'active' : ''}`}
                    style={{ minHeight: 30, fontSize: 12, paddingInline: 12 }}
                  >
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Live Boundary Edge Glow Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--indigo">
              <Sparkles size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Live Edge Glow</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Blue-purple scan aura border</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.edgeGlowEnabled !== false}
            aria-label="Toggle live edge glow animation"
            className={`osee-switch ${prefs.edgeGlowEnabled !== false ? 'on' : ''}`}
            onClick={() => updatePref({ edgeGlowEnabled: prefs.edgeGlowEnabled === false })}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Touch Haptics Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--emerald">
              <Smartphone size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Touch Haptics</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Crisp vibration on button taps & shutter</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            data-feedback="custom"
            aria-checked={prefs.hapticsEnabled !== false}
            aria-label="Toggle touch haptics"
            className={`osee-switch ${prefs.hapticsEnabled !== false ? 'on' : ''}`}
            onClick={() => {
              const next = prefs.hapticsEnabled === false;
              updatePref({ hapticsEnabled: next });
              if (next) {
                triggerHaptic('toggle', true);
              }
              if (prefs.soundEffectsEnabled !== false) {
                playFeedbackSound('toggle');
              }
            }}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Sound Effects Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--sky">
              <Volume2 size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Sound Effects</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Subtle clicks, zoom detents & shutter audio</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            data-feedback="custom"
            aria-checked={prefs.soundEffectsEnabled !== false}
            aria-label="Toggle sound effects"
            className={`osee-switch ${prefs.soundEffectsEnabled !== false ? 'on' : ''}`}
            onClick={() => {
              const next = prefs.soundEffectsEnabled === false;
              updatePref({ soundEffectsEnabled: next });
              if (prefs.hapticsEnabled !== false) {
                triggerHaptic('toggle');
              }
              if (next) {
                playFeedbackSound('toggle', true);
              }
            }}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>
      </section>

      {/* AI & Translation Preferences (Interactive BottomSheet Pickers) */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          AI &amp; Translation
        </div>

        {/* Default Lens Picker Button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className={`osee-setting-icon osee-setting-icon--${activeLens.tone}`}>
              <ScanLine size={16} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Default Lens</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Mode on launch</div>
            </div>
          </div>

          <button
            type="button"
            className="osee-picker-trigger"
            onClick={() => setLensSheetOpen(true)}
            aria-label="Choose default lens mode"
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 7,
                background: activeLens.badgeBg,
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ActiveLensIcon size={12} />
            </span>
            <span style={{ maxWidth: 118, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeLens.label}
            </span>
            <ChevronRight size={14} color="var(--text-tertiary)" />
          </button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* Default Translation Language Picker Button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="osee-setting-icon osee-setting-icon--purple">
              <Languages size={16} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Translate Target</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Preferred output language</div>
            </div>
          </div>

          <button
            type="button"
            className="osee-picker-trigger"
            onClick={() => setLanguageSheetOpen(true)}
            aria-label="Choose default translation language"
          >
            <span
              style={{
                padding: '2px 6px',
                borderRadius: 6,
                background: activeLanguage.bg,
                color: activeLanguage.color,
                fontSize: 11,
                fontWeight: 750,
              }}
            >
              {activeLanguage.code}
            </span>
            <span>{activeLanguage.id}</span>
            <ChevronRight size={14} color="var(--text-tertiary)" />
          </button>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        {/* AI Response Detail Level */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--sky">
              <MessageSquareText size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Response Depth</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Summary &amp; detail style</div>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              padding: 3,
              borderRadius: 10,
              background: 'var(--bg-subtle)',
              gap: 3,
            }}
          >
            {[
              { id: 'concise', label: 'Concise' },
              { id: 'detailed', label: 'Detailed' },
            ].map((opt) => {
              const active = prefs.responseDetailLevel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePref({ responseDetailLevel: opt.id })}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    background: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-tertiary)',
                    boxShadow: active ? 'var(--shadow-xs)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Scanner Behaviour Card */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          Scanner Behaviour
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--blue">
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

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--amber">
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

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--emerald">
              <Crop size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Always Crop First</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Open region selector on capture</div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.defaultCropBeforeScan}
            aria-label="Toggle crop before scan"
            className={`osee-switch ${prefs.defaultCropBeforeScan ? 'on' : ''}`}
            onClick={() => updatePref({ defaultCropBeforeScan: !prefs.defaultCropBeforeScan })}
          >
            <span className="osee-switch-thumb" />
          </button>
        </div>
      </section>

      {/* AI Engine Status & Privacy Card */}
      <section className="card" style={{ padding: 16, borderRadius: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-tertiary)', paddingInline: 2 }}>
          Engine &amp; Privacy
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="osee-setting-icon osee-setting-icon--emerald">
              <Activity size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Gemini Vision Backend</div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Real-time multimodal orchestration</div>
            </div>
          </div>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 9999,
              fontSize: 12,
              fontWeight: 650,
              background:
                healthStatus.state === 'online' && healthStatus.geminiConfigured
                  ? '#dcfce7'
                  : healthStatus.state === 'checking'
                    ? 'var(--bg-subtle)'
                    : '#fee2e2',
              color:
                healthStatus.state === 'online' && healthStatus.geminiConfigured
                  ? '#15803d'
                  : healthStatus.state === 'checking'
                    ? 'var(--text-secondary)'
                    : '#b91c1c',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 9999,
                background: 'currentColor',
              }}
            />
            {healthStatus.state === 'checking'
              ? 'Checking'
              : healthStatus.state === 'online' && healthStatus.geminiConfigured
                ? 'Connected'
                : 'Unavailable'}
          </span>
        </div>

        <div style={{ height: 1, background: 'var(--border-subtle)' }} />

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div className="osee-setting-icon osee-setting-icon--sky" style={{ flexShrink: 0 }}>
            <ShieldCheck size={16} />
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Images are transmitted securely over HTTPS for instant analysis. Saved, Liked, and Important tags stay private to your device session.
          </div>
        </div>
      </section>

      {/* Backup, Reset & Clear Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          type="button"
          className="card"
          disabled={scans.length === 0}
          onClick={handleExportHistoryJson}
          style={{
            padding: '14px 16px',
            borderRadius: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: scans.length > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)',
            opacity: scans.length > 0 ? 1 : 0.65,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>
            <span className="osee-setting-icon osee-setting-icon--blue">
              <Download size={15} />
            </span>
            <span>Export History Backup (JSON)</span>
          </span>
          <span style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>{scans.length} items</span>
        </button>

        <button
          type="button"
          className="card"
          onClick={handleResetPrefs}
          style={{
            padding: '14px 16px',
            borderRadius: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: 'var(--text-primary)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>
            <span className="osee-setting-icon osee-setting-icon--amber">
              <RotateCcw size={15} />
            </span>
            <span>Reset Preferences</span>
          </span>
          <span style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>Defaults</span>
        </button>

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
            <span className="osee-setting-icon osee-setting-icon--rose">
              <Trash2 size={15} />
            </span>
            <span>Clear Scan History</span>
          </span>
          <span style={{ fontSize: 12.5 }}>{scans.length} items</span>
        </button>
      </div>

      {/* Default Lens Compact Modal Picker */}
      <Modal
        open={lensSheetOpen}
        onClose={() => setLensSheetOpen(false)}
        title="Default Lens"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {PROFILE_LENS_CHOICES.map((option) => {
            const Icon = option.icon;
            const active = prefs.defaultMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                className={`osee-picker-option ${active ? 'active' : ''}`}
                onClick={() => {
                  updatePref({ defaultMode: option.id }, `Default lens: ${option.label}`);
                  setLensSheetOpen(false);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: option.badgeBg,
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={15} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text-primary)' }}>
                      {option.label}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        lineHeight: 1.3,
                        marginTop: 1,
                      }}
                    >
                      {option.description}
                    </div>
                  </div>
                </div>
                {active && (
                  <span
                    style={{
                      width: 21,
                      height: 21,
                      borderRadius: 9999,
                      background: 'var(--accent-lens)',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Modal>

      {/* Preferred Language Compact Modal Grid */}
      <Modal
        open={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title="Translate Target"
      >
        <div className="osee-lang-grid">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = prefs.defaultTranslateLanguage === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                className={`osee-lang-card ${active ? 'active' : ''}`}
                onClick={() => {
                  updatePref({ defaultTranslateLanguage: lang.id }, `Translate target: ${lang.id}`);
                  setLanguageSheetOpen(false);
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: lang.bg,
                    color: lang.color,
                    fontSize: 11,
                    fontWeight: 750,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {lang.code}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 650,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {lang.id}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    {lang.native}
                  </div>
                </div>
                {active && <Check size={14} color="#7c3aed" />}
              </button>
            );
          })}
        </div>
      </Modal>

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
