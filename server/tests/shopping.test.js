import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {config} from '../src/config/env.js';
import {setAIProvider,getAIProvider} from '../src/services/aiProvider.service.js';
import {requirements,amounts,rank,verify,secureUrl} from '../src/shopping/rank.js';
import {storeRecords,evidence,previewOffers} from '../src/shopping/market.js';

const filters=requirements.parse({category:'laptops',max:70000,must:['OLED'],specs:[{name:'RAM',value:'16 GB'}]});
const model='Example Model Z1';
const records=evidence([{url:'https://shop.example/item',origin:'retrieved',support:[
  model+' from Shop costs ₹69,999.',model+' has a 16GB RAM and OLED panel.',model+' owners review the keyboard as quiet.'
]}]);
const raw={brand:'Example',model,offers:[{store:'Shop',source:0,price:69999}],
  specs:[{name:'RAM',value:'16GB',source:1},{name:'Display',value:'OLED',source:1}],
  reviews:[{name:'Review',value:'quiet',source:2}],fit:['Performance','Reviews'],why:'Use case',avoid:'Caution',tradeoff:'Tradeoff',benefit:'Benefit',worth:'Value'};
function check(patch={},r={},source=records){return verify({...raw,...patch},source,{...filters,...r},new Set())}

test('budget parsing requires explicit local currency and full, unambiguous amounts',()=>{
  assert.deepEqual(amounts('₹70,000. ₹1,00,000 INR 2,999.50','IN'),[70000,100000,2999.5]);
  assert.deepEqual(amounts('₹70k, ₹70,00, ₹3.5 lakh, USD 99','IN'),[]);
  assert.deepEqual(amounts('CA$45.00 $55','US'),[55]);
  assert.equal(requirements.safeParse({min:50,max:10}).success,false);
  assert.equal(requirements.safeParse({max:-2}).success,false);
});
test('advice never supplies a seller URL, model, store, price or fact without support',()=>{
  const p=check({url:'https://wrong.example'});
  assert.equal(p.offers[0].url,records[0].url);
  assert.equal(p.reviews.length,1);
  assert.ok(!check({brand:'Example',model:'Example Model Z2'}));
  assert.ok(!check({offers:[{source:0,price:300,store:'Shop'}]}));
  assert.ok(!check({offers:[{source:0,price:69999,store:'Other'}]}));
  assert.ok(!check({specs:[{name:'RAM',value:'32GB',source:1}]}));
  assert.ok(!check({why:'Visit https://wrong.example'}));
  assert.ok(!check({}, {}, [{...records[0],text:records[0].text+' EMI'},...records.slice(1)]));
  assert.ok(!secureUrl('javascript:alert(1)'));
  assert.ok(!secureUrl('https://secret@shop.example/item'));
  assert.equal(evidence([{url:'https://shop.example',origin:'model',support:['fake']}]).length,0);
});
test('mandatory requirements, negative evidence, exclusions and strict maximum are enforced before ranking',()=>{
  assert.ok(!check({},{must:['USB']}));
  assert.ok(!check({},{exclude:['example']}));
  assert.ok(!check({},{max:40000}));
  assert.ok(!check({},{min:70000}));
  assert.ok(!check({}, {},[records[0],{...records[1],text:model+' without OLED or 16GB RAM'}]));
  const result=rank([check({},{max:40000,flexible:true})],{...filters,max:40000,flexible:true});
  assert.equal(result.main.length,0);
  assert.equal(result.stretch.length,1);
});
test('deduplication and explainable weights',()=>{
  const p=check();
  const {main}=rank([p,p],filters);
  assert.equal(main.length,1);
  assert.equal(main[0].offers.length,1);
  assert.ok(main[0].score>0&&main[0].score<=100);
  const priority=rank([p],{...filters,priority:'Performance'}).main[0];
  assert.ok(priority.score>main[0].score);
  assert.equal(priority.parts.find(v=>v.name==='Build').points,0);
});
test('only direct merchant records and permitted thumbnail hosts survive',()=>{
  const product={thumbnails:['https://untrusted.example/x','https://encrypted-tbn0.gstatic.com/a'],
    stores:[{title:model,name:'Shop',link:'https://shop.example/item',price:'₹69,999',extracted_price:69999},
      {title:model,name:'Unsafe',link:'data:,fake',price:'₹10',extracted_price:10}]};
  const offers=storeRecords(product,'IN');
  assert.equal(offers.length,1);
  assert.equal(offers[0].images.length,1);
  assert.equal(check({}, {},[...offers,...records.slice(1)]).offers[0].direct,true);
});

const app=createApp();
const send=data=>request(app).post('/api/smart-buy/research').set('X-Luminous-Guest','b'.repeat(64)).send(data);
function mock(t,provider){
  const old=getAIProvider(),enabled=config.isSerpApiConfigured;
  config.isSerpApiConfigured=false;
  setAIProvider(provider);
  t.after(()=>{setAIProvider(old);config.isSerpApiConfigured=enabled});
}
test('route authenticates the owner and rejects invalid input',async()=>{
  assert.equal((await request(app).post('/api/smart-buy/research').send({})).status,401);
  assert.equal((await send({filters:{max:-1},task:'research'})).status,400);
});
test('extraction cannot silently raise the maximum or opt into stretch',async t=>{
  mock(t,{generate:async()=>({parsedJson:{answer:'Review filters',filters:{...filters,max:100000,flexible:true}}})});
  const result=await send({task:'parse',filters,message:'better battery'});
  const data=result.text.trim().split('\n').map(v=>JSON.parse(v)).at(-1);
  assert.equal(data.filters.max,filters.max);
  assert.equal(data.filters.flexible,false);
});
test('retrieved evidence streams partial and final results across fragmented chunks',async t=>{
  mock(t,{generate:async()=>({groundingSources:[{origin:'retrieved',url:records[0].url,support:records.map(o=>o.text)}]}),
    async *shoppingStream(){const line=JSON.stringify(raw);yield line.slice(0,17);yield line.slice(17)+'\ninvalid\n'}});
  const res=await send({task:'research',filters});
  const events=res.text.trim().split('\n').map(v=>JSON.parse(v));
  assert.ok(events.some(e=>e.partial&&e.main.length===1));
  assert.equal(events.at(-1).main[0].model,model);
});
test('an ungrounded reply never becomes an offer',async t=>{
  mock(t,{generate:async()=>({parsedJson:raw,groundingSources:[]})});
  const res=await send({task:'research',filters});
  assert.equal(JSON.parse(res.text.trim().split('\n').at(-1)).main.length,0);
});

test('quota errors finish the search without fabricated prices or a stuck request',async t=>{
  mock(t,{generate:async()=>{throw Object.assign(new Error('quota'),{statusCode:429});}});
  for(let i=0;i<2;i++){
    const res=await send({task:'research',filters});
    const last=JSON.parse(res.text.trim().split('\n').at(-1));
    assert.equal(res.status,200);
    assert.equal(last.incomplete,true);
    assert.equal(last.partial,false);
    assert.match(last.notice,/limit/);
    assert.deepEqual(last.main,[]);
  }
});
test('interrupted ranking keeps already verified matches',async t=>{
  mock(t,{generate:async()=>({groundingSources:[{origin:'retrieved',url:records[0].url,support:records.map(o=>o.text)}]}),
    async *shoppingStream(){yield JSON.stringify(raw)+'\n';throw new Error('interrupted');}});
  const res=await send({task:'research',filters});
  const last=JSON.parse(res.text.trim().split('\n').at(-1));
  assert.equal(last.main[0].model,model);
  assert.equal(last.partial,false);
  assert.equal(last.incomplete,true);
});

test('variant, brand, exclusions and listing path guard against false matches',()=>{
  assert.ok(!check({},{onlyBrand:'Other'}));
  assert.ok(!check({},{without:['OLED']}));
  for(const suffix of [' Pro',' 32GB',' Blue',' with 512GB storage']){
    assert.ok(!check({}, {},[{...records[0],text:model+suffix+' from Shop costs ₹69,999.'},...records.slice(1)]));
  }
  assert.ok(!check({}, {},[{...records[0],url:'https://shop.example/search?q=model'},...records.slice(1)]));
  assert.ok(!check({}, {},[records[0],{...records[1],text:model+' has 16GB storage and 4GB RAM with OLED.'}]));
  assert.deepEqual(amounts('1.299,99 €','DE'),[1299.99]);
  assert.equal(storeRecords({stores:[{title:model,name:'Shop',link:'https://shop.example/s?q=tv',price:'₹50',extracted_price:50}]},'IN').length,0);
});
test('strict natural language price limits survive extraction',async t=>{
  mock(t,{generate:async()=>({parsedJson:{answer:'Checking laptop',filters:{category:'laptop',max:95000}}})});
  const response=await send({task:'parse',filters:{},message:'Find a laptop under ₹80,000 for AI development'});
  const row=JSON.parse(response.text.trim().split('\n').at(-1));
  assert.equal(row.filters.max,79999.99);
  assert.ok(row.filters.specs.some(x=>x.name==='RAM'));
});
test('a photo goes to extraction, never directly to seller research',async t=>{
  let seen=false;
  mock(t,{generate:async o=>{seen=o.image?.mimeType==='image/png';return {parsedJson:{answer:'Check the label',filters:{category:model}}}}});
  const res=await request(app).post('/api/smart-buy/research').set('X-Luminous-Guest','e'.repeat(64))
    .field('payload',JSON.stringify({task:'parse',filters:{},message:'Identify this label'}))
    .attach('image',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a90AAAAASUVORK5CYII=','base64'),'label.png');
  assert.equal(res.status,200);
  assert.ok(seen);
  assert.equal(JSON.parse(res.text.trim().split('\n').at(-1)).filters.category,model);
});

test('early retailer previews need a specific query, in-range price and matching configuration',()=>{
  const r=requirements.parse({...filters,category:model});
  const rows=storeRecords({stores:[{name:'Shop',title:model+' OLED 16GB RAM',link:'https://shop.example/item',extracted_price:69999,price:'₹69,999'}]},'IN');
  assert.equal(previewOffers(rows,r).length,1);
  assert.equal(previewOffers(rows,filters).length,0);
  assert.equal(previewOffers(rows,{...r,max:50000,flexible:true}).length,0);
  assert.equal(previewOffers(rows,{...r,specs:[{name:'RAM',value:'32 GB'}]}).length,0);
  assert.equal(previewOffers(rows,r,[model]).length,0);
});
