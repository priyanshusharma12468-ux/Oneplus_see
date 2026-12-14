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

test('private and downloaded GLBs retain hidden parts and reset exploded positions', async t=>{
  const {exportAssembly}=await import('./src/utils/scanMesh.js');
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const previous=globalThis.FileReader;
  t.after(()=>{if(previous)globalThis.FileReader=previous;else delete globalThis.FileReader;});
  globalThis.FileReader=class {
    async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
  };
  const root=buildScan({...model,material:'Ceramic',evidence:'Profile test',parts:[{
    name:'Base',source:'visible',group:'Body',purpose:'Supports the bowl',material:'Ceramic',
    centre:[0,-.4,0],size:[.45,.1,.45],taper:[1,1,1],roundness:1
  }]});
  root.children[1].visible=false;
  root.children[1].position.x=2;
  const file=await exportAssembly(root);
  assert.equal(file.type,'model/gltf-binary');
  assert.ok(file.size<4000000);
  const {scene}=await new GLTFLoader().parseAsync(await file.arrayBuffer(),'');
  const [shell,base]=scene.children[0].children;
  assert.equal(shell.userData.source,'outline');
  assert.equal(base.userData.purpose,'Supports the bowl');
  assert.equal(base.position.x,0);
  assert.equal(root.children[1].position.x,2);
  assert.equal(root.children[1].visible,false);
});

test('invalid handle position omits only that component while preserving valid scan geometry',async()=>{
  const {parseReconstruction}=await import('./server/src/controllers/reconstruction.js');
  const body={name:'Body',source:'visible',size:[1,1,1],centre:[0,0,0],roundness:1,taper:[1,1,1],
    purpose:'Holds water',material:'Ceramic',group:'Main'};
  const raw={...model,material:'Ceramic',evidence:'Glaze',parts:[body,{...body,name:'Handle',centre:[.65,0,0]}]};
  const result=parseReconstruction(raw);
  assert.equal(result.success,true);
  assert.deepEqual(result.data.parts,[body]);
  assert.equal(result.data.omittedParts,1);
  assert.equal(parseReconstruction({...raw,profiles:[]}).success,false);
  assert.equal(parseReconstruction({...raw,parts:[body],retry:'Retake'}).success,false);
  assert.equal(parseReconstruction({...raw,parts:Array(11).fill(body)}).success,false);
});
