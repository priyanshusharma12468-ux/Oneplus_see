import {personalDefaults,sanitize} from '../../shared/personal.js';
import { currentOwner, scoped, personalStorage } from '../utils/identity.js';
const PREFS_KEY = 'osee_user_preferences';

export const DEFAULT_USER_PREFS = {
  displayName: '',
  cloudSync:false,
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
  ...personalDefaults,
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
    const root=document.documentElement;
    for(const key of ['accent','typeScale','motion','glass'])root.dataset['user'+key[0].toUpperCase()+key.slice(1)]=prefs[key];
    const dark=prefs.theme==='dark'||(prefs.theme==='system'&&globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches);
    root.dataset.theme=dark?'dark':'light';
    document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content',dark?'#000000':'#ffffff');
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
      ...personalDefaults,...sanitize(parsed),
      ...(['simulate','nutrition'].includes(parsed?.defaultMode) ? {defaultMode:'auto'} : {}),
    };
  } catch {
    return { ...DEFAULT_USER_PREFS };
  }
}

export function saveUserPreferences(patch,remote=false) {
  const next = {
    ...loadUserPreferences(),
    ...patch,
    ...sanitize(patch),
  };
  try {
    personalStorage().setItem(scoped(PREFS_KEY), JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  if(!remote&&typeof window!=='undefined')window.dispatchEvent?.(new Event('luminous-local-preferences'));
  if(!next.restoreDrafts||!next.restoreActivity||next.privateSession||!next.cacheExplanations){
    const owner=currentOwner();
    import('../performance/pendingScan.js').then(m=>m.pendingScan('clear',null,owner));
  }
  if(patch.restoreDrafts===false||patch.restoreActivity===false){
    const owner=currentOwner();
    import('../personal/activity.js').then(module=>{
      if(owner!==currentOwner())return;
      if(!loadUserPreferences().restoreActivity)module.clearActivities();
      else if(!loadUserPreferences().restoreDrafts)module.clearDrafts();
    });
  }
  applyPreferenceEffects(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('osee-prefs-changed', { detail: next }));
  }
  return next;
}

export function resetUserPreferences() {
  return saveUserPreferences({...DEFAULT_USER_PREFS,displayName:loadUserPreferences().displayName});
}
