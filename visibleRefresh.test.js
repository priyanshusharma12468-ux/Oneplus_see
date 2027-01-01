import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleRefresh } from './shared/visibleRefresh.js';

test('live refresh suspends hidden tabs, coalesces resume events and stops on unmount', async (t) => {
  globalThis.document = new EventTarget();
  globalThis.window = new EventTarget();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const stop = visibleRefresh(async () => {
    calls++;
  }, 15000);
  t.mock.timers.tick(0);
  window.dispatchEvent(new Event('online'));
  assert.equal(calls, 1);
  await Promise.resolve();
  t.mock.timers.tick(15000);
  assert.equal(calls, 2);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  t.mock.timers.tick(30000);
  assert.equal(calls, 2);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 3);
  stop();
  await Promise.resolve();
  window.dispatchEvent(new Event('online'));
  t.mock.timers.tick(30000);
  assert.equal(calls, 3);
});
