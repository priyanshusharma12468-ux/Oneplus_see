import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {createHash,randomUUID} from 'node:crypto';
import {createApp} from '../src/app.js';
import {memoryStore as db} from '../src/services/memoryStore.service.js';
import {expires,mark,sweep,generation,week,scheduleRetention} from '../src/services/retention.js';

const now=Date.parse('2026-01-01T00:00:00Z');
const old=new Date(now-week).toISOString();
function scan(){
 const row={id:randomUUID(),createdAt:old,status:'completed',imageData:'inline'};
 db.scans.set(row.id,row);return row;
}
test.beforeEach(()=>{for(const table of Object.values(db))table.clear()});
test('seven days, independent protections and a full grace period on release',()=>{
 const a=scan(),b=scan(),c=scan();
 mark(b,'saved',true,now);mark(b,'liked',true,now);mark(c,'filed',true,now);
 assert.equal(sweep(now-1).scans,0);
 assert.equal(sweep(now).scans,1);
 assert.equal(db.scans.has(a.id),false);
 mark(b,'saved',false,now);
 assert.equal(expires(b),null);
 mark(b,'liked',false,now+123);
 assert.equal(sweep(now+week).scans,0);
 assert.equal(sweep(now+week+123).scans,1);
 assert.equal(db.scans.has(c.id),true);
});
test('pinned chat and active generation retain all message attachments',()=>{
 const a=scan(),b=scan();
 const c={id:'chat',scan_id:a.id,updated_at:old};
 db.conversations.set(c.id,c);db.messages.set(c.id,[{attachment_scan_id:b.id}]);
 const release=generation(c.id);
 assert.deepEqual(sweep(now),{chats:0,scans:0});release();
 mark(c,'important',true,now);
 assert.deepEqual(sweep(now),{chats:0,scans:0});
 mark(c,'important',false,now);
 assert.deepEqual(sweep(now+week),{chats:1,scans:2});
 assert.equal(db.messages.size,0);
});
test('server interval runs without a page visit',t=>{
 t.mock.timers.enable({apis:['setInterval','Date'],now});
 const timer=scheduleRetention();scan();
 t.mock.timers.tick(900000);
 assert.equal(db.scans.size,0);clearInterval(timer);
});
test('two clients, ownership, stale writes and both save/cleanup orderings',async()=>{
 const app=createApp(),row=scan();
 const guest='d'.repeat(64);
 row.userId='guest:'+createHash('sha256').update(guest).digest('hex');
 const change=(key,revision=0)=>request(app).post('/api/library/scan/'+row.id).set('X-Luminous-Guest',key).send({bucket:'liked',value:true,revision});
 assert.equal((await change('e'.repeat(64))).status,404);
 assert.equal((await change(guest)).status,200);
 assert.equal((await change(guest)).status,409);
 sweep(now);
 const result=await request(app).get('/api/scans').set('X-Luminous-Guest',guest);
 assert.equal(result.body.scans[0].flags.liked,true);
 mark(row,'liked',false,now);sweep(now+week);
 assert.equal((await change(guest,2)).status,404);
 assert.equal(db.scans.size,0);
});
