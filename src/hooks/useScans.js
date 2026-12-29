import { currentOwner, scoped, personalStorage } from '../utils/identity.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { libraryService } from '../services/libraryService.js';
import { SAMPLE_LIBRARY_PREVIEWS } from '../services/mockData.js';
import { scanService } from '../services/scanService.js';
import {
  clearLocalScans,
  loadLocalScans,
  removeLocalScan,
  cacheScans,
} from '../utils/localScans.js';
import {
  clearAllScanCollections,
  loadScanCollections,reconcileFlags,
  removeScanFromAllCollections,
  setScanCollectionFlag,
  toggleScanCollectionFlag,
} from '../utils/scanCollections.js';

const DELETED_SCAN_IDS_KEY = 'osee_deleted_scan_ids_v1';

function readDeletedIds() {
  try {
    const raw = personalStorage().getItem(scoped(DELETED_SCAN_IDS_KEY));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function recordDeletedId(scanId) {
  try {
    const next = readDeletedIds();
    next.add(scanId);
    // Keep bounded so localStorage stays tiny
    const list = Array.from(next).slice(-100);
    personalStorage().setItem(scoped(DELETED_SCAN_IDS_KEY), JSON.stringify(list));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function useScans({ autoFetch = true } = {}) {
  const [scans, setScans] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [collections, setCollections] = useState(() => loadScanCollections());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showSamples, setShowSamples] = useState(false);

  const fetchScans = useCallback(
    async ({ search = '', category = '',signal } = {}) => {
      const owner=currentOwner();
      setLoading(true);
      setError(null);
      try {
        const [scansRes, savedRes] = await Promise.all([
          scanService.listScans({ search, category,signal }),
          libraryService.listSaved().catch(() => ({ savedItems: [] })),
        ]);
        if(signal?.aborted || owner!==currentOwner()) return;
        const local=loadLocalScans();
        const index=new Map(local.map(s=>[s.id,s]));
        const rawScans=[...(scansRes.scans||[]).map(s=>{
          const saved=index.get(s.id);
          return {...saved,...s,detectedQr:saved?.detectedQr||s.detectedQr,scanMode:s.scanMode||saved?.scanMode};
        }),...local];
        for(const id of scansRes.removed||[])if(index.has(id)){recordDeletedId(id);removeLocalScan(id);removeScanFromAllCollections(id)}
        const deletedIds = readDeletedIds();
        for(const id of scansRes.removed||[])deletedIds.add(id);
        const seenIds = new Set();
        const liveScans = rawScans
          .filter((item) => {
            const key = item.id || item.scanId;
            if (!key || deletedIds.has(key) || seenIds.has(key)) return false;
            seenIds.add(key);
            return true;
          })
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        reconcileFlags(scansRes.scans||[]);
        if(scansRes.scans?.length) cacheScans(liveScans);
        setScans(liveScans.length > 0 ? liveScans : showSamples ? SAMPLE_LIBRARY_PREVIEWS : []);
        const activeSaved = (savedRes.savedItems || []).filter((item) => !deletedIds.has(item.scan_id));
        setSavedItems(activeSaved);
        setCollections(loadScanCollections());
      } catch (err) {
        if(signal?.aborted || owner!==currentOwner())return;
        const deletedIds = readDeletedIds();
        const cached = loadLocalScans().filter((item) => !deletedIds.has(item.id || item.scanId));
        setScans(cached.length > 0 ? cached : showSamples ? SAMPLE_LIBRARY_PREVIEWS : []);
        setError(cached.length > 0 ? null : err.message || null);
      } finally {
        if(!signal?.aborted)setLoading(false);
      }
    },
    [showSamples]
  );

  useEffect(() => {
    if (!autoFetch) return undefined;
    const controller=new AbortController();
    const run=()=>{
      if(!controller.signal.aborted)fetchScans({signal:controller.signal});
    };
    Promise.resolve().then(run);
    window.addEventListener('online',run);
    return ()=>{
      window.removeEventListener('online',run);
      controller.abort();
    };
  }, [autoFetch, fetchScans]);

  const deleteScan = useCallback(async (scanId) => {
    try {
      await scanService.deleteScan(scanId);
    } catch (err) {
      if (err?.status !== 404) {
        throw err;
      }
    }
    recordDeletedId(scanId);
    removeLocalScan(scanId);
    setCollections(removeScanFromAllCollections(scanId));
    setScans((prev) => prev.filter((item) => item.id !== scanId && item.scanId !== scanId));
    setSavedItems((prev) => prev.filter((item) => item.scan_id !== scanId));
  }, []);

  const clearAllScans = useCallback(async () => {
    const ids = scans.map((item) => item.id || item.scanId).filter(Boolean);
    await Promise.all(
      ids.map(async (id) => {
        try {
          await scanService.deleteScan(id);
        } catch (err) {
          if (err?.status !== 404) {
            throw err;
          }
        }
        recordDeletedId(id);
      })
    );
    clearLocalScans();
    setCollections(clearAllScanCollections());
    setScans([]);
    setSavedItems([]);
  }, [scans]);

  const savedScanIdSet = useMemo(() => {
    const merged = new Set(collections.saved);
    for (const item of savedItems) {
      if (item?.scan_id) merged.add(item.scan_id);
    }
    return merged;
  }, [collections.saved, savedItems]);

  const likedScanIdSet = useMemo(() => new Set(collections.liked), [collections.liked]);
  const importantScanIdSet = useMemo(() => new Set(collections.important), [collections.important]);

  const toggleSavedScan = useCallback(
    async (scanId) => {
      const owner=currentOwner();
      if (!scanId) return false;
      const currentlySaved = savedScanIdSet.has(scanId);
      if (currentlySaved) {
        const backendItem = savedItems.find((item) => item.scan_id === scanId);
        if (backendItem?.id) {
          await libraryService.deleteSaved(backendItem.id).catch(() => {});
          setSavedItems((prev) => prev.filter((item) => item.id !== backendItem.id));
        }
        if(owner!==currentOwner()) return false;
        setCollections(setScanCollectionFlag(scanId, 'saved', false));
        return false;
      }
      try {
        const res = await libraryService.saveScan({ scanId });
        if (res?.savedItem) {
          setSavedItems((prev) => [res.savedItem, ...prev.filter((item) => item.scan_id !== scanId)]);
        }
      } catch {
        // Still allow local bookmark even if serverless memory evicted original scan record
      }
      if(owner!==currentOwner()) return false;
      setCollections(setScanCollectionFlag(scanId, 'saved', true));
      return true;
    },
    [savedItems, savedScanIdSet]
  );

  const toggleLikedScan = useCallback((scanId) => {
    const { collections: next, active } = toggleScanCollectionFlag(scanId, 'liked');
    setCollections(next);
    return active;
  }, []);

  const toggleImportantScan = useCallback((scanId) => {
    const { collections: next, active } = toggleScanCollectionFlag(scanId, 'important');
    setCollections(next);
    return active;
  }, []);

  const saveScan = useCallback(async ({ scanId, scanResultId = null }) => {
    const res = await libraryService.saveScan({ scanId, scanResultId });
    if (res?.savedItem) {
      setSavedItems((prev) => {
        const filtered = prev.filter((item) => item.scan_id !== scanId);
        return [res.savedItem, ...filtered];
      });
    }
    return res;
  }, []);

  const removeSaved = useCallback(async (savedId) => {
    await libraryService.deleteSaved(savedId);
    setSavedItems((prev) => prev.filter((item) => item.id !== savedId));
  }, []);

  return {
    scans,
    savedItems,
    loading,
    error,
    showSamples,
    setShowSamples,
    fetchScans,
    deleteScan,
    clearAllScans,
    saveScan,
    removeSaved,
    savedScanIdSet,
    likedScanIdSet,
    importantScanIdSet,
    toggleSavedScan,
    toggleLikedScan,
    toggleImportantScan,
  };
}
