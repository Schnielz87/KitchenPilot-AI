/** Rückgängig/Wiederholen für Projektänderungen (Vorschläge der KI, Editor-Aktionen). */
import type { Project } from './model';

export interface History {
  past: { label: string; project: Project }[];
  future: { label: string; project: Project }[];
  limit: number;
}

export function emptyHistory(limit = 50): History {
  return { past: [], future: [], limit };
}

/** Speichert den bisherigen Stand und gibt den neuen zurück. */
export function record(h: History, before: Project, label: string): History {
  const past = [...h.past, { label, project: before }].slice(-h.limit);
  return { ...h, past, future: [] };
}

export function undo(h: History, current: Project): { history: History; project: Project; label: string } | null {
  const last = h.past[h.past.length - 1];
  if (!last) return null;
  return { history: { ...h, past: h.past.slice(0, -1), future: [{ label: last.label, project: current }, ...h.future] }, project: last.project, label: last.label };
}

export function redo(h: History, current: Project): { history: History; project: Project; label: string } | null {
  const next = h.future[0];
  if (!next) return null;
  return { history: { ...h, past: [...h.past, { label: next.label, project: current }], future: h.future.slice(1) }, project: next.project, label: next.label };
}
