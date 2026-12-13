import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraFrame, brightScene, toneMap } from './src/utils/cameraFrame.js';

test('preview and capture use centred crops with zoom in portrait and landscape',()=>{
  for (const portrait of [true,false]) {
    for (const ratio of ['4:3','16:9']) {
      const [a,b]=ratio.split(':').map(Number);
      for (const zoom of [1,2,3.5]) {
        const {w,h,sx,sy,sw,sh}=cameraFrame(1920,1080,ratio,portrait,zoom);
        assert.equal(w/h,portrait ? b/a : a/b);
        assert.ok(sx>=0 && sy>=0);
        assert.equal(sx+sw/2,960);
        assert.equal(sy+sh/2,540);
        assert.equal(w,Math.round(sw*zoom));
        assert.equal(h,Math.round(sh*zoom));
      }
    }
  }
});

test('auto HDR detects bright scenes and highlights without flickering',()=>{
  const level=n=>[n,n,n,255];
  assert.equal(brightScene(level(200),false),true);
  assert.equal(brightScene(level(160),true),true);
  assert.equal(brightScene(level(160),false),false);
  assert.equal(brightScene(level(80),true),false);
  assert.equal(brightScene([255,255,255,255,...level(30),...level(30)],false),true);
});

test('tone mapping lifts shadows and softens highlights, retaining alpha',()=>{
  const pixels=[32,128,255,255];
  toneMap(pixels);
  assert.ok(pixels[0]>32 && pixels[1]>128 && pixels[2]<255);
  assert.equal(pixels[3],255);
});
