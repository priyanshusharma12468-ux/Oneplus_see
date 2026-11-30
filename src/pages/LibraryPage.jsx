import { motion, useReducedMotion } from 'framer-motion';
import { FolderOpen, LayoutGrid, List, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { Modal } from '../components/Modal.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { ScanCard } from '../components/ScanCard.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { pageVariants } from '../utils/motion.js';

const CATEGORIES = ['all', 'object', 'product', 'document', 'food', 'landmark', 'general'];

export default function LibraryPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated, guestPreview } = useAuth();
  const { notify } = useNotifications();
  const {
    scans,
    savedItems,
    loading,
    error,
    showSamples,
    setShowSamples,
    deleteScan,
    saveScan,
    removeSaved,
  } = useScans();

  const [tab, setTab] = useState('all'); // all | saved
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [layout, setLayout] = useState('grid');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const savedScanIds = useMemo(
    () => new Set(savedItems.map((item) => item.scan_id)),
    [savedItems]
  );

  const savedScansFormatted = useMemo(
    () =>
      savedItems.map((item) => {
        const result = item.scans?.scan_results?.[0] || {};
        return {
          id: item.scan_id,
          scanId: item.scan_id,
          savedId: item.id,
          category: result.category || 'general',
          title: result.title || 'Saved Scan',
          summary: result.summary || '',
          details: result.details || [],
          agentsUsed: result.agents_used || [],
          suggestedQuestions: result.suggested_questions || [],
          sources: result.sources || [],
          imageUrl: item.imageUrl || null,
          createdAt: item.created_at,
        };
      }),
    [savedItems]
  );

  const activeList = tab === 'saved' ? savedScansFormatted : scans;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return activeList.filter((item) => {
      const matchesCategory =
        category === 'all' || (item.category || '').toLowerCase() === category;
      const matchesSearch =
        !needle ||
        (item.title || '').toLowerCase().includes(needle) ||
        (item.summary || '').toLowerCase().includes(needle) ||
        (item.category || '').toLowerCase().includes(needle);
      return matchesCategory && matchesSearch;
    });
  }, [activeList, search, category]);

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
      notify({ title: 'Could not update saved item', message: err.message, type: 'error' });
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteScan(pendingDelete.id);
      notify({ title: 'Scan deleted', type: 'info' });
      setPendingDelete(null);
    } catch (err) {
      notify({ title: 'Delete failed', message: err.message, type: 'error' });
    } finally {
      setDeleting(false);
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
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h1 className="page-title">Library</h1>
            <p className="page-subtitle">Search and manage your visual scans and saved items.</p>
          </div>
          {!isAuthenticated && guestPreview && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 36, fontSize: 12.5 }}
              onClick={() => setShowSamples((v) => !v)}
            >
              {showSamples ? 'Hide Samples' : 'Show Samples'}
            </button>
          )}
        </div>
      </header>

      {/* Search + Layout Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={16}
            color="var(--text-tertiary)"
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="search"
            className="input-field"
            style={{ paddingLeft: 40 }}
            placeholder="Search scans, categories, or summaries..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search library"
          />
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`btn ${tab === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('all')}
            style={{ minHeight: 40, padding: '0 14px' }}
          >
            All ({scans.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'saved' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('saved')}
            style={{ minHeight: 40, padding: '0 14px' }}
          >
            Saved ({savedScansFormatted.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className={`btn btn-icon ${layout === 'grid' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setLayout('grid')}
            aria-label="Grid layout"
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            className={`btn btn-icon ${layout === 'list' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setLayout('list')}
            aria-label="List layout"
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`btn ${category === cat ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: 34, padding: '0 12px', fontSize: 12.5, textTransform: 'capitalize' }}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading && <SkeletonLoader count={3} />}

      {!loading && error && (
        <EmptyState icon={FolderOpen} title="Unable to load library" description={error} />
      )}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title={search || category !== 'all' ? 'No matching scans' : 'Your library is empty'}
          description={
            search || category !== 'all'
              ? 'Try clearing your search query or switching category filters.'
              : 'Capture or upload an image in the Scanner to build your personal visual archive.'
          }
          action={
            <ScanButton onClick={() => navigate('/scan')}>Scan an Image</ScanButton>
          }
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div
          className={layout === 'grid' ? 'grid-cards' : ''}
          style={layout === 'list' ? { display: 'flex', flexDirection: 'column', gap: 10 } : undefined}
        >
          {filtered.map((scan) => (
            <ScanCard
              key={scan.id}
              scan={scan}
              layout={layout}
              isSaved={savedScanIds.has(scan.id)}
              onOpen={(item) => navigate(`/results/${item.id}`, { state: { scan: item } })}
              onToggleSave={handleToggleSave}
              onDelete={(item) => setPendingDelete(item)}
            />
          ))}
        </div>
      )}

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete Scan?"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setPendingDelete(null)}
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
              {deleting ? 'Deleting...' : 'Delete permanently'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          This permanently removes <strong>{pendingDelete?.title}</strong> and its stored image from
          private storage.
        </p>
      </Modal>
    </motion.div>
  );
}
