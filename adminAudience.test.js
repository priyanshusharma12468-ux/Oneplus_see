import test from 'node:test';
import assert from 'node:assert/strict';
import { audienceSummary, publicApk } from './admin/audience.js';

const sha256 = 'a'.repeat(64);
const release = {
  channel: 'stable', status: 'rolling', kind: 'native', platform: 'android', provider: 'direct',
  percent: 100, code: 4, rules: { order: 'random', minAge: 0, minBuild: 3, maxBuild: 3 },
  artifact: { verified_at: '2026-01-01', sha256, url: 'https://osee-ai-jade.vercel.app/releases/' + sha256 + '.apk' },
};
const check = (code, guest = false, provider = 'direct') => ({ platform: 'android', provider, code, guest });

test('separate guest checks, registered accounts and Android compatibility', () => {
  const audience = { verified: 4, checks: [check(3, true), check(4), check(3, false, 'play')] };
  assert.deepEqual(audienceSummary(release, audience),
    { verified: 4, compatible: 0, current: 1, unknown: 3, incompatible: 0, guests: 1 });
  audience.checks.push(check(3), check(2));
  assert.deepEqual(audienceSummary(release, audience),
    { verified: 4, compatible: 1, current: 1, unknown: 1, incompatible: 1, guests: 1 });
  assert.equal(audienceSummary(release, null), null);
});

test('only show a public link for a verified, unrestricted live APK', () => {
  assert.equal(publicApk(release), release.artifact.url);
  for (const change of [{ percent: 50 }, { status: 'paused' }, { status: 'testing' }, { channel: 'beta' },
    { rules: { ...release.rules, cap: 5 } }, { artifact: { ...release.artifact, verified_at: null } },
    { artifact: { ...release.artifact, url: 'https://example.org/app.apk' } }]) {
    assert.equal(publicApk({ ...release, ...change }), null);
  }
});
