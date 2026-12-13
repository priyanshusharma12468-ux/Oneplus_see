import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { GeminiAIProvider, getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';
import { config } from '../src/config/env.js';

// Keep the Gemini path deterministic when a developer has enabled OpenAI locally.
const originalKey=config.SIMULATION_OPENAI_API_KEY;
config.SIMULATION_OPENAI_API_KEY='';
test.after(()=>{config.SIMULATION_OPENAI_API_KEY=originalKey;});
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

test('OpenAI edits use a dedicated key, native mask and reference without exposing credentials',async t=>{
  const oldKey=config.SIMULATION_OPENAI_API_KEY;
  const oldFetch=globalThis.fetch;
  const old=getAIProvider();
  t.after(()=>{config.SIMULATION_OPENAI_API_KEY=oldKey;globalThis.fetch=oldFetch;setAIProvider(old);});
  config.SIMULATION_OPENAI_API_KEY='test-only';
  let geminiCalls=0;
  setAIProvider({generate:async()=>{geminiCalls++;return {parsedJson:{regions:[]}};}});
  const info=await request(app).get(path+'/provider');
  assert.deepEqual(info.body,{success:true,provider:'openai'});
  const regions=await request(app).post(path+'/regions').attach('image',png,'scan.png');
  assert.equal(regions.status,200);
  assert.equal(geminiCalls,1);
  let input;
  globalThis.fetch=async (url,opts)=>{
    input={url,...opts};
    return Response.json({data:[{b64_json:png.toString('base64')}]});
  };
  const edit=()=>request(app).post(path).field('provider','openai').field('instruction','Use this finish')
    .attach('image',png,'scan.png').attach('mask',png,'selection.png');
  const res=await edit().attach('reference',png,'reference.png');
  assert.equal(res.status,200);
  assert.deepEqual(res.body,png);
  assert.equal(input.url,'https://api.openai.com/v1/images/edits');
  assert.equal(input.headers.Authorization,'Bearer test-only');
  assert.equal(input.body.getAll('image[]').length,2);
  assert.equal(input.body.get('mask').type,'image/png');
  assert.match(input.body.get('prompt'),/transparent area/);
  globalThis.fetch=async()=>new Response('',{status:429});
  assert.equal((await edit()).body.error.code,'EDIT_LIMIT');
  const mismatch=Buffer.from(png);
  mismatch.writeUInt32BE(2,16);
  const bad=await request(app).post(path).field('provider','openai').field('instruction','Test')
    .attach('image',png,'scan.png').attach('mask',mismatch,'mask.png');
  assert.equal(bad.body.error.code,'INVALID_MASK');
  config.SIMULATION_OPENAI_API_KEY='';
  assert.equal((await edit()).body.error.code,'EDITOR_CHANGED');
});
