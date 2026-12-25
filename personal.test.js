import test from 'node:test';
import assert from 'node:assert/strict';
import {setOwner,scoped} from './src/utils/identity.js';
import {syncDecision,cleanShortcuts,defaults,aiDefaults,guidance} from './shared/personal.js';
import {loadUserPreferences,saveUserPreferences,resetUserPreferences} from './src/utils/preferences.js';
import {rememberActivity,recent,clearDrafts,dismiss,destination,cloudShopping,restoreShopping} from './src/personal/activity.js';
import {starter,saveTool} from './src/interfaces/store.js';
import {snapshot} from './shared/interfaces.js';
import {upsertLocalScan,removeLocalScan} from './src/utils/localScans.js';
import {setScanCollectionFlag} from './src/utils/scanCollections.js';

function setup(t){
  const m=new Map();
  globalThis.window={localStorage:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)},dispatchEvent:()=>{}};
  setOwner('account-a');
  t.after(()=>{setOwner('');delete globalThis.window});
  return m;
}
test('shortcuts remove duplicates, legacy and unsafe paths, retain custom order',t=>{
  setup(t);
  assert.deepEqual(cleanShortcuts(['removed']),defaults);
  saveUserPreferences({accent:'Rose',shortcuts:['shopping','__proto__','history','shopping']});
  assert.deepEqual(loadUserPreferences().shortcuts,['shopping','history']);
  setOwner('account-b');
  assert.deepEqual(loadUserPreferences().shortcuts,defaults);
  setOwner('account-a');
  assert.equal(loadUserPreferences().accent,'Rose');
});
test('restoration respects identity, dismissal, draft clearing and private sessions',t=>{
  setup(t);
  const chat={kind:'chat',conversation:'abc',draft:'unfinished'};
  rememberActivity(chat,'AI conversation',{scroll:20});
  rememberActivity(chat,'AI conversation',{scroll:67});
  assert.equal(recent().length,1);
  assert.equal(recent()[0].scroll,67);
  assert.ok(destination(recent()[0]).startsWith('/chat/abc?'));
  setOwner('account-b');
  assert.deepEqual(recent(),[]);
  rememberActivity(chat,'Wrong owner',{},'account-a');
  assert.deepEqual(recent(),[]);
  setOwner('account-a');
  clearDrafts();assert.equal(recent()[0].data.draft,'');
  dismiss(recent()[0].id);
  saveUserPreferences({privateSession:true});
  rememberActivity(chat,'Sensitive');
  saveUserPreferences({privateSession:false});
  assert.deepEqual(recent(),[]);
  rememberActivity({...chat,conversation:'../../auth'},'Unsafe');
  assert.deepEqual(recent(),[]);
});
test('expired, metadata-only and deleted results cannot resume, saved scans retain original dates',t=>{
  const m=setup(t);
  const scan={id:'s',title:'Document',createdAt:new Date(Date.now()-8*86400000).toISOString()};
  const view=()=>rememberActivity({kind:'results',scan:'s',expanded:true},scan.title);
  upsertLocalScan(scan);view();assert.equal(recent().length,0);
  setScanCollectionFlag('s','saved',true);view();assert.equal(recent().length,1);
  m.set(scoped('osee_deleted_scan_ids_v1'),'["s"]');
  assert.equal(recent().length,0);
  removeLocalScan('s');view();assert.equal(recent().length,0);
});
test('shopping sync strips device state and ignores untrusted payloads',t=>{
  setup(t);
  const data={kind:'shopping',filters:{category:'Laptop',max:75000},query:'16 GB',question:'',panel:'Search',selected:['one'],collection:''};
  rememberActivity(data,'Laptop',{scroll:900});
  const row=cloudShopping();
  assert.equal(row.scroll,0);
  assert.deepEqual(row.data.selected,[]);
  restoreShopping(null);assert.equal(recent().length,0);
  restoreShopping({...row,data:{...row.data,filters:{max:-1}}});assert.equal(recent().length,0);
  restoreShopping(row);assert.equal(recent()[0].data.filters.max,75000);
});
test('calculator state survives reset without protecting deleted saved tools',t=>{
  setup(t);
  const state=starter('emi');
  state.values[Object.keys(state.values)[0]]=12500;
  saveTool('account-a',state.spec.id,state);
  rememberActivity({kind:'tools',tool:state.spec.id,saved:true,values:state},'EMI');
  resetUserPreferences();
  assert.deepEqual(snapshot.parse(recent()[0].data.values).values,state.values);
  saveTool('account-a',state.spec.id);
  assert.equal(recent().length,0);
});
test('answer preferences yield validated instructions with user override',()=>{
  const prompt=guidance(aiDefaults({answerLanguage:'Hindi',videos:false}));
  assert.match(prompt,/Hindi/);
  assert.match(prompt,/take priority/);
  assert.match(prompt,/Omit optional videos/);
});

test('cloud conflicts pull newer revisions including deletion markers',()=>{
  assert.equal(syncDecision({revision:3,payload:null},2,true),'pull');
  assert.equal(syncDecision({revision:3},undefined,true),'pull');
  assert.equal(syncDecision({revision:3},3,true),'update');
  assert.equal(syncDecision({revision:3},3,false),'skip');
  assert.equal(syncDecision(undefined,undefined,false),'create');
});
