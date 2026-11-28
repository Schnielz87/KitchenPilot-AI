/**
 * Synchronisierung (§28): optimistische Nebenläufigkeit über Revisionen.
 * Konflikt = Server hat eine neuere Revision als die Basis der lokalen Änderung.
 * Dann wird NICHTS überschrieben: es entsteht eine Konfliktkopie, der Nutzer entscheidet.
 */
import { newId, nowIso } from './ids';
import type { Project } from './model';

export type SyncState = 'synced' | 'pending' | 'offline' | 'conflict' | 'error';

export interface SyncDecision {
  action: 'push' | 'pull' | 'none' | 'conflict';
  reason: string;
}

/** local.revision = Basisrevision (zuletzt synchronisiert); dirty = lokale ungesicherte Änderungen. */
export function decide(local: { revision: number; dirty: boolean }, remoteRevision: number | null): SyncDecision {
  if (remoteRevision === null) return local.dirty || local.revision === 0 ? { action: 'push', reason: 'Neu auf dem Server' } : { action: 'none', reason: 'Kein Serverstand' };
  if (remoteRevision === local.revision) return local.dirty ? { action: 'push', reason: 'Lokale Änderungen hochladen' } : { action: 'none', reason: 'Aktuell' };
  if (remoteRevision > local.revision) return local.dirty ? { action: 'conflict', reason: 'Auf einem anderen Gerät wurde gleichzeitig geändert' } : { action: 'pull', reason: 'Neuerer Stand auf dem Server' };
  return { action: 'push', reason: 'Lokale Revision neuer' };
}

/** Konfliktkopie: Der lokale Stand bleibt als eigenes Projekt erhalten – kein Datenverlust. */
export function conflictCopy(local: Project, deviceName: string): Project {
  return { ...local, id: newId('prj'), name: `${local.name} (Konflikt ${deviceName}, ${nowIso().slice(0, 16).replace('T', ' ')})`, revision: 0, updatedAt: nowIso() };
}

/** Feldweises Zusammenführen ohne Verlust: Varianten, Produkte, Medien, Kommentare werden vereinigt. */
export function mergeUnion(remote: Project, local: Project): Project {
  const byId = <T extends { id: string }>(a: T[], b: T[]) => { const m = new Map(a.map((x) => [x.id, x])); for (const x of b) if (!m.has(x.id)) m.set(x.id, x); return [...m.values()]; };
  return {
    ...remote,
    variants: byId(remote.variants, local.variants),
    products: byId(remote.products, local.products),
    media: byId(remote.media, local.media),
    comments: byId(remote.comments, local.comments),
    chat: byId(remote.chat, local.chat).sort((a, b) => a.at.localeCompare(b.at)),
    tasks: byId(remote.tasks, local.tasks),
    offers: byId(remote.offers, local.offers),
  };
}
