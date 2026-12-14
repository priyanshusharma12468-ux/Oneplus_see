import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';

Object.assign(process.env,{
  KAGGLE_USERNAME:'testowner', KAGGLE_API_TOKEN:'private-test-token',
  SUPABASE_URL:'https://testproject.supabase.co', SUPABASE_ANON_KEY:'public-test-key',
  SUPABASE_SERVICE_ROLE_KEY:'private-storage-key'
});
const {createApp}=await import('../src/app.js');
const {makeNotebook}=await import('../src/services/kaggle.js');
const api='/api/seethrough/mesh';

test('automatic notebook only consumes the supplied grid and delivers the assembled model',async()=>{
  const notebook=JSON.parse(await makeNotebook('https://example.org/input','https://example.org/output'));
  const code=notebook.cells.map(c=>Array.isArray(c.source)?c.source.join(''):c.source).join('\n');
  assert.match(code,/requests.get\("https:\/\/example.org\/input"/);
  assert.match(code,/requests.put\("https:\/\/example.org\/output"/);
  assert.match(code,/assert multi and not demo/);
  assert.doesNotMatch(code,/private-test-token|private-storage-key/);
});

test('ninth photo submission, queue, processing and binary return work independently of AI',async t=>{
  const app=createApp();
  const files=new Map();
  let state='QUEUED',kernel,overloaded=true;
  const json=data=>Response.json(data);
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const path=new URL(url).pathname;
    const data=typeof options.body==='string'?JSON.parse(options.body):null;
    if(path.endsWith('/SaveKernel')){
      if(overloaded)return Response.json({error:'Too many concurrent jobs'},{status:429});
      kernel=data;
      return json({ref:data.slug});
    }
    if(path.endsWith('/GetKernelSessionStatus')){
      assert.equal(data.userName+'/'+data.kernelSlug,kernel.slug);
      return json(state==='QUEUED'?{}:{status:state});
    }
    if(path.includes('/object/list/'))return json([...files.keys()].filter(n=>n.includes(data.search||'')).map(name=>({name,created_at:new Date().toISOString()})));
    if(path.includes('/object/upload/sign/'))return json({url:'/upload?token=temporary'});
    if(path.includes('/object/sign/'))return json({signedURL:'/input?token=temporary'});
    if(options.method==='DELETE'){
      for(const name of data.prefixes)files.delete(name);
      return json([]);
    }
    const name=path.split('/').at(-1);
    if(options.method==='POST'){
      if(files.has(name))return Response.json({statusCode:'409',error:'Duplicate',message:'Already exists'},{status:409});
      files.set(name,true);return json({Key:name});
    }
    if(files.has(name))return new Response(files.get(name));
    throw new Error('Unexpected request');
  });
  assert.equal((await request(app).get(api)).body.kaggle,true);
  const grid=Buffer.from([255,216,255,192,0,17,8,7,128,7,128,3,1,34,0,2,17,1,3,17,1,255,217]);
  const guest='a'.repeat(64);
  const submit=()=>request(app).post(api).set('X-Luminous-Guest',guest).field('partcrafter','auto').attach('image',grid,'views.jpg');
  const delayed=await submit();
  assert.equal(delayed.status,202);
  assert.equal(delayed.body.gpuIssue,'GPU_CAPACITY');
  assert.equal(delayed.body.retryMs,60000);
  assert.equal(files.size,0);
  overloaded=false;
  const reply=await submit();
  assert.equal(reply.status,202);
  const id=reply.body.job;
  const second=await request(app).post(api).set('X-Luminous-Guest',guest).field('partcrafter','auto').attach('image',grid,'views.jpg');
  assert.equal(second.status,202);
  assert.ok(second.body.retryMs>0);
  assert.equal(second.body.job,undefined);
  const bad=await request(app).post(api).set('X-Luminous-Guest',guest).field('partcrafter','auto')
    .attach('image',grid.subarray(0,12),'bad.jpg');
  assert.equal(bad.status,400);
  assert.match(id,/^[a-f0-9]{32}$/);
  assert.equal(kernel.isPrivate,true);
  assert.equal(kernel.enableGpu,true);
  assert.equal(kernel.enableInternet,true);
  assert.ok(!kernel.slug.includes(id));
  const name=[...files.keys()].find(n=>n.endsWith('.jpg')).slice(0,-4);
  const poll=(owner=guest)=>request(app).get(api+'/'+id+'?provider=kaggle').set('X-Luminous-Guest',owner);
  assert.equal((await poll()).body.stage,'queued');
  state='RUNNING';
  assert.equal((await poll()).body.stage,'running');
  files.set(name+'.glb',Buffer.from('not a model'));
  assert.equal((await poll()).status,422);
  const glb=Buffer.alloc(24);
  glb.write('glTF');glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);
  files.set(name+'.glb',glb);
  const result=await poll();
  assert.equal(result.status,200);
  assert.match(result.type,/model\/gltf-binary/);
  assert.ok(!files.has(name+'.jpg'));
  assert.equal((await poll('b'.repeat(64))).status,422);
  assert.equal((await request(app).get(api+'/'+id+'?provider=kaggle')).status,401);
});
