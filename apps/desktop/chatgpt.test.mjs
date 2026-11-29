// node --test: Ablauf „Mit ChatGPT anmelden“ gegen einen nachgebauten OpenAI-Autorisierungsserver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createChatGptAuth, SIWC } from './chatgpt.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
const idToken = (claims) => {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${h}.${p}.${sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
};

function harness({ grantScope = SIWC.SCOPES, badNonce = false, deny = false } = {}) {
  const secrets = new Map(); const plainMap = new Map(); const calls = [];
  let nonce;
  const fetchFn = async (url, opts = {}) => {
    calls.push(url);
    if (url === SIWC.JWKS) return new Response(JSON.stringify({ keys: [jwk] }));
    if (url === SIWC.TOKEN) {
      const f = new URLSearchParams(opts.body);
      if (f.get('grant_type') === 'refresh_token') return new Response(JSON.stringify({ access_token: 'at2', refresh_token: 'rt2', expires_in: 3600 }));
      assert.equal(f.get('resource'), SIWC.RESOURCE); assert.ok(f.get('code_verifier'));
      return new Response(JSON.stringify({ access_token: 'at1', refresh_token: 'rt1', expires_in: 3600, scope: grantScope,
        id_token: idToken({ iss: SIWC.ISSUER, aud: 'oaiapp_1', sub: 'user-1', email: 'a@example.com', exp: Math.floor(Date.now() / 1000) + 600, nonce: badNonce ? 'x' : nonce }) }));
    }
    if (url === SIWC.REVOKE) return new Response('{}');
    throw new Error('unerwartet ' + url);
  };
  const auth = createChatGptAuth({
    store: { get: async (k) => secrets.get(k) ?? null, set: async (k, v) => (v === null ? secrets.delete(k) : secrets.set(k, v)) },
    plain: { get: async (k) => plainMap.get(k) ?? null, set: async (k, v) => plainMap.set(k, v) },
    fetchFn,
    openExternal: async (url) => {
      const u = new URL(url);
      assert.equal(u.origin + u.pathname, SIWC.AUTHORIZE);
      assert.equal(u.searchParams.get('client_id'), 'dynamic_agent_client');
      assert.equal(u.searchParams.get('agent_name_hint'), 'KitchenPilot AI');
      assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
      assert.match(u.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
      nonce = u.searchParams.get('nonce');
      const cb = new URL(u.searchParams.get('redirect_uri'));
      cb.searchParams.set('state', u.searchParams.get('state'));
      if (deny) cb.searchParams.set('error', 'access_denied'); else { cb.searchParams.set('code', 'c1'); cb.searchParams.set('client_id', 'oaiapp_1'); }
      setTimeout(() => fetch(cb).catch(() => {}), 10);
    },
  });
  return { auth, secrets, calls };
}

const waitFor = async (auth, phases) => { for (let i = 0; i < 200; i++) { const s = await auth.status(); if (phases.includes(s.phase)) return s; await new Promise((r) => setTimeout(r, 25)); } throw new Error('Zeitüberschreitung'); };

test('erfolgreiche Anmeldung, Token, Erneuerung, Abmeldung', async () => {
  const { auth, secrets, calls } = harness();
  auth.signIn();
  const s = await waitFor(auth, ['signedIn', 'error']);
  assert.equal(s.phase, 'signedIn', s.error);
  assert.equal(s.email, 'a@example.com');
  assert.equal(await auth.accessToken(), 'at1');
  const c = JSON.parse(secrets.get('chatgpt_credentials')); c.expiresAt = Date.now(); secrets.set('chatgpt_credentials', JSON.stringify(c));
  assert.equal(await auth.accessToken(), 'at2');
  await auth.signOut();
  assert.equal((await auth.status()).phase, 'signedOut');
  assert.ok(calls.includes(SIWC.REVOKE));
});

test('ohne Abo-Freigabe (Scope) keine Anmeldung', async () => {
  const { auth } = harness({ grantScope: 'openid profile email offline_access' });
  auth.signIn();
  const s = await waitFor(auth, ['signedIn', 'error']);
  assert.equal(s.phase, 'error'); assert.match(s.error, /ChatGPT-Abos/);
});

test('falsche nonce wird abgelehnt', async () => {
  const { auth } = harness({ badNonce: true });
  auth.signIn();
  const s = await waitFor(auth, ['signedIn', 'error']);
  assert.equal(s.phase, 'error'); assert.match(s.error, /nonce/);
});

test('abgelehnte Anmeldung', async () => {
  const { auth } = harness({ deny: true });
  auth.signIn();
  const s = await waitFor(auth, ['signedIn', 'error']);
  assert.match(s.error, /abgelehnt/);
});
