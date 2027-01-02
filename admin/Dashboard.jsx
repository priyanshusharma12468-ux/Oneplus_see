import { useState, useEffect, useRef, useEffectEvent } from 'react';
import {
  Home,
  Users,
  Activity,
  Box,
  Layers,
  Download,
  ChartColumn,
  SlidersHorizontal,
  Settings,
  Search,
  Bell,
  RefreshCw,
  ShieldCheck,
  ScanLine,
  LogOut,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../src/services/apiClient.js';
import { Draft, Management } from '../src/updates/ControlCentre.jsx';
import version from '../shared/version.json';
import './dashboard.css';
import { visibleRefresh } from '../shared/visibleRefresh.js';
import { Switches, Queue } from './Operations.jsx';
import { audienceSummary, publicApk, unrestricted } from './audience.js';

const pages = {
  Dashboard: Home,
  Users,
  'Live Activity': Activity,
  Updates: Box,
  Rollout: Layers,
  Builds: Download,
  Analytics: ChartColumn,
  'App Control': SlidersHorizontal,
  Settings,
  Recovery: RotateCcw,
};
const descriptions = {
  Dashboard: 'Account activity, devices and release health',
  Users: 'Search registered accounts and review sign-ins',
  'Live Activity': 'Recent sessions, check-ins and administrator actions',
  Updates: 'Prepare, test and approve releases',
  Rollout: 'Manage who gets each update',
  Builds: 'Review GitHub checks and registered builds',
  Analytics: 'Explore adoption and reported errors',
  'App Control': 'Manage feature availability and distribution',
  Settings: 'Owner access and app information',
  Recovery: 'Investigate incidents and review recovery actions',
  'New draft': 'Register a build without publishing it',
};
const date = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';
const recent = (v, days) => Date.now() - Date.parse(v) < days * 86400000;
function Table({ head, rows }) {
  return (
    <div className="sheet">
      <table>
        <thead>
          <tr>
            {head.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((x, j) => (
                <td key={j} data-label={head[j]}>
                  {head[j] === 'Status' ? <span className="badge" data-state={x}>{x}</span> : x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No matching records yet.</p>}
    </div>
  );
}
function Overview({ info, data }) {
  const [days, setDays] = useState(7);
  const devices = info.devices.filter((d) => recent(d.seen, days));
  const platforms = ['android', 'ios', 'web'];
  const parts = platforms.map((p) => devices.filter((d) => d.platform === p).length);
  const pct = (i) => (100 * parts[i]) / (devices.length || 1);
  const trend = Array.from({ length: days }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - days + i + 1);
    return {
      day: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      count: devices.filter((d) => new Date(d.seen).toDateString() === day.toDateString()).length,
    };
  });
  const peak = Math.max(1, ...trend.map((t) => t.count));
  return (
    <>
      <div className="switches">
        {[7, 30].map((n) => (
          <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>
            Last {n} days
          </button>
        ))}
      </div>
      <div className="stats">
        {[
          ['Total users', info.total, Users],
          ['Devices seen', devices.length, Activity],
          ['Reported scans', devices.reduce((n, d) => n + d.scans, 0), ScanLine],
          ['Releases', data.releases.length, Box],
        ].map(([label, value, Icon]) => (
          <article key={label}>
            <Icon />
            <div>
              {label}
              <strong>{value?.toLocaleString() ?? '—'}</strong>
            </div>
          </article>
        ))}
      </div>
      <div className="graphs">
        <article>
          <h2>Latest device check-ins</h2>
          <div className="bars">
            {trend.map((t) => (
              <span
                key={t.day}
                title={t.day + ' · ' + t.count}
                aria-label={t.day + ' · ' + t.count}
                style={{ height: Math.max(1, (100 * t.count) / peak) + '%' }}
              />
            ))}
          </div>
          <div className="between">
            <small>{trend[0].day}</small>
            <small>{trend.at(-1).day}</small>
          </div>
        </article>
        <article>
          <h2>Platform</h2>
          <div className="platform">
            <b
              style={{
                '--a': pct(0) + '%',
                '--b': pct(0) + pct(1) + '%',
                '--c': devices.length ? '#aa95ff' : '#eef0f7',
              }}
            >
              <span>{devices.length}</span>
            </b>
            <div>
              {platforms.map((p, i) => (
                <div key={p}>
                  {['Android', 'iOS', 'Web'][i]} · {parts[i]}
                </div>
              ))}
            </div>
          </div>
        </article>
      </div>
      <small>
        Based on the latest 1,000 device records. Scan counts reflect submitted diagnostics from those
        devices. Releases show the latest 100.
      </small>
    </>
  );
}

function Audience({ release, summary, stale }) {
  const [copy, setCopy] = useState('');
  const url = !stale && publicApk(release);
  const active = ['rolling', 'stable'].includes(release.status);
  return <>
    <strong>{unrestricted(release) ? 'All accounts on compatible builds' : 'Selected audience'}</strong>
    {summary && <>
      <div className="audience">
        <span><b>{summary.verified}</b>Verified accounts</span>
        <span><b>{summary.compatible}</b>Compatible older builds</span>
        <span><b>{summary.current}</b>Current or newer</span>
        <span><b>{summary.unknown}</b>No matching check-in</span>
        {summary.incompatible > 0 && <span><b>{summary.incompatible}</b>Unsupported build</span>}
      </div>
      <small>Based on each account’s last check-in for this platform and source. Compatible guest check-ins: {summary.guests}.</small>
    </>}
    {release.status === 'paused' && <strong>Paused. Resume to restore update offers and downloads.</strong>}
    {active && unrestricted(release) && <p>Available at the next compatible update check. The percentage shows who can update, not how many installed it.</p>}
    {release.status === 'rolling' && release.percent === 100 && <small>Mark stable finishes the rollout and keeps the update available.</small>}
    {url && <div>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopy('Link copied'); }
        catch { setCopy('manual'); }
      }}>Copy public APK link</button>
      {copy === 'manual' ? <input aria-label="Public APK link" readOnly value={url} onFocus={e => e.target.select()} />
        : <small role="status"> {copy || 'For people without the app. Anyone with the link can download it.'}</small>}
    </div>}
  </>;
}

const reviews = {
  approve: ['Approve', 'Approval won’t start distribution.'],
  pause: ['Pause rollout for', 'Stop new offers and downloads. Installed copies stay on this version.'],
  resume: ['Resume rollout for', 'Restore offers to the current audience.'],
  expand: ['Expand rollout for', 'Increase the percentage of eligible users who can update.'],
  complete: ['Mark stable', 'Finish rollout and keep this version available to eligible users.'],
  recover: ['Request recovery for', 'Stop distribution and record the problem for review.'],
};

function ReleaseActions({ release, busy, locked, save, signOut, hideEstimate }) {
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const form = useRef(null);
  useEffect(() => {
    if (review) {
      form.current.querySelector('textarea, input, button').focus({ preventScroll: true });
      form.current.scrollIntoView({ block: 'nearest' });
    }
  }, [review]);
  if (!review) return busy ? <p role="status">Refreshing…</p> : (
    <Management ownerConsole r={release} locked={locked} save={save} hideEstimate={hideEstimate}
      onApprove={() => setReview('approve')} onReview={setReview} />
  );
  const phrase = review + ' ' + release.version;
  const evidence = review === 'approve' || review === 'recover';
  const blocked = locked && ['resume', 'expand', 'complete'].includes(review);
  async function submit(event) {
    event.preventDefault();
    if (busy || blocked) return;
    const fields = new FormData(event.currentTarget);
    const payload = { op: review, id: release.id, revision: release.revision };
    if (evidence) {
      payload.reason = fields.get('evidence').trim();
      if (payload.reason.length < 10) return setError('Enter at least 10 characters.');
    }
    if (review !== 'pause') {
      payload.confirm = fields.get('confirmation').trim();
      if (payload.confirm !== phrase) return setError('Type “' + phrase + '” to confirm.');
    }
    if (review === 'expand') payload.percent = Number(fields.get('percent'));
    setError('');
    const result = await save(payload);
    if (result) setError(result);
  }
  return (
    <form className="approval" ref={form} onSubmit={submit}>
      <strong>{reviews[review][0]} Build {release.code} · v{release.version}</strong>
      <p>{reviews[review][1]} {review !== 'pause' && 'Requires email verification within the last five minutes.'}</p>
      {review === 'expand' && <label>New rollout % (currently {release.percent}%)
        <input name="percent" type="number" min={release.percent + 1} max={100} defaultValue={100} required disabled={busy} />
      </label>}
      {evidence && <label>{review === 'approve' ? 'What did you test successfully?' : 'What went wrong?'} (10–500 characters)
        <textarea name="evidence" maxLength={500} rows={3} required disabled={busy} />
      </label>}
      {review !== 'pause' && <label>Type <strong>{phrase}</strong> to confirm
        <input name="confirmation" autoCapitalize="none" autoComplete="off" spellCheck={false} required disabled={busy} />
      </label>}
      {blocked && <div role="status">Waiting for live access. Refresh to retry.</div>}
      {error && <div role="alert">{error}</div>}
      <div className="actions">
        <button className="primary" disabled={busy || blocked}>{busy ? 'Saving…' : 'Confirm ' + (review === 'approve' ? 'approval' : review)}</button>
        <button type="button" disabled={busy} onClick={() => { setError(''); setReview(false); }}>Go back</button>
        {error && <button type="button" disabled={busy} onClick={signOut}>Sign out to verify again</button>}
      </div>
    </form>
  );
}

export default function Dashboard({ signOut }) {
  const [page, show] = useState('Dashboard'),
    [data, set] = useState(null),
    [info, update] = useState(null),
    [notice, tell] = useState('Checking access…'),
    [busy, lock] = useState(false),
    [query, find] = useState(''),
    [filter, choose] = useState('All'),
    [number, turn] = useState(1);
  const running = useRef(null);
  const [candidate, selectCandidate] = useState(null);
  const [updated, stamp] = useState(null);
  const [offline, disconnect] = useState(!navigator.onLine);
  const [stale, markStale] = useState(false);
  async function refresh(body, index = 1, background = false) {
    if (running.current && (background || running.current.foreground)) return 'Wait for the current request to finish.';
    running.current?.abort();
    const controller = new AbortController();
    controller.foreground = !background;
    running.current = controller;
    if (!background) lock(true);
    try {
      if (body) await apiFetch('/api/releases', { method: 'POST', body: JSON.stringify(body) });
      const [next, summary] = await Promise.all(
        ['/api/releases', '/api/releases/overview?page=' + index].map((path) =>
          apiFetch(path, { signal: controller.signal }),
        ),
      );
      if (controller.signal.aborted) return;
      if (!next?.releases) throw Error('Release service unavailable');
      set(next);
      if (body && page !== 'Rollout' && body.op !== 'approve') show('Updates');
      if (!background || !data) tell(body ? 'Change recorded.' : '');
      stamp(new Date());
      markStale(false);
      update(summary);
      turn(index);
    } catch (e) {
      if (controller.signal.aborted) return;
      markStale(true);
      if (e.status === 401 || (!body && e.status === 403)) {
        set(null);
        update(null);
      }
      if (!background || !data || [401, 403].includes(e.status)) tell(e.message);
      return e.message;
    } finally {
      if (running.current === controller) running.current = null;
      if (!background) lock(false);
    }
  }
  const sync = useEffectEvent(() => refresh(null, number, true));
  useEffect(() => {
    const network = () => disconnect(!navigator.onLine);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    const stop = visibleRefresh(() => sync(), 15000);
    return () => {
      stop();
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, []);
  const exit = (
    <button onClick={signOut}>
      <LogOut />
      Sign out
    </button>
  );
  const reload = (
    <button aria-label="Refresh" disabled={busy} onClick={() => refresh(null, number)}>
      <RefreshCw />
    </button>
  );
  if (!data)
    return (
      <main className="release-ui admin-login">
        <article>
          <ShieldCheck />
          <h1>Luminous Admin</h1>
          <p role="status">{notice}</p>
          {reload}
          {exit}
        </article>
      </main>
    );
  const releases = data.releases;
  const queue = !busy && <Queue prepare={(run) => {
    selectCandidate(run);
    go('New draft');
  }} />;
  const users =
    info?.users.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(query.toLowerCase()) &&
        (filter === 'All' || (filter === 'Active') === recent(u.last, 30)),
    ) || [];
  const go = (p) => {
    if (number !== 1 && ['Rollout', 'Updates'].includes(p)) refresh(null, 1);
    show(p);
    choose('All');
    find('');
    window.scrollTo(0, 0);
  };
  const feed = (
    <Table
      head={['Action', 'Release', 'Time']}
      rows={data.audit.map((a) => [a.action, a.release_id, date(a.created_at)])}
    />
  );
  return (
    <main className="release-ui control console">
      <header>
        <strong>
          <Sparkles /> Luminous <small>Admin</small>
        </strong>
        <div>
          <button aria-label="Find users" onClick={() => go('Users')}>
            <Search />
          </button>
          {reload}
          <button aria-label="Incidents" onClick={() => go('Recovery')}>
            <Bell />
            {data.alerts.length || ''}
          </button>
          <button aria-label="Administrator settings" onClick={() => go('Settings')}>
            P
          </button>
        </div>
      </header>
      <nav aria-label="Admin sections">
        {Object.entries(pages).map(([key, Icon]) => (
          <button key={key} aria-pressed={page === key} onClick={() => go(key)}>
            <Icon />
            {key}
          </button>
        ))}
        <small>v{version.version}</small>
      </nav>
      <section key={page}>
        <div className="between page-title">
          <div>
            <h1>{page === 'Updates' ? 'Updates & Releases' : page}</h1>
            <small>{descriptions[page]}</small>
          </div>
          {page === 'Updates' ? (
            <button
              className="primary"
              onClick={() => {
                selectCandidate(null);
                go('New draft');
              }}
            >
              <Plus />
              New release
            </button>
          ) : (
            exit
          )}
        </div>
        <div className="sync-strip">
          <span className="badge" data-state={offline || stale ? 'paused' : 'live'}>
            {offline ? 'Offline' : stale ? 'Retrying' : 'Live'}
          </span>
          <small>Last synced {updated?.toLocaleTimeString() || '—'}</small>
          <small><ShieldCheck /> {info?.manual ? 'Owner only · Verify within 5 min of publishing' : 'Publishing disabled'}</small>
        </div>
        {notice && <p role="status">{notice}</p>}
        {(page === 'Dashboard' || page === 'Analytics') && info && <Overview data={data} info={info} />}
        {page === 'Dashboard' && (
          <>
            <h2>Recent activity</h2>
            {feed}
          </>
        )}
        {page === 'Users' && info && (
          <>
            <div className="switches">
              {['All', 'Active', 'Inactive'].map((x) => (
                <button key={x} aria-pressed={filter === x} onClick={() => choose(x)}>
                  {x}
                </button>
              ))}
            </div>
            <input
              type="search"
              placeholder="Search this page by email"
              aria-label="Search this page by email"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
            <small>Active accounts signed in within 30 days.</small>
            <Table
              head={['Account', 'Joined', 'Last sign-in', 'Status']}
              rows={users.map((u) => [
                u.email || 'No email',
                date(u.joined),
                date(u.last),
                u.verified ? 'Verified' : 'Unverified',
              ])}
            />
            <div className="between">
              <button disabled={busy || number === 1} onClick={() => refresh(null, number - 1)}>
                Previous
              </button>
              Page {number}
              <button disabled={busy || !info.next} onClick={() => refresh(null, info.next)}>
                Next
              </button>
            </div>
          </>
        )}
        {page === 'Live Activity' && (
          <>
            <h2>Live locations</h2>
            <small>Approximate network country · opt-in sessions seen in the last 90 seconds</small>
            {info?.countries ? (
              <Table
                head={['Country', 'Active sessions']}
                rows={info.countries.map((c) => [
                  new Intl.DisplayNames(['en'], { type: 'region' }).of(c.country),
                  c.sessions,
                ])}
              />
            ) : (
              <p>Location counts unavailable.</p>
            )}
            <h2>Device check-ins</h2>
            <Table
              head={['Platform', 'Last seen']}
              rows={info?.devices.slice(0, 15).map((d) => [d.platform, date(d.seen)]) || []}
            />
            <h2>Admin activity</h2>
            {feed}
          </>
        )}
        {page === 'New draft' && (
          <>
            <button onClick={() => go('Updates')}>Back to updates</button>
            <Draft save={refresh} candidate={candidate} allowUpload={info?.manual} releases={releases} />
          </>
        )}
        {page === 'Builds' && queue}
        {page === 'Builds' && (
          <Table
            head={['Build', 'Platform', 'Version', 'Status', 'Created']}
            rows={releases.map((r) => [r.code, r.platform, r.version, r.status, date(r.created_at)])}
          />
        )}
        {page === 'Analytics' && (
          <h2>Adoption by release</h2>
        )}
        {page === 'Analytics' && (
          <Table
            head={['Version', 'Eligible', 'Adopted', 'API errors %', 'Scan errors %']}
            rows={data.health.map((h) => [
              releases.find((r) => r.id === h.id)?.version || h.id,
              h.eligible,
              h.adopted,
              h.api_failure_pct ?? '—',
              h.scan_failure_pct ?? '—',
            ])}
          />
        )}
        {page === 'Recovery' && (
          <>
            <h2>Incidents</h2>
            <Table
              head={['Severity', 'Release', 'Reason']}
              rows={data.alerts.map((a) => [a.severity, a.release_id, a.reason])}
            />
            <h2>Recovery history</h2>
            <Table
              head={['Release', 'Reason', 'Time']}
              rows={data.history.map((h) => [h.release_id, h.reason, date(h.created_at)])}
            />
          </>
        )}
        {['Updates', 'Rollout', 'Recovery'].includes(page) && (
          <>
            {!releases.length && <article>No releases registered.</article>}
            {releases.map((r) => (
              <article className="release-card" key={r.id}>
                <div className="between">
                  <h2>
                    {r.platform} · Build {r.code} <small>v{r.version}</small>
                  </h2>
                  <b className="badge" data-state={r.status}>{r.status}</b>
                </div>
                <p>{r.notes}</p>
                <div className="reach">
                  <div className="between">
                    <strong>{['rolling','stable'].includes(r.status) ? 'Current rollout' : 'Rollout target'}</strong>
                    <b>{r.percent}%</b>
                  </div>
                  <progress aria-label="Rollout percentage" value={r.percent} max="100" />
                  <small>{r.channel} · {r.rules.policy} · {r.provider} · Eligible builds {r.rules.minBuild}–{r.rules.maxBuild}</small>
                  <Audience key={r.revision} release={r} summary={audienceSummary(r, info?.audience)} stale={stale || offline} />
                  {r.status === 'testing' && <p>Test this build before approval. Distribution starts only when you select Start.</p>}
                  {r.status === 'approved' && <p>Approved. Rollout has not started. {r.percent === 100
                    ? 'Starting immediately offers this update to all eligible users. Verify by email within five minutes of starting.'
                    : 'Start at ' + r.percent + '%. You can then expand to all eligible users.'}</p>}
                </div>
                <details>
                  <summary>Build and policy details</summary>
                  <p>
                    Build {r.code} · {r.provider}
                  </p>
                  {Object.entries({ ...r.rules, ...r.artifact }).map(([k, v]) => (
                    <p key={k}>
                      {k} · {String(v)}
                    </p>
                  ))}
                </details>
                <ReleaseActions key={r.revision + '-' + r.status} release={r} busy={busy}
                  hideEstimate={!!info?.audience && unrestricted(r)}
                  locked={!info?.manual || stale || offline} save={refresh} signOut={signOut} />
              </article>
            ))}
          </>
        )}
        {page === 'Rollout' && queue}
        {page === 'App Control' && (
          <>
            <Switches flags={info?.flags} reload={refresh} />
            <article>
              <h2>Release distribution</h2>Review candidates and approve tested builds manually.
              <button onClick={() => go('Rollout')}>Review rollout</button>
            </article>
            <article>
              <h2>Recovery</h2>Review incidents and request recovery for eligible builds.
              <button onClick={() => go('Recovery')}>Manage recovery</button>
            </article>
          </>
        )}
        {page === 'Settings' && (
          <>
            <article>
              <h2>Team & access</h2>Owner only · Supabase email verification{exit}
            </article>
            <article>
              <h2>App information</h2>Luminous {version.version} · Build {version.code}
              <button onClick={() => go('Live Activity')}>View audit log</button>
            </article>
          </>
        )}
      </section>
    </main>
  );
}
