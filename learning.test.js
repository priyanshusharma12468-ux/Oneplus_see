import test from 'node:test';
import assert from 'node:assert/strict';
import {expression,same,sample,arithmetic} from './src/learning/math.js';
import {detectIntent,academic,usefulVideo} from './shared/search.js';
import {candidates,videos} from './server/src/learning/videos.js';
import {loadConfig,config} from './server/src/config/env.js';
import {generate,checkedVisual} from './server/src/learning/engine.js';
import {scanRequestBodySchema} from './server/src/schemas/scan.schema.js';
import {OcrAgent} from './server/src/agents/ocrAgent.js';
import {aiController} from './server/src/controllers/ai.controller.js';
import {getAIProvider,setAIProvider,GeminiAIProvider} from './server/src/services/aiProvider.service.js';
import {LENS_MODE_OPTIONS} from './src/utils/oseeOptions.js';

test('factual searches avoid practice and videos',()=>{
  for(const q of ['What is the RAM of this laptop?','meaning of DBMS','Capital of France?']){
    const kind=detectIntent(q);
    assert.ok(!academic(kind)&&!usefulVideo(kind,q));
  }
  assert.equal(detectIntent('solve 3x + 7 = 8'),'math');
  assert.equal(detectIntent('graph y=x^2'),'data');
  assert.equal(detectIntent('compare the two laptops'),'comparison');
});
test('auto OCR uses language setting without duplicate text or simulation',async()=>{
  assert.equal(LENS_MODE_OPTIONS.some(m=>m.id==='simulate'),false);
  const {translationTarget}=scanRequestBodySchema.parse({translationTarget:'Hindi'});
  const context={shared:{},translationTarget};
  const agent=new OcrAgent();
  const fake=translatedText=>({generate:async({systemInstruction})=>{
    assert.match(systemInstruction,/Hindi/);
    return {parsedJson:{extractedText:'Hello',translatedText}};
  }});
  assert.equal((await agent.execute(context,fake('Hello'))).data.autoTranslation,undefined);
  assert.equal((await agent.execute(context,fake('नमस्ते'))).data.autoTranslation.translated,'नमस्ते');
});
test('math evaluator rejects assignment, property access and unknown functions',()=>{
  for(const s of ['x=1','x.constructor','import(1)','eval(1)','[1,2]','x;2','evil(x)'])assert.throws(()=>expression(s));
  assert.equal(same('1/2','0.5'),true);
  assert.equal(same('0','0.00000000001'),false);
  assert.equal(arithmetic('Calculate 2+3*4').value,14);
  assert.equal(arithmetic('1/0'),null);
  assert.equal(same('sqrt(9)','4'),false);
  assert.equal(same('x','2'),null);
  const points=sample(['x^2-a','x'],1,-5,5).at(-1).data;
  assert.equal(points.filter(p=>p.name==='Root').length,3);
  assert.equal(points.filter(p=>p.name==='Intersection').length,2);
});
test('reject unsupported charts and numbers absent from user data',()=>{
  const v={kind:'chart',title:'Test',x:'Model',unit:'GB',type:'bar',labels:['A','B'],series:[{name:'RAM',values:[8,16]}]};
  assert.ok(checkedVisual(v,'A 8 GB B 16 GB'));
  assert.equal(checkedVisual(v,'A 8 GB B 12 GB'),null);
  assert.equal(checkedVisual({...v,type:'html'},'8 16'),null);
});
test('independent exercise validation discards failed questions',async()=>{
  const item={level:'Easy',question:'1+2',answer:'3',steps:['add'],hint:'sum'};
  const data=[{items:[item,{...item,answer:'4'}]},{valid:[true,false]}];
  const result=await generate({task:'practice'},undefined,{generate:async()=>({parsedJson:data.shift()})});
  assert.deepEqual(result.items,[item]);
});
test('YouTube selection excludes unavailable, restricted and wrong-language videos',()=>{
  const v={id:'abcdefghijk',snippet:{title:'Sample',channelTitle:'Test',publishedAt:'2025-01-01',defaultAudioLanguage:'hi-IN'},
    status:{privacyStatus:'public',uploadStatus:'processed',embeddable:true},contentDetails:{duration:'PT2M10S'}};
  const input={language:'hi',topic:'Sample',level:'Easy',region:'IN'};
  assert.equal(candidates([v],input)[0].seconds,130);
  assert.deepEqual(candidates([{...v,id:'invalid'},{...v,status:{}},{...v,contentDetails:{...v.contentDetails,regionRestriction:{blocked:['IN']}}}],input),[]);
  assert.deepEqual(candidates([v],{...input,language:'en'}),[]);
});
test('shared server key fills missing keys without overriding dedicated ones',()=>{
  const shared=loadConfig({GOOGLE_API_KEY:' shared ',GEMINI_API_KEY:'your-gemini-api-key'});
  assert.equal(shared.GEMINI_API_KEY,'shared');
  assert.equal(shared.YOUTUBE_API_KEY,'shared');
  const dedicated=loadConfig({GOOGLE_API_KEY:'shared',GEMINI_API_KEY:'ai',YOUTUBE_API_KEY:'video'});
  assert.equal(dedicated.GEMINI_API_KEY,'ai');
  assert.equal(dedicated.YOUTUBE_API_KEY,'video');
  assert.equal(loadConfig({GEMINI_API_KEY:'ai'}).YOUTUBE_API_KEY,'');
});
test('stream chat emits readable partials then stores validated answer metadata',async()=>{
  const provider=getAIProvider();
  const mock=new GeminiAIProvider();
  mock.client={models:{async *generateContentStream(){
    yield {text:'{"reply":"The answer'};
    yield {text:' is 4","intent":"math","topic":"Adding","suggestedQuestions":["More?"]}'};
  }}};
  setAIProvider(mock);
  const parts=[];
  const res={on(){},set(){},write(x){this.headersSent=true;parts.push(JSON.parse(x));},end(x){parts.push(JSON.parse(x));}};
  try{
    await aiController.chat({user:{id:'test'},body:{message:'solve 2+2'},headers:{accept:'application/x-ndjson'}},res,e=>{throw e;});
    assert.equal(parts[0].partial,'The answer');
    assert.equal(parts.at(-1).result.assistantMessage.metadata.learning.intent,'math');
  }finally{setAIProvider(provider);}
});

test('video discovery handles missing access and keeps validated results if ranking fails',async t=>{
  const previous=config.YOUTUBE_API_KEY;
  const provider=getAIProvider();
  t.after(()=>{config.YOUTUBE_API_KEY=previous;setAIProvider(provider);});
  const req={user:{id:'sample'},body:{topic:'Algebra',language:'en',level:'Easy'}};
  let result;
  const res={on(){},json(data){result=data;}};
  config.YOUTUBE_API_KEY='';
  await videos(req,res);
  assert.equal(result.status,'unconfigured');
  config.YOUTUBE_API_KEY='test-video-key';
  const item={id:'abcdefghijk',snippet:{title:'Algebra',channelTitle:'Test',publishedAt:'2025-01-01'},
    status:{privacyStatus:'public',uploadStatus:'processed',embeddable:true},contentDetails:{duration:'PT2M'}};
  let denied=true;
  t.mock.method(globalThis,'fetch',async(url,{headers})=>{
    assert.ok(!url.includes('test-video-key')&&headers['X-Goog-Api-Key']==='test-video-key');
    return {ok:!denied,json:async()=>({items:url.includes('/search?')?[{id:{videoId:item.id}}]:[item]})};
  });
  await videos(req,res);
  assert.equal(result.status,'unavailable');
  denied=false;
  setAIProvider({generate:async()=>{throw Error('ranking unavailable');}});
  await videos(req,res);
  assert.equal(result.videos[0].id,item.id);
});
