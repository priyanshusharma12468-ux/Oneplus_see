import test from 'node:test';
import assert from 'node:assert/strict';
import {address,masked,destination,challenge,message,emailOtp} from './src/services/emailOtp.js';

test('email normalization and masking',()=>{
  assert.equal(address(' Test+me@Example.org '),'test+me@example.org');
  assert.equal(masked('test@example.org'),'t***@example.org');
  for(const s of ['a','x@@example.org','a..b@example.org','x@accounts.luminous.invalid','@bad.com','b@-x.org'])assert.equal(address(s),'');
});
test('redirects stay on approved application pages',()=>{
  for(const s of ['//outside.com','https://outside.com','/auth','/chat?auto=1','/../auth'])assert.equal(destination(s),'/home');
  assert.equal(destination('/library/cloud'),'/library/cloud');
});
test('refresh recovery keeps address and timestamp only',()=>{
  const map=new Map();
  globalThis.sessionStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const info={email:'demo@example.org',sent:Date.now()};
  challenge({...info,token:'never persist'});
  assert.deepEqual(challenge(),info);
  challenge({...info,sent:Date.now()-300001});
  assert.equal(challenge(),null);
  assert.equal(map.size,0);
});
test('invalid input fails before reaching auth',async()=>{
  for(const token of ['','1','aaaaaa','123456789'])await assert.rejects(emailOtp(null,{email:'demo@example.org',token}),/Invalid code/);
  await assert.rejects(emailOtp(null,{email:'bad'}),/Invalid address/);
});
test('failures never expose raw account or provider information',()=>{
  for(const status of [400,403,422,429,500,503,0])assert.doesNotMatch(message({status,message:'private'},true),/private/);
  assert.equal(message({code:'otp_expired'},true),message({code:'incorrect'},true));
  assert.match(message({status:429}),/wait/);
  assert.match(message({status:503}),/temporarily/);
});