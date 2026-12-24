import test from 'node:test';
import assert from 'node:assert/strict';
import {linkIdentity} from '../src/services/clerkIdentity.js';

const sessions = {
  verifySession:async()=>({iss:'https://example.test',sub:'user_test',sid:'sess_test',owner_id:'untrusted'}),
  verifyLegacy:async()=>({data:{user:{id:'original'}}}),
};

test('links the verified legacy owner only, preserving the issuer', async()=>{
  let inserted;
  const admin={from:table=>{
    assert.equal(table,'clerk_identity_links');
    return {insert:async row=>{inserted=row;return {error:null};}};
  }};
  assert.equal(await linkIdentity({...sessions,admin},'new','old'),'original');
  assert.deepEqual(inserted,{issuer:'https://example.test',subject:'user_test',owner_id:'original'});
});

test('rejects missing, anonymous or invalid sessions before writing',async()=>{
  await assert.rejects(linkIdentity(sessions,'new',''),{statusCode:401});
  for(const changes of [
    {verifySession:async()=>null},
    {verifyLegacy:async()=>({error:true})},
    {verifyLegacy:async()=>({data:{user:{id:'guest',is_anonymous:true}}})}
  ]) await assert.rejects(linkIdentity({...sessions,...changes},'new','old'),{statusCode:401});
});

test('refuses to overwrite existing account links',async()=>{
  const admin={from:()=>({insert:async()=>({error:{code:'23505'}})})};
  await assert.rejects(linkIdentity({...sessions,admin},'new','old'),{statusCode:409});
});
