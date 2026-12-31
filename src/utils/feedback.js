import { loadUserPreferences } from './preferences.js';

let audioCtx = null;
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
  if(document.hidden && audioCtx?.state==='running')audioCtx.suspend().catch(()=>{});
});
let lastTapAt = 0;
let lastZoomTickAt = 0;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function triggerHaptic(type = 'tap', force = false) {
  if(globalThis.Capacitor?.getPlatform?.()==='android'){
    if(force||loadUserPreferences().hapticsEnabled!==false)
      import('@capacitor/haptics').then(({Haptics,ImpactStyle})=>Haptics.impact({style:type==='shutter'?ImpactStyle.Medium:ImpactStyle.Light})).catch(()=>{});
    return;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  if (!force) {
    const prefs = loadUserPreferences();
    if (prefs.hapticsEnabled === false) return;
  }

  try {
    if (type === 'shutter') {
      navigator.vibrate([10, 26, 14]);
    } else if (type === 'success') {
      navigator.vibrate([8, 36, 12]);
    } else if (type === 'zoom') {
      navigator.vibrate(6);
    } else if (type === 'toggle') {
      navigator.vibrate(10);
    } else {
      navigator.vibrate(7);
    }
  } catch {
    // Ignore vibration errors on restricted devices
  }
}

export function playFeedbackSound(type = 'tap', force = false) {
  if (!force) {
    const prefs = loadUserPreferences();
    if (prefs.soundEffectsEnabled === false) return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Short attack and release avoid a click at the audio buffer boundaries.
    function tone(from, to, length, volume, offset=0, wave='sine') {
      const start=now+offset;
      const osc=ctx.createOscillator();
      const gain=ctx.createGain();
      osc.type=wave;
      osc.frequency.setValueAtTime(from,start);
      osc.frequency.exponentialRampToValueAtTime(to,start+length);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.003);
      gain.gain.exponentialRampToValueAtTime(.0001,start+length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start+length+.002);
    }
    if(type==='shutter'){
      tone(1120,230,.043,.072,0,'triangle');
      tone(1350,420,.048,.045,.036);
    } else if(type==='success'){
      tone(587,587,.14,.041);
      tone(880,880,.17,.036,.065);
    } else if(type==='zoom'){
      tone(1120,830,.025,.026);
    } else if(type==='toggle'){
      tone(550,830,.055,.042);
    } else {
      tone(740,330,.038,.038);
    }
  } catch {
    // Ignore audio context errors
  }
}

export function triggerFeedback(type = 'tap', { force = false } = {}) {
  const nowMs = Date.now();
  if (type === 'zoom') {
    if (nowMs - lastZoomTickAt < 75) return;
    lastZoomTickAt = nowMs;
  } else if (type === 'tap') {
    if (nowMs - lastTapAt < 45) return;
    lastTapAt = nowMs;
  }

  const prefs = force ? {} : loadUserPreferences();
  if((type==='shutter'&&!prefs.shutterFeedback)||(type==='success'&&!prefs.successFeedback)||(['tap','toggle'].includes(type)&&!prefs.buttonFeedback)){if(!force)return;}
  if (prefs.hapticsEnabled !== false) triggerHaptic(type, true);
  if (prefs.soundEffectsEnabled !== false) playFeedbackSound(type, true);
}
