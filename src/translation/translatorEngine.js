import { apiFetch } from '../services/apiClient.js';
import { canDownload, downloadNotice } from '../utils/offline.js';
import { languages } from '../utils/translation.js';
import {
  getCachedTranslationSync,
  normalizeCacheText,
  setCachedTranslation,
} from './cache.js';

const translatorPool = new Map();
const MAX_POOLED_MODELS = 4;

// Compact offline gloss dictionary for common signs/menus when browser lacks Chrome Translator API offline
const OFFLINE_PHRASEBOOK = {
  'en->hi': {
    exit: 'निकास',
    entrance: 'प्रवेश',
    open: 'खुला है',
    closed: 'बंद है',
    push: 'धकेलें',
    pull: 'खींचें',
    stop: 'रुकें',
    caution: 'सावधान',
    warning: 'चेतावनी',
    menu: 'मेनू',
    water: 'पानी',
    price: 'मूल्य',
    total: 'कुल',
    welcome: 'स्वागत है',
    toilet: 'शौचालय',
    danger: 'खतरा',
  },
  'en->es': {
    exit: 'Salida',
    entrance: 'Entrada',
    open: 'Abierto',
    closed: 'Cerrado',
    push: 'Empujar',
    pull: 'Tirar',
    stop: 'Alto',
    caution: 'Precaución',
    warning: 'Advertencia',
    menu: 'Menú',
    water: 'Agua',
    price: 'Precio',
    total: 'Total',
    welcome: 'Bienvenido',
  },
  'en->fr': {
    exit: 'Sortie',
    entrance: 'Entrée',
    open: 'Ouvert',
    closed: 'Fermé',
    push: 'Pousser',
    pull: 'Tirer',
    stop: 'Arrêt',
    caution: 'Attention',
    menu: 'Menu',
    water: 'Eau',
    price: 'Prix',
    total: 'Total',
    welcome: 'Bienvenue',
  },
  'es->en': {
    salida: 'Exit',
    entrada: 'Entrance',
    abierto: 'Open',
    cerrado: 'Closed',
    empujar: 'Push',
    tirar: 'Pull',
    alto: 'Stop',
    precaución: 'Caution',
    menú: 'Menu',
    agua: 'Water',
    precio: 'Price',
    total: 'Total',
  },
  'fr->en': {
    sortie: 'Exit',
    entrée: 'Entrance',
    ouvert: 'Open',
    fermé: 'Closed',
    pousser: 'Push',
    tirer: 'Pull',
    arrêt: 'Stop',
    attention: 'Caution',
    eau: 'Water',
    prix: 'Price',
    total: 'Total',
  },
};

export function hasChromeTranslatorApi() {
  return typeof window !== 'undefined' && typeof window.Translator === 'function';
}

export async function checkPairAvailability(source, target) {
  if (!source || !target || source === target) return 'same';
  if (!hasChromeTranslatorApi()) return 'unsupported';
  try {
    return await window.Translator.availability({
      sourceLanguage: source,
      targetLanguage: target,
    });
  } catch {
    return 'unavailable';
  }
}

export async function getPooledTranslator(source, target, { onProgress, allowDownload = true } = {}) {
  if (!hasChromeTranslatorApi()) return null;
  if (!source || source === 'auto' || !target || source === target) return null;

  const pairKey = `${source}->${target}`;
  if (translatorPool.has(pairKey)) {
    const existing = translatorPool.get(pairKey);
    translatorPool.delete(pairKey);
    translatorPool.set(pairKey, existing);
    return existing.instancePromise;
  }

  const state = await checkPairAvailability(source, target);
  if (state === 'unavailable' || state === 'unsupported' || state === 'same') {
    return null;
  }
  if (state !== 'available' && (!allowDownload || !canDownload())) {
    return null;
  }

  const instancePromise = (async () => {
    try {
      const translator = await window.Translator.create({
        sourceLanguage: source,
        targetLanguage: target,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', (event) => {
            if (!onProgress) return;
            const total = event.total || 1;
            const pct = Math.min(100, Math.round((event.loaded / total) * 100));
            onProgress({ loaded: event.loaded, total: event.total, percentage: pct });
          });
        },
      });
      return translator;
    } catch (err) {
      translatorPool.delete(pairKey);
      throw err;
    }
  })();

  translatorPool.set(pairKey, { instancePromise, lastUsed: Date.now() });
  while (translatorPool.size > MAX_POOLED_MODELS) {
    const oldestKey = translatorPool.keys().next().value;
    const evicted = translatorPool.get(oldestKey);
    translatorPool.delete(oldestKey);
    evicted?.instancePromise?.then((t) => t?.destroy?.()).catch(() => {});
  }

  return instancePromise;
}

export function releaseTranslationModels() {
  for (const [, entry] of translatorPool.entries()) {
    entry.instancePromise?.then((t) => t?.destroy?.()).catch(() => {});
  }
  translatorPool.clear();
}

export async function downloadLanguagePair(source, target, onProgress) {
  if (!hasChromeTranslatorApi()) {
    throw new Error('This browser does not expose Chrome Translator offline packs.');
  }
  if (source === target) {
    throw new Error('Choose two different languages.');
  }
  if (!canDownload()) {
    throw new Error(downloadNotice());
  }
  const state = await checkPairAvailability(source, target);
  if (state === 'unavailable') {
    throw new Error(`Language pair ${languages[source] || source} → ${languages[target] || target} is unavailable on this device.`);
  }
  return getPooledTranslator(source, target, { onProgress, allowDownload: true });
}

function lookupOfflinePhrase(text, source, target) {
  const clean = normalizeCacheText(text);
  if (!clean) return null;
  if (/^[\d.,:%+\-/$€₹£¥\s]+$/.test(clean)) {
    return clean;
  }
  const book = OFFLINE_PHRASEBOOK[`${source}->${target}`];
  if (!book) return null;
  const hit = book[clean.toLowerCase()];
  return hit || null;
}

async function translateBatchViaCloud(texts, source, target, signal) {
  const data = await apiFetch('/api/camera-translate', {
    method: 'POST',
    signal,
    background: true,
    body: JSON.stringify({
      task: 'batch',
      source: source || 'auto',
      target,
      texts,
    }),
  });
  return data;
}

/**
 * Progressive multi-region translation:
 * 1. Instant hit from memory cache (< 1ms)
 * 2. Local Chrome Translator API (on-device, pooled model reuse)
 * 3. Offline phrase gloss when disconnected
 * 4. Efficient text-only /api/camera-translate batch fallback (zero image upload)
 */
export async function translateItemsProgressive(
  items,
  {
    source = 'en',
    target = 'hi',
    offline = false,
    allowDownload = false,
    onProgressItem,
    onModelProgress,
    signal,
  } = {}
) {
  const output = new Array(items.length);
  const pendingCloud = [];
  const localNeeded = [];

  for (let i = 0; i < items.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const item = items[i];
    const text = normalizeCacheText(item.text);
    const effectiveSource = item.sourceLanguage || source || 'en';

    if (!text) continue;
    if (effectiveSource === target) {
      output[i] = { ...item, translated: text, sourceLanguage: effectiveSource, provider: 'same-language', cached: true };
      onProgressItem?.(i, output[i]);
      continue;
    }

    const cached = getCachedTranslationSync(text, effectiveSource, target);
    if (cached) {
      output[i] = {
        ...item,
        translated: cached.translated,
        sourceLanguage: cached.source || effectiveSource,
        provider: 'cache',
        cached: true,
      };
      onProgressItem?.(i, output[i]);
    } else {
      localNeeded.push({ index: i, item, text, source: effectiveSource });
    }
  }

  if (!localNeeded.length) {
    return output;
  }

  // Group by source language so each pooled local Translator handles matching items progressively
  const bySource = new Map();
  for (const entry of localNeeded) {
    if (!bySource.has(entry.source)) bySource.set(entry.source, []);
    bySource.get(entry.source).push(entry);
  }

  for (const [srcCode, group] of bySource.entries()) {
    let translator;
    try {
      translator = await getPooledTranslator(srcCode, target, {
        onProgress: onModelProgress,
        allowDownload,
      });
    } catch {
      translator = null;
    }

    if (translator) {
      for (const entry of group) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
          const translated = await translator.translate(entry.text);
          const resolved = {
            ...entry.item,
            translated,
            sourceLanguage: srcCode,
            provider: 'chrome-translator',
            cached: false,
          };
          output[entry.index] = resolved;
          onProgressItem?.(entry.index, resolved);
          void setCachedTranslation({
            text: entry.text,
            source: srcCode,
            target,
            translated,
            provider: 'chrome-translator',
          });
        } catch {
          pendingCloud.push(entry);
        }
      }
    } else {
      for (const entry of group) {
        const gloss = lookupOfflinePhrase(entry.text, srcCode, target);
        if (gloss && (offline || !navigator.onLine)) {
          const resolved = {
            ...entry.item,
            translated: gloss,
            sourceLanguage: srcCode,
            provider: 'offline-gloss',
            cached: false,
          };
          output[entry.index] = resolved;
          onProgressItem?.(entry.index, resolved);
        } else {
          pendingCloud.push(entry);
        }
      }
    }
  }

  if (pendingCloud.length && !offline && navigator.onLine) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const texts = [...new Set(pendingCloud.map((entry) => entry.text))];
    const res = await translateBatchViaCloud(texts, source, target, signal);
    const translatedList = res?.translations || [];
    const detected = res?.language || source;

    for (let j = 0; j < pendingCloud.length; j += 1) {
      const entry = pendingCloud[j];
      const translated = translatedList[texts.indexOf(entry.text)];
      if (!translated) continue;
      const resolved = {
        ...entry.item,
        translated,
        sourceLanguage: entry.source === 'auto' ? detected : entry.source,
        provider: 'cloud-batch',
        cached: false,
      };
      output[entry.index] = resolved;
      onProgressItem?.(entry.index, resolved);
      void setCachedTranslation({
        text: entry.text,
        source: entry.source,
        detectedLanguage: entry.source === 'auto' ? detected : entry.source,
        target,
        translated,
        provider: 'cloud-batch',
      });
    }
  } else if (pendingCloud.length) {
    // Offline fallback without installed local pack: show clear gloss or keep original readable
    for (const entry of pendingCloud) {
      const gloss = lookupOfflinePhrase(entry.text, entry.source, target);
      if (gloss) {
        output[entry.index] = {
          ...entry.item,
          translated: gloss,
          sourceLanguage: entry.source,
          provider: 'offline-gloss',
          cached: false,
        };
        onProgressItem?.(entry.index, output[entry.index]);
      }
    }
  }

  return output;
}

export async function getOfflinePackInventory(targetList = Object.keys(languages)) {
  const supported = hasChromeTranslatorApi();
  if (!supported) {
    return { supported: false, packs: [] };
  }

  const pairs = [];
  for (const code of targetList) {
    if (code === 'en') {
      pairs.push({ source: 'hi', target: 'en', label: 'Hindi → English' });
    } else {
      pairs.push({ source: 'en', target: code, label: `English → ${languages[code] || code}` });
    }
  }

  const packs = await Promise.all(
    pairs.map(async (pair) => ({
      ...pair,
      status: await checkPairAvailability(pair.source, pair.target),
      pooled: translatorPool.has(`${pair.source}->${pair.target}`),
    }))
  );

  return { supported: true, packs };
}
