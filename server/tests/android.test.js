import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import {readFile} from 'node:fs/promises';
import {summarize} from '../../src/performance/scanMetrics.js';
Object.assign(process.env,{NODE_ENV:'production',SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'test',LUMINOUS_LIBRARY_DB:'false',PUBLIC_AI_RATE_LIMIT_MAX_REQUESTS:'150'});
const {createApp}=await import('../src/app.js');
const {getSupabasePublic}=await import('../src/config/supabase.js');
const {orchestrator}=await import('../src/orchestrator/orchestrator.js');
const origin='https://localhost';
test('Android origin allows credentialed API and folder PUT with secure guest cookie',async()=>{
  const app=createApp();
  app.locals.guestRpc=async()=>({data:{chats:0,scans:0}});
  await request(app).options('/api/library-folders').set('Origin',origin).expect(204)
    .expect('Access-Control-Allow-Origin',origin).expect('Access-Control-Allow-Methods',/PUT/);
  await request(app).options('/api/scan').set('Origin','https://localhost.invalid').expect(403);
  const r=await request(app).get('/api/guest').set('Origin',origin).expect(200);
  assert.match(r.headers['set-cookie'][0],/HttpOnly; Secure; SameSite=None/);
});

test('local multipart scan transport benchmark with mocked AI and auth',async t=>{
  const app=createApp();
  t.mock.method(getSupabasePublic().auth,'getUser',async()=>({data:{user:{id:'test-account'}}}));
  t.mock.method(orchestrator,'analyzeImage',async()=>({result:{title:'Test',summary:'Fixture'},logs:[]}));
  const rows=[];
  const files=await Promise.all(['camera','balanced','space','data','help'].map(name=>readFile(new URL('../../public/settings/'+name+'.png',import.meta.url))));
  for(let i=0;i<100;i++){
    const start=performance.now();
    const response=await request(app).post('/api/scan').set('Origin',origin).set('Authorization','Bearer mock')
      .field('mode','auto').attach('image',files[i%files.length],'test.png').expect(201);
    assert.ok(response.body.scanId);
    rows.push({status:'ok',total:performance.now()-start});
  }
  console.log('Mock transport',JSON.stringify(summarize(rows)));
});
