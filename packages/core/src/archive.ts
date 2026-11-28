/** Projektarchiv (§36): vollständiger Export/Import mit Prüfung und Migration. */
import { z } from 'zod';
import { SCHEMA_VERSION, type Project } from './model';

export const ARCHIVE_FORMAT = 'kitchenpilot-archive';

export interface ProjectArchive {
  format: typeof ARCHIVE_FORMAT;
  formatVersion: 1;
  exportedAt: string;
  app: string;
  project: Project;
  /** Medien als Base64 (optional, kann groß sein). */
  media?: Record<string, { mime: string; base64: string }>;
}

const measurement = z.object({ valueMm: z.number().nullable(), status: z.enum(['confirmed', 'sensor', 'estimated', 'unknown']), method: z.string(), confirmed: z.boolean() }).passthrough();

const ProjectShape = z.object({
  schemaVersion: z.number().int().min(1),
  id: z.string().min(1).max(100),
  name: z.string().max(200),
  createdAt: z.string(), updatedAt: z.string(), revision: z.number().int().min(0),
  room: z.object({ walls: z.array(z.object({ id: z.string(), name: z.string(), lengthMm: measurement, turnDeg: z.number() }).passthrough()).max(50), heightMm: measurement }).passthrough(),
  variants: z.array(z.object({ id: z.string(), modules: z.array(z.object({ id: z.string(), type: z.string(), widthMm: z.number() }).passthrough()).max(500) }).passthrough()).max(100),
}).passthrough();

export function exportArchive(p: Project, app: string, media?: ProjectArchive['media'], at = new Date().toISOString()): ProjectArchive {
  return { format: ARCHIVE_FORMAT, formatVersion: 1, exportedAt: at, app, project: p, media };
}

/** Bringt ältere Projektstände auf das aktuelle Schema (niemals Daten verwerfen). */
export function migrateProject(raw: Record<string, unknown>): Project {
  const p = { ...raw } as unknown as Project;
  const v = (raw.schemaVersion as number) ?? 1;
  if (v > SCHEMA_VERSION) throw new Error(`Projekt stammt aus einer neueren App-Version (Schema ${v}). Bitte App aktualisieren.`);
  // Schema 1 ist aktuell; zukünftige Migrationen hier schrittweise (v → v+1).
  p.products ??= []; p.offers ??= []; p.media ??= []; p.chat ??= []; p.tasks ??= []; p.comments ??= []; p.locks ??= [];
  p.steps ??= { current: 'room', visited: ['room'] };
  p.schemaVersion = SCHEMA_VERSION;
  return p;
}

export function importArchive(text: string, maxBytes = 200 * 1024 * 1024): { ok: true; archive: ProjectArchive } | { ok: false; error: string } {
  if (text.length > maxBytes) return { ok: false, error: 'Archiv ist zu groß.' };
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'Datei ist kein gültiges KitchenPilot-Archiv (JSON beschädigt).' }; }
  const d = data as Partial<ProjectArchive>;
  if (d?.format !== ARCHIVE_FORMAT) return { ok: false, error: 'Unbekanntes Dateiformat.' };
  const r = ProjectShape.safeParse(d.project);
  if (!r.success) return { ok: false, error: `Projektdaten ungültig: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  try {
    return { ok: true, archive: { ...(d as ProjectArchive), project: migrateProject(r.data as Record<string, unknown>) } };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Prüft ein vom Client gesendetes Projekt (Server-Synchronisierung). */
export function validateProject(data: unknown): { ok: true; project: Project } | { ok: false; error: string } {
  const r = ProjectShape.safeParse(data);
  if (!r.success) return { ok: false, error: r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  try { return { ok: true, project: migrateProject(r.data as Record<string, unknown>) }; } catch (e) { return { ok: false, error: (e as Error).message }; }
}
