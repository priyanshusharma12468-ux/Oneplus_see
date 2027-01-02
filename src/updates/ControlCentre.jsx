import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Selection } from '../components/Selection.jsx';
import { apiFetch } from '../services/apiClient.js';
import { currentOwner } from '../utils/identity.js';
import { androidDraft, readApkVersion } from './draftMetadata.js';
import version from '../../shared/version.json';
import './updates.css';

const actions = {
  draft: ['build', 'cancel'],
  build: ['test', 'fail', 'cancel'],
  testing: ['approve', 'fail', 'cancel'],
  approved: ['start', 'schedule', 'cancel'],
  scheduled: ['start', 'cancel'],
  rolling: ['expand', 'pause', 'complete', 'recover'],
  stable: ['pause', 'recover', 'archive'],
  paused: ['resume', 'recover', 'cancel'],
  failed: ['recover', 'cancel'],
  recovery_requested: ['cancel'],
};
const choices = {
  provider: ['direct', 'website', 'play', 'capgo', 'appstore'],
  platform: ['android', 'web', 'ios'],
  kind: ['native', 'web', 'backend', 'ota'],
  channel: ['development', 'beta', 'priority', 'stable'],
  policy: ['optional', 'mandatory'],
  order: ['random', 'oldest', 'active'],
};
const numbers = {
  code: ['Build code', version.code + 1],
  bytes: ['Artifact bytes'],
  protocol: ['API protocol', version.protocol],
  minBuild: ['First compatible build', 1],
  maxBuild: ['Last compatible build', version.code],
  percent: ['Rollout %', 100],
  minimum: ['Minimum supported code', 1],
  graceHours: ['Grace hours', 48],
  reminderHours: ['Reminder hours', 24],
  minAge: ['Minimum account days', 0],
  maxAge: ['Maximum account days'],
  cap: ['Audience limit'],
  samples: ['Minimum downloaders', 20],
  failurePercent: ['Pause at failure %', 10],
};
export function Draft({ save, candidate, allowUpload = false, releases = [] }) {
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [source, setSource] = useState(null);
  const [fields, set] = useState(Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, v[0]])));
  const direct = allowUpload && fields.provider === 'direct';
  const owner = currentOwner();
  const tester = /^[\da-f-]{36}$/i.test(owner) ? owner : '';
  const registered = releases.filter(r => r.provider === 'direct' && r.platform === 'android' && r.artifact);
  const duplicate = direct && source && registered.find(r => r.code === source.code && r.channel === fields.channel);
  const defaults = direct && source ? androidDraft(source, releases) : {};
  const candidateNotes = candidate ? candidate.title + '\nSource ' + candidate.sha : '';
  function selectRegistered(r) {
    const { url, sha256, bytes, bundle, protocol } = r.artifact;
    setSource({ version:r.version, code:r.code, url, sha256, bytes, bundle, protocol });
    setMessage('Using the previously registered APK.');
  }
  async function stageApk(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    setSource(null);
    setUploading(true);
    setMessage('Checking APK…');
    try {
      if (!file.size || file.size > 52428800 || !/\.apk$/i.test(file.name))
        throw Error('Choose a signed APK up to 50 MiB.');
      const bytes = await file.arrayBuffer();
      const build = readApkVersion(bytes);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
      const existing = registered.find(r => r.artifact.sha256 === hash);
      if (existing) return selectRegistered(existing);
      if (registered.some(r => r.code === build.code))
        throw Error('A different APK already uses this build code. Build again with a higher code.');
      const { upload, url } = await apiFetch('/api/releases/ops/apk', {
        method: 'POST', body: JSON.stringify({ hash, bytes: file.size }),
      });
      if (upload) {
        setMessage('Uploading privately…');
        const result = await fetch(upload, { method: 'PUT', redirect: 'error', body: file,
          headers: { 'Content-Type': 'application/vnd.android.package-archive', 'x-upsert': 'false' } });
        if (!result.ok) throw Error('Upload failed. Retry with the same signed file.');
      }
      setSource({ ...build, url, sha256: hash, bytes: file.size });
      setMessage('APK staged privately. Review the audience and release notes before saving.');
    } catch (error) {
      setMessage(error.message);
    } finally { setUploading(false); }
  }
  function submit(e) {
    e.preventDefault();
    if (uploading || duplicate || (direct && !source)) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    for (const k in numbers) f[k] = f[k] ? Number(f[k]) : undefined;
    const { provider, platform, kind, channel, policy, order } = fields;
    const {
      code,
      percent,
      version,
      notes,
      previous,
      url,
      bytes,
      sha256,
      bundle,
      protocol,
      testers,
      ...rest
    } = f;
    save({
      op: 'create',
      draft: {
        version,
        code,
        platform,
        provider,
        kind,
        channel,
        percent,
        notes,
        previous: previous || undefined,
        artifact: { url, bytes, sha256, bundle, protocol },
        rules: {
          ...rest,
          policy,
          order,
          testers: testers
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      },
    });
  }
  return (
    <form onSubmit={submit}>
      <h2>New release</h2>
      {direct && <>
        <label>Signed Android APK · fresh owner sign-in required
          <input type="file" accept=".apk" disabled={uploading} onChange={stageApk} />
        </label>
        {registered.length > 0 && <div className="actions">
          {registered.filter((r,i,a) => a.findIndex(x=>x.code === r.code) === i).slice(0,4).map(r =>
            <button key={r.id} type="button" disabled={uploading} onClick={() => selectRegistered(r)}>
              Use build {r.code}
            </button>)}
        </div>}
        <p role="status">{message}</p>
        {duplicate && <p role="alert">Build {source.code} is already registered on {fields.channel} ({duplicate.status}). Open Updates to manage it.</p>}
      </>}
      <p>Register an immutable build. Only verified direct APKs and live website metadata can start here.</p>
      <div className="fields">
        {Object.entries(choices).map(([key, options]) => (
          <div key={key}>
            {key}
            <Selection
              label={key}
              options={options}
              value={fields[key]}
              onChange={(v) => set({ ...fields, [key]: v,
                ...(key === 'provider' && v === 'direct' ? {platform:'android',kind:'native'} : {}) })}
            />
          </div>
        ))}
        {Object.entries({
          version: 'Version',
          bundle: 'Web bundle version',
          url: 'HTTPS artifact URL',
          sha256: 'SHA-256',
          previous: 'Previous stable ID',
          testers: 'Developer account IDs, comma separated',
          reason: 'Compatibility reason',
        }).map(([key, label]) => (
          <label key={key}>
            {label}
            <input key={key === 'testers' ? fields.channel : direct ? source?.sha256 || 'empty' : 'manual'}
              name={key} required={!['previous', 'testers', 'reason'].includes(key)}
              defaultValue={key === 'testers' && fields.channel === 'development' ? tester : defaults[key] ?? ''}
              readOnly={direct && ['url','sha256','version','bundle'].includes(key)}
              placeholder={key === 'previous' ? 'No earlier stable release' : key === 'testers' ? 'Only for development' : direct && !source ? 'Filled from APK' : ''} />
          </label>
        ))}
        {Object.entries(numbers).map(([key, [label, value]]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              type="number"
              min="0"
              key={['code','bytes','protocol','minBuild','maxBuild'].includes(key) && direct ? source?.sha256 || 'empty' : 'manual'}
              defaultValue={defaults[key] ?? (direct && ['code','bytes','protocol','minBuild','maxBuild'].includes(key) ? '' : value)}
              readOnly={direct && ['code','bytes','protocol'].includes(key)}
              placeholder={['maxAge','cap'].includes(key) ? 'No limit' : 'Filled from APK'}
              required={!['maxAge', 'cap'].includes(key)}
            />
          </label>
        ))}
      </div>
      <label>
        Release notes
        <textarea key={direct ? source?.sha256 || 'empty' : 'manual'} name="notes" defaultValue={candidateNotes || defaults.notes || ''} required />
      </label>
      <button className="primary" disabled={uploading || Boolean(duplicate) || (direct && !source)}>Save draft</button>
    </form>
  );
}
export function Management({ r, save, locked, ownerConsole = false, onApprove, hideEstimate = false, onReview }) {
  const [estimate, set] = useState(null);
  async function estimateCount() {
    try {
      set(
        (await apiFetch('/api/releases/' + r.id + '/estimate')).count + ' verified accounts matched at last check-in. Guests and accounts without a compatible check-in are excluded.',
      );
    } catch {
      set('Estimate unavailable');
    }
  }
  function act(op, percent) {
    const data = { id: r.id, revision: r.revision, op };
    if (['approve', 'recover', 'fail'].includes(op)) {
      data.reason = prompt(
        op === 'approve'
          ? 'Enter successful test evidence for this exact build'
          : 'Describe the issue and next steps',
      );
      if (!data.reason) return;
    }
    if (op === 'schedule') {
      const date = Date.parse(prompt('Earliest start in ISO format with timezone'));
      if (!Number.isFinite(date)) return;
      data.at = new Date(date).toISOString();
    }
    if (op === 'expand') {
      data.percent = percent ?? Number(prompt('New rollout percentage'));
      if (!Number.isInteger(data.percent) || data.percent <= r.percent || data.percent > 100) return;
    }
    if (op === 'start' && ownerConsole && !locked && r.status === 'approved' && r.percent === 100) {
      // The explicit audience button confirms this revision. The API still verifies fresh OTP and the APK.
      data.confirm = 'start ' + r.version;
    } else if (!['build', 'test', 'pause', 'fail'].includes(op)) {
      const audience = op === 'expand' ? 'Expand build ' + r.code + ' to ' + data.percent + '% of eligible users. ' : '';
      data.confirm = prompt(audience + 'Confirm with a recent OTP session. Type ' + op + ' ' + r.version);
      if (!data.confirm) return;
    }
    save(data);
  }
  return (
    <>
      {!hideEstimate && <button onClick={estimateCount}>Estimate compatible accounts</button>}
      {estimate}
      <div className="actions">
        {!onReview && !locked && r.status === 'rolling' && r.percent < 100 && (
          <button className="primary" onClick={() => act('expand', 100)}>Expand to 100%</button>
        )}
        {actions[r.status]
          ?.filter((op) => !locked || !['start','resume','expand','complete','schedule'].includes(op))
          ?.filter((op) => op !== 'expand' || r.percent < 100)
          .filter((op) => op !== 'complete' || r.percent === 100)
          .map((op) => (
            <button key={op} onClick={() => {
              if (op === 'approve' && onApprove) return onApprove();
              if (onReview && ['pause', 'resume', 'expand', 'complete', 'recover'].includes(op)) return onReview(op);
              return act(op);
            }}>
              {op === 'start' && ownerConsole && r.status === 'approved' && r.percent === 100
                ? 'Start rollout to 100% of eligible users'
                : op === 'recover' ? 'Request recovery' : op === 'test' ? 'Enter testing'
                : onReview && op === 'complete' ? 'Mark stable' : op}
            </button>
          ))}
      </div>
    </>
  );
}
export default function ControlCentre({ signOut }) {
  const [page, show] = useState('Releases'),
    [data, set] = useState(),
    [message, tell] = useState('Checking access…'),
    [busy, lock] = useState(false);
  async function refresh(payload) {
    lock(true);
    try {
      if (payload) await apiFetch('/api/releases', { method: 'POST', body: JSON.stringify(payload) });
      const next = await apiFetch('/api/releases');
      if (!next?.releases) throw Error('Release service unavailable.');
      set(next);
      tell(payload ? 'Change recorded.' : '');
      if (payload) {
        show('Releases');
        document.querySelector('.control')?.scrollTo(0, 0);
      }
    } catch (e) {
      tell(e.message);
      if ([401, 403].includes(e.status) && !payload) set(null);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => refresh(), 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="release-ui control">
      {signOut ? <div className="admin-bar">Publishing disabled<button onClick={signOut}>Sign out</button></div> : <Link to="/settings">Back to Settings</Link>}
      <h1>Control Centre</h1>
      <div role="status" className="release-message">
        {message}
      </div>
      <button disabled={busy} onClick={() => refresh()}>
        Refresh
      </button>
      {data && (
        <>
          <nav>
            {['Releases', 'Recovery', 'Analytics', 'Audit', 'New draft'].map((name) => (
              <button key={name} aria-pressed={page === name} onClick={() => show(name)}>
                {name}
              </button>
            ))}
          </nav>
          {data.alerts.map((a) => (
            <article key={a.id} className="alert">
              {a.severity} · {a.release_id} · {a.reason}
            </article>
          ))}
          {page === 'New draft' ? (
            <Draft save={refresh} />
          ) : page === 'Audit' ? (
            data.audit.map((a) => (
              <article key={a.id}>
                {a.action} · {a.release_id}
                <small>
                  {a.administrator || 'Automatic'} · {new Date(a.created_at).toLocaleString()}
                </small>
                {a.detail?.reason}
              </article>
            ))
          ) : (
            <>
              {page === 'Recovery' && (
                <>
                  <p>
                    Recovery stops offers and records a request. Native fixes require a higher build code.
                  </p>
                  {data.history.map((h) => (
                    <article key={h.id}>
                      {h.release_id} · {h.reason} · {new Date(h.created_at).toLocaleString()}
                    </article>
                  ))}
                </>
              )}
              {page === 'Analytics' && (
                <p>
                  Reports reflect device check-ins and offers issued. Opening the installer does not confirm
                  installation.
                </p>
              )}
              {!data.releases.length && <p>No releases registered.</p>}
              {data.releases.map((r) => {
                const m = data.health.find((h) => h.id === r.id);
                return (
                  <article key={r.id}>
                    <h2>
                      {r.version} ({r.code}) · {r.status}
                    </h2>
                    <strong>
                      {r.platform} / {r.provider} · {r.channel} · {r.percent}% · {r.rules.policy}
                    </strong>
                    <small>
                      {r.id} · Builds {r.rules.minBuild}–{r.rules.maxBuild} · Bundle {r.artifact?.bundle}
                    </small>
                    {r.scheduled_at && (
                      <span>Start allowed after {new Date(r.scheduled_at).toLocaleString()}</span>
                    )}
                    {r.published_at && <span>First offered {new Date(r.published_at).toLocaleString()}</span>}
                    {r.previous_id && <span>Previous stable {r.previous_id}</span>}
                    <p>{r.notes}</p>
                    <details>
                      <summary>Build and rollout details</summary>
                      <p>{r.artifact?.url}</p>
                      <p>{r.artifact?.sha256}</p>
                      <p>{r.artifact?.evidence}</p>
                      {Object.entries(r.rules).map(([k, v]) => (
                        <div key={k}>
                          {k} · {String(v)}
                        </div>
                      ))}
                    </details>
                    {m && (
                      <div className="fields">
                        {Object.entries(m)
                          .filter(([key]) => key !== 'id')
                          .map(([k, v]) => (
                            <span key={k}>
                              {k.replaceAll('_', ' ')} · {v ?? 'No sample'}
                            </span>
                          ))}
                        {m.eligible > 0 && (
                          <span>Inferred adoption · {Math.round((100 * m.adopted) / m.eligible)}%</span>
                        )}
                      </div>
                    )}
                    {page !== 'Analytics' && !busy && <Management r={r} save={refresh} locked={!!signOut} />}
                  </article>
                );
              })}
            </>
          )}
        </>
      )}
    </main>
  );
}
