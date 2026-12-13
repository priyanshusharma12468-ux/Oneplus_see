import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTracker, pickObject, positionCard } from './src/utils/liveObjects.js';

function detection(categoryName, originX = 40) {
  return {
    categories: [{ categoryName, score: 0.9 }],
    boundingBox: { originX, originY: 42, width: 20, height: 16 },
  };
}

test('the installed detector labels all have short local descriptions', () => {
  const model = readFileSync(new URL('./public/efficientdet_lite0.tflite', import.meta.url));
  assert.equal(model.toString('ascii', 4, 8), 'TFL3');
  const start = model.lastIndexOf('labels.txtperson') + 'labels.txt'.length;
  const labels = model.toString('utf8', start, model.indexOf('PK', start)).trim().split('\n').filter(x => x !== '???');
  assert.equal(labels.length, 80);
  for (const label of labels) {
    const item = pickObject([detection(label)], 100, 100);
    assert.ok(item?.description && item.category, label);
  }
});

test('the central object wins, brief misses are ignored and new objects replace old ones', () => {
  const initial = pickObject([detection('book', 1), detection('cup')], 100, 100);
  assert.equal(initial.label, 'cup');
  const track = createTracker();
  const sample = label => ({ label, left: 70, top: 40 });
  assert.equal(track(sample('cup')), null);
  assert.equal(track(sample('cup')).label, 'cup');
  assert.equal(track(null).label, 'cup');
  track(sample('book'));
  assert.equal(track(sample('book')).label, 'book');
  track(null);
  assert.equal(track(null), null);
});

test('the card stays inside the viewfinder and clear of zoom', () => {
  for (const clientWidth of [320, 390, 430]) {
    const video = { width: clientWidth, height: 700, left: 0, top: 0 };
    const stage = { width: clientWidth - 48, height: 380, left: 24, top: 130 };
    for (const x of [0, 0.5, 1]) {
      const pos = positionCard({ x, bottom: x }, video, stage);
      assert.ok(pos.left >= 0 && pos.left + Math.min(220, stage.width - 56) <= stage.width - 52);
      assert.ok(pos.top >= 0 && pos.top + 108 <= stage.height);
    }
  }
});

import { createProductReader, productRegion } from './src/utils/productReader.js';

test('moving to a different product of the same class discards old replies', async () => {
  let resolve;
  const queue = [];
  const reader = createProductReader((blob,signal) => new Promise(done=>{
    queue.push(signal); resolve = done;
  }), { until:0 });
  const update = (value, time) => reader.update('bottle',[value,value,value,255],async()=>true,time);
  update(10,0);
  update(10,850);
  await new Promise(done=>setImmediate(done));
  assert.equal(queue.length,1);
  update(200,1100);
  assert.ok(queue[0].aborted);
  resolve({ name:'Old' });
  await new Promise(done=>setImmediate(done));
  assert.equal(update(200,6000),null);
  await new Promise(done=>setImmediate(done));
  resolve({ name:'New' });
  await new Promise(done=>setImmediate(done));
  assert.equal(update(200,6200).name,'New');
  assert.equal(update(10,6800),null);
  reader.reset();
});

test('product crops stay within bounds and skip people', () => {
  const item = { label:'cup', box:{ originX:0,originY:0,width:100,height:100 } };
  assert.deepEqual(productRegion(item,[],100,100),[0,0,1,1]);
  assert.equal(productRegion(item,[detection('person')],100,100),null);
});

test('corners follow a moving and resizing object within an offset camera crop', () => {
  const frame = { width: 300, height: 400, left: 20, top: 80 };
  const stage = { width: 260, height: 340, left: 40, top: 110 };
  const locate = item => {
    const { bounds } = positionCard(pickObject([item], 100, 100), frame, stage);
    return Object.fromEntries(Object.entries(bounds).map(([side,value]) => [side, Math.round(value)]));
  };
  const item = detection('cup');
  assert.deepEqual(locate(item), { left:92, right:92, top:130, bottom:130 });
  item.boundingBox = { originX:0, originY:20, width:50, height:80 };
  assert.deepEqual(locate(item), { left:-16, right:122, top:42, bottom:-26 });
});
