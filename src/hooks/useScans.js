import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/authContextValue.js';
import { libraryService } from '../services/libraryService.js';
import { SAMPLE_LIBRARY_PREVIEWS } from '../services/mockData.js';
import { scanService } from '../services/scanService.js';

export function useScans({ autoFetch = true } = {}) {
  const { isAuthenticated, guestPreview } = useAuth();
  const [scans, setScans] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showSamples, setShowSamples] = useState(false);

  const fetchScans = useCallback(
    async ({ search = '', category = '' } = {}) => {
      if (!isAuthenticated) {
        setScans(guestPreview && showSamples ? SAMPLE_LIBRARY_PREVIEWS : []);
        setSavedItems([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const [scansRes, savedRes] = await Promise.all([
          scanService.listScans({ search, category }),
          libraryService.listSaved().catch(() => ({ savedItems: [] })),
        ]);
        setScans(scansRes.scans || []);
        setSavedItems(savedRes.savedItems || []);
      } catch (err) {
        setError(err.message || 'Unable to load scan history.');
      } finally {
        setLoading(false);
      }
    },
    [isAuthenticated, guestPreview, showSamples]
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
    await scanService.deleteScan(scanId);
    setScans((prev) => prev.filter((item) => item.id !== scanId && item.scanId !== scanId));
    setSavedItems((prev) => prev.filter((item) => item.scan_id !== scanId));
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
    saveScan,
    removeSaved,
  };
}
