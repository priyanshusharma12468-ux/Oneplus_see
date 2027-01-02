import { Router } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { apkOrigin, readApk } from './apk.js';

const router = Router();
const uuid = z.string().uuid();
const version = z.string().regex(/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/);
const code = z.number().int().min(1).max(2100000000);
const percent = z.number().int().min(1).max(100);
const platform = z.enum(['android', 'web', 'ios']);
const provider = z.enum(['direct', 'website', 'play', 'appstore', 'capgo']);
const hours = z.number().int().min(1).max(8760);
const check = z
  .object({
    platform,
    provider,
    version,
    code,
    beta: z.boolean().optional(),
    notifications: z.boolean().optional(),
    diagnostics: z.boolean().optional(),
    health: z
      .object({
        requests: code.min(0),
        errors: code.min(0),
        authErrors: code.min(0),
        syncErrors: code.min(0),
        scans: code.min(0),
        scanErrors: code.min(0),
        scanMs: code.min(0),
      })
      .strict()
      .optional(),
    announce: z.boolean().optional(),
    id: uuid.optional(),
    action: z.enum(['skip', 'later', 'accept', 'download', 'failed', 'installer', 'cancel']).optional(),
  })
  .strict();
export const draft = z
  .object({
    version,
    code,
    platform,
    provider,
    kind: z.enum(['native', 'web', 'backend', 'ota']),
    channel: z.enum(['development', 'beta', 'priority', 'stable']),
    percent,
    previous: uuid.optional(),
    notes: z.string().trim().min(3).max(4000),
    rules: z
      .object({
        policy: z.enum(['mandatory', 'optional']),
        minimum: code,
        reason: z.string().max(400),
        minBuild: code,
        maxBuild: code,
        minAge: z.number().int().min(0).max(50000),
        maxAge: code.optional(),
        order: z.enum(['random', 'oldest', 'active']),
        cap: code.optional(),
        testers: z.array(uuid).max(100),
        reminderHours: hours,
        graceHours: hours,
        samples: code,
        failurePercent: percent,
      })
      .strict(),
    artifact: z
      .object({
        url: z.string().url().max(512),
        bytes: code.max(536870912),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        bundle: z.string().regex(/^[\w.-]{1,64}$/),
        protocol: code,
      })
      .strict(),
  })
  .strict()
  .refine((d) => {
    const r = d.rules;
    if (r.minBuild > r.maxBuild || r.maxBuild >= d.code || r.minAge > r.maxAge || r.minimum > d.code)
      return false;
    if (d.kind === 'backend' && r.policy === 'mandatory') return false;
    if (d.channel === 'development' && !r.testers.length) return false;
    if (
      r.policy === 'mandatory' &&
      (r.reason.trim().length < 12 ||
        d.channel !== 'stable' ||
        d.percent !== 100 ||
        r.order !== 'random' ||
        r.cap ||
        r.minAge ||
        r.maxAge ||
        r.minimum <= r.minBuild)
    )
      return false;
    return {
      direct: 'android/native',
      website: ['web/web', 'web/backend'],
      play: 'android/native',
      appstore: 'ios/native',
      capgo: ['android/ota', 'ios/ota'],
    }[d.provider].includes(d.platform + '/' + d.kind);
  });
const change = z
  .object({
    op: z.enum([
      'build',
      'test',
      'approve',
      'schedule',
      'start',
      'pause',
      'resume',
      'expand',
      'complete',
      'archive',
      'recover',
      'cancel',
      'fail',
    ]),
    id: uuid,
    revision: z.number().int().nonnegative(),
    reason: z.string().trim().max(500).optional(),
    confirm: z.string().optional(),
    percent: percent.optional(),
    at: z.string().datetime().optional(),
  })
  .strict();
const deny = (message, status = 400) => {
  throw new ApiError(status, 'RELEASE_ERROR', message);
};
export function authorize(req, sensitive = false, owners = process.env.RELEASE_ADMIN_IDS || '') {
  if (
    !req.user?.id ||
    !req.accessToken ||
    !req.user.email_confirmed_at ||
    !owners
      .split(',')
      .map((s) => s.trim())
      .includes(req.user.id)
  )
    deny('Administrator access required.', 403);
  if (sensitive) {
    // authMiddleware has already authenticated this exact access token with Supabase.
    const claims = JSON.parse(Buffer.from(req.accessToken.split('.')[1], 'base64url').toString());
    const now = Date.now() / 1000;
    if (
      claims.sub !== req.user.id ||
      !claims.amr?.some(
        (a) => ['otp', 'mfa/totp'].includes(a.method) && a.timestamp <= now + 5 && a.timestamp > now - 300,
      )
    )
      deny('Sign in again with a fresh email code within five minutes.', 403);
  }
}
export function validArtifact(d, origin = d.provider === 'direct' && process.env.OWNER_ROLLOUT === 'manual'
  ? apkOrigin : process.env.RELEASE_ORIGIN) {
  const u = new URL(d.artifact.url);
  return (
    u.protocol === 'https:' &&
    u.origin === origin &&
    !u.username &&
    !u.password &&
    !u.search &&
    !u.hash &&
    (d.provider === 'website'
      ? u.pathname === '/version.json'
      : u.pathname === '/releases/' + d.artifact.sha256 + (d.provider === 'direct' ? '.apk' : '.zip'))
  );
}
export async function verifyArtifact(d, request = fetch) {
  if (!['direct', 'website'].includes(d.provider) || !validArtifact(d))
    deny('Distribution provider is not enabled.');
  const a = d.artifact;
  const response = d.provider === 'direct' && new URL(a.url).origin === apkOrigin
    ? await readApk(a.sha256)
    : await request(a.url, {
    redirect: 'error',
    signal: AbortSignal.timeout(35000),
    cache: 'no-store',
  });
  if (response.status === 408 || response.status === 429 || response.status >= 500)
    throw new ApiError(503, 'ARTIFACT_TEMPORARY', 'Artifact temporarily unavailable.');
  if (response.status !== 200 || !response.body) deny('Artifact unavailable.', 409);
  let size = 0;
  const hash = createHash('sha256'),
    parts = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > a.bytes || (d.provider === 'website' && size > 1024)) deny('Unexpected artifact size.', 409);
    hash.update(chunk);
    if (d.provider === 'website') parts.push(chunk);
  }
  if (size !== a.bytes || hash.digest('hex') !== a.sha256) deny('Artifact integrity check failed.', 409);
  if (d.provider === 'website') {
    const m = JSON.parse(Buffer.concat(parts).toString());
    if (m.code !== d.code || m.version !== d.version || m.protocol !== a.protocol || m.bundle !== a.bundle)
      deny('Website version has not been deployed.', 409);
  }
}
export function retryableVerification(error, op, status) {
  // Never leave an active rollout running on an unsuccessful verification.
  if (!((op === 'resume' && status === 'paused') ||
        (op === 'start' && ['approved', 'scheduled'].includes(status)))) return false;
  return error?.code === 'ARTIFACT_TEMPORARY' || error?.name === 'TimeoutError' ||
    ['ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']
      .includes(error?.cause?.code || error?.code);
}
export const read = async (query) => {
  const { data, error } = await query;
  if (error)
    deny('Release service unavailable or change conflicts with the current release. Refresh and retry.', 409);
  return data;
};
export const clientChecks = Router();
clientChecks.use(authMiddleware, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
clientChecks.post('/check', async (req, res, next) => {
  try {
    const info = check.parse(req.body);
    const data = await read(getSupabaseAdmin().rpc('release_check', { who: req.user.id, info }));
    sendSuccess(res, data);
  } catch (e) {
    next(e);
  }
});
clientChecks.use((error, req, res, next) => {
  if (error instanceof z.ZodError) return next(new ApiError(400, 'INVALID_CHECK', 'Invalid update check.'));
  next(error);
});
router.use(clientChecks);
router.use((req, res, next) => {
  authorize(req);
  next();
});
router.get('/', async (req, res, next) => {
  try {
    const db = getSupabaseAdmin();
    const [releases, health, history, alerts, audit] = await Promise.all([
      read(
        db
          .from('app_releases')
          .select('*,artifact:release_artifacts(*)')
          .order('created_at', { ascending: false })
          .limit(100),
      ),
      read(db.from('release_health_metrics').select('*')),
      ...['rollback_history', 'release_incidents', 'admin_audit_logs'].map((t) =>
        read(db.from(t).select('*').order('created_at', { ascending: false }).limit(50)),
      ),
    ]);
    sendSuccess(res, { releases, health, history, alerts, audit });
  } catch (e) {
    next(e);
  }
});
router.get('/:id/estimate', async (req, res, next) => {
  try {
    sendSuccess(res, {
      count: await read(getSupabaseAdmin().rpc('release_estimate', { rid: uuid.parse(req.params.id) })),
    });
  } catch (e) {
    next(e);
  }
});
router.post('/', async (req, res, next) => {
  try {
    const db = getSupabaseAdmin();
    const save = (op, d) => read(db.rpc('release_change', { admin_id: req.user.id, op, d }));
    if (req.body.op === 'create') {
      const d = draft.parse(req.body.draft);
      if (!validArtifact(d)) deny('Use the configured HTTPS release origin and checksum path.');
      return sendSuccess(res, { id: await save('create', d) });
    }
    const { op, confirm, ...data } = change.parse(req.body);
    if (op === 'expand' && !data.percent) deny('Choose a larger rollout percentage.');
    const r = await read(
      db.from('app_releases').select('*,artifact:release_artifacts(*)').eq('id', data.id).single(),
    );
    const distribution = ['start', 'resume', 'expand', 'complete'].includes(op);
    if (distribution || ['recover', 'approve', 'schedule', 'archive', 'cancel'].includes(op)) {
      authorize(req, true);
      if (confirm !== op + ' ' + r.version) deny('Type the action and version to confirm.');
    }
    if (['approve', 'recover', 'fail'].includes(op) && !(data.reason?.length >= 10))
      deny('Include test evidence or a recovery reason.');
    if (op === 'schedule' && (!data.at || !['website', 'direct'].includes(r.provider)))
      deny('Choose a supported provider and a future start time.');
    if (distribution) {
      if (process.env.RELEASE_DISTRIBUTION !== 'enabled')
        deny('Distribution disabled for this environment.', 403);
      if (!['direct', 'website'].includes(r.provider)) deny('Provider approval is not configured.');
      try {
        await verifyArtifact(r);
      } catch (error) {
        if (retryableVerification(error, op, r.status))
          deny('The update download was interrupted. Distribution remains off. Retry to verify the file again.', 503);
        await save('fail', {
          id: r.id,
          revision: data.revision,
          reason: 'Artifact verification failed. Check availability, size, version and SHA-256.',
        });
        deny('Verification failed. Distribution stopped.', 409);
      }
      data.verified = true;
    }
    sendSuccess(res, { id: await save(op, data) });
  } catch (e) {
    next(e);
  }
});
router.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return next(
      new ApiError(
        400,
        'INVALID_RELEASE',
        'Review the release fields, channel, compatible builds and policy.',
      ),
    );
  next(err);
});
export default router;
