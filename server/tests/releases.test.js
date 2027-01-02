import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { authorize, draft, verifyArtifact, validArtifact, retryableVerification } from '../src/routes/releases.js';

const admin = '10101010-1234-4111-8123-000000000000',
  who = '10101010-1234-4111-8123-000000000001';
const sha256 = createHash('sha256').update('apk').digest('hex');
const release = {
  platform: 'android',
  provider: 'direct',
  kind: 'native',
  channel: 'stable',
  version: '2.5.1',
  code: 3,
  percent: 100,
  notes: 'Test update',
  artifact: {
    url: 'https://updates.invalid/releases/' + sha256 + '.apk',
    sha256,
    bytes: 3,
    bundle: '2.5.1.3',
    protocol: 1,
  },
  rules: {
    minBuild: 1,
    maxBuild: 2,
    policy: 'optional',
    minimum: 1,
    reason: '',
    reminderHours: 12,
    graceHours: 12,
    order: 'random',
    minAge: 0,
    testers: [],
    samples: 2,
    failurePercent: 50,
  },
};
test('admin allowlist, verified session and recent OTP gates', () => {
  const req = {
    user: { id: admin, email_confirmed_at: 'now' },
    accessToken:
      'a.' +
      Buffer.from(
        JSON.stringify({ sub: admin, amr: [{ method: 'otp', timestamp: Date.now() / 1000 }] }),
      ).toString('base64url') +
      '.b',
  };
  assert.throws(() => authorize(req, true, ''));
  authorize(req, true, admin);
  req.accessToken = 'a.e30.b';
  assert.throws(() => authorize(req, true, admin));
  assert.throws(() => authorize({ user: { id: admin } }, false, admin));
});
test('immutable HTTPS source, interrupted download, size and hash', async () => {
  process.env.RELEASE_ORIGIN = 'https://updates.invalid';
  assert.ok(draft.safeParse(release).success);
  assert.ok(!draft.safeParse({ ...release, code: 2 }).success);
  assert.ok(!draft.safeParse({ ...release, rules: { ...release.rules, policy: 'mandatory' } }).success);
  assert.ok(!validArtifact(release, 'http://updates.invalid'));
  await verifyArtifact(release, () => new Response('apk'));
  for (const body of ['a', 'bad', 'apk2'])
    await assert.rejects(verifyArtifact(release, () => new Response(body)));
  await assert.rejects(verifyArtifact(release, () => Promise.reject(Error('offline'))));
});
test('only temporary failures on inactive releases allow another verification', async (t) => {
  const previous = process.env.RELEASE_ORIGIN;
  t.after(() => {
    if (previous === undefined) delete process.env.RELEASE_ORIGIN;
    else process.env.RELEASE_ORIGIN = previous;
  });
  process.env.RELEASE_ORIGIN = 'https://updates.invalid';
  const retry = e => retryableVerification(e, 'resume', 'paused');
  assert.ok(retry(new DOMException('Timed out', 'TimeoutError')));
  assert.ok(retry({ cause: { code: 'ECONNRESET' } }));
  assert.equal(retryableVerification({code:'ETIMEDOUT'}, 'complete', 'rolling'), false);
  await assert.rejects(verifyArtifact(release, () => new Response(null, {status:503})), retry);
  for (const response of [new Response(null, {status:404}), new Response('bad'), new Response('ap')])
    await assert.rejects(verifyArtifact(release, () => response), e => !retry(e));
});
test('isolated Supabase schema, cohorts, lifecycle, recovery, reminders and audit', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid,created_at timestamptz,email_confirmed_at timestamptz);
 insert into auth.users values('${who}',now()-interval '2 years',now()),('${admin}',now(),now());
 create table public.scans(user_id uuid,status text);`);
  await db.exec(
    readFileSync(new URL('../../supabase/migrations/010_release_engine.sql', import.meta.url), 'utf8'),
  );
  const scalar = async (q, ...args) => (await db.query('select (select ' + q + ') as v', args)).rows[0].v;
  await db.exec("insert into user_update_preferences(actor,notifications) values('guest:existing',false)");
  await db.exec(readFileSync(new URL('../../supabase/migrations/012_update_notices.sql', import.meta.url), 'utf8'));
  await db.exec('set role authenticated');
  await assert.rejects(scalar("public.release_change(null,'create','{}')"), /permission denied/);
  await assert.rejects(db.exec('update public.app_releases set percent=100'), /permission denied/);
  await assert.rejects(scalar("public.release_check('fake','{}')"), /permission denied/);
  await db.exec('reset role');
  const check = (opts = {}, actor = who) =>
    scalar('release_check($1,$2)', actor, {
      platform: 'android',
      provider: 'direct',
      code: 2,
      version: '2.5.0',
      ...opts,
    });
  assert.equal((await check()).notifications, true);
  assert.equal((await check({}, 'guest:existing')).notifications, false);
  await check({}, admin);
  let id, revision;
  const op = async (name, extra = {}) => {
    const value = await scalar('release_change($1,$2,$3)', admin, name, { id, revision, ...extra });
    revision++;
    return value;
  };
  async function approved(d) {
    id = await scalar("release_change($1,'create',$2)", admin, d);
    revision = 0;
    await assert.rejects(op('start', { verified: true }));
    await op('build');
    await op('test');
    await assert.rejects(op('approve'));
    await op('approve', { reason: 'Verified in device lab' });
    await assert.rejects(op('start'));
  }
  await approved({
    ...release,
    channel: 'priority',
    rules: { ...release.rules, minAge: 90, order: 'oldest' },
  });
  assert.equal(await scalar('release_estimate($1)', id), 1);
  await op('start', { verified: true });
  assert.equal((await check({}, admin)).release, undefined);
  assert.equal((await check({ notifications: true, announce: true })).release.prompt, true);
  assert.equal((await check({ announce: true })).release.prompt, false);
  await check({ id, action: 'later' });
  assert.equal((await check({ announce: true })).release.prompt, false);
  await db.exec("update update_notifications set remind_at=now()-interval '1 minute',shown_at=null");
  assert.equal((await check({ announce: true })).release.prompt, true);
  await check({ id, action: 'skip' });
  assert.equal((await check({ announce: true })).release.prompt, false);
  assert.equal((await check()).release.id, id);
  await op('pause');
  assert.equal((await check()).release, undefined);
  await op('resume', { verified: true });
  assert.equal((await check({ announce: true })).release.prompt, false, 'skip survives resume');
  await op('recover', { reason: 'Corrective build requested' });
  assert.equal(await scalar('count(*) from rollback_history'), 1);
  await approved({ ...release, channel: 'beta' });
  await op('start', { verified: true });
  assert.equal((await check()).release, undefined);
  assert.equal((await check({ beta: true })).release.id, id);
  await op('cancel');
  await approved({ ...release, percent: 50 });
  await op('schedule', { at: new Date(Date.now() + 3600000).toISOString() });
  await assert.rejects(op('start', { verified: true }));
  await db.exec("update app_releases set scheduled_at=now() where status='scheduled'");
  await op('start', { verified: true });
  const first = await check();
  assert.equal((await check()).release?.id, first.release?.id);
  await op('expand', { percent: 100, verified: true });
  assert.equal((await check({ announce: true })).release.prompt, true);
  assert.equal((await check({ announce: true })).release.prompt, false);
  await check({id, action:'later'}, admin);
  await op('pause');
  assert.equal((await check({ announce: true })).release, undefined);
  await op('resume', {verified: true});
  assert.equal((await check({ announce: true })).release.prompt, true);
  assert.equal((await check({ announce: true })).release.prompt, false);
  assert.equal((await check({ announce: true }, admin)).release.prompt, false, 'reminder survives resume');
  assert.equal((await check({ announce: true }, 'guest:existing')).release.prompt, false);
  assert.equal((await check({ announce: true }, 'guest:new')).release.prompt, true);
  for (const actor of [who, admin]) {
    assert.equal((await check({ id, action: 'download' }, actor)).release.id, id);
    await check({ id, action: 'failed' }, actor);
  }
  assert.equal((await check()).release, undefined);
  assert.equal(await scalar('count(*) from release_incidents'), 1);
  assert.equal(await scalar('failures from release_health_metrics where id=$1', id), 2);
  await approved({
    ...release,
    code: 4,
    version: '2.5.2',
    rules: { ...release.rules, policy: 'mandatory', minimum: 3, reason: 'Unsupported protocol' },
  });
  await op('start', { verified: true });
  assert.equal((await check()).release.mandatory, true);
  await assert.rejects(check({ id, action: 'skip' }));
  await assert.rejects(check({ id, action: 'later' }));
  assert.equal((await check({provider:'play'})).release, undefined);
  const health={scans:2,scanErrors:1,scanMs:600,requests:4,errors:1,syncErrors:0,authErrors:0};
  await check({code:4,diagnostics:true,health});
  assert.equal(Number(await scalar('scan_failure_pct from release_health_metrics where id=$1', id)),50);
  await check({code:4,diagnostics:false});
  assert.equal(await scalar('scan_failure_pct from release_health_metrics where id=$1', id),null);
  assert.equal((await check({ code: 4 })).release, undefined);
  assert.ok((await scalar('count(*) from admin_audit_logs')) > 15);
});
