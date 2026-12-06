import { useCallback, useEffect, useState } from 'react';
import { libraryService } from '../services/libraryService.js';
import { SAMPLE_LIBRARY_PREVIEWS } from '../services/mockData.js';
import { scanService } from '../services/scanService.js';

const DELETED_SCAN_IDS_KEY = 'osee_deleted_scan_ids_v1';

function readDeletedIds() {
  try {
    const raw = window.localStorage.getItem(DELETED_SCAN_IDS_KEY);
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
    window.localStorage.setItem(DELETED_SCAN_IDS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function useScans({ autoFetch = true } = {}) {
  const [scans, setScans] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showSamples, setShowSamples] = useState(false);

  const fetchScans = useCallback(
    async ({ search = '', category = '' } = {}) => {
      setLoading(true);
      setError(null);
      try {
        const [scansRes, savedRes] = await Promise.all([
          scanService.listScans({ search, category }),
          libraryService.listSaved().catch(() => ({ savedItems: [] })),
        ]);
        const rawScans = scansRes.scans || [];
        const deletedIds = readDeletedIds();
        const seenIds = new Set();
        const liveScans = rawScans.filter((item) => {
          const key = item.id || item.scanId;
          if (!key || deletedIds.has(key) || seenIds.has(key)) return false;
          seenIds.add(key);
          return true;
        });
        setScans(liveScans.length > 0 ? liveScans : showSamples ? SAMPLE_LIBRARY_PREVIEWS : []);
        setSavedItems((savedRes.savedItems || []).filter((item) => !deletedIds.has(item.scan_id)));
      } catch (err) {
        // Fallback smoothly to sample UI previews if backend isn't reachable yet
        setScans(showSamples ? SAMPLE_LIBRARY_PREVIEWS : []);
        setError(err.message || null);
      } finally {
        setLoading(false);
      }
    },
    [showSamples]
  );

  useEffect(() => {
    if (!autoFetch) return undefined;
    let active = true;

    async function run() {
      await Promise.resolve();
      if (!active) return;
      await fetchScans();
    }

    run();
    return () => {
      active = false;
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
    setScans([]);
    setSavedItems([]);
  }, [scans]);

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
  };
}
