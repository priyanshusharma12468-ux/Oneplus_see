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

export const profiles={
  saver:{name:'Battery Saver',width:854,height:480,interval:650,translation:2400,effects:'Reduced',battery:'Low',frequency:'Less frequent'},
  balanced:{name:'Balanced',width:1280,height:720,interval:220,translation:900,effects:'Standard',battery:'Moderate',frequency:'Adaptive'},
  high:{name:'High Performance',width:1920,height:1080,interval:130,translation:650,effects:'Enhanced',battery:'Higher',frequency:'More frequent'},
};
export function performanceProfile(){
  return profiles[loadUserPreferences().performance] || profiles.balanced;
}

export function applyPreferenceEffects(prefs) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.performance=prefs.performance;
    const enabled = prefs?.glanceEffectEnabled !== false;
    const level = prefs?.glanceLevel === 'soft' ? 'soft' : 'ultra';
    document.documentElement.dataset.glance = enabled ? 'on' : 'off';
    document.documentElement.dataset.glanceLevel = enabled ? (prefs.performance==='high'?'ultra':prefs.performance==='saver'?'soft':level) : 'off';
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
