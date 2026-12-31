import test from 'node:test';
import assert from 'node:assert/strict';
import {messages,deck} from './src/performance/thinking.js';
import {recover,waitOnline} from './src/performance/recovery.js';
import {summarize} from './src/performance/scanMetrics.js';
import {inspectPixels} from './src/performance/imageQuality.js';
import {fingerprint} from './src/performance/cache.js';

test('unique messages, medical exclusions and connection phases',()=>{
  const all=Object.values(messages).flat();
  assert.ok(all.length>=100);
  assert.equal(new Set(all).size,all.length);
  const next=deck();
  const lines=Array.from({length:24},()=>next('medical device'));
  assert.equal(new Set(lines).size,24);
  assert.ok(lines.every(m=>messages.general.includes(m)));
  assert.equal(next('medical'),null);
  assert.ok(messages.offline.includes(next('','offline')));
  assert.ok(messages.retry.includes(next('','retry')));
});
test('permanent failures and lost POSTs are not replayed',async()=>{
  for(const status of [0,400,401,403,422,502]){
    let calls=0;
    await assert.rejects(recover(()=>{calls++;throw Object.assign(Error('failed'),{status})},new AbortController().signal,null,{}));
    assert.equal(calls,1);
  }
});
test('explicit throttle retries once then succeeds',async()=>{
  const row={retries:0};
  const value=await recover(()=>{
    if(!row.retries)throw Object.assign(Error('limited'),{status:429,code:'RATE_LIMIT_EXCEEDED'});
    return 'ok';
  },new AbortController().signal,null,row);
  assert.equal(value,'ok');
  assert.equal(row.retries,1);
});
test('offline resumes once or cancels',async t=>{
  const events=new EventTarget();
  Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
  t.after(()=>delete navigator.onLine);
  Object.defineProperty(globalThis,'window',{configurable:true,value:events});
  t.after(()=>delete globalThis.window);
  const c=new AbortController();
  const pending=waitOnline(c.signal);
  events.dispatchEvent(new Event('online'));
  await pending;
  const cancelled=waitOnline(c.signal);
  c.abort();
  await assert.rejects(cancelled,{name:'AbortError'});
});
test('image heuristics and exact byte fingerprinting',async()=>{
  assert.match(inspectPixels(new Uint8Array(64),4),/Low light/);
  assert.match(inspectPixels(new Uint8Array(64).fill(100),4),/focus/);
  assert.notEqual(await fingerprint(['a',new Uint8Array([1])]),await fingerprint(['a',new Uint8Array([2])]));
});
test('sanitized latency distributions omit cancellations',()=>{
  const stats=summarize([{status:'ok',total:20,hit:true},{status:'error',total:10},{status:'cancelled',total:90}]);
  assert.equal(stats.total.median,15);
  assert.equal(stats.total.p95,20);
  assert.equal(stats.cacheHitRate,.5);
});
