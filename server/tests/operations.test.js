import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import express from 'express';

process.env.SUPABASE_URL = 'https://fixture.invalid';
process.env.SUPABASE_ANON_KEY = 'public-fixture';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'private-fixture';
process.env.OWNER_ROLLOUT = 'manual';
process.env.RELEASE_DISTRIBUTION = 'enabled';
process.env.RELEASE_ADMIN_IDS = 'owner';
const { default: admin } = await import('../../admin/api.js');
const { featureFor, enforceSwitch, presence } = await import('../src/routes/operations.js');
test('feature matching covers nested routes without blocking unrelated pages', () => {
  for (const [path, name] of [
    ['/smart-buy/research', 'shopping'],
    ['/SeeThrough/mesh', 'seethrough'],
    ['/chat', 'chat'],
    ['/live/token', 'live'],
    ['/camera-translate', 'translation'],
    ['/simulation/regions', 'simulation'],
    ['/scans', null],
  ])
    assert.equal(featureFor(path), name);
});
test('verified owner only, fresh OTP, manual gates and country session lifecycle', async (t) => {
  let id = 'other',
    written;
  const token = 'e96d95aa-6a89-4f43-9c7f-cbe1ab95be15';
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname;
    if (path === '/auth/v1/user')
      return Response.json({ id, email_confirmed_at: '2026-01-01', email: 'fixture@example.invalid' });
    if (path.endsWith('luminous_presence')) {
      if (init.method === 'POST') written = JSON.parse(init.body);
      return new Response(null, { status: 204 });
    }
    if (path.endsWith('luminous_switches'))
      return Response.json(
        init.method === 'PATCH' ? { name: 'chat', enabled: false } : [{ name: 'chat', enabled: false }],
      );
    if (path.endsWith('app_releases')) return Response.json({ version: '2.5.0' });
    throw Error('Unexpected fixture request');
  });
  const auth = (age) =>
    'Bearer a.' +
    Buffer.from(
      JSON.stringify({
        sub: 'owner',
        amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - age }],
      }),
    ).toString('base64url') +
    '.x';
  const change = (age) =>
    request(admin)
      .patch('/api/releases/ops/switch')
      .set('Authorization', auth(age))
      .send({ name: 'chat', enabled: false, revision: '2026-01-01' });
  await change(1).expect(403);
  id = 'owner';
  await change(360).expect(403);
  await change(1).expect(200);
  await request(admin)
    .post('/api/releases')
    .set('Authorization', auth(360))
    .send({ op: 'start', id: token, revision: 1, confirm: 'start 2.5.0' })
    .expect(403);
  const app = express();
  app.use(express.json());
  app.post(
    '/presence',
    (req, res, next) => {
      req.user = { email_confirmed_at: 'yes' };
      next();
    },
    presence,
  );
  process.env.VERCEL = '1';
  await request(app)
    .post('/presence')
    .set('x-vercel-ip-country', 'IN')
    .send({ token, sharing: true })
    .expect(200);
  assert.deepEqual(Object.keys(written).sort(), ['country', 'expires_at', 'token']);
  assert.equal(written.country, 'IN');
  await request(app).post('/presence').send({ token, sharing: false }).expect(200);
  await request(app).post('/presence').send({ token, sharing: true }).expect(422);
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  await enforceSwitch({ method: 'POST', path: '/chat' }, null, (error) =>
    assert.equal(error?.code, 'FEATURE_DISABLED'),
  );
  process.env.NODE_ENV = previous;
});
