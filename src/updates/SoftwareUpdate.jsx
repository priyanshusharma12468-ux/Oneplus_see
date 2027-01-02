import PlayOffer from './PlayOffer.jsx';
import { Capacitor } from '@capacitor/core';
import { useEffect, useEffectEvent, useState, useRef } from 'react';
import { DownloadCloud } from 'lucide-react';
import version from '../../shared/version.json';
import { useAuth } from '../context/authContextValue.js';
import { check, cached, installer } from './client.js';
import './updates.css';
import { visibleRefresh } from '../../shared/visibleRefresh.js';

export default function SoftwareUpdate() {
  const { user } = useAuth();
  const [data, set] = useState(null),
    [status, message] = useState(''),
    [busy, working] = useState(false);
  const [progress, update] = useState(null),
    [ready, prepare] = useState(null);
  const [store, showStore] = useState(false);
  const live = useRef(true);
  const r = data?.release;
  const last = cached().checked;
  const checkOnOpen = useEffectEvent(() => { if (!busy) return run(); });
  useEffect(() => {
    return visibleRefresh(() => checkOnOpen(), 60000);
  }, [user?.id]);
  useEffect(() => {
    live.current = true;
    if (!Capacitor.isNativePlatform())
      return () => {
        live.current = false;
      };
    installer
      .channel()
      .then(({ provider }) => showStore(provider === 'play'))
      .catch(() => {});
    const listener = installer.addListener('progress', (e) => update(e.percent));
    return () => {
      live.current = false;
      listener.then((h) => h.remove()).catch(() => {});
    };
  }, []);
  async function run(options = {}, start = false) {
    working(true);
    message('');
    let attempted = false;
    try {
      const next = await check(options);
      if (!live.current) return;
      set(next);
      if (!start) {
        message(
          options.action === 'skip'
            ? 'Skipped. You can still update here.'
            : options.action === 'later'
              ? 'Reminder saved.'
              : next.release
                ? 'Update available'
                : 'No eligible update found.',
        );
        return;
      }
      if (next.release?.id !== r.id) throw Error('This update changed. Check again.');
      if (r.kind === 'web') {
        window.location.reload();
        return;
      }
      const file = { ...r.artifact, code: r.code, version: r.version };
      if (ready !== r.id) {
        update(0);
        const fresh = await check({ id: r.id, action: 'download' });
        if (!live.current || document.hidden) return;
        if (fresh.release?.id !== r.id) throw Error('This update is no longer available.');
        attempted = true;
        await installer.download(file);
        prepare(r.id);
        message('Verified. Tap Install to continue.');
      } else {
        if (!live.current || document.hidden) return;
        attempted = true;
        const result = await installer.install(file);
        if (result.permission) message('Allow this source in Android, then tap Install again.');
        else {
          message('Follow the Android installation prompt.');
          check({ id: r.id, action: 'installer' }).catch(() => {});
        }
      }
    } catch (e) {
      if (attempted) {
        prepare(null);
        check({ id: r.id, action: e.message === 'Cancelled' ? 'cancel' : 'failed' }).catch(() => {});
      }
      message(attempted ? e.message : 'Unable to verify updates. Please check your connection and retry.');
      if (!attempted) set(null);
    } finally {
      working(false);
      update(null);
    }
  }
  return (
    <section className="release-ui">
      <article className="account-glass">
        <DownloadCloud size={32} />
        <h2>Luminous {version.version}</h2>
        <p>
          Build {version.code} · {r?.channel || (data?.beta ? 'Beta + stable' : 'Stable')}
        </p>
        <small>Last checked {last ? new Date(last).toLocaleString() : 'Never'}</small>
        <button className="primary" disabled={busy} onClick={() => run()}>
          Check for updates
        </button>
        <p role="status">{status}</p>
      </article>
      {store && <PlayOffer />}
      {r && (
        <article className="account-glass">
          <h2>
            {r.version} · {r.kind === 'web' ? 'Website' : `Android Build ${r.code}`}{' '}
            {r.mandatory ? ' · Required' : ' · Optional'}
          </h2>
          <small>
            {new Date(r.date).toLocaleDateString()}{' '}
            {r.kind === 'native' && ' · ' + (r.artifact.bytes / 1048576).toFixed(1) + ' MB'}
          </small>
          {r.mandatory && (
            <p>
              {r.reason} · Update by {new Date(r.due).toLocaleString()}
            </p>
          )}
          <details open>
            <summary>What’s new</summary>
            <p>{r.notes}</p>
          </details>
          {progress !== null ? (
            <>
              <progress value={progress} max="100" />
              <button onClick={() => installer.cancel()}>Cancel download</button>
            </>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={() => run({ action: 'accept', id: r.id }, true)}
            >
              {ready === r.id ? 'Install' : 'Update now'}
            </button>
          )}
          {!r.mandatory && (
            <div>
              <button disabled={busy} onClick={() => run({ id: r.id, action: 'later' })}>
                Remind me later
              </button>
              <button disabled={busy || r.skipped} onClick={() => run({ id: r.id, action: 'skip' })}>
                Skip this version
              </button>
            </div>
          )}
        </article>
      )}
      {data && (
        <article className="account-glass">
          <h2>Preferences</h2>
          <label>
            <input
              type="checkbox"
              checked={data.notifications}
              disabled={busy}
              onChange={(e) => run({ notifications: e.target.checked })}
            />{' '}
            In-app update notices
          </label>
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={data.diagnostics}
              onChange={(e) => run({ diagnostics: e.target.checked })}
            />{' '}
            Share session error counts and scan timing at update checks
          </label>
          {user && !user.isLocal && (
            <label>
              <input
                type="checkbox"
                disabled={busy}
                checked={data.beta}
                onChange={(e) => run({ beta: e.target.checked })}
              />{' '}
              Join beta releases
            </label>
          )}
        </article>
      )}
    </section>
  );
}
