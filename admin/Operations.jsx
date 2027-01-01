import { useEffect, useState } from 'react';
import { apiFetch } from '../src/services/apiClient.js';
import { visibleRefresh } from '../shared/visibleRefresh.js';
const names = {
  chat: 'AI chat',
  shopping: 'Smart Buying',
  seethrough: 'SeeThrough',
  simulation: 'Visual simulation',
  translation: 'Translation',
  live: 'Live voice sessions',
};
export function Switches({ flags, reload }) {
  const [pending, set] = useState(false),
    [message, tell] = useState('');
  async function toggle(flag) {
    if (!confirm((flag.enabled ? 'Pause ' : 'Enable ') + names[flag.name] + ' for all connected clients?'))
      return;
    set(true);
    try {
      await apiFetch('/api/releases/ops/switch', {
        method: 'PATCH',
        body: JSON.stringify({ name: flag.name, revision: flag.changed_at, enabled: !flag.enabled }),
      });
      await reload();
      tell('Saved. New requests reflect changes within 15 seconds.');
    } catch (e) {
      tell(
        e.status === 403
          ? 'Sign out and verify again. Changes require a code from the last five minutes.'
          : e.message,
      );
    } finally {
      set(false);
    }
  }
  return (
    <article>
      <h2>Remote features</h2>
      <small>
        Controls new requests on servers running Luminous 2.5. Verify by email within five minutes of making
        changes.
      </small>
      {!flags?.length && <p>Feature settings unavailable.</p>}
      {flags?.map((f) => (
        <div className="between" key={f.name}>
          {names[f.name]}
          <button
            disabled={pending}
            role="switch"
            aria-label={names[f.name]}
            aria-checked={f.enabled}
            className={f.enabled ? 'primary' : ''}
            onClick={() => toggle(f)}
          >
            {f.enabled ? 'On' : 'Off'}
          </button>
        </div>
      ))}
      <p role="status">{message}</p>
    </article>
  );
}
export function Queue({ prepare }) {
  const [runs, set] = useState(),
    [notice, tell] = useState('Checking GitHub…');
  useEffect(() => {
    const c = new AbortController();
    const stop = visibleRefresh(
      () =>
        apiFetch('/api/releases/ops/builds', { signal: c.signal })
          .then((x) => set(x.runs))
          .catch((e) => {
            if (!c.signal.aborted) {
              tell(e.message);
              set(undefined);
            }
          }),
      90000,
    );
    return () => {
      stop();
      c.abort();
    };
  }, []);
  return (
    <article>
      <h2>Development candidates</h2>
      <small>
        Only successful checks can prefill a draft. Register a signed build or verified website artifact
        before approval. Nothing publishes automatically.
      </small>
      {!runs
        ? notice
        : !runs.length
          ? 'No builds yet.'
          : runs.map((r) => (
              <div className="between" key={r.id}>
                <div>
                  <strong>{r.title}</strong>
                  <br />
                  <a
                    href={'https://github.com/priyanshusharma12468-ux/Oneplus_see/actions/runs/' + r.id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {r.sha.slice(0, 7)} · {r.state}
                  </a>
                </div>
                {r.state === 'success' && <button onClick={() => prepare(r)}>Prepare draft</button>}
              </div>
            ))}
    </article>
  );
}
