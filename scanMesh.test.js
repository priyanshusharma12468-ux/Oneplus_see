import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScan,hull} from './src/utils/scanMesh.js';
const model={name:'Bowl',ratio:.8,profiles:Array.from({length:9},()=>Array(8).fill(.5)),top:Array(8).fill(.5),parts:[]};

test('side outlines and overhead bounds both constrain the unique mesh',()=>{
  const changed=structuredClone(model);
  changed.profiles[4][0]=.3;
  changed.top[2]=.4;
  const a=hull(model).attributes.position;
  const b=hull(changed).attributes.position;
  assert.equal(a.getX(256),.5);
  assert.ok(Math.abs(b.getX(256)-.3)<1e-6);
  assert.ok(Math.abs(b.getZ(16)-.4)<1e-6);
  assert.ok([...b.array].every(Number.isFinite));
});
test('assembly preserves independent inferred component and material metadata',()=>{
  const part={name:'Core',source:'inferred',size:[.5,.3,.6],centre:[0,.2,0],roundness:1,taper:[.3,1,.9],material:'Unknown'};
  const root=buildScan({...model,parts:[part]});
  assert.equal(root.children.length,2);
  assert.equal(root.children[0].userData.source,'outline');
  assert.equal(root.children[1].userData.source,'inferred');
  assert.equal(root.children[1].userData.material,'Unknown');
  assert.notEqual(root.children[1].geometry,root.children[0].geometry);
});
