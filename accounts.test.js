import test from 'node:test';
import assert from 'node:assert/strict';
import {setOwner} from './src/utils/identity.js';
import {upsertLocalScan,loadLocalScans,cleanScanCache,clearLocalScans} from './src/utils/localScans.js';
import {loadScanCollections,setScanCollectionFlag} from './src/utils/scanCollections.js';
import {loadUserPreferences,saveUserPreferences,performanceProfile} from './src/utils/preferences.js';

function storage(){
  const store=new Map();
  return {getItem:key=>store.get(key),setItem:(key,val)=>store.set(key,val),removeItem:key=>store.delete(key)};
}
test('guest and account caches, bookmarks, profile choices and cleanup stay isolated',()=>{
  globalThis.window={localStorage:storage(),sessionStorage:storage(),dispatchEvent(){}};
  globalThis.sessionStorage=window.sessionStorage;
  const scan={id:'a',title:'Only Alice',createdAt:'2020-01-01',imageUrl:'photo',summary:'Explanation'};
  setOwner('alice');
  saveUserPreferences({interests:['Nature'],performance:'saver'});
  assert.equal(performanceProfile().height,480);
  setScanCollectionFlag('a','saved',true);
  upsertLocalScan(scan);
  upsertLocalScan({...scan,id:'b'});
  assert.equal(loadLocalScans()[0].imageUrl,null);
  assert.equal(loadLocalScans()[1].imageUrl,'photo');
  setOwner('bob');
  assert.deepEqual(loadLocalScans(),[]);
  assert.deepEqual(loadScanCollections().saved,[]);
  assert.deepEqual(loadUserPreferences().interests,[]);
  assert.equal(performanceProfile().height,720);
  saveUserPreferences({cacheExplanations:false,performance:'high'});
  assert.equal(performanceProfile().height,1080);
  upsertLocalScan({...scan,id:'c'});
  assert.equal(loadLocalScans()[0].summary,undefined);
  clearLocalScans();
  setOwner(null);
  assert.deepEqual(loadLocalScans(),[]);
  setOwner('alice');
  assert.equal(loadLocalScans()[1].summary,'Explanation');
  assert.deepEqual(loadScanCollections().saved,['a']);
  cleanScanCache(true);
  assert.equal(loadLocalScans()[1].imageUrl,null);
});
