const PREFS_KEY = 'osee_user_preferences';

export const DEFAULT_USER_PREFS = {
  displayName: 'LUMIO User',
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

export function applyPreferenceEffects(prefs) {
  if (typeof document !== 'undefined') {
    const enabled = prefs?.glanceEffectEnabled !== false;
    const level = prefs?.glanceLevel === 'soft' ? 'soft' : 'ultra';
    document.documentElement.dataset.glance = enabled ? 'on' : 'off';
    document.documentElement.dataset.glanceLevel = enabled ? level : 'off';
  }
}

export function loadUserPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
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
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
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
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  applyPreferenceEffects(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('osee-prefs-changed', { detail: next }));
  }
  return next;
}
