const LOCAL_SCANS_KEY = 'osee_local_scans_v1';
const MAX_CACHED_SCANS = 25;

export function loadLocalScans() {
  try {
    const raw = window.localStorage.getItem(LOCAL_SCANS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLocalScans(list) {
  const bounded = list.slice(0, MAX_CACHED_SCANS);
  try {
    window.localStorage.setItem(LOCAL_SCANS_KEY, JSON.stringify(bounded));
  } catch {
    // If base64 images exceed localStorage quota, retry stripping older imageUrls
    try {
      const lighter = bounded.map((item, idx) =>
        idx > 5 ? { ...item, imageUrl: null } : item
      );
      window.localStorage.setItem(LOCAL_SCANS_KEY, JSON.stringify(lighter));
    } catch {
      // Ignore storage failures in private browsing
    }
  }
}

export function upsertLocalScan(scan) {
  const sid = scan?.scanId || scan?.id;
  if (!sid || scan?.isSample) return;

  const entry = {
    id: sid,
    scanId: sid,
    category: scan.category || 'general',
    title: scan.title || 'Scan',
    summary: scan.summary || '',
    details: Array.isArray(scan.details) ? scan.details : [],
    agentsUsed: Array.isArray(scan.agentsUsed) ? scan.agentsUsed : [],
    suggestedQuestions: Array.isArray(scan.suggestedQuestions) ? scan.suggestedQuestions : [],
    confidence: scan.confidence ?? null,
    sources: Array.isArray(scan.sources) ? scan.sources : [],
    nutritionProfile: scan.nutritionProfile || null,
    safetyPrecautions: Array.isArray(scan.safetyPrecautions) ? scan.safetyPrecautions : [],
    practicalTips: Array.isArray(scan.practicalTips) ? scan.practicalTips : [],
    buyInfo: scan.buyInfo || null,
    detectedQr: scan.detectedQr || null,
    imageUrl: scan.imageUrl || null,
    createdAt: scan.createdAt || new Date().toISOString(),
  };

  const current = loadLocalScans().filter((item) => (item.id || item.scanId) !== sid);
  persistLocalScans([entry, ...current]);
}

export function removeLocalScan(scanId) {
  if (!scanId) return;
  const current = loadLocalScans().filter((item) => (item.id || item.scanId) !== scanId);
  persistLocalScans(current);
}

export function clearLocalScans() {
  try {
    window.localStorage.removeItem(LOCAL_SCANS_KEY);
  } catch {
    // Ignore storage failures
  }
}
