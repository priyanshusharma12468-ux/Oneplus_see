import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import {deliverApk, apkMime} from '../src/routes/apk.js';
import {clientChecks} from '../src/routes/releases.js';
import express from 'express';

const hash = 'a'.repeat(64);
function fixture(rows) {
  const filters = [];
  const db = {
    from(){return this}, select(){return this},
    eq(...args){filters.push(args);return this},
    not(...args){filters.push(args);return this},
    in(...args){filters.push(args);return this},
    limit(){return {data:rows}},
  };
  const res = new Writable({write(chunk, _, done){ this.content = String(chunk); done(); }});
  res.set = (headers) => {res.headers=headers};
  res.sendStatus = status => {res.status=status};
  return {db, filters, res};
}
test('APK delivery requires verified active releases and an exact digest', async () => {
  for (const [id,rows] of [['../file', [{bytes:3}]], [hash, []]]) {
    const {db,res}=fixture(rows);
    await deliverApk({params:{hash:id}},res,db,()=>assert.fail('no access'));
    assert.equal(res.status,404);
  }
  const {db,res,filters}=fixture([{bytes:3}]);
  await deliverApk({params:{hash}},res,db,async id=>{
    assert.equal(id,hash);
    return new Response('apk',{headers:{'content-length':'3'}});
  });
  assert.deepEqual(filters,[['sha256',hash],['verified_at','is',null],['app_releases.platform','android'],
    ['app_releases.provider','direct'],['app_releases.status',['rolling','stable']]]);
  assert.equal(res.headers['Content-Type'],apkMime);
  assert.equal(res.content,'apk');
});
test('APK download rejects unexpected storage length',async()=>{
  const {db,res}=fixture([{bytes:5}]);
  await deliverApk({params:{hash}},res,db,async()=>new Response('apk',{headers:{'content-length':'3'}}));
  assert.equal(res.status,502);
});
test('stable check router denies missing identity, malformed checks and admin commands',async t=>{
  const app=express();
  app.use(express.json(),clientChecks);
  app.use((err,req,res,next)=>res.headersSent ? next(err) : res.sendStatus(err.statusCode || err.status || 500));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  for(const [path,guest,status] of [['/check',false,401],['/check',true,400],['/',true,404]]){
    const response=await fetch('http://127.0.0.1:'+server.address().port+path,{
      method:'POST',headers:{'Content-Type':'application/json',...(guest?{'X-Luminous-Guest':hash}:{})},body:'{}'});
    assert.equal(response.status,status);
  }
});
