import test from 'node:test';
import assert from 'node:assert/strict';
import {first,read,save,clean} from './src/guide/progress.js';
import {courses,steps,route} from './src/guide/steps.js';

test('offer once per identity and only to new accounts',()=>{
  const user={id:'local:1',isLocal:true,created_at:new Date().toISOString()};
  assert.ok(first(null,read(null)));
  save(null,{offered:true,skipped:true});
  assert.ok(!first(null,read(null)));
  assert.ok(first(user,read(user)));
  save(user,{offered:true,completed:true});
  assert.ok(!first(user,read(user)));
  assert.equal(read(null).completed,false);
  assert.equal(read(user).skipped,false);
  assert.ok(!first({created_at:'2020-01-01'},clean()));
  assert.ok(first({created_at:new Date().toISOString()},clean()));
});
test('progress retains flags and identifiers only',()=>{
  const state=clean({started:true,done:['buy','buy','/attack'],last:'camera',paused:'library',course:'core',draft:'private',name:'private'});
  assert.equal(state.paused,'library');
  assert.deepEqual(state.done,['buy']);
  assert.ok(!JSON.stringify(state).includes('private'));
  assert.ok(!first(null,state));
});
test('all steps use registered lesson ids and internal destinations',()=>{
  assert.deepEqual(courses.core,['camera','ai-search','buy','compare','library','personalization']);
  for(const [name,ids] of Object.entries(courses)){
    assert.equal(new Set(ids).size,ids.length);
    for(const id of ids){
      assert.match(steps[id].live,/^\/[a-z]/);
      assert.equal(route(name,id),'/guide/'+name+'/'+id);
    }
  }
});
