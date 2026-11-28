/** Globales Live-Abo für das aktuelle Projekt: automatische Aktualisierung + LiveScan-Ereignisse. */
import { useEffect, useSyncExternalStore } from 'react';
import { subscribe, syncProject } from './api';
import { getState, toast, useStore } from './store';
import { deviceName } from './platform';

export interface LiveEvent { type: string; payload: unknown; from: string; at: string }
let log: LiveEvent[] = [];
const ls = new Set<() => void>();
const push = (e: LiveEvent) => { log = [e, ...log].slice(0, 100); ls.forEach((f) => f()); };
export const useLiveLog = () => useSyncExternalStore((cb) => { ls.add(cb); return () => ls.delete(cb); }, () => log);

export function useLiveSync() {
  const id = useStore((s) => s.current?.id);
  const token = useStore((s) => s.auth.token);
  const server = useStore((s) => s.settings.serverUrl);
  const synced = useStore((s) => (s.current ? (s.sync[s.current.id]?.baseRevision ?? 0) > 0 : false));
  useEffect(() => {
    if (!id || !token || !server || !synced) return;
    const me = deviceName();
    return subscribe(id, (ev, data) => {
      const d = data as Record<string, unknown>;
      if (ev === 'revision') {
        push({ type: 'revision', payload: d, from: String(d.device ?? 'Gerät'), at: new Date().toISOString() });
        const st = getState();
        if (st.current?.id === id && (st.sync[id]?.baseRevision ?? 0) < Number(d.revision)) void syncProject(st.current).catch(() => { /* später */ });
      } else if (ev === 'live') {
        const e = d as unknown as LiveEvent;
        push(e);
        if (e.type === 'feedback' && e.from !== me) toast(`Hinweis vom anderen Gerät: ${(e.payload as { text: string }).text}`, 'info');
      }
    });
  }, [id, token, server, synced]);
}

/** Automatischer Abgleich: nach Änderungen (entprellt) und bei Rückkehr der Verbindung. */
export function useAutoSync() {
  const cur = useStore((s) => s.current);
  const meta = useStore((s) => (s.current ? s.sync[s.current.id] : undefined));
  const token = useStore((s) => s.auth.token);
  useEffect(() => {
    if (!cur || !token || !meta?.dirty) return;
    const t = setTimeout(() => { void syncProject(getState().current!).catch(() => { /* Status wird angezeigt */ }); }, 2500);
    return () => clearTimeout(t);
  }, [cur?.updatedAt, token, meta?.dirty]);
  useEffect(() => {
    const on = () => { const c = getState().current; if (c && getState().auth.token) void syncProject(c).catch(() => {}); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, []);
}
