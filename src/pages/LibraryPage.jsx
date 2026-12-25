import {useActivity,useResume} from '../personal/useActivity.js';
import {currentOwner} from '../utils/identity.js';
import '../styles/account.css';
import { motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Share, Box, Languages, Copy, RotateCw, Scan, Bookmark, Clock, Heart, Search, Star, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState.jsx';
import { Modal } from '../components/Modal.jsx';
import { ScanButton } from '../components/ScanButton.jsx';
import { SkeletonLoader } from '../components/SkeletonLoader.jsx';
import { useNotifications } from '../hooks/useNotifications.js';
import { useScans } from '../hooks/useScans.js';
import { pageVariants } from '../utils/motion.js';

const scanComparison = item => Boolean(item.comparison || item.scanMode==='compare' || item.mode==='compare');

export function HistoryCard({ children, style, onClick, ...props }) {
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

const filterTones = {saved:'blue', translate:'green', compare:'purple', inside:'blue', liked:'pink', important:'gold'};
const HISTORY_BOXES = [
  {id:'compare', label:'Compare', icon:Copy, emptyTitle:'No comparisons yet', emptyDescription:'Use Compare to see two items side by side.'},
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
    label: 'All',
    icon: Clock,
    emptyTitle: 'No scan history yet',
    emptyDescription: 'Capture or upload a photo in Scan to see your Luminous results here.',
  },
];

export default function LibraryPage() {
  const navigate = useNavigate();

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
  const activeBox = HISTORY_BOXES.some(box=>box.id===initialTab) ? initialTab : 'all';
  const [shown,setShown]=useState(24);
  const row=useResume('history');
  const [search,setSearch]=useState(row?.data.query||'');
  useActivity('history',{kind:'history',tab:activeBox,query:search},activeBox==='all'?'Scan history':activeBox+' collection','.osee-app-scroll',row,!loading);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSelectBox = (boxId) => {
    setShown(24);
    if (boxId === 'all') {
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ tab: boxId }, { replace: true });
    }
  };

  async function share(scan) {
    const text = [scan.title,scan.summary].filter(Boolean).join('\n');
    try {
      if (navigator.share) await navigator.share({text});
      else {
        await navigator.clipboard.writeText(text);
        notify({title:'Scan copied',type:'success'});
      }
    } catch (err) {
      if (err.name!=='AbortError') notify({title:'Could not share scan',type:'error'});
    }
  }

  const filtered = useMemo(() => {
    const bucketScans = scans.filter((item) => {
      const sid = item.id || item.scanId;
      if (activeBox === 'compare') return scanComparison(item);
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

  const activeBoxConfig = HISTORY_BOXES.find((b) => b.id === activeBox) || HISTORY_BOXES.find(box=>box.id==='all');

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
      className="archive"
      variants={prefersReducedMotion ? undefined : pageVariants}
      initial={prefersReducedMotion ? false : 'initial'}
      animate="animate"
      exit={prefersReducedMotion ? undefined : 'exit'}
    >
      <header className="archive-heading">
        <h1><Clock className="feature-icon"/>History</h1>
        <label><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} type="search"
          placeholder="Search your scans…" aria-label="Search scan history"/></label>
      </header>
      <div className="archive-filters">
        <button onClick={()=>navigate('/shopping?saved=1')}>Shopping</button>
        {['all','saved','translate','compare','inside','liked','important'].map(id=>{
          const box=HISTORY_BOXES.find(b=>b.id===id);
          const Icon=box?.icon || (id==='translate'?Languages:Box);
          return <button key={id} aria-pressed={activeBox===id}
            onClick={()=>box?handleSelectBox(id):navigate('/?mode='+id+'&saved=1')}>
            {id!=='all' && <Icon className="feature-icon" data-tone={filterTones[id]}/>}{box?.label || (id==='translate'?'Translate':'3D')}
          </button>;
        })}
      </div>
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
              <ScanButton onClick={() => navigate('/scan')}>Open Scan</ScanButton>
            )
          }
        />
      )}

      {!loading && !error && ['Today','Earlier'].map(group=>{
        const today=new Date().toDateString();
        const rows=filtered.slice(0,shown).filter(scan=>(new Date(scan.createdAt).toDateString()===today)===(group==='Today'));
        if (!rows.length) return null;
        return <section className="archive-group" key={group}>
          <h2>{group}<small>{rows.length} {rows.length===1?'scan':'scans'}</small></h2>
          {rows.map(scan=>{
            const id=scan.id||scan.scanId;
            const open=()=>navigate('/results/'+id,{state:{owner:currentOwner(),scan}});
            const date=new Date(scan.createdAt);
            return <HistoryCard key={id}>
              <button className="archive-open" onClick={open}>
                {scan.imageUrl?<img loading="lazy" src={scan.imageUrl} alt=""/>:<Scan/>}
                <span><strong>{scan.title}</strong>
                  <time>{Number.isFinite(+date) && date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time>
                  <small>{scanComparison(scan)?'Compare':scan.scanMode==='nutrition'?'Nutrition':scan.category||'Explore'}</small>
                </span>
              </button>
              <div className="archive-actions">
                <button aria-label={'Save '+scan.title} aria-pressed={savedScanIdSet.has(id)}
                  onClick={async()=>{try{await toggleSavedScan(id)}catch{notify({title:'Could not update bookmark',type:'error'})}}}><Bookmark/></button>
                <button aria-label={'Share '+scan.title} onClick={()=>share(scan)}><Share/></button>
                <button aria-label={'Delete '+scan.title} onClick={()=>setPendingDelete(scan)}><Trash2/></button>
                <button className="reopen" onClick={open}><RotateCw/> Reopen</button>
              </div>
              <div className="archive-flags">
                <button aria-label={'Like '+scan.title} aria-pressed={likedScanIdSet.has(id)} onClick={()=>toggleLikedScan(id)}><Heart/></button>
                <button aria-label={'Star '+scan.title} aria-pressed={importantScanIdSet.has(id)} onClick={()=>toggleImportantScan(id)}><Star/></button>
              </div>
            </HistoryCard>;
          })}
        </section>;
      })}
      {scans.length>0 && <button className="archive-clear" onClick={()=>setConfirmClearAll(true)}>Clear all history</button>}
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
