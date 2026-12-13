import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  FileText,
  Package,
  ScanLine,
  Sparkles,
  Upload,
  Utensils,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { OseeLogo } from '../components/OseeLogo.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { ScanCard } from '../components/ScanCard.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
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
  const { notify } = useNotifications();
  const { scans, savedItems, loading, error, saveScan, removeSaved, deleteScan } = useScans();

  const savedScanIds = new Set(savedItems.map((item) => item.scan_id));

  const handleToggleSave = async (scan) => {
    if (scan.isSample) {
      notify({ title: 'Sample preview', message: 'Scan a real photo to save it to Library.', type: 'info' });
      return;
    }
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
    if (scan.isSample) return;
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
            Visual intelligence, ready to scan
          </h1>
          <p className="page-subtitle">
            Open the Luminous viewfinder to identify plants, animals, everyday objects, nutrition
            labels, or documents with Gemini AI.
          </p>
        </div>

        <div className="hero-actions">
          <ScanButton onClick={() => navigate('/scan?camera=1')} icon={Camera}>
            Open Luminous Camera
          </ScanButton>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/scan?upload=1')}
          >
            <Upload size={16} />
            <span>Upload Photo</span>
          </button>
        </div>
      </section>

      {/* Luminous Modes */}
      <section aria-labelledby="suggested-actions-heading">
        <div className="section-header">
          <h2 id="suggested-actions-heading" className="section-title">
            Luminous Lens Modes
          </h2>
          <Link
            to="/scan"
            style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <span>Open viewfinder</span>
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

      {/* Recent Scans & ColorOS Sample Cards */}
      <section aria-labelledby="recent-scans-heading">
        <div className="section-header">
          <h2 id="recent-scans-heading" className="section-title">
            Recent & Sample Luminous Cards
          </h2>
          <Link
            to="/library"
            style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <span>All scans</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {loading && <SkeletonLoader count={3} />}

        {!loading && error && scans.length === 0 && (
          <EmptyState
            icon={ScanLine}
            title="Could not load scans"
            description={error}
          />
        )}

        {!loading && scans.length > 0 && (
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
