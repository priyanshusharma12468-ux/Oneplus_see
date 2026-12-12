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
    const video = { clientWidth, clientHeight: 700 };
    const stage = { clientWidth: clientWidth - 48, clientHeight: 380, offsetLeft: 24, offsetTop: 130 };
    for (const x of [0, 0.5, 1]) {
      const pos = positionCard({ x, bottom: x }, video, stage);
      assert.ok(pos.left >= 0 && pos.left + Math.min(220, stage.clientWidth - 56) <= stage.clientWidth - 52);
      assert.ok(pos.top >= 0 && pos.top + 108 <= stage.clientHeight);
    }
  }
});
