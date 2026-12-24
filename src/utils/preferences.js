import { scoped, personalStorage } from '../utils/identity.js';
const PREFS_KEY = 'osee_user_preferences';

export const DEFAULT_USER_PREFS = {
  displayName: '',
  interests: [],
  explanationStyle: 'auto',
  performance: 'balanced',
  cacheExplanations: true,
  autoCleanup: true,
  wifiOnly: false,
  localRecognition: true,
  defaultMode: 'auto',
  autoStartCamera: true,
  liveProductNames: false,
  autoScanUpload: false,
  defaultCropBeforeScan: false,
  edgeGlowEnabled: true,
  glanceEffectEnabled: true,
  glanceLevel: 'ultra',
  hapticsEnabled: true,
  soundEffectsEnabled: true,
  responseDetailLevel: 'concise',
  defaultTranslateLanguage: 'Hindi',
};

import {configure,profiles,quality} from '../performance/engine.js';
export {profiles};
export function performanceProfile(){
  const name=loadUserPreferences().performance;
  return name==='auto'?quality():profiles[name]||profiles.balanced;
}

export function applyPreferenceEffects(prefs) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.glance = prefs.glanceEffectEnabled ? 'on' : 'off';
    configure(prefs);
  }
}

export function loadUserPreferences() {
  try {
    const raw = personalStorage().getItem(scoped(PREFS_KEY));
    if (!raw) return { ...DEFAULT_USER_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_USER_PREFS,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      ...(['simulate','nutrition'].includes(parsed?.defaultMode) ? {defaultMode:'auto'} : {}),
    };
  } catch {
    return { ...DEFAULT_USER_PREFS };
  }
}

export function saveUserPreferences(patch) {
  const next = {
    ...loadUserPreferences(),
    ...patch,
  };
  try {
    personalStorage().setItem(scoped(PREFS_KEY), JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  applyPreferenceEffects(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('osee-prefs-changed', { detail: next }));
  }
  return next;
}

export function resetUserPreferences() {
  const next = { ...DEFAULT_USER_PREFS, displayName: loadUserPreferences().displayName };
  try {
    personalStorage().setItem(scoped(PREFS_KEY), JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  applyPreferenceEffects(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('osee-prefs-changed', { detail: next }));
  }
  return next;
}
