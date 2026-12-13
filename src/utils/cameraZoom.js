// Camera drivers may take several display frames to apply one constraint.
export function createZoomWriter(track, onFailure) {
  const { min = 1, step = 0 } = track.getCapabilities().zoom;
  let pending, busy = false, stopped = false;
  let last = track.getSettings?.().zoom;
  return {
    stop() { stopped = true; },
    async request(value) {
      const steps = step > 0 ? Math.round((value - min) / step) : 0;
      pending = step > 0 ? Number((min + steps * step).toFixed(5)) : value;
      if (busy) return;
      busy = true;
      try {
        while (!stopped && pending !== last) {
          const target = pending;
          await track.applyConstraints({ advanced: [{ zoom: target }] });
          last = target;
        }
      } catch {
        if (!stopped) {
          stopped = true;
          onFailure(track.getSettings?.().zoom || 1);
        }
      } finally {
        busy = false;
      }
    },
  };
}
