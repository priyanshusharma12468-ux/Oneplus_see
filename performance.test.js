import assert from 'node:assert/strict';
import test from 'node:test';
import {configure,quality,adapt,metrics} from './src/performance/engine.js';
import {openCamera,releaseStream} from './src/performance/camera.js';
import {schedule,coalesce} from './src/performance/scheduler.js';
import {setOwner} from './src/utils/identity.js';

globalThis.document=Object.assign(new EventTarget(),{hidden:false,documentElement:{dataset:{}}});
globalThis.screen={width:1080,height:1920};
globalThis.devicePixelRatio=1;
setOwner('test');

test('auto needs sustained slow frames and recovers gradually',()=>{
  configure({performance:'balanced'});
  assert.equal(quality().height,720);
  const sample=ms=>adapt({ms,max:2,busy:false});
  sample(33);sample(33);
  assert.equal(quality().fps,60);
  sample(33);
  assert.equal(quality().fps,30);
  for(let i=0;i<7;i++)sample(16);
  assert.equal(quality().fps,30);
  sample(16);
  assert.equal(quality().fps,60);
  configure({performance:'high'});
  assert.equal(quality().interval,500);
});
test('auto starts conservatively with data saver',()=>{
  Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}});
  configure({performance:'auto'});
  assert.equal(quality().height,480);
});
test('shared camera releases stale permission grants before next request',async()=>{
  let allow,stops=0,valid=true;
  const stream=()=>Object.assign(new EventTarget(),{getTracks:()=>[{stop:()=>stops++}]});
  let calls=0;
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
    getUserMedia:()=>++calls===1?new Promise(resolve=>{allow=resolve;}):stream()
  }});
  const first=openCamera({},()=>valid);
  await Promise.resolve();
  valid=false;
  const second=openCamera({},()=>true);
  assert.equal(calls,1);
  allow(stream());
  await assert.rejects(first,{name:'AbortError'});
  const next=await second;
  assert.equal(stops,1);
  assert.equal(metrics.streams,1);
  releaseStream(next);
  releaseStream(next);
  assert.equal(metrics.streams,0);
});
test('foreground AI preempts live work and never overlaps it',async()=>{
  const events=[];
  const first=schedule(signal=>new Promise((resolve,reject)=>{
    events.push('start');
    signal.addEventListener('abort',()=>{events.push('abort');reject(signal.reason);});
  }),undefined,true);
  const second=schedule(()=>events.push('photo'));
  await assert.rejects(first,{name:'AbortError'});
  await second;
  assert.deepEqual(events,['start','abort','photo']);
  assert.equal(metrics.ai,0);
});
test('visibility cancels live work, queued work cannot cross owners',async()=>{
  const task=schedule(signal=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason));
  }),undefined,true);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  await assert.rejects(task,{name:'AbortError'});
  document.hidden=false;
  const one=schedule(()=>Promise.resolve());
  const two=schedule(()=>assert.fail('stale task'));
  setOwner('bob');
  await assert.rejects(one,{name:'AbortError'});
  await assert.rejects(two,{name:'AbortError'});
});
test('pending GETs coalesce only within the same identity',async()=>{
  let calls=0;
  const run=()=>++calls;
  const a=coalesce('/test',run);
  assert.equal(a,coalesce('/test',run));
  await a;
  setOwner('other');
  await coalesce('/test',run);
  assert.equal(calls,2);
});
