const PREFS_KEY = 'osee_user_preferences';

export const DEFAULT_USER_PREFS = {
  displayName: 'OSee User',
  defaultMode: 'vision',
  autoStartCamera: true,
  autoScanUpload: false,
  defaultCropBeforeScan: false,
  edgeGlowEnabled: true,
  responseDetailLevel: 'concise',
  defaultTranslateLanguage: 'Hindi',
};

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
  return next;
}

export function resetUserPreferences() {
  const next = { ...DEFAULT_USER_PREFS };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  return next;
}
