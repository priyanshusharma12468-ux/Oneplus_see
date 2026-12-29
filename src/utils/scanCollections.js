import { scoped, personalStorage } from '../utils/identity.js';
const COLLECTIONS_KEY = 'osee_scan_collections_v1';

const EMPTY_COLLECTIONS = {
  saved: [],
  liked: [],
  important: [],
  released:{},
};

function normalizeArray(val) {
  return Array.isArray(val) ? [...new Set(val.filter((id) => typeof id === 'string' && id))] : [];
}

export function loadScanCollections() {
  try {
    const raw = personalStorage().getItem(scoped(COLLECTIONS_KEY));
    if (!raw) return { ...EMPTY_COLLECTIONS };
    const parsed = JSON.parse(raw);
    return {
      released:parsed?.released||{},
      saved: normalizeArray(parsed?.saved),
      liked: normalizeArray(parsed?.liked),
      important: normalizeArray(parsed?.important),
    };
  } catch {
    return { ...EMPTY_COLLECTIONS };
  }
}

function saveScanCollections(next) {
  const normalized = {
    released:next?.released||{},
    saved: normalizeArray(next?.saved),
    liked: normalizeArray(next?.liked),
    important: normalizeArray(next?.important),
  };
  try {
    personalStorage().setItem(scoped(COLLECTIONS_KEY), JSON.stringify(normalized));
  } catch {
    throw Error('Unable to update Library storage.')
  }
  return normalized;
}

export function setScanCollectionFlag(scanId, bucket, enabled) {
  if (!scanId || !['saved', 'liked', 'important'].includes(bucket)) {
    return loadScanCollections();
  }
  const current = loadScanCollections();
  const list = current[bucket];
  const exists = list.includes(scanId);
  const nextBucket = enabled
    ? exists
      ? list
      : [scanId, ...list]
    : list.filter((id) => id !== scanId);

  const next={...current,[bucket]:nextBucket,released:{...current.released}};
  if(!enabled&&exists&&!['saved','liked','important'].some(k=>next[k].includes(scanId)))next.released[scanId]=Date.now();
  return saveScanCollections(next);
}

export function toggleScanCollectionFlag(scanId, bucket) {
  if (!scanId || !['saved', 'liked', 'important'].includes(bucket)) {
    return { collections: loadScanCollections(), active: false };
  }
  const current = loadScanCollections();
  const willActivate = !current[bucket].includes(scanId);
  const collections = setScanCollectionFlag(scanId, bucket, willActivate);
  return { collections, active: willActivate };
}

export function removeScanFromAllCollections(scanId) {
  if (!scanId) return loadScanCollections();
  const current = loadScanCollections();
  return saveScanCollections({
    ...current,
    saved: current.saved.filter((id) => id !== scanId),
    liked: current.liked.filter((id) => id !== scanId),
    important: current.important.filter((id) => id !== scanId),
  });
}

export function clearAllScanCollections() {
  return saveScanCollections({ ...EMPTY_COLLECTIONS });
}

export function reconcileFlags(scans){
  const current=loadScanCollections();
  let changed=false;
  for(const row of scans){
    if(!row.flags)continue;
    for(const k of ['saved','liked','important']){
      if(typeof row.flags[k]!=='boolean'||row.flags[k]===current[k].includes(row.id))continue;
      current[k]=row.flags[k]?[...current[k],row.id]:current[k].filter(id=>id!==row.id);
      changed=true;
    }
  }
  return changed?saveScanCollections(current):current;
}
