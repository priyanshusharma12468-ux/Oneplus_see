import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';
test('multi-view analysis validates geometry before returning an assembly', async()=>{
  const previous=getAIProvider(),app=createApp();
  const input={name:'Cup',ratio:1,material:'Clay',evidence:'Rounded rim',parts:[],
    profiles:Array.from({length:9},()=>Array(8).fill(.5)),top:Array(8).fill(.5)};
  const run=()=>request(app).post('/api/seethrough/mesh').attach('image',Buffer.from([137,80,78,71,13,10,26,10,0,0,0,1]),'grid.png');
  try{
    setAIProvider({generate:async()=>({parsedJson:input})});
    const valid=await run();
    assert.equal(valid.status,200);
    assert.equal(valid.body.job,null);
    assert.equal(valid.body.model.name,'Cup');
    input.profiles[0][0]=-1;
    assert.equal((await run()).status,422);
  }finally{setAIProvider(previous);}
});
