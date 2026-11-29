/**
 * Lokaler Datenspeicher (offline-fähig): IndexedDB für Projekte und Medien, automatische Speicherung,
 * Rückgängig/Wiederholen. Synchronisierung mit dem Server übernimmt sync.ts.
 */
import { get, set, del, keys } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { createProject, emptyHistory, migrateProject, record, redo as redoH, undo as undoH, type History, type Project, type WizardStep } from '@kitchenpilot/core';

export interface ProjectMeta { id: string; name: string; updatedAt: string; demo?: boolean }
export interface SyncMeta { baseRevision: number; dirty: boolean; lastSync?: string; state: 'local' | 'synced' | 'pending' | 'conflict' | 'error' | 'offline'; message?: string }

export interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  serverUrl: string;
  aiMode: 'server' | 'device' | 'off';
  aiProvider: 'anthropic' | 'openai' | 'openai-compatible' | 'chatgpt';
  aiBaseUrl: string;
  aiModels: { simple: string; complex: string; vision: string };
  aiMonthlyLimitUsd: number;
  updateChannel: 'stable' | 'beta' | 'alpha' | 'dev';
  autoUpdateCheck: boolean;
  lastUpdateCheck?: string;
  voiceHints: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system', serverUrl: '', aiMode: 'off', aiProvider: 'anthropic', aiBaseUrl: '',
  aiModels: { simple: 'claude-haiku-5-5', complex: 'claude-opus-5-5', vision: 'claude-opus-5-5' },
  aiMonthlyLimitUsd: 5, updateChannel: 'alpha', autoUpdateCheck: true, voiceHints: false,
};

function loadSettings(): AppSettings {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('kp-settings') ?? '{}') }; } catch { return { ...DEFAULT_SETTINGS }; }
}

interface State {
  ready: boolean;
  projects: ProjectMeta[];
  current: Project | null;
  history: History;
  sync: Record<string, SyncMeta>;
  settings: AppSettings;
  auth: { token: string | null; email: string | null; kind?: 'login' | 'device'; projectId?: string | null };
  toast: { text: string; kind: 'info' | 'ok' | 'error'; at: number } | null;
}

let state: State = {
  ready: false, projects: [], current: null, history: emptyHistory(), sync: {}, settings: loadSettings(),
  auth: { token: null, email: null }, toast: null,
};
const listeners = new Set<() => void>();
function emit() { for (const l of listeners) l(); }
function setState(p: Partial<State>) { state = { ...state, ...p }; emit(); }

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => sel(state));
}
export const getState = () => state;

// ------------------------------------------------------------ Initialisierung

export async function initStore(): Promise<void> {
  try {
    const metas = ((await get('projects')) as ProjectMeta[] | undefined) ?? [];
    const sync = ((await get('sync')) as Record<string, SyncMeta> | undefined) ?? {};
    const auth = ((await get('auth')) as State['auth'] | undefined) ?? { token: null, email: null };
    const lastId = (await get('lastProject')) as string | undefined;
    setState({ projects: metas, sync, auth });
    if (lastId && metas.some((m) => m.id === lastId)) await openProject(lastId);
  } catch (e) {
    toast(`Lokaler Speicher nicht verfügbar: ${(e as Error).message}. Änderungen werden nicht dauerhaft gespeichert.`, 'error');
  }
  setState({ ready: true });
}

// ------------------------------------------------------------ Projekte

let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function persist(p: Project) {
  await set(`project:${p.id}`, p);
  const metas = state.projects.filter((m) => m.id !== p.id);
  metas.unshift({ id: p.id, name: p.name, updatedAt: p.updatedAt, demo: p.demo });
  setState({ projects: metas });
  await set('projects', metas);
}

export async function newProject(name: string): Promise<Project> {
  const p = createProject(name || 'Neue Küche');
  await persist(p);
  await markDirty(p.id);
  setState({ current: p, history: emptyHistory() });
  await set('lastProject', p.id);
  return p;
}

export async function openProject(id: string): Promise<void> {
  const raw = (await get(`project:${id}`)) as Record<string, unknown> | undefined;
  if (!raw) { toast('Projekt nicht gefunden.', 'error'); return; }
  try {
    setState({ current: migrateProject(raw), history: emptyHistory() });
    await set('lastProject', id);
  } catch (e) { toast((e as Error).message, 'error'); }
}

export function closeProject() { setState({ current: null }); void del('lastProject'); }

export async function importProject(p: Project, opts: { asCopy?: boolean } = {}): Promise<void> {
  const proj = opts.asCopy ? { ...p, id: `prj_${crypto.randomUUID()}`, revision: 0 } : p;
  await persist(proj);
  setState({ current: proj, history: emptyHistory() });
  await set('lastProject', proj.id);
}

export async function deleteProject(id: string): Promise<void> {
  await del(`project:${id}`);
  for (const k of await keys()) if (typeof k === 'string' && k.startsWith(`media:${id}:`)) await del(k);
  const metas = state.projects.filter((m) => m.id !== id);
  const sync = { ...state.sync }; delete sync[id];
  setState({ projects: metas, sync, current: state.current?.id === id ? null : state.current });
  await set('projects', metas);
  await set('sync', sync);
}

/** Zentrale Änderungsfunktion: speichert Verlauf (Undo), markiert für Sync, speichert automatisch. */
export function update(label: string, fn: (p: Project) => Project, opts: { history?: boolean } = {}): void {
  const cur = state.current;
  if (!cur) return;
  let next: Project;
  try { next = fn(cur); } catch (e) { toast(`Änderung nicht möglich: ${(e as Error).message}`, 'error'); return; }
  next = { ...next, updatedAt: new Date().toISOString() };
  setState({ current: next, history: opts.history === false ? state.history : record(state.history, cur, label) });
  scheduleSave(next);
}

function scheduleSave(p: Project) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void persist(p).then(() => markDirty(p.id)).catch((e) => toast(`Speichern fehlgeschlagen: ${e.message}`, 'error')); }, 300);
}

export function undo() {
  const cur = state.current;
  if (!cur) return;
  const r = undoH(state.history, cur);
  if (!r) return;
  setState({ current: r.project, history: r.history });
  scheduleSave(r.project);
  toast(`Rückgängig: ${r.label}`);
}
export function redo() {
  const cur = state.current;
  if (!cur) return;
  const r = redoH(state.history, cur);
  if (!r) return;
  setState({ current: r.project, history: r.history });
  scheduleSave(r.project);
  toast(`Wiederholt: ${r.label}`);
}

export function goStep(step: WizardStep) {
  update('Schritt', (p) => ({ ...p, steps: { current: step, visited: [...new Set([...p.steps.visited, step])] } }), { history: false });
}

/** Ersetzt den aktuellen Stand ohne Verlauf (z. B. nach Server-Abgleich). */
export async function replaceCurrent(p: Project) {
  setState({ current: state.current?.id === p.id ? p : state.current });
  await persist(p);
}

// ------------------------------------------------------------ Sync-Metadaten

export async function markDirty(id: string) {
  const m = state.sync[id] ?? { baseRevision: 0, dirty: true, state: 'local' as const };
  await setSync(id, { ...m, dirty: true, state: m.state === 'local' ? 'local' : 'pending' });
}
export async function setSync(id: string, m: SyncMeta) {
  const sync = { ...state.sync, [id]: m };
  setState({ sync });
  await set('sync', sync);
}

// ------------------------------------------------------------ Medien

export async function putMedia(projectId: string, mediaId: string, blob: Blob) { await set(`media:${projectId}:${mediaId}`, blob); }
export async function getMedia(projectId: string, mediaId: string): Promise<Blob | undefined> { return (await get(`media:${projectId}:${mediaId}`)) as Blob | undefined; }
export async function delMedia(projectId: string, mediaId: string) { await del(`media:${projectId}:${mediaId}`); }

// ------------------------------------------------------------ Einstellungen, Anmeldung, Hinweise

export function setSettings(p: Partial<AppSettings>) {
  const s = { ...state.settings, ...p };
  setState({ settings: s });
  try { localStorage.setItem('kp-settings', JSON.stringify(s)); } catch { /* privat */ }
}

export async function setAuth(a: State['auth']) {
  setState({ auth: a });
  await set('auth', a);
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(text: string, kind: 'info' | 'ok' | 'error' = 'info') {
  setState({ toast: { text, kind, at: Date.now() } });
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => setState({ toast: null }), kind === 'error' ? 7000 : 3500);
}
