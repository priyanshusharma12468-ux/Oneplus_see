import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBudget,storeSearches} from './src/utils/smartBuy.js';

test('optional rupee budget supports Indian and international grouping and paise',()=>{
  assert.equal(parseBudget(' '),undefined);
  for(const input of ['₹1,25,000.50','INR 125,000.50','125000.5','Rs. 125000.50']){
    assert.equal(parseBudget(input),125000.5);
  }
  for(const input of ['0','-500','12,00','12.345','1000000001','1e4','NaN']) assert.equal(parseBudget(input),null);
});

test('all store searches carry the revised product and price limit',()=>{
  for(const link of storeSearches('A&B Plus',25000)){
    const url=new URL(link.url);
    assert.ok((url.searchParams.get('q')||url.searchParams.get('k')).startsWith('A&B Plus'));
    assert.ok(url.search.includes('25000'));
  }
});
