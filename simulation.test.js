import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, hasArea, transformSelection, requestedColour, tintPixels } from './src/utils/simulation.js';

test('draw in either direction, move and resize inside photo bounds', () => {
  const box=transformSelection({action:'Box',origin:[700,600]},[100,150]);
  assert.equal(hasArea(box),true);
  const moved=transformSelection({action:'Move',points:box,origin:[150,250]},[999,998]);
  assert.deepEqual(bounds(moved),{left:400,top:550,right:1000,bottom:1000});
  const resized=transformSelection({action:'resize',points:box,origin:[700,600]},[500,400]);
  assert.deepEqual(bounds(resized),{left:100,top:150,right:500,bottom:400});
});

test('reject taps and degenerate outlines and retain valid drawn shapes', () => {
  const stroke={action:'Outline',origin:[20,20],points:[[20,20]]};
  assert.equal(hasArea(transformSelection(stroke,[100,20])),false);
  assert.equal(hasArea(transformSelection(stroke,[100,150])),true);
  assert.equal(hasArea([[1,1],[2,2],[3,3]]),false);
});

test('colour previews recognise named colours and hex codes',()=>{
  assert.equal(requestedColour('Paint the red wall BLUE?'),'#3264d4');
  assert.equal(requestedColour('Change to #A0Be54'),'#a0be54');
  assert.equal(requestedColour('Replace these wheels'),'');
});
test('paint preserves shading and ignores the transparent part of a selection',()=>{
  const pixels=new Uint8ClampedArray([50,50,50,255,100,100,100,255,150,150,150,255,255,255,255,0]);
  tintPixels(pixels,'#3264d4');
  assert.deepEqual([...pixels.slice(4,8)],[50,100,212,255]);
  assert.ok(pixels[0]<pixels[4] && pixels[8]>pixels[4]);
  assert.equal(pixels[15],0);
});
