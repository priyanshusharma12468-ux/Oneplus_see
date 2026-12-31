import test from 'node:test';
import assert from 'node:assert/strict';
import {androidFetch} from './src/services/androidApi.js';
import {withScanContext} from './src/services/chatService.js';

test('guest follow-up uses bounded text without sending another photo or unrelated fields',()=>{
  const scan={title:'Monstera',summary:'green'.repeat(600),imageUrl:'privatePhoto',prompt:'privateQuestion'};
  const message=withScanContext('What is this?',scan);
  assert.match(message,/Monstera/);
  assert.match(message,/What is this\?$/);
  assert.doesNotMatch(message,/privatePhoto|privateQuestion/);
  assert.ok(message.length<=4000);
  assert.equal(withScanContext('Hello',null),'Hello');
});

const base='https://osee-ai-jade.vercel.app';
test('Android only sends requests to the configured first-party API',async()=>{
  for(const url of ['https://example.com/api/scan',base+'/assets/test',base+'/api/../other']){
    await assert.rejects(androidFetch(url,{},{}),/Invalid API destination/);
  }
});

test('Android preserves status, quota and streamed binary bodies',async()=>{
  const api={async stream(req,reply){
    assert.equal(req.path,'/api/guest?check=1');
    assert.equal(req.headers['x-request-id'],'fixture');
    reply({status:403,headers:{'X-Luminous-Usage':'2,1'}});
    reply({data:'AP8='});
    reply({data:'Aw=='});
    reply({done:true});
  }};
  const res=await androidFetch(base+'/api/guest?check=1',{headers:{'X-Request-Id':'fixture'}},api);
  assert.equal(res.status,403);
  assert.equal(res.headers.get('X-Luminous-Usage'),'2,1');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[0,255,3]);
});

test('cancelling a stream interrupts the native request',async()=>{
  const controller=new AbortController();
  let id,cancelled;
  const res=await androidFetch(base+'/api/scan',{signal:controller.signal},{
    async stream(req,reply){id=req.id;reply({status:200})},
    async cancel(req){cancelled=req.id}
  });
  const body=res.text();
  controller.abort();
  await assert.rejects(body,{name:'AbortError'});
  assert.equal(cancelled,id);
});
