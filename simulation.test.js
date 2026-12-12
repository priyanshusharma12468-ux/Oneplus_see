import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, hasArea, transformSelection } from './src/utils/simulation.js';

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
