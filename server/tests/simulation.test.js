import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { GeminiAIProvider, getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';
import { config } from '../src/config/env.js';

const app = createApp();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const path = '/api/simulation';

test('object suggestions exclude malformed coordinates', async t => {
  const old = getAIProvider();
  t.after(()=>setAIProvider(old));
  const valid = { name:'Wall', outline:[[0,0],[650,0],[650,700],[0,700]] };
  setAIProvider({ generate:async () => ({ parsedJson:{regions:[valid,{name:'Bad',outline:[[-1,2]]}]} }) });
  const res = await request(app).post(path+'/regions').attach('image',png,'room.png');
  assert.equal(res.status,200);
  assert.deepEqual(res.body.regions,[valid]);
});

test('editing sends the source, mask, optional reference and settings to the image model', async t => {
  const old = getAIProvider();
  t.after(()=>setAIProvider(old));
  const provider = new GeminiAIProvider('test-api-key');
  let params;
  provider.client.models.generateContent = async input => {
    params = input;
    return { candidates:[{ content:{ parts:[{text:'result'},{inlineData:{data:png.toString('base64')}}] } }] };
  };
  setAIProvider(provider);
  const res = await request(app).post(path)
    .field('instruction','Add a sofa').field('colour','#102030').field('size','180cm').field('material','Leather')
    .attach('image',png,'room.png').attach('mask',png,'mask.png').attach('reference',png,'sofa.png');
  assert.equal(res.status,200);
  assert.equal(params.model,config.GEMINI_IMAGE_MODEL);
  assert.equal(params.contents[0].parts.length,4);
  assert.match(params.contents[0].parts.at(-1).text,/Add a sofa.*#102030.*Leather.*180cm/);
  assert.equal(res.headers['cache-control'],'no-store');
  assert.equal(res.type,'image/png');
  assert.deepEqual(res.body,png);
});

test('rejects missing mask, invalid instruction and text-only outputs', async t => {
  const old = getAIProvider();
  t.after(()=>setAIProvider(old));
  const provider = new GeminiAIProvider('test-api-key');
  provider.client.models.generateContent=async()=>({candidates:[{content:{parts:[{text:'No image'}]}}]});
  setAIProvider(provider);
  const edit=()=>request(app).post(path).attach('image',png,'source.png');
  assert.equal((await edit().field('instruction','blue')).status,400);
  assert.equal((await edit().field('instruction','  ').attach('mask',png,'mask.png')).status,400);
  const res=await edit().field('instruction','blue').attach('mask',png,'mask.png');
  assert.equal(res.status,422);
  assert.equal(res.body.error.code,'NO_RENDER');
});
