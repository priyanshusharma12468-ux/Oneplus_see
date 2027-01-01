// Start after the first paint, suspend hidden/offline tabs and catch up on return.
export function visibleRefresh(run, interval, delay = 0) {
  let timer,
    stopped = false,
    pending = false;
  const active = () => !stopped && !document.hidden && navigator.onLine !== false;
  async function tick() {
    clearTimeout(timer);
    if (!active() || pending) return;
    pending = true;
    try {
      await run();
    } finally {
      pending = false;
      if (active()) timer = setTimeout(tick, interval);
    }
  }
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('online', tick);
  window.addEventListener('offline', tick);
  timer = setTimeout(tick, delay);
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', tick);
    window.removeEventListener('online', tick);
    window.removeEventListener('offline', tick);
  };
}
