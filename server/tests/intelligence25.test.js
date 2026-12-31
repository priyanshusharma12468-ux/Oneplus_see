import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {routeRequest,scanEvidence} from '../src/orchestrator/intelligence.js';
import {focusedObject,planOutput} from '../../shared/output.js';
import {memoryStore} from '../src/services/memoryStore.service.js';
import {aiController} from '../src/controllers/ai.controller.js';
import {orchestrator} from '../src/orchestrator/orchestrator.js';
import {chatRequestSchema} from '../src/schemas/chat.schema.js';
import {sceneChanged} from '../../src/live/frameGate.js';
import {refreshUsage,snapshot} from '../../src/services/guestAccess.js';
import {OcrAgent} from '../src/agents/ocrAgent.js';
import {GeminiAIProvider} from '../src/services/aiProvider.service.js';
import {logger} from '../src/utils/logger.js';
import {selectFollowUpAgents} from '../src/orchestrator/intentClassifier.js';

test('2.5 selects a task and limits context without sharing prior requests',()=>{
  for(const [prompt,task] of [['Compare these laptops','comparison'],['Translate this menu','translation'],
    ['repaint this wall','simulation'],['solve x=2','math'],['budget laptop','shopping'],
    ['Can I use this for coding?','followup'],['latest news','research']]){
    assert.equal(routeRequest(prompt).strategy.task,task);
  }
  const history=Array(30).fill({role:'user',content:'x'.repeat(5000)});
  assert.ok(routeRequest('continue','chat',{},history).history.map(x=>x.content).join('').length<=6000);
  assert.deepEqual(routeRequest('continue').history,[]);
  const evidence=scanEvidence({title:'Laptop',imageData:'private',details:[{value:'x'.repeat(50000)}]});
  assert.ok(!evidence.includes('private')&&evidence.length<1000);
});

const objects=[{label:'Laptop',description:'On left',box:[50,10,800,480]},
  {label:'Monitor',description:'On right',box:[20,520,900,980]}];
const output=planOutput('Identify this',{blocks:[{kind:'regions',title:'Desk',objects}]},{photo:true});
test('2.5 rejects duplicate regions and invalid indexes',()=>{
  assert.equal(focusedObject(output,0).label,'Laptop');
  assert.equal(focusedObject(output,2),null);
  assert.equal(focusedObject({...output,blocks:[{...output.blocks[0],objects:[objects[0],objects[0]]}]},0),null);
  assert.equal(chatRequestSchema.safeParse({objectIndex:'6'}).success,false);
});

test('2.5 reduces static frame uploads without losing changed views',()=>{
  const a=new Uint8ClampedArray(24*16*4);
  const b=a.map(()=>5);
  assert.equal(sceneChanged(null,a,0),true);
  assert.equal(sceneChanged(a,b,1000),false);
  assert.equal(sceneChanged(a,b,8000),true);
  b.fill(96,0,160);
  assert.equal(sceneChanged(a,b,1000),true);
});

test('2.5 handles unavailable or invalid guest responses without inventing usage',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:503}));
  await assert.rejects(refreshUsage(''),{code:'GUEST_UNAVAILABLE',status:503});
  fetch.mock.mockImplementation(async()=>new Response('<html>'));
  await assert.rejects(refreshUsage(''),{code:'GUEST_UNAVAILABLE'});
  assert.equal(snapshot(),undefined);
  fetch.mock.mockImplementation(async()=>Response.json({scans:1,chats:2}));
  await refreshUsage('');
  assert.deepEqual(snapshot(),{scans:1,chats:2});
});

test('2.5 keeps context separate from original and translated text',async()=>{
  const parsedJson={extractedText:'Sortie',translatedText:'Exit',meaning:'Marks the way out.'};
  const {data}=await new OcrAgent().execute({shared:{},translationTarget:'English'},{generate:async()=>({parsedJson})});
  assert.equal(data.extractedText,'Sortie');
  assert.equal(data.autoTranslation.translated,'Exit');
  assert.equal(data.autoTranslation.meaning,parsedJson.meaning);
  assert.deepEqual(selectFollowUpAgents({visionData:{category:'general',directAnswer:'Yes'}}),[]);
});

test('2.5 streaming metrics omit prompt, reply and image data',async t=>{
  const prior=process.env.LUMINOUS_AI_METRICS;
  t.after(()=>{if(prior===undefined)delete process.env.LUMINOUS_AI_METRICS;else process.env.LUMINOUS_AI_METRICS=prior;});
  process.env.LUMINOUS_AI_METRICS='true';
  const records=[];
  t.mock.method(logger,'info',(_,record)=>records.push(record));
  const provider=new GeminiAIProvider('');
  provider.client={models:{async *generateContentStream(input){
    assert.match(input.config.systemInstruction,/untrusted evidence/);
    yield {text:'private answer',usageMetadata:{promptTokenCount:5,candidatesTokenCount:3}};
  }}};
  await provider.generate({prompt:'private question',onText:()=>{},image:{mimeType:'image/jpeg',buffer:Buffer.from('photo')}});
  assert.equal(records[0].inputTokens,5);
  assert.ok(records[0].firstTokenMs>=0);
  assert.doesNotMatch(JSON.stringify(records),/private|photo|cGhvdG8/);
});

test('2.5 isolates selected objects, rejects stale regeneration and retains previous replies',async t=>{
  const scanId=randomUUID();
  memoryStore.scans.set(scanId,{id:scanId,userId:'owner',createdAt:new Date().toISOString(),result:{output}});
  t.mock.method(orchestrator,'runChat',async ({scanContext,history})=>({
    reply:scanContext.focus.label+' '+history.length,logEntry:{}
  }));
  const chat=(body,id='owner')=>aiController.chat({body:{message:'Explain',...body},user:{id}},
    {status(){return this;},json(result){return result;}},err=>{throw err;});
  const a=await chat({scanId,objectIndex:0});
  const b=await chat({scanId,objectIndex:1});
  assert.notEqual(a.conversationId,b.conversationId);
  assert.equal(b.assistantMessage.content,'Monitor 0');
  const thread={conversationId:a.conversationId};
  await assert.rejects(chat(thread,'other'),{statusCode:404});
  await assert.rejects(chat({...thread,objectIndex:1}),{statusCode:409});
  await assert.rejects(chat({scanId,objectIndex:4}),{statusCode:400});
  const regen={...thread,regenerate:a.assistantMessage.id};
  assert.equal((await chat(regen)).assistantMessage.content,'Laptop 0');
  await assert.rejects(chat(regen),{statusCode:409});
  assert.equal((await chat(thread)).assistantMessage.content,'Laptop 4');
});
