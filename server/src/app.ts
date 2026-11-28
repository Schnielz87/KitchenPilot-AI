/**
 * KitchenPilot AI – API-Server.
 * Konten, Sitzungen/Geräte, Projekte mit Revisionen & Versionshistorie, Freigaben (Familienmodus),
 * QR-Kopplung, Live-Kanal (LiveScan Companion), KI-Proxy mit Verbrauchslimit.
 */
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import type { ServerResponse } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { DEFAULT_MODELS, runTurn, validateProject, type AiConfig, type ProviderId, type TurnRequest } from '@kitchenpilot/core';
import { openDb, schemaVersion, type DB } from './db';
import { base32Encode, hashPassword, pairingCode, safeEqualHex, seal, sha256, token, unseal, verifyPassword, verifyTotp } from './security';

export interface ServerConfig {
  dbPath: string;
  publicUrl: string;
  corsOrigins: string[];
  kek?: string;
  serverKeys: Partial<Record<ProviderId, string>>;
  defaultProvider: ProviderId;
  monthlyLimitUsd: number;
  sendMail?: (to: string, subject: string, text: string) => Promise<void>;
  production: boolean;
  /** Für Tests: Zeitquelle und KI-Aufruf ersetzbar. */
  now?: () => number;
  aiTurn?: typeof runTurn;
}

type Role = 'owner' | 'editor' | 'viewer';
interface Auth { userId: string; tokenHash: string; kind: 'login' | 'device'; projectId: string | null; deviceName: string | null }

const LOGIN_DAYS = 30;
const DEVICE_DAYS = 180;
const PAIR_MINUTES = 5;
const OFFER_MINUTES = 10;
const MAX_PROJECT_BYTES = 25 * 1024 * 1024;

export async function buildApp(cfg: ServerConfig) {
  const db: DB = openDb(cfg.dbPath);
  const now = () => new Date(cfg.now ? cfg.now() : Date.now());
  const iso = () => now().toISOString();
  const addMin = (m: number) => new Date(now().getTime() + m * 60_000).toISOString();
  const aiTurn = cfg.aiTurn ?? runTurn;

  const app = Fastify({ logger: cfg.production ? { level: 'info', redact: ['req.headers.authorization'] } : false, bodyLimit: MAX_PROJECT_BYTES, trustProxy: true });
  await app.register(cors, { origin: cfg.corsOrigins, credentials: false, methods: ['GET', 'POST', 'PUT', 'DELETE'] });
  await app.register(rateLimit, { global: false });

  const audit = (userId: string | null, event: string, detail: unknown, ip?: string) =>
    db.prepare('INSERT INTO audit (at, user_id, event, detail, ip) VALUES (?, ?, ?, ?, ?)').run(iso(), userId, event, JSON.stringify(detail ?? null), ip ?? null);

  const fail = (reply: FastifyReply, code: number, message: string, extra: Record<string, unknown> = {}) => reply.code(code).send({ error: message, ...extra });

  // ------------------------------------------------------------ Sitzungen
  function createSession(userId: string, kind: 'login' | 'device', deviceName: string | null, projectId: string | null) {
    const t = token();
    db.prepare('INSERT INTO sessions (token_hash, user_id, kind, device_name, project_id, created_at, last_seen, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(sha256(t), userId, kind, deviceName, projectId, iso(), iso(), addMin((kind === 'login' ? LOGIN_DAYS : DEVICE_DAYS) * 1440));
    return t;
  }

  function authOf(req: FastifyRequest): Auth | null {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return null;
    const th = sha256(h.slice(7).trim());
    const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(th) as Record<string, string | number | null> | undefined;
    if (!s || s.revoked || String(s.expires_at) < iso()) return null;
    db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').run(iso(), th);
    return { userId: String(s.user_id), tokenHash: th, kind: s.kind as Auth['kind'], projectId: (s.project_id as string) ?? null, deviceName: (s.device_name as string) ?? null };
  }

  const need = (req: FastifyRequest, reply: FastifyReply, loginOnly = false): Auth | null => {
    const a = authOf(req);
    if (!a) { fail(reply, 401, 'Nicht angemeldet oder Sitzung abgelaufen.'); return null; }
    if (loginOnly && a.kind !== 'login') { fail(reply, 403, 'Diese Aktion ist nur mit vollständiger Anmeldung möglich.'); return null; }
    return a;
  };

  function roleFor(a: Auth, projectId: string): Role | null {
    if (a.kind === 'device' && a.projectId !== projectId) return null;
    const p = db.prepare('SELECT owner_id FROM projects WHERE id = ? AND deleted_at IS NULL').get(projectId) as { owner_id: string } | undefined;
    if (!p) return null;
    if (p.owner_id === a.userId) return 'owner';
    const m = db.prepare('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, a.userId) as { role: Role } | undefined;
    return m?.role ?? null;
  }
  const canWrite = (r: Role | null) => r === 'owner' || r === 'editor';

  // ------------------------------------------------------------ Live-Abos (SSE)
  const subscribers = new Map<string, Set<ServerResponse>>();
  function broadcast(projectId: string, event: string, data: unknown) {
    for (const res of subscribers.get(projectId) ?? []) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  // ------------------------------------------------------------ Routen
  app.get('/api/health', async () => ({ ok: true, schema: schemaVersion(db), time: iso() }));

  const authLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

  app.post('/api/auth/register', authLimit, async (req, reply) => {
    const b = req.body as { email?: string; password?: string; displayName?: string; deviceName?: string };
    const email = (b?.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail(reply, 400, 'Bitte eine gültige E-Mail-Adresse angeben.');
    if (!b.password || b.password.length < 10 || b.password.length > 200) return fail(reply, 400, 'Das Passwort muss mindestens 10 Zeichen lang sein.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return fail(reply, 409, 'Für diese E-Mail-Adresse existiert bereits ein Konto.');
    const id = randomUUID();
    db.prepare('INSERT INTO users (id, email, pw_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)').run(id, email, await hashPassword(b.password), b.displayName?.slice(0, 80) ?? null, iso());
    audit(id, 'register', { email }, req.ip);
    return { token: createSession(id, 'login', b.deviceName?.slice(0, 80) ?? null, null), user: { id, email } };
  });

  app.post('/api/auth/login', authLimit, async (req, reply) => {
    const b = req.body as { email?: string; password?: string; totp?: string; deviceName?: string };
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get((b?.email ?? '').trim().toLowerCase()) as Record<string, string | number> | undefined;
    const ok = u && b.password ? await verifyPassword(b.password, String(u.pw_hash)) : false;
    if (!u || !ok) { audit(u ? String(u.id) : null, 'login-failed', { email: b?.email }, req.ip); return fail(reply, 401, 'E-Mail oder Passwort falsch.'); }
    if (u.totp_enabled) {
      if (!b.totp) return fail(reply, 401, 'Bestätigungscode der Authenticator-App erforderlich.', { totpRequired: true });
      if (!verifyTotp(String(u.totp_secret), b.totp, now().getTime())) return fail(reply, 401, 'Bestätigungscode ungültig.', { totpRequired: true });
    }
    audit(String(u.id), 'login', { device: b.deviceName }, req.ip);
    return { token: createSession(String(u.id), 'login', b.deviceName?.slice(0, 80) ?? null, null), user: { id: u.id, email: u.email } };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    db.prepare('UPDATE sessions SET revoked = 1 WHERE token_hash = ?').run(a.tokenHash);
    return { ok: true };
  });

  app.post('/api/auth/password/forgot', authLimit, async (req, reply) => {
    const email = String((req.body as { email?: string })?.email ?? '').trim().toLowerCase();
    if (!cfg.sendMail) return fail(reply, 503, 'E-Mail-Versand ist auf diesem Server nicht eingerichtet.');
    const u = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (u) {
      const t = token();
      db.prepare('INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(t), u.id, addMin(30));
      await cfg.sendMail(email, 'KitchenPilot AI: Passwort zurücksetzen', `Zum Zurücksetzen Ihres Passworts öffnen Sie innerhalb von 30 Minuten diesen Link:\n${cfg.publicUrl}/#/passwort?token=${t}\n\nFalls Sie das nicht angefordert haben, ignorieren Sie diese E-Mail.`);
      audit(u.id, 'password-reset-requested', null, req.ip);
    }
    return { ok: true, message: 'Falls ein Konto existiert, wurde eine E-Mail versendet.' };
  });

  app.post('/api/auth/password/reset', authLimit, async (req, reply) => {
    const b = req.body as { token?: string; password?: string };
    if (!b?.password || b.password.length < 10) return fail(reply, 400, 'Das Passwort muss mindestens 10 Zeichen lang sein.');
    const r = db.prepare('SELECT * FROM reset_tokens WHERE token_hash = ?').get(sha256(String(b.token ?? ''))) as Record<string, string | number> | undefined;
    if (!r || r.used || String(r.expires_at) < iso()) return fail(reply, 400, 'Link ungültig oder abgelaufen.');
    db.prepare('UPDATE reset_tokens SET used = 1 WHERE token_hash = ?').run(r.token_hash);
    db.prepare('UPDATE users SET pw_hash = ? WHERE id = ?').run(await hashPassword(b.password), r.user_id);
    db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(r.user_id);
    audit(String(r.user_id), 'password-reset', null, req.ip);
    return { ok: true };
  });

  app.post('/api/auth/2fa/setup', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const secret = base32Encode(randomBytes(20));
    db.prepare('UPDATE users SET totp_secret = ?, totp_enabled = 0 WHERE id = ?').run(secret, a.userId);
    const u = db.prepare('SELECT email FROM users WHERE id = ?').get(a.userId) as { email: string };
    return { secret, otpauth: `otpauth://totp/KitchenPilot%20AI:${encodeURIComponent(u.email)}?secret=${secret}&issuer=KitchenPilot%20AI` };
  });
  app.post('/api/auth/2fa/enable', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const u = db.prepare('SELECT totp_secret FROM users WHERE id = ?').get(a.userId) as { totp_secret: string | null };
    if (!u.totp_secret || !verifyTotp(u.totp_secret, String((req.body as { code?: string })?.code ?? ''), now().getTime())) return fail(reply, 400, 'Code ungültig.');
    db.prepare('UPDATE users SET totp_enabled = 1 WHERE id = ?').run(a.userId);
    audit(a.userId, '2fa-enabled', null, req.ip);
    return { ok: true };
  });

  app.get('/api/me', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const u = db.prepare('SELECT id, email, display_name, created_at, totp_enabled, settings FROM users WHERE id = ?').get(a.userId) as Record<string, unknown>;
    return { ...u, settings: JSON.parse(String(u.settings)), session: { kind: a.kind, projectId: a.projectId, deviceName: a.deviceName } };
  });

  app.put('/api/me/settings', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const s = JSON.stringify(req.body ?? {});
    if (s.length > 20_000) return fail(reply, 400, 'Einstellungen zu groß.');
    db.prepare('UPDATE users SET settings = ? WHERE id = ?').run(s, a.userId);
    return { ok: true };
  });

  /** DSGVO: vollständiger Datenexport. */
  app.get('/api/me/export', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const user = db.prepare('SELECT id, email, display_name, created_at, settings FROM users WHERE id = ?').get(a.userId);
    const projects = (db.prepare('SELECT id, data, revision FROM projects WHERE owner_id = ? AND deleted_at IS NULL').all(a.userId) as { data: string }[]).map((p) => JSON.parse(p.data));
    const sessions = db.prepare('SELECT kind, device_name, created_at, last_seen FROM sessions WHERE user_id = ?').all(a.userId);
    const usage = db.prepare('SELECT at, model, input_tokens, output_tokens, cost_usd FROM ai_usage WHERE user_id = ?').all(a.userId);
    return { exportedAt: iso(), user, projects, sessions, aiUsage: usage };
  });

  /** DSGVO: Konto und alle Daten löschen. */
  app.delete('/api/me', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const pw = String((req.body as { password?: string })?.password ?? '');
    const u = db.prepare('SELECT pw_hash FROM users WHERE id = ?').get(a.userId) as { pw_hash: string };
    if (!(await verifyPassword(pw, u.pw_hash))) return fail(reply, 401, 'Passwort zur Bestätigung erforderlich.');
    const ids = (db.prepare('SELECT id FROM projects WHERE owner_id = ?').all(a.userId) as { id: string }[]).map((x) => x.id);
    db.exec('BEGIN');
    for (const id of ids) {
      db.prepare('DELETE FROM project_versions WHERE project_id = ?').run(id);
      db.prepare('DELETE FROM project_members WHERE project_id = ?').run(id);
    }
    db.prepare('DELETE FROM projects WHERE owner_id = ?').run(a.userId);
    db.prepare('DELETE FROM project_members WHERE user_id = ?').run(a.userId);
    for (const t of ['sessions', 'reset_tokens', 'ai_usage', 'ai_keys', 'ai_cache']) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(a.userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(a.userId);
    db.exec('COMMIT');
    audit(null, 'account-deleted', { projects: ids.length }, req.ip);
    return { ok: true };
  });

  // Geräteverwaltung
  app.get('/api/sessions', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const rows = db.prepare('SELECT token_hash, kind, device_name, project_id, created_at, last_seen, expires_at FROM sessions WHERE user_id = ? AND revoked = 0 AND expires_at > ? ORDER BY last_seen DESC').all(a.userId, iso()) as Record<string, string>[];
    return rows.map((r) => ({ id: r.token_hash.slice(0, 24), kind: r.kind, deviceName: r.device_name, projectId: r.project_id, createdAt: r.created_at, lastSeen: r.last_seen, current: r.token_hash === a.tokenHash }));
  });
  app.delete('/api/sessions/:id', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (!/^[0-9a-f]{24}$/.test(id)) return fail(reply, 400, 'Ungültige ID.');
    const r = db.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND substr(token_hash, 1, 24) = ?").run(a.userId, id);
    audit(a.userId, 'session-revoked', { id }, req.ip);
    return { ok: r.changes > 0 };
  });

  // ------------------------------------------------------------ Projekte
  app.get('/api/projects', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const rows = db.prepare(`SELECT p.id, p.name, p.revision, p.updated_at, p.owner_id, COALESCE(m.role, 'owner') AS role FROM projects p
      LEFT JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
      WHERE p.deleted_at IS NULL AND (p.owner_id = ? OR m.user_id IS NOT NULL) ORDER BY p.updated_at DESC`).all(a.userId, a.userId) as Record<string, unknown>[];
    return rows.filter((r) => a.kind === 'login' || r.id === a.projectId).map((r) => ({ id: r.id, name: r.name, revision: r.revision, updatedAt: r.updated_at, role: r.owner_id === a.userId ? 'owner' : r.role }));
  });

  app.get('/api/projects/:id', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    const role = roleFor(a, id);
    if (!role) return fail(reply, 404, 'Projekt nicht gefunden.');
    const p = db.prepare('SELECT data, revision, updated_at, updated_by FROM projects WHERE id = ?').get(id) as Record<string, string | number>;
    return { project: JSON.parse(String(p.data)), revision: p.revision, updatedAt: p.updated_at, updatedBy: p.updated_by, role };
  });

  /** Anlegen oder Aktualisieren. baseRevision ≠ Serverstand → 409, nichts wird überschrieben. */
  app.put('/api/projects/:id', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    const b = req.body as { project?: unknown; baseRevision?: number; device?: string };
    const v = validateProject(b?.project);
    if (!v.ok) return fail(reply, 400, `Projektdaten ungültig: ${v.error}`);
    if (v.project.id !== id) return fail(reply, 400, 'Projekt-ID passt nicht.');
    const existing = db.prepare('SELECT owner_id, revision, data, deleted_at FROM projects WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
    const device = (b.device ?? a.deviceName ?? '').slice(0, 80) || null;
    if (!existing) {
      if (a.kind !== 'login') return fail(reply, 403, 'Gekoppelte Geräte können keine neuen Projekte anlegen.');
      const data = JSON.stringify({ ...v.project, revision: 1 });
      db.exec('BEGIN');
      db.prepare('INSERT INTO projects (id, owner_id, name, data, revision, updated_at, updated_by) VALUES (?, ?, ?, ?, 1, ?, ?)').run(id, a.userId, v.project.name, data, iso(), device);
      db.prepare('INSERT INTO project_versions (project_id, revision, data, created_at, device, user_id) VALUES (?, 1, ?, ?, ?, ?)').run(id, data, iso(), device, a.userId);
      db.exec('COMMIT');
      return { revision: 1 };
    }
    if (existing.deleted_at) return fail(reply, 410, 'Projekt wurde gelöscht.');
    const role = roleFor(a, id);
    if (!role) return fail(reply, 404, 'Projekt nicht gefunden.');
    if (!canWrite(role)) return fail(reply, 403, 'Nur Leserechte für dieses Projekt.');
    const cur = Number(existing.revision);
    if (b.baseRevision !== cur) {
      return fail(reply, 409, 'Das Projekt wurde zwischenzeitlich auf einem anderen Gerät geändert.', { revision: cur, project: JSON.parse(String(existing.data)) });
    }
    const next = cur + 1;
    const data = JSON.stringify({ ...v.project, revision: next });
    db.exec('BEGIN');
    db.prepare('UPDATE projects SET data = ?, name = ?, revision = ?, updated_at = ?, updated_by = ? WHERE id = ?').run(data, v.project.name, next, iso(), device, id);
    db.prepare('INSERT INTO project_versions (project_id, revision, data, created_at, device, user_id) VALUES (?, ?, ?, ?, ?, ?)').run(id, next, data, iso(), device, a.userId);
    db.exec('COMMIT');
    broadcast(id, 'revision', { revision: next, device });
    return { revision: next };
  });

  app.delete('/api/projects/:id', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (roleFor(a, id) !== 'owner') return fail(reply, 404, 'Projekt nicht gefunden.');
    db.prepare('UPDATE projects SET deleted_at = ? WHERE id = ?').run(iso(), id);
    audit(a.userId, 'project-deleted', { id }, req.ip);
    return { ok: true };
  });

  app.get('/api/projects/:id/versions', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (!roleFor(a, id)) return fail(reply, 404, 'Projekt nicht gefunden.');
    return db.prepare('SELECT revision, created_at AS createdAt, device FROM project_versions WHERE project_id = ? ORDER BY revision DESC LIMIT 200').all(id);
  });

  app.get('/api/projects/:id/versions/:rev', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const { id, rev } = req.params as { id: string; rev: string };
    if (!roleFor(a, id)) return fail(reply, 404, 'Projekt nicht gefunden.');
    const r = db.prepare('SELECT data FROM project_versions WHERE project_id = ? AND revision = ?').get(id, Number(rev)) as { data: string } | undefined;
    if (!r) return fail(reply, 404, 'Version nicht gefunden.');
    return { project: JSON.parse(r.data) };
  });

  // Familienmodus: Mitglieder
  app.post('/api/projects/:id/members', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (roleFor(a, id) !== 'owner') return fail(reply, 403, 'Nur der Eigentümer kann Personen einladen.');
    const b = req.body as { email?: string; role?: Role };
    if (!b?.role || !['editor', 'viewer'].includes(b.role)) return fail(reply, 400, 'Rolle editor oder viewer angeben.');
    const u = db.prepare('SELECT id FROM users WHERE email = ?').get(String(b.email ?? '').trim().toLowerCase()) as { id: string } | undefined;
    if (!u) return fail(reply, 404, 'Zu dieser E-Mail-Adresse gibt es kein Konto. Die Person muss sich zuerst registrieren.');
    db.prepare('INSERT OR REPLACE INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(id, u.id, b.role);
    audit(a.userId, 'member-added', { id, role: b.role }, req.ip);
    return { ok: true };
  });
  app.get('/api/projects/:id/members', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (!roleFor(a, id)) return fail(reply, 404, 'Projekt nicht gefunden.');
    return db.prepare('SELECT u.email, m.role FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = ?').all(id);
  });
  app.delete('/api/projects/:id/members/:email', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const { id, email } = req.params as { id: string; email: string };
    if (roleFor(a, id) !== 'owner') return fail(reply, 403, 'Nur der Eigentümer kann Personen entfernen.');
    db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = (SELECT id FROM users WHERE email = ?)').run(id, email.toLowerCase());
    return { ok: true };
  });

  // Live-Kanal: Ereignisse (SSE über fetch mit Authorization-Header)
  app.get('/api/projects/:id/events', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (!roleFor(a, id)) return fail(reply, 404, 'Projekt nicht gefunden.');
    reply.hijack();
    const res = reply.raw;
    const origin = req.headers.origin;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive',
      ...(origin && cfg.corsOrigins.includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ revision: (db.prepare('SELECT revision FROM projects WHERE id = ?').get(id) as { revision: number }).revision })}\n\n`);
    const set = subscribers.get(id) ?? new Set();
    set.add(res);
    subscribers.set(id, set);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => { clearInterval(ping); set.delete(res); });
  });

  /** LiveScan Companion: Erfassungsdaten/Rückmeldungen in Echtzeit an alle verbundenen Geräte (nicht gespeichert). */
  app.post('/api/projects/:id/live', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const id = (req.params as { id: string }).id;
    if (!canWrite(roleFor(a, id))) return fail(reply, 404, 'Projekt nicht gefunden.');
    const body = req.body as { type?: string; payload?: unknown };
    if (!body?.type || !/^[a-z-]{2,30}$/.test(body.type)) return fail(reply, 400, 'Ungültiger Ereignistyp.');
    const s = JSON.stringify(body.payload ?? null);
    if (s.length > 200_000) return fail(reply, 413, 'Ereignis zu groß – Fotos bitte über die Projektsynchronisierung übertragen.');
    broadcast(id, 'live', { type: body.type, payload: body.payload, from: a.deviceName ?? a.kind, at: iso() });
    return { ok: true, listeners: subscribers.get(id)?.size ?? 0 };
  });

  // ------------------------------------------------------------ Kopplung (QR / Code)
  const pairLimit = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  /** PC zeigt QR-Code: Anfrage ohne Anmeldung. QR enthält nur ID + Einmalcode, keine Zugangsdaten. */
  app.post('/api/pair/request', pairLimit, async (req) => {
    const id = randomUUID();
    const code = pairingCode();
    const poll = token();
    const deviceName = String((req.body as { deviceName?: string })?.deviceName ?? 'PC').slice(0, 80);
    db.prepare("INSERT INTO pairings (id, code_hash, poll_hash, created_at, expires_at, status, device_name) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
      .run(id, sha256(code), sha256(poll), iso(), addMin(PAIR_MINUTES), deviceName);
    return { pairingId: id, code, pollSecret: poll, expiresAt: addMin(PAIR_MINUTES), qr: `${cfg.publicUrl}/#/koppeln?i=${id}&c=${code}` };
  });

  /** Smartphone (angemeldet) scannt QR und gibt ein Projekt frei. */
  app.post('/api/pair/approve', pairLimit, async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const b = req.body as { pairingId?: string; code?: string; projectId?: string };
    const p = db.prepare('SELECT * FROM pairings WHERE id = ?').get(String(b?.pairingId ?? '')) as Record<string, string | number> | undefined;
    if (!p || p.status !== 'pending') return fail(reply, 404, 'Kopplung nicht gefunden oder bereits verwendet.');
    if (String(p.expires_at) < iso()) { db.prepare("UPDATE pairings SET status = 'expired' WHERE id = ?").run(p.id); return fail(reply, 410, 'QR-Code abgelaufen. Bitte am PC einen neuen Code erzeugen.'); }
    if (Number(p.attempts) >= 5) return fail(reply, 429, 'Zu viele Fehlversuche.');
    if (!safeEqualHex(sha256(String(b.code ?? '').toUpperCase()), String(p.code_hash))) {
      db.prepare('UPDATE pairings SET attempts = attempts + 1 WHERE id = ?').run(p.id);
      return fail(reply, 403, 'Code falsch.');
    }
    if (!b.projectId || roleFor(a, b.projectId) === null) return fail(reply, 404, 'Projekt nicht gefunden.');
    db.prepare("UPDATE pairings SET status = 'approved', user_id = ?, project_id = ? WHERE id = ?").run(a.userId, b.projectId, p.id);
    audit(a.userId, 'pairing-approved', { device: p.device_name, project: b.projectId }, req.ip);
    return { ok: true, deviceName: p.device_name };
  });

  /** PC fragt ab; nach Freigabe genau einmal ein Gerätetoken. */
  app.post('/api/pair/poll', pairLimit, async (req, reply) => {
    const b = req.body as { pairingId?: string; pollSecret?: string };
    const p = db.prepare('SELECT * FROM pairings WHERE id = ?').get(String(b?.pairingId ?? '')) as Record<string, string | number> | undefined;
    if (!p || !safeEqualHex(sha256(String(b.pollSecret ?? '')), String(p.poll_hash))) return fail(reply, 404, 'Kopplung nicht gefunden.');
    if (p.status === 'consumed') return fail(reply, 410, 'Kopplung wurde bereits verwendet.');
    if (String(p.expires_at) < iso()) { db.prepare("UPDATE pairings SET status = 'expired' WHERE id = ?").run(p.id); return fail(reply, 410, 'QR-Code abgelaufen.'); }
    if (p.status !== 'approved') return { status: 'pending' };
    const upd = db.prepare("UPDATE pairings SET status = 'consumed' WHERE id = ? AND status = 'approved'").run(p.id);
    if (upd.changes !== 1) return fail(reply, 410, 'Kopplung wurde bereits verwendet.');
    return { status: 'approved', token: createSession(String(p.user_id), 'device', String(p.device_name), String(p.project_id)), projectId: p.project_id };
  });

  /** Alternative: Smartphone erzeugt Kopplungscode/Übergabelink, PC löst ihn ein. */
  app.post('/api/pair/offer', pairLimit, async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    const projectId = String((req.body as { projectId?: string })?.projectId ?? '');
    if (!roleFor(a, projectId)) return fail(reply, 404, 'Projekt nicht gefunden.');
    const id = randomUUID();
    const code = pairingCode();
    db.prepare("INSERT INTO pairings (id, code_hash, poll_hash, created_at, expires_at, status, project_id, user_id) VALUES (?, ?, '', ?, ?, 'offered', ?, ?)")
      .run(id, sha256(code), iso(), addMin(OFFER_MINUTES), projectId, a.userId);
    return { code, expiresAt: addMin(OFFER_MINUTES), link: `${cfg.publicUrl}/#/koppeln?code=${code}` };
  });

  app.post('/api/pair/redeem', pairLimit, async (req, reply) => {
    const b = req.body as { code?: string; deviceName?: string };
    const code = String(b?.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const p = db.prepare("SELECT * FROM pairings WHERE code_hash = ? AND status = 'offered'").get(sha256(code)) as Record<string, string> | undefined;
    if (!p) return fail(reply, 404, 'Code ungültig oder bereits verwendet.');
    if (p.expires_at < iso()) { db.prepare("UPDATE pairings SET status = 'expired' WHERE id = ?").run(p.id); return fail(reply, 410, 'Code abgelaufen.'); }
    const upd = db.prepare("UPDATE pairings SET status = 'consumed', device_name = ? WHERE id = ? AND status = 'offered'").run(String(b.deviceName ?? 'PC').slice(0, 80), p.id);
    if (upd.changes !== 1) return fail(reply, 410, 'Code bereits verwendet.');
    audit(p.user_id, 'pairing-redeemed', { project: p.project_id }, req.ip);
    return { token: createSession(p.user_id, 'device', String(b.deviceName ?? 'PC').slice(0, 80), p.project_id), projectId: p.project_id };
  });

  // ------------------------------------------------------------ KI-Proxy
  const monthSpend = (userId: string) => (db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS s FROM ai_usage WHERE user_id = ? AND at >= ?').get(userId, iso().slice(0, 7) + '-01') as { s: number }).s;

  function userKey(userId: string, provider: ProviderId): string | undefined {
    if (!cfg.kek) return undefined;
    const r = db.prepare('SELECT ciphertext FROM ai_keys WHERE user_id = ? AND provider = ?').get(userId, provider) as { ciphertext: string } | undefined;
    return r ? unseal(r.ciphertext, cfg.kek) : undefined;
  }

  app.get('/api/ai/status', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const providers = (['anthropic', 'openai'] as ProviderId[]).map((p) => ({ provider: p, userKey: !!userKey(a.userId, p), serverKey: !!cfg.serverKeys[p] }));
    return { providers, defaultProvider: cfg.defaultProvider, monthSpendUsd: monthSpend(a.userId), monthlyLimitUsd: cfg.monthlyLimitUsd, keyStorage: !!cfg.kek };
  });

  app.put('/api/ai/key', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    if (!cfg.kek) return fail(reply, 503, 'Sichere Schlüsselablage ist auf diesem Server nicht eingerichtet (SERVER_KEK fehlt).');
    const b = req.body as { provider?: ProviderId; apiKey?: string };
    if (!b?.provider || !['anthropic', 'openai'].includes(b.provider) || !b.apiKey || b.apiKey.length < 20 || b.apiKey.length > 400) return fail(reply, 400, 'Anbieter und gültigen Schlüssel angeben.');
    db.prepare('INSERT OR REPLACE INTO ai_keys (user_id, provider, ciphertext, created_at) VALUES (?, ?, ?, ?)').run(a.userId, b.provider, seal(b.apiKey.trim(), cfg.kek), iso());
    audit(a.userId, 'ai-key-stored', { provider: b.provider }, req.ip);
    return { ok: true };
  });
  app.delete('/api/ai/key/:provider', async (req, reply) => {
    const a = need(req, reply, true); if (!a) return;
    db.prepare('DELETE FROM ai_keys WHERE user_id = ? AND provider = ?').run(a.userId, (req.params as { provider: string }).provider);
    audit(a.userId, 'ai-key-deleted', null, req.ip);
    return { ok: true };
  });

  app.get('/api/ai/usage', async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    return db.prepare('SELECT at, model, input_tokens AS inputTokens, output_tokens AS outputTokens, cost_usd AS costUsd, purpose FROM ai_usage WHERE user_id = ? ORDER BY id DESC LIMIT 200').all(a.userId);
  });

  app.post('/api/ai/turn', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const a = need(req, reply); if (!a) return;
    const b = req.body as { request?: TurnRequest; provider?: ProviderId; models?: Partial<AiConfig['models']>; purpose?: string; cache?: boolean };
    const r = b?.request;
    if (!r || typeof r.system !== 'string' || !Array.isArray(r.messages) || !['simple', 'complex', 'vision'].includes(r.task)) return fail(reply, 400, 'Ungültige KI-Anfrage.');
    const provider = b.provider ?? cfg.defaultProvider;
    const own = userKey(a.userId, provider);
    const apiKey = own ?? cfg.serverKeys[provider];
    if (!apiKey) return fail(reply, 503, 'Für diesen KI-Anbieter ist kein Schlüssel hinterlegt. Bitte in den Einstellungen einen eigenen API-Schlüssel speichern.');
    if (!own && cfg.monthlyLimitUsd > 0 && monthSpend(a.userId) >= cfg.monthlyLimitUsd) return fail(reply, 429, `Monatliches KI-Limit (${cfg.monthlyLimitUsd} USD) erreicht.`);
    const cacheKey = b.cache && !r.tools?.length ? sha256(JSON.stringify({ provider, m: b.models, r })) : null;
    if (cacheKey) {
      const hit = db.prepare('SELECT result FROM ai_cache WHERE key = ? AND user_id = ?').get(cacheKey, a.userId) as { result: string } | undefined;
      if (hit) return { ...JSON.parse(hit.result), cached: true };
    }
    const models = { ...DEFAULT_MODELS[provider], ...(b.models ?? {}) };
    try {
      const res = await aiTurn({ provider, apiKey, models, monthlyLimitUsd: 0 }, r);
      db.prepare('INSERT INTO ai_usage (user_id, at, model, input_tokens, output_tokens, cost_usd, purpose) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(a.userId, iso(), res.model, res.usage.inputTokens, res.usage.outputTokens, res.costUsd, String(b.purpose ?? 'chat').slice(0, 40));
      if (cacheKey) db.prepare('INSERT OR REPLACE INTO ai_cache (key, user_id, result, created_at) VALUES (?, ?, ?, ?)').run(cacheKey, a.userId, JSON.stringify(res), iso());
      return res;
    } catch (e) {
      const kind = (e as { kind?: string }).kind;
      return fail(reply, kind === 'auth' ? 502 : kind === 'rate' ? 429 : 502, (e as Error).message, { kind });
    }
  });

  app.addHook('onClose', async () => { db.close(); });
  return app;
}
