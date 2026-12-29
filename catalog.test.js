import test from 'node:test';
import assert from 'node:assert/strict';
import {membership,expireLabel,matches,storeFolders,folders} from './src/personal/catalog.js';
import {setOwner} from './src/utils/identity.js';
test('multiple folders reference one record, covers follow membership and names are searchable',()=>{
 const row={key:'scan:demo',title:'Lens',detail:'optical zoom',type:'Camera'};
 const list=membership(['Travel','Work'].map(name=>({id:name,name,items:[]})),row.key,['Travel','Work']);
 assert.deepEqual(list.map(x=>x.items.length),[1,1]);
 assert.ok(matches(row,'travel zoom',list));
 list[0].cover=row.key;
 const moved=membership(list,row.key,['Work']);
 assert.equal(moved[0].cover,null);
 assert.deepEqual(moved[1].items,[row.key]);
 assert.equal(row.title,'Lens');
});
test('folders isolate owners, reject duplicate names and stale account writes',()=>{
 const map=new Map();
 globalThis.window={localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
 const f={id:'1',name:'Travel',items:['a']};
 setOwner('one');storeFolders([f],'one');
 assert.throws(()=>storeFolders([f,{...f,name:'travel'}],'one'));
 setOwner('two');assert.deepEqual(folders(),[]);
 assert.throws(()=>storeFolders([],'one'));
 setOwner('one');assert.equal(folders()[0].name,'Travel');
 storeFolders([],'one');assert.equal(folders().length,0);
});
test('expiration labels use controlled timestamps',()=>{
 assert.equal(expireLabel(21600000,0),'Expires in 6h');
 assert.equal(expireLabel(604800000,0),'');
 assert.equal(expireLabel(null,0),'');
});

import {unique,scanIntent} from './shared/recommendations.js';
import {cacheScans,loadLocalScans} from './src/utils/localScans.js';
import {setScanCollectionFlag} from './src/utils/scanCollections.js';

test('video aliases, tracking parameters and generic suggestions collapse without losing variants',()=>{
 const link=url=>({url});
 assert.equal(unique([link('https://youtu.be/abc'),link('https://www.youtube.com/watch?v=abc'),link('https://youtube.com/shorts/abc')]).length,1);
 assert.equal(unique([link('https://store.example/p?size=2&utm_source=y'),link('https://store.example/p?size=2'),link('https://store.example/p?size=3')]).length,2);
 assert.deepEqual(unique(['Simplify','simplify!','Watch on YouTube'],{videos:true}),['Simplify']);
 assert.equal(scanIntent('Should I buy this for school?')[0],'Buying advice');
 assert.equal(scanIntent('Solve this equation')[0],'Solution');
});
test('protected scans retain both photos, mode and answers beyond the recent cache',()=>{
 const map=new Map();
 globalThis.window={localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
 setOwner('fixture');
 setScanCollectionFlag('last','important',true);
 const scan={id:'last',imageUrl:'one',secondImageUrl:'two',scanMode:'compare',prompt:'Which?',directAnswer:'First'};
 cacheScans([...Array.from({length:32},(_,i)=>({id:String(i)})),scan]);
 const last=loadLocalScans().find(x=>x.id==='last');
 for(const key in scan)assert.equal(last[key],scan[key]);
 setOwner('other');assert.deepEqual(loadLocalScans(),[]);
});