const PREFS_KEY = 'osee_user_preferences';

const DEFAULT_PREFS = {
  displayName: 'OSee User',
  defaultMode: 'vision',
  autoStartCamera: true,
  autoScanUpload: false,
};

export function loadUserPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...DEFAULT_PREFS };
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
