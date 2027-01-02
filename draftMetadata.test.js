import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {readApkVersion,androidDraft} from './src/updates/draftMetadata.js';

const build = {version:'2.5.0',code:4,bundle:'2.5.0.4',protocol:1};
function apk(info, appId='com.priyanshusharma.luminous') {
  return zipSync({
    'assets/capacitor.config.json':strToU8(JSON.stringify({appId})),
    'assets/public/version.json':strToU8(JSON.stringify(info)),
  });
}
test('release metadata comes from the selected Luminous APK',()=>{
  assert.deepEqual(readApkVersion(apk(build)),build);
  assert.throws(()=>readApkVersion(apk(build,'other.app')));
  assert.throws(()=>readApkVersion(apk({...build,code:0})));
  assert.throws(()=>readApkVersion(apk({...build,bundle:'x'.repeat(17000)})));
  assert.throws(()=>readApkVersion(new Uint8Array(12)));
});
test('draft links only an earlier stable direct Android version',()=>{
  const old={platform:'android',kind:'native',provider:'direct',status:'stable',code:3,id:'prior'};
  const values=androidDraft(build,[{...old,code:4,id:'same'},old,{...old,code:2,id:'older'}]);
  assert.equal(values.previous,'prior');
  assert.equal(values.minBuild,3);
  assert.equal(values.maxBuild,3);
  assert.equal(androidDraft(build,[{...old,status:'testing'}]).previous,'');
});
