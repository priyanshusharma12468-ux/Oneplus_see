import test from 'node:test';
import assert from 'node:assert/strict';
import { localLogin, restoreLocal, endLocal } from './src/services/localAccount.js';
import { guestId, scoped, setOwner } from './src/utils/identity.js';

function storage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key,value) => data.set(key,value),
    removeItem: key => data.delete(key),
    values: () => [...data.values()],
  };
}

test('local accounts isolate history and guest credentials across login, reload and logout', async () => {
  const local = storage();
  const tab = storage();
  Object.defineProperty(globalThis, 'localStorage', {value:local, configurable:true});
  Object.defineProperty(globalThis, 'sessionStorage', {value:tab, configurable:true});
  const credentials = {username:'Ada_24!', password:'local-test-42', fullName:'Ada'};
  const guest = guestId();
  const a = await localLogin('signup', credentials);
  assert.ok(!local.values().join('').includes(credentials.password));
  assert.ok(!local.values().join('').includes(a.localGuestToken));
  assert.deepEqual(restoreLocal(), a);
  setOwner(a.user.id, a.localGuestToken);
  assert.notEqual(guestId(), guest);
  local.setItem(scoped('history'), 'first scan');
  endLocal();
  setOwner(null);
  assert.equal(guestId(), guest);
  assert.equal(restoreLocal(), null);
  const lower = {...credentials,username:'ada_24!'};
  await assert.rejects(localLogin('signup', lower), /already exists/);
  await assert.rejects(localLogin('signin', {...lower,password:'wrong-password'}), /Incorrect/);
  assert.equal(restoreLocal(), null);
  const b = await localLogin('signup', {...credentials,username:'Ben+42'});
  setOwner(b.user.id,b.localGuestToken);
  assert.notEqual(guestId(),a.localGuestToken);
  assert.equal(local.getItem(scoped('history')), null);
  endLocal();
  const again = await localLogin('signin',lower);
  assert.deepEqual(again,a);
  setOwner(again.user.id,again.localGuestToken);
  assert.equal(local.getItem(scoped('history')), 'first scan');
  endLocal();
  setOwner(null);
});
