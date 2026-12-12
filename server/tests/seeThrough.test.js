import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';

const app = createApp();
const path = '/api/seethrough';
const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,1]);
test('SeeThrough validates the image and limits matches to supported teaching models', async () => {
  const previous = getAIProvider();
  try {
    const send = data => request(app).post(path).attach('image', data, 'photo.png');
    const invalid = await send(Buffer.from('invalid'));
    assert.equal(invalid.status, 400);
    for (const model of ['laptop','camera','phone','flower','engine','unknown','unlisted']) {
      setAIProvider({
        async generate({ image }) {
          assert.equal(image.mimeType, 'image/png');
          return { parsedJson: { model, name: 'Sample', confidence: 0.94, visible: 'A distinct outer case', box: [100,100,900,900] } };
        },
      });
      const res = await send(png);
      assert.equal(res.status, 200);
      assert.equal(res.body.model, ['unknown','unlisted'].includes(model) ? null : model);
      assert.equal(res.body.imageUrl, undefined);
    }
  } finally { setAIProvider(previous); }
});

test('SeeThrough questions carry the part and level without resending the image', async () => {
  const previous = getAIProvider();
  try {
    const body = { model: 'laptop', level: 'Beginner', part: 'Cooling fan', question: 'Why does it spin?' };
    setAIProvider({
      async generate({ image, prompt }) {
        assert.equal(image, undefined);
        assert.deepEqual(JSON.parse(prompt), body);
        return { parsedJson: { answer: 'It moves air.' } };
      },
    });
    const res = await request(app).post(path).send(body);
    assert.equal(res.body.answer, 'It moves air.');
    assert.equal((await request(app).post(path).send({ ...body, model: 'unknown' })).status, 400);
  } finally { setAIProvider(previous); }
});

test('accepts a bounded photo diagram and rejects invalid geometry', async () => {
  const previous = getAIProvider();
  const parts = ['Base', 'Motor', 'Blades', 'Grille'].map((name,i) => ({
    name, purpose: 'Function', material: 'Metal', connection: 'Fitted to assembly',
    engineering: 'Detail', failure: 'Stops', build: 'Fit part', shape: 'disc',
    centre: [0,0,i/3], size: [1,1,0.2], motion: i===2 ? 'rotate' : 'fixed',
  }));
  const diagram = { shell: { shape: 'box', size: [4,4,2] }, flow: 'Air moves', past: 'Earlier form', now: 'Today', parts };
  try {
    setAIProvider({ async generate() { return { parsedJson: { model: 'custom', name: 'Fan', confidence: 0.94, visible: 'A round grille', box: [100,100,900,900], diagram } }; } });
    const send = () => request(app).post(path).attach('image', png, 'fan.png');
    const result = await send();
    assert.equal(result.body.diagram.parts[2].name, 'Blades');
    assert.equal(result.body.model, 'custom');
    parts[2].size[0] = 900;
    assert.equal((await send()).body.model, null);
  } finally { setAIProvider(previous); }
});

test('declines uncertain matches, broken bounds and unsubstantiated product variants', async () => {
  const original = getAIProvider();
  try {
    const base = {model:'phone', name:'Example Ultra 200', visible:'A flat glass front', box:[32,40,980,720], confidence:0.93};
    for(const [patch, expected] of [[{}, 'Smartphone'], [{confidence:0.48}, null], [{box:[900,20,100,300]}, null], [{visible:''}, null]]) {
      setAIProvider({ async generate() { return { parsedJson:{...base,...patch} }; } });
      const res = await request(app).post(path).attach('image',png,'photo.png');
      assert.equal(res.body.name ?? null, expected);
      if (!expected) assert.equal(res.body.model, null);
    }
  } finally { setAIProvider(original); }
});
