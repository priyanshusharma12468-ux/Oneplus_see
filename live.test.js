import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {issueLiveToken,model} from './server/src/controllers/live.js';

test('Live passes only a single-use, model-bound session credential to the browser',async()=>{
  let request;
  const fake={authTokens:{create:async data=>{
    request=data.config;
    return {name:'temporary',extra:'internal'};
  }}};
  const now=Date.now();
  assert.deepEqual(await issueLiveToken(fake,now),{token:'temporary',model});
  assert.equal(request.uses,1);
  assert.equal(Date.parse(request.newSessionExpireTime)-now,60000);
  assert.equal(request.liveConnectConstraints.model,model);
  assert.deepEqual(request.liveConnectConstraints.config.responseModalities,['AUDIO']);
  assert.deepEqual(request.liveConnectConstraints.config.tools,[{googleSearch:{}}]);
  assert.ok(request.liveConnectConstraints.config.inputAudioTranscription);
  assert.ok(request.liveConnectConstraints.config.outputAudioTranscription);
  await assert.rejects(issueLiveToken({authTokens:{create:async()=>({})}}));
});

for(const sampleRate of [44100,48000]){
  test('Live worklet downsamples and clears muted input at '+sampleRate+' Hz',()=>{
    const packets=[];
    let processor;
    runInNewContext(readFileSync('public/live-pcm.js','utf8'),{
      sampleRate,AudioWorkletProcessor:class{port={postMessage:data=>packets.push(data)};},
      registerProcessor(name,Processor){processor=new Processor();}
    });
    function buffer(){processor.process([[new Float32Array(sampleRate)]]);}
    buffer();
    assert.equal(packets.length,15);
    assert.equal(packets[0].byteLength,2048);
    processor.port.onmessage({data:true});
    buffer();
    assert.equal(packets.length,15);
    processor.port.onmessage({data:false});
    buffer();
    assert.equal(packets.length,30);
  });
}
