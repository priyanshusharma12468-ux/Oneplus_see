import { loadUserPreferences } from './preferences.js';

let audioCtx = null;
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
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  if (!force) {
    const prefs = loadUserPreferences();
    if (prefs.hapticsEnabled === false) return;
  }

  try {
    if (type === 'shutter') {
      navigator.vibrate([12, 22, 16]);
    } else if (type === 'success') {
      navigator.vibrate([10, 28, 14]);
    } else if (type === 'zoom') {
      navigator.vibrate(6);
    } else if (type === 'toggle') {
      navigator.vibrate(12);
    } else {
      navigator.vibrate(9);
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

    if (type === 'shutter') {
      // Crisp 2-stage camera shutter snap (soft mechanical click + high accent)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(1150, now);
      osc1.frequency.exponentialRampToValueAtTime(240, now + 0.036);
      gain1.gain.setValueAtTime(0.09, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
      osc1.connect(gain1).connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.04);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1550, now + 0.042);
      osc2.frequency.exponentialRampToValueAtTime(420, now + 0.075);
      gain2.gain.setValueAtTime(0.075, now + 0.042);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.078);
      osc2.connect(gain2).connect(ctx.destination);
      osc2.start(now + 0.042);
      osc2.stop(now + 0.08);
      return;
    }

    if (type === 'success') {
      const notes = [587.33, 880];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.055, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.12);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (type === 'zoom') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.016);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.02);
      return;
    }

    if (type === 'toggle') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.026);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
      return;
    }

    // Default crisp tactile UI tap
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.02);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.026);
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

  triggerHaptic(type, force);
  playFeedbackSound(type, force);
}
