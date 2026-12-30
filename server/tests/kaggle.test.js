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
  const notebook=JSON.parse(await makeNotebook());
  const code=notebook.cells.map(c=>Array.isArray(c.source)?c.source.join(''):c.source).join('\n');
  assert.match(code,/Missing private views.jpg/);
  assert.match(code,/Luminous\.glb/);
  assert.doesNotMatch(code,/Scan expired|requests\.put|supabase\.co/);
  assert.doesNotMatch(code,/private-test-token|private-storage-key/);
});

test('ninth photo submission, queue, processing and binary return work independently of AI',async t=>{
  const app=createApp();
  const {getSupabasePublic}=await import('../src/config/supabase.js');
  t.mock.method(getSupabasePublic().auth,'getUser',async id=>({data:{user:{id}}}));
  const files=new Map();
  let state='QUEUED',kernel,overloaded=true;
  const json=data=>Response.json(data);
  let datasetRef,output,removed=0,attached=false;
  let datasetStatus='READY';
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const {pathname:path,hostname}=new URL(url);
    if(hostname==='www.googleapis.com'){
      assert.equal(options.method,'PUT');
      assert.equal(options.headers.Authorization,undefined);
      assert.equal(options.body.length,grid.length);
      return new Response();
    }
    if(hostname==='www.kaggleusercontent.com'){
      assert.equal(options.headers?.Authorization,undefined);
      return new Response(output);
    }
    const data=typeof options.body==='string'?JSON.parse(options.body):null;
    if(path.endsWith('/StartBlobUpload')){
      assert.equal(data.name,'views.jpg');
      return json({token:'fake-upload-token',createUrl:'https://www.googleapis.com/upload'});
    }
    if(path.endsWith('/CreateDataset')){
      assert.equal(data.isPrivate,true);
      assert.equal(data.files[0].token,'fake-upload-token');
      datasetRef=data.ownerSlug+'/'+data.slug;
      return json({status:'Ok'});
    }
    if(path.endsWith('/GetDatasetStatus'))return json({status:datasetStatus});
    if(path.endsWith('/GetDataset'))return json({ref:datasetRef,isPrivate:true});
    if(path.endsWith('/DeleteDataset')){
      assert.equal(data.ownerSlug+'/'+data.datasetSlug,datasetRef);
      removed++;
      return json({});
    }
    if(path.endsWith('/DownloadKernelOutput')){
      assert.equal(data.filePath,'Luminous.glb');
      return new Response(null,{status:302,headers:{Location:'https://www.kaggleusercontent.com/model'}});
    }
    if(path.endsWith('/SaveKernel')){
      assert.deepEqual(data.datasetDataSources,[datasetRef]);
      attached=true;
      if(overloaded)return Response.json({error:'Too many concurrent jobs'},{status:429});
      kernel=data;
      return json({ref:data.slug});
    }
    if(path.endsWith('/GetKernelSessionStatus')){
      assert.equal(data.userName+'/'+data.kernelSlug,kernel.slug);
      return json(state==='QUEUED'?{}:{status:state});
    }
    if(path.includes('/object/list/'))return json([...files.keys()].filter(n=>n.includes(data.search||'')).map(name=>({name,created_at:new Date(Date.now()-2*60*60*1000).toISOString()})));

    if(options.method==='DELETE'){
      for(const name of data.prefixes)files.delete(name);
      return json([]);
    }
    const name=path.split('/').at(-1);
    if(options.method==='POST'){
      if(files.has(name))return Response.json({statusCode:'409',error:'Duplicate',message:'Already exists'},{status:409});
      files.set(name,name.endsWith('.glb')?output:true);return json({Key:name});
    }
    if(files.has(name))return new Response(files.get(name));
    throw new Error('Unexpected request');
  });
  assert.equal((await request(app).get(api)).body.kaggle,true);
  const grid=Buffer.from([255,216,255,192,0,17,8,7,128,7,128,3,1,34,0,2,17,1,3,17,1,255,217]);
  const guest='a'.repeat(64);
  const submit=()=>request(app).post(api).set('Authorization','Bearer '+guest).field('partcrafter','auto').attach('image',grid,'views.jpg');
  const delayed=await submit();
  assert.equal(delayed.status,202);
  assert.equal(delayed.body.gpuIssue,'GPU_CAPACITY');
  assert.equal(delayed.body.retryMs,60000);
  assert.equal(files.size,0);
  overloaded=false;
  const reply=await submit();
  assert.equal(reply.status,202);
  const id=reply.body.job;
  const second=await request(app).post(api).set('Authorization','Bearer '+guest).field('partcrafter','auto').attach('image',grid,'views.jpg');
  assert.equal(second.status,202);
  assert.ok(second.body.retryMs>0);
  assert.equal(second.body.job,undefined);
  const bad=await request(app).post(api).set('Authorization','Bearer '+guest).field('partcrafter','auto')
    .attach('image',grid.subarray(0,12),'bad.jpg');
  assert.equal(bad.status,400);
  assert.match(id,/^[a-f0-9]{32}$/);
  assert.equal(kernel.isPrivate,true);
  assert.equal(kernel.enableGpu,true);
  assert.equal(kernel.enableInternet,true);
  assert.ok(!kernel.slug.includes(id));
  assert.equal(attached,true);
  assert.equal(removed,1);
  const name=[...files.keys()].find(n=>/^[a-f0-9]{32}\.json$/.test(n)).slice(0,-5);
  const poll=(owner=guest)=>request(app).get(api+'/'+id+'?provider=kaggle').set('Authorization','Bearer '+owner);
  assert.equal((await poll()).body.stage,'queued');
  state='RUNNING';
  assert.equal((await poll()).body.stage,'running');
  state='UNEXPECTED';
  assert.equal((await poll()).status,503);
  state='COMPLETE';
  output=Buffer.from('not a model');
  assert.equal((await poll()).status,422);
  const glb=Buffer.alloc(24);
  glb.write('glTF');glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);
  output=glb;
  const result=await poll();
  assert.equal(result.status,200);
  assert.match(result.type,/model\/gltf-binary/);
  assert.equal(removed,2);
  assert.ok(!files.has(name+'.json'));
  assert.ok(files.has(name+'.glb'));
  assert.equal((await poll()).status,200);
  assert.equal((await poll('b'.repeat(64))).status,422);
  assert.equal((await request(app).get(api+'/'+id+'?provider=kaggle')).status,401);

  files.clear();
  datasetStatus='FAILED';
  attached=false;
  const rejected=await submit();
  assert.equal(rejected.body.gpuIssue,'GPU_STORAGE');
  assert.equal(attached,false);
  assert.equal(files.size,0);
  datasetStatus='READY';
  for(const [status,code] of [['ERROR','GPU_FAILED'],['CANCEL_ACKNOWLEDGED','GPU_CANCELLED']]){
    files.clear();
    const accepted=await submit();
    state=status;
    const before=removed;
    const failure=await request(app).get(api+'/'+accepted.body.job+'?provider=kaggle').set('Authorization','Bearer '+guest);
    assert.equal(failure.status,422);
    assert.equal(failure.body.error.code,code);
    assert.equal(removed,before+1);
  }
});
