import { monitoringFrames, profiles, quality, subscribeQuality } from './engine.js';

const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const running = new Set();
const listeners = new Set();
const levels = ['performance', 'balanced', 'high'];
let ceiling = 2;
let started, sample, retry, previous, slow = 0, healthy = 0;

export function animationQuality() {
  if (media?.matches || globalThis.document?.documentElement?.dataset?.userMotion==='Minimal') return 'reduced';
  if(globalThis.document?.documentElement?.dataset?.userMotion==='Reduced')return 'performance';
  const tier = quality() === profiles.high ? 2 : quality() === profiles.saver ? 0 : 1;
  return levels[Math.min(tier, ceiling)];
}

export function subscribeAnimation(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function refresh() {
  const level = animationQuality();
  document.documentElement.dataset.motion = !Element.prototype.animate && level !== 'reduced' && level !== 'performance' ? 'css' : level;
  if (level === 'reduced' || level === 'performance') {
    for (const animation of running) animation.cancel();
  }
  listeners.forEach(fn => fn());
}

// Only sample while effects run. A manually selected camera profile can keep
// its resolution even when UI effects need to step down.
function restore() {
  ceiling = 2;
  slow = healthy = 0;
  refresh();
}

function measure(now) {
  sample = undefined;
  if (!running.size || document.hidden) { previous = undefined; return; }
  if (previous !== undefined) {
    const delta = now - previous;
    if (delta > 23) { slow++; healthy = 0; }
    else { slow = Math.max(0, slow - 1); healthy++; }
    if (slow >= 10 || healthy >= 120) {
      const next = slow >= 10 ? Math.max(0, levels.indexOf(animationQuality()) - 1) : Math.min(2, ceiling + 1);
      slow = healthy = 0;
      if (next !== ceiling) {
        ceiling = next;
        clearTimeout(retry);
        if (!ceiling) retry = setTimeout(restore, 15000);
        refresh();
      }
    }
  }
  previous = now;
  if (ceiling && running.size && now - started < 450) sample = requestAnimationFrame(measure);
  else previous = undefined;
}

const ease = 'cubic-bezier(.2,.82,.26,1)';
export function play(node, frames, options = {}) {
  const level = animationQuality();
  if (!node?.animate || document.hidden || level === 'reduced' || level === 'performance') return;
  let animation;
  try {
    animation = node.animate(frames, { duration: level === 'high' ? 215 : 155, easing: ease, ...options });
  } catch {
    // Some older WebKit versions support animate() but reject partial keyframes.
    return;
  }
  running.add(animation);
  const release = () => running.delete(animation);
  animation.addEventListener('finish', release, { once: true });
  animation.addEventListener('cancel', release, { once: true });
  if (sample === undefined && options.iterations !== Infinity && !monitoringFrames()) {
    started = performance.now();
    sample = requestAnimationFrame(measure);
  }
  return animation;
}

const starts = {
  page:'translateY(6px)', expand:'scale(.98)', shared:'scale(.97)', reveal:'translateY(4px)', tab:'translateX(4px)',
  bookmark:'scale(.9)', success:'scale(.96)', error:'translateX(-4px)', reorder:'translateY(5px)',
  fade: 'none',
  menu: 'translateY(-5px) scale(.97)',
  panel: 'translateY(9px) scale(.98)',
  sheet: 'translateY(12%)',
  select: 'scale(.89)',
  photo: 'scale(1.025)',
  settings: 'translateX(8px)',
};

export function reveal(node, kind, closing = false) {
  const full = animationQuality() === 'high';
  const from = full && kind === 'menu' ? 'perspective(700px) rotateX(-7deg) scale(.96)' : starts[kind];
  // A single keyframe resolves the other end against the element's CSS,
  // preserving centered controls without a synchronous layout read.
  const frame = { opacity: 0, offset: closing ? 1 : 0 };
  if (from && from !== 'none') frame.transform = from;
  const duration=({page:270,expand:200,shared:330,reveal:210,tab:170,bookmark:170,success:170,error:160,reorder:190,sheet:300})[kind];
  return play(node,[frame],closing?{duration:duration||115,easing:'ease-in'}:duration?{duration}:{});
}

export function installMotion() {
  const root = document.documentElement;
  const unsubscribe = subscribeQuality(change);
  const presses = new Map();
  const releases = new WeakMap();
  function release({ pointerId }) {
    const entry = presses.get(pointerId);
    if (!entry) return;
    presses.delete(pointerId);
    const { node, animation, scale } = entry;
    animation.cancel();
    if (node.isConnected) {
      const bounce = animationQuality() === 'high' ? '1.018' : '1';
      releases.set(node, play(node, [{scale}, {scale:bounce, offset:.7}, {scale:'1'}]));
    }
  }
  function down(event) {
    if (event.button !== 0 || !event.isPrimary || !globalThis.CSS?.supports('scale', '1')) return;
    const node = event.target.closest?.('button:enabled, .osee-minimal-nav-item, [role="switch"], .osee-compare-slot');
    if (!node || node.getAttribute('aria-disabled') === 'true') return;
    releases.get(node)?.cancel();
    const scale = node.matches('.osee-shutter-ring') ? '.93' : '.96';
    const animation = play(node, [{scale:'1'}, {scale}], { duration: 100, fill:'forwards' });
    if (animation) presses.set(event.pointerId, {node, animation, scale});
  }
  function reset() {
    for (const {animation} of presses.values()) animation.cancel();
    presses.clear();
  }
  function visibility() {
    root.toggleAttribute('data-motion-paused', document.hidden);
    reset();
    previous = undefined;
    for (const animation of running) {
      if (animation.effect.getTiming().iterations === Infinity) {
        if (document.hidden) animation.pause();
        else animation.play();
      } else if (document.hidden) animation.cancel();
    }
  }
  function change() { reset(); clearTimeout(retry); restore(); }
  restore();
  visibility();
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('osee-prefs-changed', change);
  media?.addEventListener?.('change', change);
  const capture = {capture:true};
  document.addEventListener('pointerdown', down, {...capture, passive:true});
  document.addEventListener('pointerup', release, capture);
  document.addEventListener('pointercancel', release, capture);
  window.addEventListener('blur', reset);
  return () => {
    unsubscribe();
    clearTimeout(retry);
    reset();
    if (sample !== undefined) cancelAnimationFrame(sample);
    previous = sample = undefined;
    for (const animation of running) animation.cancel();
    running.clear();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('osee-prefs-changed', change);
    media?.removeEventListener?.('change', change);
    document.removeEventListener('pointerdown', down, capture);
    document.removeEventListener('pointerup', release, capture);
    document.removeEventListener('pointercancel', release, capture);
    window.removeEventListener('blur', reset);
    root.removeAttribute('data-motion-paused');
    delete root.dataset.motion;
  };
}
