import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Clock,
  FileText,
  ScanLine,
  Sparkles,
  Upload,
  Utensils,
  Package,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { OseeLogo } from '../components/OseeLogo.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { ScanCard } from '../components/ScanCard.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { SUGGESTED_AI_ACTIONS } from '../services/mockData.js';
import { pageVariants } from '../utils/motion.js';

const ACTION_ICONS = {
  'action-object': Sparkles,
  'action-ocr': FileText,
  'action-food': Utensils,
  'action-product': Package,
};

export default function HomePage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { user, profile, isAuthenticated, guestPreview } = useAuth();
  const { notify } = useNotifications();
  const { scans, savedItems, loading, error, showSamples, setShowSamples, saveScan, removeSaved, deleteScan } =
    useScans();

  const [recentFeatures] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('osee_recent_features') || '[]');
      return Array.isArray(stored) ? stored.slice(0, 3) : [];
    } catch {
      return [];
    }
  });

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'there';
  const savedScanIds = new Set(savedItems.map((item) => item.scan_id));

  const handleToggleSave = async (scan) => {
    try {
      const existing = savedItems.find((item) => item.scan_id === scan.id);
      if (existing) {
        await removeSaved(existing.id);
        notify({ title: 'Removed from saved', type: 'info' });
      } else {
        await saveScan({ scanId: scan.id });
        notify({ title: 'Saved to library', type: 'success' });
      }
    } catch (err) {
      notify({ title: 'Action failed', message: err.message, type: 'error' });
    }
  };

  const handleDelete = async (scan) => {
    try {
      await deleteScan(scan.id);
      notify({ title: 'Scan deleted', type: 'info' });
    } catch (err) {
      notify({ title: 'Delete failed', message: err.message, type: 'error' });
    }
  };

  return (
    <motion.div
      className="page-stack"
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      {/* Welcome + Hero Lens Card */}
      <section className="hero-scan-card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 520 }}>
          <OseeLogo size={32} />
          <h1 className="page-title" style={{ marginTop: 4 }}>
            Hello, {displayName}
          </h1>
          <p className="page-subtitle">
            Point your camera or upload an image to identify objects, extract text, estimate food
            nutrition, and ask follow-up questions.
          </p>
        </div>

        <div className="hero-actions">
          <ScanButton onClick={() => navigate('/scan?camera=1')} icon={Camera}>
            Scan with Camera
          </ScanButton>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/scan?upload=1')}
          >
            <Upload size={16} />
            <span>Upload Image</span>
          </button>
        </div>
      </section>

      {/* Suggested AI Actions */}
      <section aria-labelledby="suggested-actions-heading">
        <div className="section-header">
          <h2 id="suggested-actions-heading" className="section-title">
            Suggested AI Actions
          </h2>
          <Link
            to="/scan"
            style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <span>Open scanner</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="grid-2">
          {SUGGESTED_AI_ACTIONS.map((action) => {
            const Icon = ACTION_ICONS[action.id] || Sparkles;
            return (
              <button
                key={action.id}
                type="button"
                className="card card-interactive"
                onClick={() =>
                  navigate(`/scan?mode=${action.mode}&prompt=${encodeURIComponent(action.prompt)}`)
                }
                style={{
                  padding: 16,
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: 'var(--bg-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={18} color="var(--text-primary)" />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14.5 }}>{action.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {action.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Used Features */}
      {recentFeatures.length > 0 && (
        <section aria-labelledby="recent-features-heading">
          <div className="section-header">
            <h2 id="recent-features-heading" className="section-title">
              Recently Used
            </h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {recentFeatures.map((item) => (
              <button
                key={item.mode}
                type="button"
                className="pill-badge"
                onClick={() => navigate(`/scan?mode=${item.mode}`)}
                style={{ minHeight: 36, padding: '0 12px' }}
              >
                <Clock size={13} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Scans */}
      <section aria-labelledby="recent-scans-heading">
        <div className="section-header">
          <h2 id="recent-scans-heading" className="section-title">
            Recent Scans
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {!isAuthenticated && guestPreview && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 34, padding: '0 10px', fontSize: 12.5 }}
                onClick={() => setShowSamples((v) => !v)}
              >
                {showSamples ? 'Hide sample previews' : 'Show sample previews'}
              </button>
            )}
            <Link
              to="/library"
              style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <span>All scans</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {loading && <SkeletonLoader count={3} />}

        {!loading && error && (
          <EmptyState
            icon={ScanLine}
            title="Could not load recent scans"
            description={error}
          />
        )}

        {!loading && !error && scans.length === 0 && (
          <EmptyState
            icon={ScanLine}
            title="No scans yet"
            description={
              isAuthenticated
                ? 'Capture a photo or upload an image to start your visual history.'
                : 'Sign in with Supabase to save real scan history, or open the scanner to test camera and file upload.'
            }
            action={
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <ScanButton onClick={() => navigate('/scan')}>Start First Scan</ScanButton>
                {!isAuthenticated && guestPreview && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowSamples(true)}
                  >
                    Preview Sample Layout
                  </button>
                )}
              </div>
            }
          />
        )}

        {!loading && !error && scans.length > 0 && (
          <div className="grid-cards">
            {scans.slice(0, 6).map((scan) => (
              <ScanCard
                key={scan.id}
                scan={scan}
                isSaved={savedScanIds.has(scan.id)}
                onOpen={(item) => navigate(`/results/${item.id}`, { state: { scan: item } })}
                onToggleSave={handleToggleSave}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}
