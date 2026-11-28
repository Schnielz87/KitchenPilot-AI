/** Server-Client: Konto, Projekt-Synchronisierung (mit Konfliktschutz), Kopplung, Live-Kanal, KI-Proxy. */
import { conflictCopy, decide, type Project, type TurnRequest, type TurnResult } from '@kitchenpilot/core';
import { deviceName } from './platform';
import { getState, importProject, replaceCurrent, setAuth, setSync, toast } from './store';

export class ApiError extends Error {
  constructor(message: string, public status: number, public body?: Record<string, unknown>) { super(message); }
}

function base(): string {
  const url = getState().settings.serverUrl.trim().replace(/\/+$/, '');
  if (!url) throw new ApiError('Kein Server eingerichtet. Bitte unter Einstellungen → Konto & Server die Serveradresse eintragen.', 0);
  return url;
}

export async function api<T = unknown>(method: string, path: string, body?: unknown, opts: { token?: string | null; signal?: AbortSignal } = {}): Promise<T> {
  const token = opts.token === undefined ? getState().auth.token : opts.token;
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method, signal: opts.signal,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Server nicht erreichbar. Bitte Internetverbindung prüfen.', 0);
  }
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* */ }
  if (!res.ok) {
    if (res.status === 401 && token) await setAuth({ token: null, email: null });
    throw new ApiError(String(data.error ?? `Serverfehler ${res.status}`), res.status, data);
  }
  return data as T;
}

// ------------------------------------------------------------ Konto

export async function register(email: string, password: string) {
  const r = await api<{ token: string; user: { email: string } }>('POST', '/api/auth/register', { email, password, deviceName: deviceName() }, { token: null });
  await setAuth({ token: r.token, email: r.user.email, kind: 'login' });
}
export async function login(email: string, password: string, totp?: string) {
  const r = await api<{ token: string; user: { email: string } }>('POST', '/api/auth/login', { email, password, totp, deviceName: deviceName() }, { token: null });
  await setAuth({ token: r.token, email: r.user.email, kind: 'login' });
}
export async function logout() {
  try { await api('POST', '/api/auth/logout', {}); } catch { /* offline */ }
  await setAuth({ token: null, email: null });
}

// ------------------------------------------------------------ Synchronisierung

export async function syncProject(p: Project): Promise<'synced' | 'pulled' | 'conflict' | 'skipped'> {
  const st = getState();
  if (!st.auth.token || !st.settings.serverUrl) return 'skipped';
  const meta = st.sync[p.id] ?? { baseRevision: 0, dirty: true, state: 'local' as const };
  let remote: { project: Project; revision: number } | null = null;
  try { remote = await api('GET', `/api/projects/${p.id}`); } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) { await setSync(p.id, { ...meta, state: e instanceof ApiError && e.status === 0 ? 'offline' : 'error', message: (e as Error).message }); throw e; }
  }
  const d = decide({ revision: meta.baseRevision, dirty: meta.dirty }, remote?.revision ?? null);
  if (d.action === 'none') { await setSync(p.id, { ...meta, state: 'synced', lastSync: new Date().toISOString() }); return 'synced'; }
  if (d.action === 'pull' && remote) {
    await replaceCurrent({ ...remote.project, revision: remote.revision });
    await setSync(p.id, { baseRevision: remote.revision, dirty: false, state: 'synced', lastSync: new Date().toISOString() });
    return 'pulled';
  }
  if (d.action === 'conflict' && remote) {
    // Kein Datenverlust: lokaler Stand wird als Konfliktkopie behalten, Serverstand übernommen.
    const copy = conflictCopy(p, deviceName());
    await importProject(copy);
    await setSync(copy.id, { baseRevision: 0, dirty: true, state: 'local' });
    await replaceCurrent({ ...remote.project, revision: remote.revision });
    await setSync(p.id, { baseRevision: remote.revision, dirty: false, state: 'conflict', lastSync: new Date().toISOString(), message: `Gleichzeitige Änderung erkannt. Ihr lokaler Stand wurde als „${copy.name}“ gesichert.` });
    toast(`Konflikt: Ihr lokaler Stand wurde als eigenes Projekt „${copy.name}“ gesichert.`, 'error');
    return 'conflict';
  }
  try {
    const r = await api<{ revision: number }>('PUT', `/api/projects/${p.id}`, { project: p, baseRevision: remote?.revision, device: deviceName() });
    await replaceCurrent({ ...p, revision: r.revision });
    await setSync(p.id, { baseRevision: r.revision, dirty: false, state: 'synced', lastSync: new Date().toISOString() });
    return 'synced';
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return syncProject(p); // erneut entscheiden (führt zu Konfliktkopie)
    await setSync(p.id, { ...meta, state: 'error', message: (e as Error).message });
    throw e;
  }
}

export async function pullRemoteList(): Promise<{ id: string; name: string; revision: number; updatedAt: string; role: string }[]> {
  return api('GET', '/api/projects');
}

export async function downloadProject(id: string) {
  const r = await api<{ project: Project; revision: number }>('GET', `/api/projects/${id}`);
  await importProject({ ...r.project, revision: r.revision });
  await setSync(id, { baseRevision: r.revision, dirty: false, state: 'synced', lastSync: new Date().toISOString() });
}

// ------------------------------------------------------------ Live-Ereignisse (SSE über fetch)

export function subscribe(projectId: string, onEvent: (event: string, data: unknown) => void): () => void {
  const ctrl = new AbortController();
  let stopped = false;
  const run = async () => {
    while (!stopped) {
      try {
        const res = await fetch(`${base()}/api/projects/${projectId}/events`, { headers: { Authorization: `Bearer ${getState().auth.token}` }, signal: ctrl.signal });
        if (!res.ok || !res.body) throw new Error(String(res.status));
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const ev = /^event: (.+)$/m.exec(chunk)?.[1];
            const data = /^data: (.+)$/m.exec(chunk)?.[1];
            if (ev && data) { try { onEvent(ev, JSON.parse(data)); } catch { /* */ } }
          }
        }
      } catch { /* Verbindung verloren */ }
      if (!stopped) await new Promise((r) => setTimeout(r, 3000));
    }
  };
  void run();
  return () => { stopped = true; ctrl.abort(); };
}

export const sendLive = (projectId: string, type: string, payload: unknown) => api('POST', `/api/projects/${projectId}/live`, { type, payload });

// ------------------------------------------------------------ KI über den Server

export async function serverAiTurn(req: TurnRequest, opts: { purpose?: string; cache?: boolean } = {}): Promise<TurnResult> {
  const s = getState().settings;
  return api('POST', '/api/ai/turn', { request: req, provider: s.aiProvider === 'openai-compatible' ? undefined : s.aiProvider, models: s.aiModels, purpose: opts.purpose, cache: opts.cache });
}
