import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {randomUUID} from 'node:crypto';

process.env.SUPABASE_URL='https://unit-test.supabase.co';
process.env.SUPABASE_ANON_KEY='test-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY='test-server';
process.env.DB_BYPASS='true';
// These account fixtures live in memory regardless of the developer's server settings.
process.env.LUMINOUS_LIBRARY_DB='false';
const {createApp}=await import('../src/app.js');
const {getSupabasePublic,getSupabaseAdmin}=await import('../src/config/supabase.js');
const {memoryStore}=await import('../src/services/memoryStore.service.js');
const {scanRequestBodySchema,explanationGuidance}=await import('../src/schemas/scan.schema.js');
const app=createApp();

test('hosted signup accepts public config aliases and requires a server-only secret',async()=>{
  const {loadConfig}=await import('../src/config/env.js');
  const publicSettings={VITE_SUPABASE_URL:'https://unit-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'test-public'};
  assert.equal(loadConfig(publicSettings).isSupabaseConfigured,false);
  assert.equal(loadConfig({...publicSettings,VITE_SUPABASE_SERVICE_ROLE_KEY:'unsafe'}).isSupabaseConfigured,false);
  const settings=loadConfig({...publicSettings,SUPABASE_SECRET_KEY:'server-only'});
  assert.equal(settings.isSupabaseConfigured,true);
  assert.equal(settings.SUPABASE_ANON_KEY,'test-public');
  assert.equal(settings.SUPABASE_SERVICE_ROLE_KEY,'server-only');
});

test('case-insensitive IDs accept punctuation, reject duplicates and require a password',async t=>{
  const accounts=new Map();
  t.mock.method(getSupabaseAdmin().auth.admin,'createUser',async values=>{
    if(accounts.has(values.email)) return {error:{code:'email_exists'}};
    accounts.set(values.email,values);
    return {error:null};
  });
  t.mock.method(getSupabasePublic().auth,'signInWithPassword',async ({email,password})=>{
    const account=accounts.get(email);
    if(!account || password!==account.password) return {error:{}};
    return {data:{user:{id:randomUUID(),app_metadata:account.app_metadata},session:{access_token:'test'}}};
  });
  const body={username:'Priya_24!',password:'test-only-123'};
  const signup=await request(app).post('/api/auth/signup').send(body);
  assert.equal(signup.status,201);
  assert.equal(signup.body.user.app_metadata.luminous_id,'priya_24!');
  const lower={...body,username:'priya_24!'};
  await request(app).post('/api/auth/signup').send(lower).expect(409);
  await request(app).post('/api/auth/signin').send(lower).expect(200);
  await request(app).post('/api/auth/signin').send({...lower,password:'incorrect'}).expect(401);
  await request(app).post('/api/auth/signup').send({...body,username:'###'}).expect(400);
});
test('two verified users cannot read, save, chat about or delete each other’s private items',async t=>{
  const alice=randomUUID(),bob=randomUUID(),scanId=randomUUID(),chatId=randomUUID(),savedId=randomUUID();
  t.mock.method(getSupabasePublic().auth,'getUser',async token=>({data:{user:{id:token==='owner'?alice:bob}}}));
  memoryStore.scans.set(scanId,{id:scanId,userId:alice,result:{title:'Owner only'}});
  memoryStore.savedItems.set(savedId,{id:savedId,user_id:alice,scan_id:scanId});
  memoryStore.conversations.set(chatId,{id:chatId,user_id:alice});
  const other={Authorization:'Bearer other'};
  const owner={Authorization:'Bearer owner'};
  const list=await request(app).get('/api/scans').set(other).expect(200);
  assert.deepEqual(list.body.scans,[]);
  await request(app).get('/api/scans/'+scanId).set(other).expect(404);
  await request(app).post('/api/saved').set(other).send({scanId}).expect(404);
  await request(app).delete('/api/saved/'+savedId).set(other).expect(404);
  await request(app).delete('/api/scans/'+scanId).set(other).expect(404);
  await request(app).get('/api/chat/conversations/'+chatId).set(other).expect(404);
  await request(app).get('/api/scans/'+scanId).set('X-Luminous-Guest','a'.repeat(64)).expect(404);
  await request(app).get('/api/scans/'+scanId).set(owner).expect(200);
  await request(app).delete('/api/scans/'+scanId).set(owner).expect(200);
  assert.equal(memoryStore.savedItems.has(savedId),false);
});
test('interests and style are allowlisted and separate from the user question',()=>{
  const settings=scanRequestBodySchema.parse({interests:'Technology,Shopping',explanationStyle:'technical'});
  const guidance=explanationGuidance(settings);
  assert.match(guidance,/hardware/);
  assert.match(guidance,/alternatives/);
  assert.match(guidance,/technical/);
  assert.equal(settings.prompt,'');
  assert.equal(scanRequestBodySchema.safeParse({interests:'other'}).success,false);
});
