import test from 'node:test';
import assert from 'node:assert/strict';
import { createZoomWriter } from './src/utils/cameraZoom.js';

test('a pinch queues only the latest hardware zoom and respects the device step', async () => {
  const calls = [];
  const writer = createZoomWriter({
    getCapabilities: () => ({zoom:{min:1,step:0.25}}),
    applyConstraints: async ({advanced}) => calls.push(advanced[0].zoom),
  }, assert.fail);
  const complete = writer.request(1.26);
  writer.request(2);
  writer.request(3.22);
  await complete;
  assert.deepEqual(calls,[1.25,3.25]);
});

test('a rejected zoom uses the actual lens scale and ignores stale camera requests', async () => {
  const failures = [];
  const track = {
    getCapabilities: () => ({zoom:{min:1}}),
    getSettings: () => ({zoom:2}),
    applyConstraints: async () => { throw new Error('unsupported'); },
  };
  const writer = createZoomWriter(track, value => failures.push(value));
  await writer.request(3);
  assert.deepEqual(failures,[2]);
  const stale = createZoomWriter(track, assert.fail);
  const pending = stale.request(4);
  stale.stop();
  await pending;
});
