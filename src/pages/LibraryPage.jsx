import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Clock, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { Modal } from '../components/Modal.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { pageVariants } from '../utils/motion.js';

export default function LibraryPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { notify } = useNotifications();
  const { scans, loading, error, deleteScan, clearAllScans } = useScans();

  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return scans;
    return scans.filter(
      (item) =>
        (item.title || '').toLowerCase().includes(needle) ||
        (item.summary || '').toLowerCase().includes(needle) ||
        (item.category || '').toLowerCase().includes(needle)
    );
  }, [scans, search]);

  const confirmDelete = async () => {
    if ((!pendingDelete && !confirmClearAll) || deleting) return;
    setDeleting(true);
    try {
      if (confirmClearAll) {
        await clearAllScans();
        notify({ title: 'History cleared', type: 'info' });
        setConfirmClearAll(false);
      } else if (pendingDelete) {
        await deleteScan(pendingDelete.id || pendingDelete.scanId);
        notify({ title: 'Removed from history', type: 'info' });
        setPendingDelete(null);
      }
    } catch (err) {
      notify({ title: 'Delete failed', message: err.message, type: 'error' });
    } finally {
      setDeleting(false);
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
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ width: 34, height: 34, minHeight: 34 }}
            onClick={() => navigate('/')}
            aria-label="Back to Scan"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.025em' }}>History</h1>
        </div>
        {scans.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
              {scans.length} {scans.length === 1 ? 'scan' : 'scans'}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{
                padding: '4px 10px',
                minHeight: 28,
                fontSize: 12.5,
                color: '#ef4444',
              }}
              onClick={() => setConfirmClearAll(true)}
            >
              Clear all
            </button>
          </div>
        )}
      </header>

      {scans.length > 0 && (
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            color="var(--text-tertiary)"
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="search"
            className="input-field"
            style={{ paddingLeft: 40, borderRadius: 16 }}
            placeholder="Search history..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search scan history"
          />
        </div>
      )}

      {loading && <SkeletonLoader count={3} />}

      {!loading && error && (
        <EmptyState icon={Clock} title="Could not load history" description={error} />
      )}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          icon={Clock}
          title={search ? 'No matching scans' : 'No scan history yet'}
          description={
            search
              ? 'Try another search keyword.'
              : 'Capture or upload a photo in Scan to see your OSee results here.'
          }
          action={<ScanButton onClick={() => navigate('/')}>Open Scan</ScanButton>}
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((scan) => (
            <div
              key={scan.id}
              className="card"
              style={{
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                borderRadius: 18,
              }}
            >
              <button
                type="button"
                onClick={() => navigate(`/results/${scan.id}`, { state: { scan } })}
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  textAlign: 'left',
                }}
              >
                {scan.imageUrl ? (
                  <img
                    src={scan.imageUrl}
                    alt={scan.title}
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 14,
                      objectFit: 'cover',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 14,
                      background: 'var(--bg-subtle)',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 650,
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {scan.title}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      marginTop: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {scan.summary}
                  </div>
                </div>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={`Delete ${scan.title}`}
                onClick={() => setPendingDelete(scan)}
                style={{ width: 36, height: 36, minHeight: 36, color: 'var(--text-tertiary)' }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(pendingDelete) || confirmClearAll}
        onClose={() => {
          if (deleting) return;
          setPendingDelete(null);
          setConfirmClearAll(false);
        }}
        title={confirmClearAll ? 'Clear All History?' : 'Delete Scan?'}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setPendingDelete(null);
                setConfirmClearAll(false);
              }}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : confirmClearAll ? 'Clear All' : 'Delete'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          {confirmClearAll ? (
            'Remove all scans from your history?'
          ) : (
            <>
              Remove <strong>{pendingDelete?.title}</strong> from your scan history?
            </>
          )}
        </p>
      </Modal>
    </motion.div>
  );
}
