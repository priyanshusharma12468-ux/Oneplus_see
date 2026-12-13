import {useAuth} from '../context/authContextValue.js';
import {accountLabel,currentOwner} from '../utils/identity.js';
import '../styles/account.css';
import { motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { ArrowLeft, Bookmark, Clock, Heart, Search, Star, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { Modal } from '../components/Modal.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { pageVariants } from '../utils/motion.js';

function HistoryCard({ children, style, onClick, ...props }) {
  const Card = onClick ? motion.button : motion.div;
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const scaleX = useTransform(x, [-20, 0, 20], [1.025, 1, 1.025]);
  const dragged = useRef(false);

  return (
    <Card
      {...props}
      onClick={onClick}
      className={onClick ? 'collection-card' : 'card history-card'}
      style={{ ...style, x, scaleX }}
      drag={reduced ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.09}
      dragMomentum={false}
      dragTransition={{ bounceStiffness: 520, bounceDamping: 29 }}
      onPointerDownCapture={() => { dragged.current = false; }}
      onDragStart={() => { dragged.current = true; }}
      onClickCapture={(event) => {
        // A swipe starting on an action must never open or delete a scan.
        if (dragged.current && event.detail) event.stopPropagation();
      }}
    >
      {children}
    </Card>
  );
}

const HISTORY_BOXES = [
  {
    id: 'saved',
    label: 'Saved',
    icon: Bookmark,
    emptyTitle: 'No saved scans yet',
    emptyDescription: 'Tap the bookmark icon on any scan to save it here.',
  },
  {
    id: 'liked',
    label: 'Liked',
    icon: Heart,
    emptyTitle: 'No liked scans yet',
    emptyDescription: 'Tap the heart icon on scans you liked to keep them here.',
  },
  {
    id: 'important',
    label: 'Starred',
    icon: Star,
    emptyTitle: 'No important scans yet',
    emptyDescription: 'Star important documents, medicines, or QR scans to find them fast.',
  },
  {
    id: 'all',
    label: 'All History',
    icon: Clock,
    emptyTitle: 'No scan history yet',
    emptyDescription: 'Capture or upload a photo in Scan to see your Luminous results here.',
  },
];

export default function LibraryPage() {
  const navigate = useNavigate();
  const {user}=useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { notify } = useNotifications();
  const {
    scans,
    loading,
    error,
    deleteScan,
    clearAllScans,
    savedScanIdSet,
    likedScanIdSet,
    importantScanIdSet,
    toggleSavedScan,
    toggleLikedScan,
    toggleImportantScan,
  } = useScans();

  const initialTab = searchParams.get('tab');
  const [activeBox, setActiveBox] = useState(
    HISTORY_BOXES.some((box) => box.id === initialTab) ? initialTab : 'all'
  );
  const [shown,setShown]=useState(24);
  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSelectBox = (boxId) => {
    setActiveBox(boxId);
    if (boxId === 'all') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab: boxId }, { replace: true });
    }
  };

  const counts = useMemo(() => {
    let savedCount = 0;
    let likedCount = 0;
    let importantCount = 0;
    for (const item of scans) {
      const sid = item.id || item.scanId;
      if (savedScanIdSet.has(sid)) savedCount += 1;
      if (likedScanIdSet.has(sid)) likedCount += 1;
      if (importantScanIdSet.has(sid)) importantCount += 1;
    }
    return {
      saved: savedCount,
      liked: likedCount,
      important: importantCount,
      all: scans.length,
    };
  }, [scans, savedScanIdSet, likedScanIdSet, importantScanIdSet]);

  const filtered = useMemo(() => {
    const bucketScans = scans.filter((item) => {
      const sid = item.id || item.scanId;
      if (activeBox === 'saved') return savedScanIdSet.has(sid);
      if (activeBox === 'liked') return likedScanIdSet.has(sid);
      if (activeBox === 'important') return importantScanIdSet.has(sid);
      return true;
    });

    const needle = search.trim().toLowerCase();
    if (!needle) return bucketScans;
    return bucketScans.filter(
      (item) =>
        (item.title || '').toLowerCase().includes(needle) ||
        (item.summary || '').toLowerCase().includes(needle) ||
        (item.category || '').toLowerCase().includes(needle)
    );
  }, [scans, activeBox, search, savedScanIdSet, likedScanIdSet, importantScanIdSet]);

  const activeBoxConfig = HISTORY_BOXES.find((b) => b.id === activeBox) || HISTORY_BOXES[3];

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
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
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

      <button type="button" className="history-owner account-glass" onClick={()=>navigate(user?'/profile':'/auth')}>
        <span className="account-badge"><Clock/></span>
        <span className="account-copy"><strong>{user?accountLabel(user):'Guest history'}</strong>
          <small>{user?'Your scans and collections':'This tab only · Sign in to your own space'}</small>
        </span><span>{user?'Profile':'Sign in'} →</span>
      </button>
      <section className="history-filters" aria-label="History collections">
        {[HISTORY_BOXES[3],...HISTORY_BOXES.slice(0,3)].map(({id,label,icon:Icon})=>
          <button key={id} aria-pressed={activeBox===id} onClick={()=>handleSelectBox(id)}>
            <Icon size={18}/><strong>{counts[id]}</strong><span>{id==='all'?'All scans':label}</span>
          </button>)}
      </section>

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
            placeholder={`Search ${activeBoxConfig.label.toLowerCase()}...`}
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
          icon={activeBoxConfig.icon}
          title={search ? 'No matching scans' : activeBoxConfig.emptyTitle}
          description={search ? 'Try another search keyword.' : activeBoxConfig.emptyDescription}
          action={
            activeBox !== 'all' && scans.length > 0 ? (
              <ScanButton onClick={() => handleSelectBox('all')}>Show All History</ScanButton>
            ) : (
              <ScanButton onClick={() => navigate('/')}>Open Scan</ScanButton>
            )
          }
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.slice(0,shown).map((scan) => {
            const sid = scan.id || scan.scanId;
            const isSaved = savedScanIdSet.has(sid);
            const isLiked = likedScanIdSet.has(sid);
            const isImportant = importantScanIdSet.has(sid);

            return (
              <HistoryCard key={sid}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => navigate(`/results/${sid}`, { state: { owner:currentOwner(),scan } })}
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
                        loading="lazy" decoding="async"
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
                    style={{ width: 34, height: 34, minHeight: 34, color: 'var(--text-tertiary)' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {/* Quick Save / Like / Important pills */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    paddingTop: 8,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      const active = await toggleSavedScan(sid);
                      notify({ title: active ? 'Added to Saved' : 'Removed from Saved', type: 'info' });
                    }}
                    aria-pressed={isSaved}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 600,
                      background: isSaved ? '#eaf2ff' : 'var(--bg-subtle)',
                      color: isSaved ? '#1d4ed8' : 'var(--text-secondary)',
                    }}
                  >
                    <Bookmark size={13} fill={isSaved ? 'currentColor' : 'none'} />
                    <span>{isSaved ? 'Saved' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const active = toggleLikedScan(sid);
                      notify({ title: active ? 'Added to Liked' : 'Removed from Liked', type: 'info' });
                    }}
                    aria-pressed={isLiked}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 600,
                      background: isLiked ? '#fdeef3' : 'var(--bg-subtle)',
                      color: isLiked ? '#be185d' : 'var(--text-secondary)',
                    }}
                  >
                    <Heart size={13} fill={isLiked ? 'currentColor' : 'none'} />
                    <span>{isLiked ? 'Liked' : 'Like'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const active = toggleImportantScan(sid);
                      notify({ title: active ? 'Marked Important' : 'Removed from Important', type: 'info' });
                    }}
                    aria-pressed={isImportant}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 600,
                      background: isImportant ? '#fef6e0' : 'var(--bg-subtle)',
                      color: isImportant ? '#b45309' : 'var(--text-secondary)',
                    }}
                  >
                    <Star size={13} fill={isImportant ? 'currentColor' : 'none'} />
                    <span>Important</span>
                  </button>
                </div>
              </HistoryCard>
            );
          })}
        </div>
      )}

      {filtered.length>shown && <button className="account-row account-glass" onClick={()=>setShown(n=>n+24)}>Load more scans</button>}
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
