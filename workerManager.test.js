import test from 'node:test';
import assert from 'node:assert/strict';
import {expose} from 'comlink';
import {createWorkerManager} from './src/performance/workerManager.js';
import {metrics} from './src/performance/engine.js';

// Exercise real Comlink serialization without depending on browser canvas APIs.
function channel(){
  const {port1,port2}=new MessageChannel();
  expose({
    echo:value=>value,
    hang:()=>new Promise(()=>{}),
    fail:()=>{throw Error('decoder unavailable');}
  },port2);
  port1.terminate=()=>{port1.close();port2.close();};
  return port1;
}

test('worker starts lazily, reuses one channel and closes on idle',async t=>{
  let starts=0;
  const pool=createWorkerManager(()=>{starts++;return channel();},{idleMs:15});
  t.after(pool.dispose);
  assert.equal(starts,0);
  assert.deepEqual(await Promise.all([1,2,3].map(n=>pool.run(api=>api.echo(n)))),[1,2,3]);
  assert.equal(starts,1);
  assert.equal(metrics.workers,1);
  await new Promise(resolve=>setTimeout(resolve,45));
  assert.equal(metrics.workers,0);
});

test('bounded queue discards cancelled work and recovers after active abort',async t=>{
  const pool=createWorkerManager(channel,{capacity:1});
  t.after(pool.dispose);
  const first=new AbortController(),second=new AbortController();
  const pending=pool.run(api=>api.hang(),first.signal);
  const queued=pool.run(api=>api.echo(2),second.signal);
  assert.equal(await pool.run(api=>api.echo(3)),null);
  second.abort();
  assert.equal(await queued,null);
  const next=pool.run(api=>api.echo(4));
  first.abort();
  assert.equal(await pending,null);
  assert.equal(await next,4);
  pool.dispose();
  assert.equal(metrics.workers,0);
});

test('failure, timeout, unsupported workers and disposal all settle callers',async()=>{
  for(const method of ['fail','hang']){
    const pool=createWorkerManager(channel,{timeoutMs:100});
    assert.equal(await pool.run(api=>api[method]()),null);
    assert.equal(metrics.workers,0);
  }
  const blocked=createWorkerManager(()=>{throw Error('blocked');});
  assert.equal(await blocked.run(api=>api.echo(1)),null);
  const pool=createWorkerManager(channel);
  const calls=[pool.run(api=>api.hang()),pool.run(api=>api.echo(2))];
  pool.dispose();
  assert.deepEqual(await Promise.all(calls),[null,null]);
  assert.equal(metrics.workers,0);
});
