import { personalStorage, scoped } from '../utils/identity.js';
import { codeFor, languages } from '../utils/translation.js';

const PREFS_KEY = 'lumio.instantTranslate.prefs.v1';

const SCRIPT_PATTERNS = [
  { code: 'hi', regex: /[\u0900-\u097F]/g }, // Devanagari
  { code: 'ja', regex: /[\u3040-\u30FF]/g }, // Hiragana / Katakana
  { code: 'ko', regex: /[\uAC00-\uD7AF\u1100-\u11FF]/g }, // Hangul
  { code: 'zh', regex: /[\u4E00-\u9FFF]/g }, // CJK Han
  { code: 'ar', regex: /[\u0600-\u06FF]/g }, // Arabic
  { code: 'ru', regex: /[\u0400-\u04FF]/g }, // Cyrillic
  { code: 'ta', regex: /[\u0B80-\u0BFF]/g }, // Tamil
  { code: 'te', regex: /[\u0C00-\u0C7F]/g }, // Telugu
  { code: 'bn', regex: /[\u0980-\u09FF]/g }, // Bengali
  { code: 'gu', regex: /[\u0A80-\u0AFF]/g }, // Gujarati
  { code: 'pa', regex: /[\u0A00-\u0A7F]/g }, // Gurmukhi
  { code: 'ml', regex: /[\u0D00-\u0D7F]/g }, // Malayalam
  { code: 'kn', regex: /[\u0C80-\u0CFF]/g }, // Kannada
  { code: 'th', regex: /[\u0E00-\u0E7F]/g }, // Thai
];

const LATIN_MARKERS = [
  { code: 'es', words: /\b(el|la|los|las|de|del|para|con|por|una|uno|precio|salida|entrada|abierto|cerrado)\b/gi, chars: /[ñáéíóúü¿¡]/g },
  { code: 'fr', words: /\b(le|la|les|des|du|une|pour|avec|dans|sur|ouvert|fermé|sortie|entrée|prix|merci)\b/gi, chars: /[àâçèéêëîïôùûüœæ]/g },
  { code: 'de', words: /\b(der|die|das|und|mit|für|von|aus|nicht|ausgang|eingang|geöffnet|preis)\b/gi, chars: /[äöüß]/g },
  { code: 'pt', words: /\b(não|para|com|uma|dos|das|saída|entrada|aberto|fechado|obrigado)\b/gi, chars: /[ãõçáéíóúâêô]/g },
  { code: 'it', words: /\b(il|lo|la|gli|degli|della|per|con|uscita|entrata|aperto|chiuso|grazie)\b/gi, chars: /[àèéìíîòóùú]/g },
  { code: 'en', words: /\b(the|and|for|with|from|open|closed|exit|entrance|push|pull|stop|menu|price|warning)\b/gi, chars: null },
];

let detectorPromise = null;
let lastHash = '';
let lastDetected = { language: 'en', confidence: 0.7, engine: 'heuristic' };

export function loadTranslatePreferences() {
  const defaults = {
    sourceLanguage: 'auto',
    targetLanguage: 'Hindi',
    recentLanguages: ['Hindi', 'English', 'Spanish', 'French'],
    favoritePairs: ['auto->hi', 'en->hi', 'ja->en'],
    overlayOpacity: 0.92,
    overlayFontScale: 1,
    translationMode: 'instant',
  };
  try {
    const raw = personalStorage().getItem(scoped(PREFS_KEY));
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveTranslatePreferences(patch) {
  const current = loadTranslatePreferences();
  const next = { ...current, ...patch };
  try {
    personalStorage().setItem(scoped(PREFS_KEY), JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function recordRecentLanguage(langName) {
  if (!langName) return loadTranslatePreferences();
  const prefs = loadTranslatePreferences();
  const recents = [langName, ...(prefs.recentLanguages || []).filter((l) => l !== langName)].slice(0, 6);
  return saveTranslatePreferences({ recentLanguages: recents });
}

export function toggleFavoritePair(srcCode, dstName) {
  const dstCode = codeFor(dstName);
  const pair = `${srcCode || 'auto'}->${dstCode}`;
  const prefs = loadTranslatePreferences();
  const existing = prefs.favoritePairs || [];
  const favorites = existing.includes(pair)
    ? existing.filter((item) => item !== pair)
    : [pair, ...existing].slice(0, 8);
  return saveTranslatePreferences({ favoritePairs: favorites });
}

export function swapTranslateLanguages(sourceCode, targetName) {
  const targetCode = codeFor(targetName);
  const resolvedSource = !sourceCode || sourceCode === 'auto'
    ? (targetCode === 'en' ? 'hi' : 'en')
    : sourceCode;
  if (resolvedSource === targetCode) return null;
  const nextTargetName = languages[resolvedSource];
  if (!nextTargetName) return null;
  return {
    sourceCode: targetCode,
    targetName: nextTargetName,
  };
}

export function detectLanguageOffline(text) {
  const sample = String(text || '').trim();
  if (!sample) return { language: 'en', confidence: 0, engine: 'heuristic' };

  // Japanese typically mixes Kanji (Han) with Hiragana/Katakana; Kana uniquely identifies 'ja'
  const kanaMatches = sample.match(/[\u3040-\u30FF]/g);
  if (kanaMatches && kanaMatches.length >= 1) {
    return {
      language: 'ja',
      confidence: Math.min(0.98, 0.78 + kanaMatches.length / Math.max(8, sample.length)),
      engine: 'script-detector',
    };
  }

  let bestCode = null;
  let bestScore = 0;

  for (const { code, regex } of SCRIPT_PATTERNS) {
    const matches = sample.match(regex);
    if (matches && matches.length > bestScore) {
      bestScore = matches.length;
      bestCode = code;
    }
  }

  if (bestCode && bestScore >= 1) {
    return {
      language: bestCode,
      confidence: Math.min(0.98, 0.72 + bestScore / Math.max(8, sample.length)),
      engine: 'script-detector',
    };
  }

  let bestLatin = 'en';
  let bestLatinScore = 0;
  for (const candidate of LATIN_MARKERS) {
    let score = 0;
    const wordMatches = sample.match(candidate.words);
    if (wordMatches) score += wordMatches.length * 2;
    if (candidate.chars) {
      const charMatches = sample.match(candidate.chars);
      if (charMatches) score += charMatches.length * 1.5;
    }
    if (score > bestLatinScore) {
      bestLatinScore = score;
      bestLatin = candidate.code;
    }
  }

  return {
    language: bestLatin,
    confidence: bestLatinScore > 0 ? Math.min(0.92, 0.58 + bestLatinScore * 0.06) : 0.52,
    engine: 'heuristic',
  };
}

export function scriptRequiresExternalOcr(sourceCode) {
  // PP-OCRv4 ch_PP-OCRv4_rec dictionary natively supports Latin/English + Chinese + digits/punctuation.
  // Scripts like Devanagari, Arabic, Hangul, Kana, Cyrillic, Thai benefit from TextDetector or cloud fallback when unavailable.
  return !['auto', 'en', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'id', 'tr'].includes(
    (sourceCode || 'auto').toLowerCase()
  );
}

async function getChromeDetector() {
  const Api = typeof self !== 'undefined' ? self.LanguageDetector : null;
  if (!Api) return null;
  if (!detectorPromise) {
    detectorPromise = (async () => {
      try {
        const availability = await Api.availability();
        if (availability === 'unavailable') return null;
        return await Api.create();
      } catch {
        detectorPromise = null;
        return null;
      }
    })();
  }
  return detectorPromise;
}

export async function getLanguageDetectorStatus() {
  const Api = typeof self !== 'undefined' ? self.LanguageDetector : null;
  if (!Api) return 'heuristic';
  try {
    return await Api.availability();
  } catch {
    return 'heuristic';
  }
}

export async function detectLanguage(text) {
  const normalized = String(text || '').trim().slice(0, 600);
  if (!normalized) return { language: 'en', confidence: 0, engine: 'heuristic' };
  if (normalized === lastHash) {
    return lastDetected;
  }

  const chromeDetector = await getChromeDetector();
  if (chromeDetector) {
    try {
      const results = await chromeDetector.detect(normalized);
      const top = results?.[0];
      if (top?.detectedLanguage && top.detectedLanguage !== 'und') {
        const code = top.detectedLanguage.split('-')[0].toLowerCase();
        lastHash = normalized;
        lastDetected = {
          language: code,
          confidence: typeof top.confidence === 'number' ? top.confidence : 0.85,
          engine: 'chrome-language-detector',
        };
        return lastDetected;
      }
    } catch {
      // Fall through to lightweight offline detector
    }
  }

  lastHash = normalized;
  lastDetected = detectLanguageOffline(normalized);
  return lastDetected;
}
