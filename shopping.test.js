import {budgetFrom,localRequest,refine,rank} from './shared/shopping.js';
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
  assert.equal(comparison.metrics[1].feature,'RAM');
  const preview=comparisonScan(a,b,String,'preview');
  assert.equal(preview.id,'preview');
  assert.equal(preview.shoppingProducts[1],b);
  assert.deepEqual(preview.comparison.metrics,comparison.metrics);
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

test('local requests retain explicit caps even during an outage',()=>{
  const r=localRequest('Find me a laptop under ₹80,000 for AI development',blank);
  assert.equal(r.category,'laptop');
  assert.equal(r.max,79999.99);
  assert.equal(r.purpose,'AI development');
  assert.equal(budgetFrom('up to ₹1.2 lakh','IN').max,120000);
  assert.equal(budgetFrom('below ₹60k','IN').max,59999.99);
  assert.ok(budgetFrom('below ₹60k','US').error);
  assert.ok(budgetFrom('up to ₹12,34','IN').error);
  assert.equal(fields('clothes for college').some(f=>f.name==='Fit'),true);
  assert.ok(fields('laptop').some(f=>f.name==='Warranty'));
  assert.ok(fields('iPhone').some(f=>f.name==='Network compatibility'));
});
test('local refinements never include over-budget offers or drop unrelated requirements',()=>{
  const r={...blank,category:'laptop',max:80000,purpose:'College'};
  const a={...product(60000,'a'),brand:'ASUS',reviews:[],fit:[],specs:[{name:'RAM',value:'32GB'}]};
  const b={...product(50000,'b'),brand:'Example',reviews:[],fit:[],specs:[{name:'Display',value:'OLED'}]};
  for(const p of [a,b])p.offers[0].price=p.price;
  assert.deepEqual(refine('Show products below ₹60,000',r,[a,b]).main.map(p=>p.key),['b']);
  for(const q of ['Only show ASUS laptops','Increase the RAM requirement to 32 GB','Remove products with OLED displays']){
    const result=refine(q,r,[a,b]);
    assert.equal(result.next.purpose,'College');
    assert.deepEqual(result.main.map(p=>p.key),['a']);
  }
  const result=rank([a,b],{...r,priority:'Battery'});
  assert.equal(result.main[0].parts.find(f=>f.name==='Battery').weight,0);
  a.offers[0].url='https://example.org/offer';
  const scan=comparisonScan(a,b,String);
  assert.equal(scan.sources[0].url,a.offers[0].url);
  assert.equal(scan.shoppingProducts[0].brand,'ASUS');
});
test('seven day expiry does not remove saved research or liked products',t=>{
  const data=new Map();
  globalThis.window={localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
  t.after(()=>{delete globalThis.window;setOwner('')});
  setOwner('test-shop');
  updateMind(s=>{s.enabled=true});
  storeShelf({enabled:true,history:[{at:Date.now()-8*86400000},{at:Date.now()}],saved:[{at:1}],watch:[{liked:true}]},'test-shop');
  assert.equal(loadShelf().history.length,1);
  updateMind(s=>{s.enabled=false});
  assert.equal(loadShelf().saved.length,1);
  assert.equal(loadShelf().watch[0].liked,true);
});
