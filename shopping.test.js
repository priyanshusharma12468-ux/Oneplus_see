import test from 'node:test';
import assert from 'node:assert/strict';
import {retailerLinks,blank,comparisonScan,fields,track,loadShelf,storeShelf,shoppingMemory} from './src/shopping/service.js';
import {setOwner} from './src/utils/identity.js';
import {updateMind,remember} from './src/services/intelligence.js';

const product=(price=100,key='a')=>({price,key,model:'Test '+key,offers:[{checked:String(price),store:'Store',images:[]}],
  specs:[{name:'RAM',value:'16 GB'}]});

test('presets cover common products and leave other categories open',()=>{
  assert.ok(fields('laptop').some(f=>f.name==='GPU'));
  assert.ok(fields('smartphone').some(f=>f.name==='Camera'));
  assert.ok(fields('headphones').some(f=>f.name==='Audio codecs'));
  assert.equal(fields('chair').length,0);
});
test('watch prices stay scoped to market and exact variant and alerts respect targets',()=>{
  const rows=[{product:product(),target:80,region:'IN',prices:[]}];
  assert.deepEqual(track(rows,[product(79)],'GB').watch,rows);
  assert.deepEqual(track(rows,[product(79,'b')],'IN').watch,rows);
  assert.deepEqual(track(rows,[product(90)],'IN').alerts,[]);
  const change=track(rows,[product(75)],'IN');
  assert.deepEqual(change.alerts,['Test a']);
  assert.equal(change.watch[0].prices[0].price,75);
  assert.deepEqual(track(change.watch,[product(75)],'IN').alerts,[]);
});
test('Compare receives sourced values with missing specifications marked unknown',()=>{
  const a=product(),b=product(80,'b');
  b.specs=[];
  const {comparison}=comparisonScan(a,b,String);
  assert.equal(comparison.metrics[1].itemB,'Unknown');
  assert.equal(comparison.metrics[1].itemA,'16 GB');
  assert.equal(comparison.winnerSide,'tie');
});
test('shopping data is isolated and history is discarded when global consent ends',t=>{
  const data=new Map();
  globalThis.window={localStorage:{
    getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }};
  t.after(()=>{setOwner('');delete globalThis.window});
  setOwner('first');
  updateMind(s=>{s.enabled=true;remember(s,'shopping','Shopping','headphones')});
  const shelf={enabled:true,history:[{}],rejected:['test'],watch:[{product:product()}]};
  storeShelf(shelf,'first');
  assert.ok(shoppingMemory(loadShelf()).length);
  setOwner('second');
  storeShelf(shelf,'first');
  assert.equal(loadShelf().watch.length,0);
  setOwner('first');
  updateMind(s=>{s.enabled=false});
  updateMind(s=>{s.enabled=true});
  assert.equal(loadShelf().history.length,0);
  assert.equal(shoppingMemory(loadShelf()).length,0);
  assert.equal(loadShelf().watch.length,1);
});

test('store searches preserve laptop specs, budget and regional pricing',()=>{
  const input={...blank,category:'Acer & Co',max:70000,specs:[{name:'GPU',value:'RTX 3050'},{name:'RAM',value:'16 GB'}]};
  const links=retailerLinks(input);
  assert.equal(links.length,3);
  const params=new URL(links[0].url).searchParams;
  assert.equal(params.get('high-price'),'70000');
  assert.equal(params.get('k'),'Acer & Co RTX 3050 16 GB');
  const uk=retailerLinks({...input,min:500,region:'GB'});
  assert.equal(new URL(uk[0].url).hostname,'www.amazon.co.uk');
  assert.equal(new URL(uk[0].url).searchParams.get('low-price'),'500');
  assert.equal(uk.some(x=>x.store==='Flipkart'),false);
});
