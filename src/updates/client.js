import { allowDiagnostics, snapshotHealth } from './health.js';
import { loadUserPreferences } from '../utils/preferences.js';
import version from '../../shared/version.json';
import { registerPlugin, Capacitor } from '@capacitor/core';
import { apiFetch } from '../services/apiClient.js';
import { scoped } from '../utils/identity.js';

export const installer = registerPlugin('ReleaseInstaller');
export async function check(options = {}, signal) {
  const key = scoped('updates');
  const android = Capacitor.getPlatform() === 'android';
  const provider = android ? (await installer.channel()).provider : 'website';
  if (signal?.aborted || key !== scoped('updates')) throw Error('Check cancelled');
  const health =
    (options.diagnostics ?? cached().diagnostics) && !loadUserPreferences().privateSession
      ? snapshotHealth()
      : undefined;
  const data = await apiFetch('/api/releases/check', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      platform: android ? 'android' : 'web',
      provider,
      code: version.code,
      version: version.version,
      health,
      ...options,
    }),
  });
  if (!data?.success || key !== scoped('updates')) throw Error('Check unavailable');
  allowDiagnostics(data.diagnostics && !loadUserPreferences().privateSession);
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        checked: Date.now(),
        diagnostics: data.diagnostics,
        notifications: data.notifications,
        skipped: data.release?.skipped ? data.release.id : null,
        remindAt: data.release?.remindAt,
      }),
    );
  } catch {
    /* Storage disabled */
  }
  return data;
}
export function cached() {
  try {
    return JSON.parse(localStorage.getItem(scoped('updates'))) || {};
  } catch {
    return {};
  }
}
