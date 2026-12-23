import test from 'node:test';
import assert from 'node:assert/strict';
import { configure } from './src/performance/engine.js';

const media = new EventTarget();
globalThis.matchMedia = () => media;
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), {
  hidden: false,
  documentElement: { dataset:{}, toggleAttribute(){}, removeAttribute(){} },
});
let frame;
globalThis.requestAnimationFrame = callback => { frame = callback; return 1; };
globalThis.cancelAnimationFrame = () => { frame = undefined; };

class FakeAnimation extends EventTarget {
  constructor(options) {
    super();
    this.effect = { getTiming: () => options };
  }
  cancel() { this.cancelled = true; this.dispatchEvent(new Event('cancel')); }
  pause() { this.paused = true; }
  play() { this.paused = false; }
}
globalThis.Element = class {
  animate(frames, options) {
    this.frames = frames;
    return new FakeAnimation(options);
  }
};
const { play, reveal, installMotion, animationQuality } = await import('./src/performance/animation.js');

test('profile limits, reduced motion and unsupported browsers', () => {
  const dispose = installMotion();
  const node = new Element();
  assert.equal(animationQuality(), 'balanced');
  assert.equal(play({}, []), undefined);
  assert.equal(play({animate(){ throw Error(); }}, []), undefined);
  configure({performance:'saver'});
  assert.equal(animationQuality(), 'performance');
  assert.equal(reveal(node, 'menu'), undefined);
  configure({performance:'high'});
  assert.equal(animationQuality(), 'high');
  const open = reveal(node, 'menu');
  assert.deepEqual(Object.keys(node.frames[0]).sort(), ['offset','opacity','transform']);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  assert.ok(open.cancelled);
  assert.equal(animationQuality(), 'reduced');
  assert.equal(play(node, []), undefined);
  media.matches = false;
  dispose();
});

test('hiding cancels transitions, pauses loops and unmount releases them', () => {
  const dispose = installMotion();
  const node = new Element();
  const loop = play(node, [], {iterations:Infinity});
  assert.equal(frame, undefined);
  const closing = reveal(node, 'menu', true);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(closing.cancelled && loop.paused);
  assert.equal(play(node, []), undefined);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(loop.paused, false);
  dispose();
  assert.ok(loop.cancelled);
  assert.equal(frame, undefined);
});

test('sustained slow frames lower UI quality while preserving camera preferences', () => {
  configure({performance:'balanced'});
  const dispose = installMotion();
  const animation = reveal(new Element(), 'panel');
  for (let i=0; i<=10; i++) {
    const callback = frame;
    frame = undefined;
    callback(performance.now() + 30*i);
  }
  assert.equal(animationQuality(), 'performance');
  assert.equal(document.documentElement.dataset.performance, 'balanced');
  assert.ok(animation.cancelled);
  assert.equal(frame, undefined);
  dispose();
});

test('rapid shutter presses cancel a previous release without delaying input', () => {
  const dispose = installMotion();
  globalThis.CSS = {supports: () => true};
  const button = new Element();
  const animations = [];
  Object.assign(button, {
    closest: () => button, matches: () => true, getAttribute: () => null, isConnected:true,
    animate(frames, options) {
      const result = new FakeAnimation(options);
      animations.push(result);
      return result;
    },
  });
  const send = type => {
    const e = Object.assign(new Event(type), {button:0, isPrimary:true, pointerId:1});
    Object.defineProperty(e, 'target', {value:button});
    document.dispatchEvent(e);
  };
  send('pointerdown');
  send('pointerup');
  send('pointerdown');
  assert.equal(animations.length, 3);
  assert.ok(animations[0].cancelled && animations[1].cancelled);
  dispose();
  assert.ok(animations[2].cancelled);
  delete globalThis.CSS;
});
