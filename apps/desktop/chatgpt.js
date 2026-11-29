/**
 * „Mit ChatGPT anmelden“ (Windows) – OpenAI „Sign in with ChatGPT“ für Open-Source-/lokal laufende Apps:
 * OAuth 2.0 Authorization Code + PKCE, dynamische Client-Registrierung, Rückruf über http://127.0.0.1:<Port>/auth/callback.
 * Gleicher Ablauf wie Android/Mathe-App. Zugangsdaten mit safeStorage (DPAPI) in %APPDATA%.
 */
import { createHash, createPublicKey, randomBytes, randomUUID, verify as cryptoVerify } from 'node:crypto';
import { createServer } from 'node:http';

export const SIWC = {
  APP_NAME: 'KitchenPilot AI',
  ISSUER: 'https://auth.openai.com',
  AUTHORIZE: 'https://auth.openai.com/api/accounts/authorize',
  TOKEN: 'https://auth.openai.com/api/accounts/oauth/token',
  REVOKE: 'https://auth.openai.com/api/accounts/oauth/revoke',
  JWKS: 'https://auth.openai.com/.well-known/jwks.json',
  RESOURCE: 'https://api.openai.com/v1',
  SCOPES: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
};

const b64url = (b) => Buffer.from(b).toString('base64url');
const random = (n) => b64url(randomBytes(n));

/** store: { get(k), set(k, v|null) } – verschlüsselt; plain: { get(k), set(k,v) } */
export function createChatGptAuth({ store, plain, openExternal, fetchFn = fetch, onChange = () => {} }) {
  let phase = 'signedOut';
  let error = '';
  let abort = null;
  let refreshing = null;

  const creds = async () => { const s = await store.get('chatgpt_credentials'); try { return s ? JSON.parse(s) : null; } catch { return null; } };
  const status = async () => ({ phase, error, email: (await creds())?.email ?? '', welcomeShown: (await plain.get('welcome_shown')) === '1' });
  const set = async (p, e = '') => { phase = p; error = e; onChange(await status()); };
  const hostId = async () => { let h = await plain.get('chatgpt_host_id'); if (!h) { h = `urn:uuid:${randomUUID()}`; await plain.set('chatgpt_host_id', h); } return h; };

  async function withRetry(maxMs, fn) {
    const deadline = Date.now() + maxMs;
    for (;;) {
      try { return await fn(); } catch (e) {
        if (!(e instanceof TypeError) || Date.now() > deadline) throw e; // TypeError = Netzwerkfehler bei fetch
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }
  async function post(url, form) {
    const r = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() });
    const t = await r.text();
    if (!r.ok) throw new Error(`Token-Anfrage fehlgeschlagen (${r.status}).`);
    return t ? JSON.parse(t) : {};
  }

  function verifyIdToken(token, clientId, nonce, jwks) {
    const [h, p, s] = token.split('.');
    if (!s) throw new Error('Ungültiges ID-Token');
    const header = JSON.parse(Buffer.from(h, 'base64url').toString());
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (header.alg !== 'RS256') throw new Error('Nicht unterstützter Token-Algorithmus');
    const jwk = (jwks.keys ?? []).find((k) => k.kid === header.kid);
    if (!jwk) throw new Error('Signaturschlüssel nicht gefunden');
    const ok = cryptoVerify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' }), Buffer.from(s, 'base64url'));
    if (!ok) throw new Error('ID-Token-Signatur ungültig');
    if (claims.iss !== SIWC.ISSUER) throw new Error('Falscher Aussteller');
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(clientId)) throw new Error('ID-Token für falschen Empfänger');
    if ((claims.exp ?? 0) * 1000 < Date.now() - 60_000) throw new Error('ID-Token abgelaufen');
    if (claims.nonce !== nonce) throw new Error('Sicherheitsprüfung fehlgeschlagen (nonce).');
    return claims;
  }

  function listen() {
    return new Promise((resolve, reject) => {
      let done;
      const result = new Promise((res, rej) => { done = { res, rej }; });
      const server = createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (url.pathname !== '/auth/callback') { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
        res.end(`<html><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>Fertig!</h2><p>Sie können dieses Fenster schließen und zu <b>${SIWC.APP_NAME}</b> zurückkehren.</p></body></html>`);
        done.res(Object.fromEntries(url.searchParams));
      });
      const timer = setTimeout(() => done.rej(new Error('Zeitüberschreitung bei der Anmeldung.')), 5 * 60_000);
      const start = (port) => server.listen(port, '127.0.0.1');
      server.once('error', (e) => { if (e.code === 'EADDRINUSE') { server.removeAllListeners('error'); server.once('error', reject); start(0); } else reject(e); });
      server.once('listening', () => resolve({ port: server.address().port, result, close: () => { clearTimeout(timer); server.close(); } }));
      start(1455);
    });
  }

  async function runFlow(signal) {
    const savedClient = await plain.get('chatgpt_client_id');
    const previous = await creds();
    const state = random(24); const nonce = random(24); const verifier = random(48);
    const challenge = b64url(createHash('sha256').update(verifier).digest());
    const srv = await listen();
    signal.addEventListener('abort', () => srv.close());
    try {
      const redirect = `http://127.0.0.1:${srv.port}/auth/callback`;
      const params = new URLSearchParams({
        client_id: savedClient ?? 'dynamic_agent_client', ext_agent_host_id: await hostId(), response_type: 'code', redirect_uri: redirect,
        scope: SIWC.SCOPES, resource: SIWC.RESOURCE, state, nonce, code_challenge_method: 'S256', code_challenge: challenge,
      });
      if (!savedClient) params.set('agent_name_hint', SIWC.APP_NAME);
      if (previous) { params.set('id_token_hint', previous.idToken); params.set('login_hint', previous.email); }
      await openExternal(`${SIWC.AUTHORIZE}?${params}`);
      const q = await srv.result;
      if (q.state !== state) throw new Error('Sicherheitsprüfung fehlgeschlagen (state).');
      if (q.error) throw new Error(q.error === 'access_denied' ? 'Anmeldung abgelehnt oder ChatGPT-Abo-Nutzung nicht erlaubt.' : `OpenAI meldet: ${q.error}`);
      if (!q.code) throw new Error('Kein Autorisierungscode erhalten.');
      let clientId = savedClient;
      if (!savedClient) { if (!q.client_id) throw new Error('Registrierung unvollständig (keine client_id).'); clientId = q.client_id; }
      else if (q.client_id && q.client_id !== savedClient) throw new Error('Unerwartete client_id – Anmeldung verworfen.');
      const tokens = await withRetry(120_000, () => post(SIWC.TOKEN, { grant_type: 'authorization_code', client_id: clientId, code: q.code, code_verifier: verifier, redirect_uri: redirect, resource: SIWC.RESOURCE }));
      if (!tokens.id_token) throw new Error('Kein ID-Token erhalten.');
      const jwks = await withRetry(120_000, async () => (await fetchFn(SIWC.JWKS)).json());
      const claims = verifyIdToken(tokens.id_token, clientId, nonce, jwks);
      const scopes = String(tokens.scope ?? '').split(' ');
      if (!scopes.includes('chatgpt.tokens.use.direct')) throw new Error('Die Nutzung Ihres ChatGPT-Abos wurde nicht freigegeben.');
      if (!tokens.access_token || !tokens.refresh_token) throw new Error('Unvollständige Token-Antwort.');
      const c = { email: claims.email || 'ChatGPT-Konto', subject: claims.sub, clientId, idToken: tokens.id_token, accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000 };
      if (previous && savedClient && previous.subject !== c.subject) throw new Error('Anderes Konto als erwartet.');
      await plain.set('chatgpt_client_id', clientId);
      await store.set('chatgpt_credentials', JSON.stringify(c));
      return c;
    } finally { srv.close(); }
  }

  return {
    status,
    async init() { if (await creds()) phase = 'signedIn'; },
    async markWelcomeShown() { await plain.set('welcome_shown', '1'); },
    signIn() {
      abort?.abort();
      abort = new AbortController();
      const ctrl = abort;
      void set('inProgress');
      runFlow(ctrl.signal).then(() => set('signedIn')).catch((e) => { if (!ctrl.signal.aborted) set('error', e instanceof TypeError ? 'Keine Verbindung zu OpenAI. Bitte Internet prüfen.' : e.message); });
    },
    async cancel() { abort?.abort(); await set((await creds()) ? 'signedIn' : 'signedOut'); },
    async accessToken() {
      if (refreshing) return refreshing;
      refreshing = (async () => {
        const c = await creds();
        if (!c) throw new Error('Bitte zuerst mit ChatGPT anmelden.');
        if (c.expiresAt - 60_000 > Date.now()) return c.accessToken;
        let t;
        try { t = await withRetry(30_000, () => post(SIWC.TOKEN, { grant_type: 'refresh_token', client_id: c.clientId, refresh_token: c.refreshToken, resource: SIWC.RESOURCE })); }
        catch (e) {
          if (e instanceof TypeError) throw new Error('Keine Verbindung zu OpenAI.');
          await store.set('chatgpt_credentials', null);
          await set('error', 'Sitzung abgelaufen – bitte erneut mit ChatGPT anmelden.');
          throw new Error('Sitzung abgelaufen – bitte erneut mit ChatGPT anmelden.');
        }
        const u = { ...c, accessToken: t.access_token || c.accessToken, refreshToken: t.refresh_token || c.refreshToken, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000 };
        await store.set('chatgpt_credentials', JSON.stringify(u));
        return u.accessToken;
      })().finally(() => { refreshing = null; });
      return refreshing;
    },
    async signOut() {
      const c = await creds();
      if (c) { try { await post(SIWC.REVOKE, { token: c.refreshToken, token_type_hint: 'refresh_token', client_id: c.clientId }); } catch { /* offline */ } }
      await store.set('chatgpt_credentials', null);
      await set('signedOut');
      return status();
    },
  };
}
