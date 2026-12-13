import test from 'node:test';
import assert from 'node:assert/strict';
import {placeTranslations} from './src/utils/translationLayout.js';

const frame={left:10,top:80,width:360,height:480};
const area={left:30,top:120,width:320,height:400};
const size={w:100,h:36};
test('multiple signs point to their respective edges in the visible crop',()=>{
  const boxes=[[200,200,300,300],[500,700,600,800]];
  const [left,right]=placeTranslations(boxes.map(box_2d=>({box_2d})),frame,area,[size,size]);
  assert.equal(left.endX,88);
  assert.equal(left.endY,80);
  assert.ok(left.x>left.endX);
  assert.equal(right.endX,232);
  assert.equal(right.endY,224);
  assert.ok(right.x+right.w<right.endX);
});

test('six adjacent lines avoid each other and keep clear of controls',()=>{
  const regions=Array.from({length:6},(_,i)=>({box_2d:[300+i*45,420,340+i*45,580]}));
  const taken=[{x:265,y:100,w:55,h:120}];
  const labels=placeTranslations(regions,frame,area,regions.map(()=>size),taken);
  for(const label of labels) {
    assert.ok(label);
    const {x,y,w,h}=label;
    assert.ok(x>=0 && y>=0 && x+w<=area.width && y+h<=area.height);
    for(const b of taken) assert.ok(x+w<=b.x || x>=b.x+b.w || y+h<=b.y || y>=b.y+b.h);
    taken.push(label);
  }
});

test('no room for labels uses the plain caption fallback',()=>{
  assert.deepEqual(placeTranslations([{box_2d:[10,10,30,30]}],frame,{...area,width:80},[size]),[null]);
});
