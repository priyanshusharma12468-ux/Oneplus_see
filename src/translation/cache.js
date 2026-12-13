import { currentOwner } from '../utils/identity.js';
import { loadUserPreferences } from '../utils/preferences.js';

const DB_NAME = 'lumio-instant-translate-v1';
const STORE_NAME = 'translations';
const MAX_MEMORY_ITEMS = 500;
const MAX_DB_BYTES = 8 * 1024 * 1024;
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const memoryCache = new Map();
let dbPromise = null;

export function normalizeCacheText(text) {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function buildTranslationCacheKey(text, source, target) {
  const owner = currentOwner();
  const norm = normalizeCacheText(text).toLowerCase();
  const src = (source || 'auto').toLowerCase();
  const dst = (target || 'en').toLowerCase();
  return `${owner}|${src}->${dst}|${norm}`;
}

function isPersistenceAllowed() {
  try {
    return loadUserPreferences().cacheExplanations !== false;
  } catch {
    return true;
  }
}

function touchMemoryEntry(key, value) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  memoryCache.set(key, value);
  while (memoryCache.size > MAX_MEMORY_ITEMS) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
}

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export function getCachedTranslationSync(text, source, target) {
  const key = buildTranslationCacheKey(text, source, target);
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  hit.hits = (hit.hits || 0) + 1;
  hit.lastAccess = Date.now();
  touchMemoryEntry(key, hit);
  return hit;
}

export async function getCachedTranslation(text, source, target) {
  const mem = getCachedTranslationSync(text, source, target);
  if (mem) return mem;
  if (!isPersistenceAllowed()) return null;

  const key = buildTranslationCacheKey(text, source, target);
  const db = await openDb();
  if (!db) return null;

  try {
    const row = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (!row || row.expires < Date.now()) return null;
    touchMemoryEntry(key, row);
    return row;
  } catch {
    return null;
  }
}

export async function setCachedTranslation({
  text,
  source,
  target,
  translated,
  detectedLanguage,
  provider = 'local',
}) {
  const cleanText = normalizeCacheText(text);
  const cleanTranslated = String(translated || '').trim();
  if (!cleanText || !cleanTranslated) return;

  const now = Date.now();
  const key = buildTranslationCacheKey(cleanText, source, target);
  const existing = memoryCache.get(key);
  const entry = {
    id: key,
    owner: currentOwner(),
    original: cleanText,
    translated: cleanTranslated,
    source: detectedLanguage || source || 'auto',
    target,
    provider,
    hits: (existing?.hits || 0) + 1,
    lastAccess: now,
    expires: now + DEFAULT_TTL_MS,
    size: cleanText.length * 2 + cleanTranslated.length * 2 + 160,
  };

  touchMemoryEntry(key, entry);

  if (!isPersistenceAllowed()) return;
  const db = await openDb();
  if (!db) return;

  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const rows = (getAllReq.result || []).filter((item) => {
          if (item.expires < now) {
            store.delete(item.id);
            return false;
          }
          return true;
        });
        let total = rows.reduce((sum, item) => sum + (item.size || 200), 0);
        if (total + entry.size > MAX_DB_BYTES) {
          // Evict least frequently & least recently used entries first
          rows.sort((a, b) => (a.hits || 1) - (b.hits || 1) || (a.lastAccess || 0) - (b.lastAccess || 0));
          for (const item of rows) {
            if (total + entry.size <= MAX_DB_BYTES) break;
            store.delete(item.id);
            total -= item.size || 200;
          }
        }
        store.put(entry);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function warmTranslationMemory(limit = 120) {
  if (!isPersistenceAllowed()) return 0;
  const db = await openDb();
  if (!db) return 0;
  const owner = currentOwner();
  try {
    const rows = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    const now = Date.now();
    const recent = rows
      .filter((r) => r.owner === owner && r.expires > now)
      .sort((a, b) => (b.lastAccess || 0) - (a.lastAccess || 0))
      .slice(0, limit);
    for (const row of recent) {
      touchMemoryEntry(row.id, row);
    }
    return recent.length;
  } catch {
    return 0;
  }
}

export async function getTranslationCacheStats() {
  const owner = currentOwner();
  let memoryCount = 0;
  for (const val of memoryCache.values()) {
    if (val.owner === owner) memoryCount += 1;
  }
  const db = await openDb();
  if (!db) return { bytes: 0, count: memoryCount };
  try {
    const rows = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    const now = Date.now();
    const owned = rows.filter((r) => r.owner === owner && r.expires > now);
    const bytes = owned.reduce((acc, r) => acc + (r.size || 200), 0);
    return { bytes, count: owned.length };
  } catch {
    return { bytes: 0, count: memoryCount };
  }
}

export async function clearTranslationCache() {
  const owner = currentOwner();
  for (const [k, v] of memoryCache.entries()) {
    if (v.owner === owner) memoryCache.delete(k);
  }
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        for (const item of req.result || []) {
          if (item.owner === owner) store.delete(item.id);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore DB clear error
  }
}
