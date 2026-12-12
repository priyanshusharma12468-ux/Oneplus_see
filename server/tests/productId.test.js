import test from 'node:test';
import assert from 'node:assert/strict';
import { productFromEvidence } from '../src/controllers/productId.js';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getAIProvider, setAIProvider } from '../src/services/aiProvider.service.js';

const example = {brand:'Example', model:'Wave 2', label:'Example Wave 2', confidence:0.96};

test('requires model text and rejects invented variants and uncertain names', () => {
  assert.equal(productFromEvidence(example).name, 'Example Wave 2');
  for (const patch of [{model:'Wave 2 Pro'}, {confidence:0.4}, {model:'Phone'}, {label:''}, {brand:'Unknown'}]) {
    assert.equal(productFromEvidence({...example,...patch}), null);
  }
});

test('the crop endpoint returns only a minimal product summary', async () => {
  const original=getAIProvider();
  try {
    setAIProvider({async generate(){return {parsedJson:{product:example}};}});
    const image=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,1]);
    const res=await request(createApp()).post('/api/product-id').attach('image',image,'label.png');
    assert.equal(res.status,200);
    assert.equal(res.body.product.name,'Example Wave 2');
    assert.equal(res.headers['cache-control'],'no-store');
    assert.deepEqual(Object.keys(res.body.product),['name','category','description','detail']);
  } finally {setAIProvider(original);}
});
