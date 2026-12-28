import test from 'node:test';
import assert from 'node:assert/strict';
import {findFeatures,registry} from './src/personal/features.js';
import {shortcuts} from './shared/personal.js';
test('discovery resolves local destinations and misspellings',()=>{
 for(const [term,id] of Object.entries({camera:'camera',camrea:'camera',translat:'translate',comparre:'compare','Smart Buy':'shopping','Extract text':'ocr','CGPA calculator':'cgpa','Saved folders':'saved',"Explore what's inside":'inside'}))
   assert.equal(findFeatures(term)[0]?.id,id,term);
 assert.deepEqual(findFeatures('qqqqqqq'),[]);
 for(const [id,[,path]] of Object.entries(shortcuts))assert.equal(registry.find(f=>f.id===id)?.path,path);
});
