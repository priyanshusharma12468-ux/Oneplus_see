import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraState, states } from './src/logo/AIStateController.js';
import { createMorph } from './src/logo/MorphingController.js';
import { frameGuard, renderTier } from './src/logo/PerformanceManager.js';
import { tubeGeometry } from './src/logo/LogoGeometryEngine.js';

test('camera status follows live work and gives errors priority', () => {
  const live = {cameraActive:true, mode:'translate', translationState:'live'};
  assert.equal(cameraState(live), 'translating');
  assert.equal(cameraState({...live, cameraActive:false}), 'idle');
  assert.equal(cameraState({...live, translationState:'paused'}), 'scanning');
  assert.equal(cameraState({analyzing:true, mode:'compare'}), 'comparing');
  assert.equal(cameraState({analyzing:true, stageLabel:'Recognizing'}), 'recognizing');
  assert.equal(cameraState({analyzing:true, analysisError:true}), 'error');
});

test('interrupted morphs settle after a long frame and release tap energy', () => {
  const morph = createMorph();
  morph.tap();
  for (const state of Object.keys(states)) morph.advance(state, 10, 1);
  assert.ok(morph.phase > 0 && morph.phase < 5);
  for (let i=0; i<120; i++) morph.advance('idle', 1/60);
  assert.ok(morph.ripple < .001);
  morph.values.forEach((value,i) => assert.ok(Math.abs(value-states.idle[1][i]) < .001));
});

test('render tiers respect accessibility, load and sustained frame loss', () => {
  const device = {hardwareConcurrency:8, deviceMemory:8};
  assert.equal(renderTier('high',false,device),'ultra');
  assert.equal(renderTier('balanced',false,device),'balanced');
  assert.equal(renderTier('high',true,device),'svg');
  assert.equal(renderTier('reduced',false,device),'svg');
  assert.equal(renderTier('high',false,{deviceMemory:2}),'svg');
  const guard = frameGuard();
  for (let i=0; i<50; i++) assert.equal(guard(i*16),false);
  for (let i=0; i<12; i++) guard(840+i*34);
  assert.ok(guard(1250));
});

test('both closed tubes use valid indexed triangles', () => {
  for (const ultra of [false,true]) {
    const mesh = tubeGeometry(ultra);
    const positions = mesh.getAttribute('position');
    const sides = ultra ? 12 : 7;
    assert.equal(mesh.index.count, (positions.count-sides)*6);
    assert.ok(mesh.index.array.every(index => index < positions.count));
    assert.equal(positions.getX(positions.count-1),1);
    mesh.dispose();
  }
});
