// Aggregate only within the current session. Never retain request paths or content.
import { currentOwner } from '../utils/identity.js';
let owner, stats, enabled;
export function allowDiagnostics(value) {
  enabled = value ? currentOwner() : undefined;
  if (!value) owner = undefined;
}
if (typeof window !== 'undefined') window.addEventListener('osee-prefs-changed', event => {
  if (event.detail?.privateSession) allowDiagnostics(false);
});
function counters() {
  const id = currentOwner();
  if (owner !== id) {
    owner = id;
    stats = { requests: 0, errors: 0, authErrors: 0, syncErrors: 0, scans: 0, scanErrors: 0, scanMs: 0 };
  }
  return stats;
}
export function apiOutcome(path, status) {
  if (!enabled || enabled !== currentOwner() || path.startsWith('/api/releases')) return;
  const s = counters();
  s.requests++;
  if (status >= 500 || status === 0) s.errors++;
  if (status === 401) s.authErrors++;
  if (status >= 400 && path.startsWith('/api/library-folders')) s.syncErrors++;
}
export function scanOutcome(status, ms) {
  if (!enabled || enabled !== currentOwner() || status === 'cancelled') return;
  const s = counters();
  s.scans++;
  s.scanMs += Math.round(ms);
  if (status === 'error') s.scanErrors++;
}
export const snapshotHealth = () => enabled && enabled === currentOwner() ? { ...counters() } : undefined;
