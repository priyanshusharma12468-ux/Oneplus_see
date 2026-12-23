import { states } from './AIStateController.js';

export function createMorph() {
  const values = Float32Array.from(states.idle[1]);
  const velocity = new Float32Array(values.length);
  let phase = 0, ripple = 0;
  return {
    values,
    get phase() { return phase; },
    get ripple() { return ripple; },
    tap() { ripple = 1; },
    advance(state, elapsed, amplitude = 0) {
      const target = states[state][1];
      // Bounded substeps keep the spring stable after an interrupted frame.
      for (let left = Math.min(elapsed,.12); left > 0; left -= 1/60) {
        const dt = Math.min(left,1/60);
        for (let i=0;i<values.length;i++) {
          const goal = target[i] + (state==='listening' && i===3 ? Math.min(1, amplitude)*.8 : 0);
          velocity[i] += ((goal-values[i])*116 - velocity[i]*17)*dt;
          values[i] += dt*velocity[i];
        }
        phase += dt*values[4];
        ripple *= Math.exp(-5*dt);
      }
    },
  };
}
