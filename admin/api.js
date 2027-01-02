import express from 'express';
import rateLimit from 'express-rate-limit';
import releases, { authorize } from '../server/src/routes/releases.js';
import { apkBucket, apkHash, apkOrigin } from '../server/src/routes/apk.js';
import { authMiddleware } from '../server/src/middleware/auth.middleware.js';
import { getSupabaseAdmin } from '../server/src/config/supabase.js';
import { errorMiddleware } from '../server/src/middleware/error.middleware.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(rateLimit({ windowMs: 60000, limit: 60 }));
app.use(express.json({ limit: '32kb' }));
const manual = () =>
  process.env.RELEASE_DISTRIBUTION === 'enabled' && process.env.OWNER_ROLLOUT === 'manual';
app.use(
  '/api/releases/ops',
  (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.headers.authorization?.startsWith('Bearer ')) return res.sendStatus(401);
    next();
  },
  authMiddleware,
  (req, res, next) => {
    authorize(req, req.method !== 'GET');
    next();
  },
);
app.post('/api/releases/ops/apk', async (req, res, next) => {
  try {
    const { hash, bytes } = req.body || {};
    if (typeof hash !== 'string' || !apkHash.test(hash) ||
        !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 52428800) return res.sendStatus(400);
    const store = getSupabaseAdmin().storage.from(apkBucket);
    const name = hash + '.apk';
    const { data: exists, error: lookup } = await store.exists(name);
    if (lookup && lookup.code !== 'NoSuchKey' && lookup.status !== 404) return res.sendStatus(503);
    const url = apkOrigin + '/releases/' + name;
    if (exists) return res.json({ success: true, url });
    const { data, error } = await store.createSignedUploadUrl(name, { upsert: false });
    if (error) return res.sendStatus(503);
    res.json({ success: true, url, upload: data.signedUrl });
  } catch (error) { next(error); }
});
app.patch('/api/releases/ops/switch', async (req, res, next) => {
  try {
    const { name, enabled, revision } = req.body || {};
    if (
      !['chat', 'shopping', 'translation', 'seethrough', 'live', 'simulation'].includes(name) ||
      typeof enabled !== 'boolean' ||
      typeof revision !== 'string'
    )
      return res.sendStatus(400);
    const { data, error } = await getSupabaseAdmin()
      .from('luminous_switches')
      .update({ enabled, changed_by: req.user.id, changed_at: new Date().toISOString() })
      .eq('name', name)
      .eq('changed_at', revision)
      .select('name,enabled,changed_at')
      .maybeSingle();
    if (error) throw Error('Could not update feature');
    if (!data)
      return res.status(409).json({ error: { message: 'Settings changed. Refresh and try again.' } });
    res.json(data);
  } catch (e) {
    next(e);
  }
});
app.get('/api/releases/ops/builds', async (req, res) => {
  try {
    const response = await fetch(
      'https://api.github.com/repos/priyanshusharma12468-ux/Oneplus_see/actions/workflows/release-build.yml/runs?branch=development%2Fluminous-2.5&per_page=20',
      { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Luminous-Control' } },
    );
    if (!response.ok) throw Error();
    const { workflow_runs } = await response.json();
    res.json({
      runs: workflow_runs
        .filter((r) => r.head_branch === 'development/luminous-2.5')
        .map((r) => ({
          id: r.id,
          sha: r.head_sha,
          title: r.display_title,
          state: r.conclusion || r.status,
        })),
    });
  } catch {
    res.status(503).json({ error: { message: 'GitHub build status unavailable. Try again later.' } });
  }
});
app.get(
  '/api/releases/overview',
  (req, res, next) => {
    if (!req.headers.authorization?.startsWith('Bearer ')) return res.sendStatus(401);
    next();
  },
  authMiddleware,
  async (req, res, next) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      authorize(req);
      const db = getSupabaseAdmin();
      const page = Math.max(1, Math.min(100000, parseInt(req.query.page, 10) || 1));
      const [{ data, error }, devices] = await Promise.all([
        db.auth.admin.listUsers({ page, perPage: 100 }),
        db
          .from('application_versions')
          .select('actor,platform,provider,code,seen_at,health', { count: 'exact' })
          .order('seen_at', { ascending: false })
          .limit(1000),
      ]);
      if (error || devices.error) throw Error('Overview unavailable');
      // Only report exact account totals when both lists are complete. Never expose actor IDs.
      const verified = new Set(data.users.filter(u => u.email_confirmed_at).map(u => u.id));
      const audience = page === 1 && data.users.length === data.total && devices.data.length === devices.count
        ? {
            verified: verified.size,
            checks: devices.data.flatMap(({actor, platform, provider, code}) =>
              verified.has(actor) || actor.startsWith('guest:')
                ? [{ platform, provider, code, guest: actor.startsWith('guest:') }] : []),
          } : null;
      await db.from('luminous_presence').delete().lt('expires_at', new Date().toISOString());
      const [flags, regions] = await Promise.all([
        db.from('luminous_switches').select('name,enabled,changed_at').order('name'),
        db.from('luminous_countries').select('country,sessions'),
      ]);
      res.json({
        manual: manual(),
        audience,
        flags: flags.data,
        countries: regions.data,
        total: data.total,
        next: data.nextPage,
        users: data.users.map((u) => ({
          email: u.email,
          joined: u.created_at,
          last: u.last_sign_in_at,
          verified: !!u.email_confirmed_at,
        })),
        devices: devices.data.map((d) => ({
          platform: d.platform,
          seen: d.seen_at,
          scans: Number(d.health?.scans) || 0,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);
app.use(
  '/api/releases',
  (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.path === '/check' || !req.headers.authorization?.startsWith('Bearer '))
      return res.sendStatus(401);
    if (
      req.method === 'POST' &&
      !manual() &&
      !['create', 'build', 'test', 'approve', 'pause', 'fail', 'recover', 'cancel', 'archive'].includes(
        req.body?.op,
      )
    ) {
      return res.status(403).json({ error: { message: 'Publishing is disabled.' } });
    }
    next();
  },
  releases,
);
app.use(errorMiddleware);
export default app;
