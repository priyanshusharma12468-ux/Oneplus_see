const prefix = 'luminous.local.v1.';
const sessionKey = 'luminous.activeLocal';
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');

function storage(action) {
  try { return action(); }
  catch { throw new Error('Could not access browser storage. Allow site data and check available space.'); }
}

function session(record, token) {
  return {
    localGuestToken: token,
    user: {
      id: 'local:' + record.salt,
      isLocal: true,
      created_at: record.createdAt,
      app_metadata: { luminous_id: record.username },
      user_metadata: { full_name: record.name },
    },
  };
}

export function restoreLocal() {
  try {
    const active = JSON.parse(sessionStorage.getItem(sessionKey));
    if (!active || !/^[a-f0-9]{64}$/.test(active.token)) return null;
    const record = JSON.parse(localStorage.getItem(prefix + active.username));
    if (!record || record.salt !== active.salt) return null;
    return session(record, active.token);
  } catch { return null; }
}

export function endLocal() {
  storage(() => sessionStorage.removeItem(sessionKey));
}

export async function localLogin(mode, {username, password, fullName}) {
  if (!globalThis.crypto?.subtle) throw new Error('Local accounts require HTTPS or localhost.');
  if (!/^(?=.*[a-z])[a-z0-9._!#$+@-]{3,32}$/i.test(username) || !password || password.length < 8 || password.length > 128)
    throw new Error('Check your username and enter a password of at least 8 characters.');
  const signup = mode === 'signup';
  const name = fullName?.trim();
  if (signup && !name) throw new Error('Enter a display name.');
  const key = prefix + username.toLowerCase();
  const saved = storage(() => JSON.parse(localStorage.getItem(key)));
  const taken = 'That username already exists in this browser. Try signing in.';
  const invalid = 'Incorrect local username or password.';
  if (signup && saved) throw new Error(taken);
  if (!signup && !saved) throw new Error(invalid);
  const salt = saved?.salt ?? hex(crypto.getRandomValues(new Uint8Array(16)));
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name:'PBKDF2', hash:'SHA-256', salt:encoder.encode(salt), iterations:600000,
  }, base, 256);
  // Keep the API guest credential independent of the stored password verifier.
  const derive = async purpose => hex(await crypto.subtle.digest('SHA-256', encoder.encode(purpose + hex(bits))));
  const verifier = await derive('verify:');
  if (!signup && verifier !== saved.verifier) throw new Error(invalid);
  const token = await derive('guest:');
  const record = saved ?? {username, name, salt, verifier, createdAt:new Date().toISOString()};
  if (signup) {
    if (storage(() => localStorage.getItem(key)) !== null) throw new Error(taken);
    storage(() => localStorage.setItem(key, JSON.stringify(record)));
  }
  storage(() => sessionStorage.setItem(sessionKey, JSON.stringify({username:username.toLowerCase(), salt, token})));
  return session(record, token);
}
