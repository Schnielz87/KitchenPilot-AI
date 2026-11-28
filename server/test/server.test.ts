import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProject, rectangularRoom, manualMeasure, type Project, type TurnResult } from '@kitchenpilot/core';
import { buildApp } from '../src/app';
import { totp } from '../src/security';
import { randomBytes } from 'node:crypto';

let clock = Date.parse('2026-11-28T12:00:00Z');
let app: Awaited<ReturnType<typeof buildApp>>;
const mails: { to: string; text: string }[] = [];
const aiCalls: unknown[] = [];

beforeEach(async () => {
  clock = Date.parse('2026-11-28T12:00:00Z');
  mails.length = 0;
  aiCalls.length = 0;
  app = await buildApp({
    dbPath: ':memory:', publicUrl: 'https://app.example', corsOrigins: ['https://app.example'], kek: randomBytes(32).toString('base64'),
    serverKeys: {}, defaultProvider: 'anthropic', monthlyLimitUsd: 1, production: false, now: () => clock,
    sendMail: async (to, _s, text) => { mails.push({ to, text }); },
    aiTurn: async (cfg, req) => { aiCalls.push({ cfg: { ...cfg, apiKey: cfg.apiKey ? 'set' : undefined }, req }); return { text: 'OK', toolCalls: [], usage: { inputTokens: 1000, outputTokens: 1000 }, costUsd: 0.6, model: cfg.models.complex, stop: 'end' } as TurnResult; },
  });
});
afterEach(async () => { await app.close(); });

async function call(method: string, url: string, body?: unknown, tok?: string) {
  const r = await app.inject({ method: method as 'GET', url, payload: body as object, headers: tok ? { authorization: `Bearer ${tok}` } : {} });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}

async function register(email: string) {
  const r = await call('POST', '/api/auth/register', { email, password: 'sehr-geheimes-pw', deviceName: 'Handy' });
  expect(r.status).toBe(200);
  return r.body.token as string;
}

function proj(name = 'Küche'): Project {
  return createProject(name, rectangularRoom(manualMeasure(3600), manualMeasure(3000), manualMeasure(2500)));
}

describe('Konten', () => {
  it('Registrierung, Login, falsches Passwort, Abmelden', async () => {
    await register('a@example.com');
    expect((await call('POST', '/api/auth/register', { email: 'a@example.com', password: 'sehr-geheimes-pw' })).status).toBe(409);
    expect((await call('POST', '/api/auth/register', { email: 'b@example.com', password: 'kurz' })).status).toBe(400);
    expect((await call('POST', '/api/auth/login', { email: 'a@example.com', password: 'falsch-falsch' })).status).toBe(401);
    const t = (await call('POST', '/api/auth/login', { email: 'A@example.com', password: 'sehr-geheimes-pw' })).body.token;
    expect((await call('GET', '/api/me', undefined, t)).body.email).toBe('a@example.com');
    await call('POST', '/api/auth/logout', {}, t);
    expect((await call('GET', '/api/me', undefined, t)).status).toBe(401);
  });

  it('Passwort-Wiederherstellung per einmaligem, befristetem Link', async () => {
    await register('a@example.com');
    await call('POST', '/api/auth/password/forgot', { email: 'a@example.com' });
    const tok = /token=([\w-]+)/.exec(mails[0].text)![1];
    expect((await call('POST', '/api/auth/password/reset', { token: tok, password: 'neues-passwort-123' })).status).toBe(200);
    expect((await call('POST', '/api/auth/password/reset', { token: tok, password: 'noch-ein-passwort' })).status).toBe(400);
    expect((await call('POST', '/api/auth/login', { email: 'a@example.com', password: 'neues-passwort-123' })).status).toBe(200);
  });

  it('Zwei-Faktor-Anmeldung', async () => {
    const t = await register('a@example.com');
    const { secret } = (await call('POST', '/api/auth/2fa/setup', {}, t)).body;
    expect((await call('POST', '/api/auth/2fa/enable', { code: totp(secret, clock) }, t)).status).toBe(200);
    const r = await call('POST', '/api/auth/login', { email: 'a@example.com', password: 'sehr-geheimes-pw' });
    expect(r.status).toBe(401);
    expect(r.body.totpRequired).toBe(true);
    expect((await call('POST', '/api/auth/login', { email: 'a@example.com', password: 'sehr-geheimes-pw', totp: totp(secret, clock) })).status).toBe(200);
  });
});

describe('Projekte & Synchronisierung', () => {
  it('Test 17 – fremde Benutzer erhalten keinen Zugriff', async () => {
    const a = await register('a@example.com');
    const b = await register('b@example.com');
    const p = proj();
    expect((await call('PUT', `/api/projects/${p.id}`, { project: p }, a)).body.revision).toBe(1);
    expect((await call('GET', `/api/projects/${p.id}`, undefined, b)).status).toBe(404);
    expect((await call('PUT', `/api/projects/${p.id}`, { project: p, baseRevision: 1 }, b)).status).toBe(404);
    expect((await call('GET', '/api/projects', undefined, b)).body).toEqual([]);
    expect((await call('GET', `/api/projects/${p.id}/versions/1`, undefined, b)).status).toBe(404);
    expect((await call('GET', `/api/projects/${p.id}`)).status).toBe(401);
  });

  it('Test 11 – parallele Änderungen: 409 statt Überschreiben, Versionshistorie bleibt', async () => {
    const a = await register('a@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, a);
    const r1 = await call('PUT', `/api/projects/${p.id}`, { project: { ...p, name: 'Handy-Stand' }, baseRevision: 1, device: 'Handy' }, a);
    expect(r1.body.revision).toBe(2);
    const r2 = await call('PUT', `/api/projects/${p.id}`, { project: { ...p, name: 'PC-Stand' }, baseRevision: 1, device: 'PC' }, a);
    expect(r2.status).toBe(409);
    expect(r2.body.project.name).toBe('Handy-Stand');
    expect((await call('GET', `/api/projects/${p.id}`, undefined, a)).body.project.name).toBe('Handy-Stand');
    const versions = (await call('GET', `/api/projects/${p.id}/versions`, undefined, a)).body;
    expect(versions.map((v: { revision: number }) => v.revision)).toEqual([2, 1]);
    expect((await call('GET', `/api/projects/${p.id}/versions/1`, undefined, a)).body.project.name).toBe('Küche');
  });

  it('ungültige Projektdaten werden abgelehnt', async () => {
    const a = await register('a@example.com');
    expect((await call('PUT', '/api/projects/x', { project: { id: 'x' } }, a)).status).toBe(400);
  });

  it('Familienmodus: Leserechte vs. Bearbeiten', async () => {
    const a = await register('a@example.com');
    const b = await register('b@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, a);
    await call('POST', `/api/projects/${p.id}/members`, { email: 'b@example.com', role: 'viewer' }, a);
    expect((await call('GET', `/api/projects/${p.id}`, undefined, b)).body.role).toBe('viewer');
    expect((await call('PUT', `/api/projects/${p.id}`, { project: p, baseRevision: 1 }, b)).status).toBe(403);
    await call('POST', `/api/projects/${p.id}/members`, { email: 'b@example.com', role: 'editor' }, a);
    expect((await call('PUT', `/api/projects/${p.id}`, { project: p, baseRevision: 1 }, b)).status).toBe(200);
  });
});

describe('Kitchen Sync – QR-Kopplung', () => {
  it('Test 9 – Scan auf dem Handy erscheint nach Kopplung vollständig am PC', async () => {
    const phone = await register('a@example.com');
    const p = proj('Gescannte Küche');
    p.room.openings.push({ id: 'win', kind: 'window', wallId: 'w3', offsetMm: manualMeasure(1000), widthMm: manualMeasure(1200), heightMm: manualMeasure(1200), sillMm: manualMeasure(1000) });
    await call('PUT', `/api/projects/${p.id}`, { project: p }, phone);
    const req = (await call('POST', '/api/pair/request', { deviceName: 'Büro-PC' })).body;
    expect(req.qr).not.toContain(req.pollSecret);
    expect(JSON.stringify(req.qr)).not.toMatch(/token|password|room/i);
    expect((await call('POST', '/api/pair/poll', { pairingId: req.pairingId, pollSecret: req.pollSecret })).body.status).toBe('pending');
    expect((await call('POST', '/api/pair/approve', { pairingId: req.pairingId, code: req.code, projectId: p.id }, phone)).status).toBe(200);
    const done = (await call('POST', '/api/pair/poll', { pairingId: req.pairingId, pollSecret: req.pollSecret })).body;
    expect(done.status).toBe('approved');
    const pc = done.token as string;
    const got = (await call('GET', `/api/projects/${p.id}`, undefined, pc)).body.project;
    expect(got.room).toEqual(p.room);
    expect(got.name).toBe('Gescannte Küche');
    // Token nur einmal
    expect((await call('POST', '/api/pair/poll', { pairingId: req.pairingId, pollSecret: req.pollSecret })).status).toBe(410);
    // Gerätetoken ist auf das Projekt beschränkt
    const other = proj('Anderes');
    await call('PUT', `/api/projects/${other.id}`, { project: other }, phone);
    expect((await call('GET', `/api/projects/${other.id}`, undefined, pc)).status).toBe(404);
    // Widerruf
    const sessions = (await call('GET', '/api/sessions', undefined, phone)).body as { id: string; kind: string }[];
    const dev = sessions.find((s) => s.kind === 'device')!;
    await call('DELETE', `/api/sessions/${dev.id}`, undefined, phone);
    expect((await call('GET', `/api/projects/${p.id}`, undefined, pc)).status).toBe(401);
  });

  it('Test 10 – abgelaufener QR-Code kann nicht verwendet werden', async () => {
    const phone = await register('a@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, phone);
    const req = (await call('POST', '/api/pair/request', {})).body;
    clock += 6 * 60_000;
    expect((await call('POST', '/api/pair/approve', { pairingId: req.pairingId, code: req.code, projectId: p.id }, phone)).status).toBe(410);
    expect((await call('POST', '/api/pair/poll', { pairingId: req.pairingId, pollSecret: req.pollSecret })).status).toBe(410);
  });

  it('falscher Code, Fehlversuchsgrenze', async () => {
    const phone = await register('a@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, phone);
    const req = (await call('POST', '/api/pair/request', {})).body;
    for (let i = 0; i < 5; i++) expect((await call('POST', '/api/pair/approve', { pairingId: req.pairingId, code: 'FALSCH00', projectId: p.id }, phone)).status).toBe(403);
    expect((await call('POST', '/api/pair/approve', { pairingId: req.pairingId, code: req.code, projectId: p.id }, phone)).status).toBe(429);
  });

  it('Kopplungscode vom Handy, einmalig am PC einlösbar', async () => {
    const phone = await register('a@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, phone);
    const offer = (await call('POST', '/api/pair/offer', { projectId: p.id }, phone)).body;
    const r = await call('POST', '/api/pair/redeem', { code: offer.code.toLowerCase(), deviceName: 'Laptop' });
    expect(r.status).toBe(200);
    expect((await call('GET', `/api/projects/${p.id}`, undefined, r.body.token)).status).toBe(200);
    expect((await call('POST', '/api/pair/redeem', { code: offer.code })).status).toBe(404);
  });
});

describe('KI-Proxy', () => {
  it('ohne Schlüssel 503, mit Nutzerschlüssel Aufruf + Verbrauch, Schlüssel nie im Klartext', async () => {
    const a = await register('a@example.com');
    const req = { request: { system: 's', messages: [{ role: 'user', content: 'Hallo' }], task: 'complex' } };
    expect((await call('POST', '/api/ai/turn', req, a)).status).toBe(503);
    expect((await call('PUT', '/api/ai/key', { provider: 'anthropic', apiKey: 'sk-ant-test-0123456789abcdef' }, a)).status).toBe(200);
    const st = (await call('GET', '/api/ai/status', undefined, a)).body;
    expect(JSON.stringify(st)).not.toContain('sk-ant');
    const r = await call('POST', '/api/ai/turn', req, a);
    expect(r.status).toBe(200);
    expect(r.body.text).toBe('OK');
    expect((await call('GET', '/api/ai/usage', undefined, a)).body).toHaveLength(1);
  });

  it('Zwischenspeicher vermeidet doppelte Analyseaufrufe', async () => {
    const a = await register('a@example.com');
    await call('PUT', '/api/ai/key', { provider: 'anthropic', apiKey: 'sk-ant-test-0123456789abcdef' }, a);
    const req = { request: { system: 's', messages: [{ role: 'user', content: 'Foto' }], task: 'vision' }, cache: true, purpose: 'photo' };
    await call('POST', '/api/ai/turn', req, a);
    const second = await call('POST', '/api/ai/turn', req, a);
    expect(second.body.cached).toBe(true);
    expect(aiCalls).toHaveLength(1);
  });
});

describe('DSGVO', () => {
  it('Export und Löschung des Kontos', async () => {
    const a = await register('a@example.com');
    const p = proj();
    await call('PUT', `/api/projects/${p.id}`, { project: p }, a);
    expect((await call('GET', '/api/me/export', undefined, a)).body.projects).toHaveLength(1);
    expect((await call('DELETE', '/api/me', { password: 'falsch' }, a)).status).toBe(401);
    expect((await call('DELETE', '/api/me', { password: 'sehr-geheimes-pw' }, a)).status).toBe(200);
    expect((await call('POST', '/api/auth/login', { email: 'a@example.com', password: 'sehr-geheimes-pw' })).status).toBe(401);
  });
});
