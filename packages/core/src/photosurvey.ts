/**
 * Raumerfassung per Fotos: Der Nutzer fotografiert jede Wand (A–D), die KI wertet alle Fotos
 * gemeinsam aus und liefert strukturierte Schätzungen. Diese werden über die Fragen des
 * Planungsassistenten ins Projekt geschrieben – aber als „geschätzt“ (gelb), nie als bestätigt.
 * Selbst gemessene Referenzmaße (z. B. Wand A mit dem Zollstock) bleiben bestätigt (grün).
 */
import { manualMeasure, type Measurement } from './measure';
import type { Project, Room } from './model';
import { QUESTIONS, type Answer } from './interview';

export type WallLetter = 'A' | 'B' | 'C' | 'D';
export const WALL_LETTERS: WallLetter[] = ['A', 'B', 'C', 'D'];
export const LETTER_TO_WALL: Record<WallLetter, string> = { A: 'w1', B: 'w2', C: 'w3', D: 'w4' };
export const WALL_TO_LETTER: Record<string, WallLetter> = { w1: 'A', w2: 'B', w3: 'C', w4: 'D' };

/** Wie der Nutzer jede Wand fotografieren soll. */
export const PHOTO_WALL_GUIDE: Record<WallLetter, { name: string; how: string }> = {
  A: { name: 'Wand A – Küchenwand', how: 'die Wand, an der Ihre Küche hauptsächlich stehen soll. Stellen Sie sich an die gegenüberliegende Wand (C).' },
  B: { name: 'Wand B – rechts von A', how: 'Stellen Sie sich an Wand D und fotografieren Sie Wand B.' },
  C: { name: 'Wand C – gegenüber von A', how: 'Stellen Sie sich an Wand A und fotografieren Sie Wand C.' },
  D: { name: 'Wand D – links von A', how: 'Stellen Sie sich an Wand B und fotografieren Sie Wand D.' },
};

export interface PhotoPlace { wall: WallLetter; offsetCm: number | null; widthCm?: number | null; sillCm?: number | null; inward?: boolean | null }
export interface PhotoSurvey {
  walls: Partial<Record<WallLetter, number | null>>;
  heightCm: number | null;
  door: PhotoPlace | 'none' | null;
  windows: PhotoPlace[] | null;
  water: PhotoPlace | 'none' | null;
  stove: PhotoPlace | 'none' | null;
  radiator: PhotoPlace | 'none' | null;
  notes: string[];
}
/** Antwort auf die Frage „room.photos“. */
export interface PhotoSurveyAnswer {
  survey: PhotoSurvey;
  /** Selbst gemessene Wandlängen in cm (bestätigt). */
  reference?: Partial<Record<WallLetter, number>>;
  /** Wände, von denen Fotos vorliegen. */
  photographed: WallLetter[];
  /** Medien-IDs der ausgewerteten Fotos. */
  mediaIds?: string[];
}

/** Prompt für die gemeinsame Auswertung aller Wandfotos. */
export function photoSurveyPrompt(photos: WallLetter[], reference: Partial<Record<WallLetter, number>> = {}): string {
  const refs = Object.entries(reference).filter(([, v]) => v).map(([k, v]) => `Wand ${k} = ${v} cm (mit dem Zollstock gemessen, exakt)`);
  return `Du hilfst bei der Küchenplanung. Der Raum ist rechteckig. Grundriss von oben, wenn man im Raum steht und auf Wand A schaut:
Wand A = Küchenwand (vorne), Wand B = rechts von A, Wand C = gegenüber von A, Wand D = links von A.
Jedes Foto zeigt eine Wand, aufgenommen von der gegenüberliegenden Seite:
${photos.map((w, i) => `Bild ${i + 1}: Wand ${w}`).join('\n')}
${refs.length ? `Bekannte Maße als Maßstab: ${refs.join('; ')}.` : 'Es gibt kein gemessenes Maß. Nutze übliche Größen als Maßstab (Zimmertür ca. 201 cm hoch und 86 cm breit, Arbeitsplatte ca. 90 cm hoch, Unterschrank/Herd/Geschirrspüler 60 cm breit, Steckdose 8 cm, Fliesen, Lichtschalter ca. 105 cm hoch).'}

Abstände misst du immer von der RECHTEN Ecke der jeweiligen Wand (rechts auf dem Foto) bis zur nächstgelegenen Kante des Objekts.
Antworte NUR mit JSON in genau diesem Format, alle Maße in Zentimetern als Zahl:
{"walls":{"A":360,"B":300,"C":null,"D":null},
 "heightCm":250,
 "door":{"wall":"D","offsetCm":40,"widthCm":90,"inward":true},
 "windows":[{"wall":"C","offsetCm":120,"widthCm":120,"sillCm":100}],
 "water":{"wall":"A","offsetCm":150},
 "stove":{"wall":"A","offsetCm":280},
 "radiator":{"wall":"C","offsetCm":130,"widthCm":100},
 "notes":["kurze Hinweise, z. B. was nicht erkennbar war"]}
Regeln:
- Nur angeben, was du wirklich siehst. Unbekannt oder nicht erkennbar = null.
- "none" nur, wenn alle Wände fotografiert sind und es das Objekt sicher nicht gibt (z. B. "door":"none").
- "windows": [] nur, wenn auf allen Wänden sicher kein Fenster ist; sonst Liste der sichtbaren Fenster.
- Wasseranschluss: unter/neben der Spüle; Herdanschluss: hinter dem Herd bzw. Starkstromdose.
- Nicht fotografierte Wände: Länge null, außer sie ergibt sich aus der gegenüberliegenden Wand (Rechteck).
- Erfinde keine Werte.`;
}

const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
};
const letter = (v: unknown): WallLetter | null => {
  const s = String(v ?? '').trim().toUpperCase().replace(/^WAND\s*/, '');
  return (WALL_LETTERS as string[]).includes(s) ? (s as WallLetter) : null;
};
function place(v: unknown, opts: { width?: [number, number]; sill?: boolean; door?: boolean } = {}): PhotoPlace | 'none' | null {
  if (v === 'none') return 'none';
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const wall = letter(o.wall);
  if (!wall) return null;
  return {
    wall, offsetCm: num(o.offsetCm, 0, 2000),
    ...(opts.width ? { widthCm: num(o.widthCm, opts.width[0], opts.width[1]) } : {}),
    ...(opts.sill ? { sillCm: num(o.sillCm, 0, 250) } : {}),
    ...(opts.door ? { inward: typeof o.inward === 'boolean' ? o.inward : null } : {}),
  };
}

/** KI-Antwort robust lesen und auf plausible Werte prüfen. Wirft bei unlesbarer Antwort. */
export function parsePhotoSurvey(text: string): PhotoSurvey {
  const a = text.indexOf('{'); const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('Die KI hat keine auswertbare Antwort geliefert. Bitte erneut versuchen.');
  let j: Record<string, unknown>;
  try { j = JSON.parse(text.slice(a, b + 1)); } catch { throw new Error('Die KI-Antwort war unvollständig. Bitte erneut versuchen.'); }
  const wallsIn = (j.walls ?? {}) as Record<string, unknown>;
  const walls: PhotoSurvey['walls'] = {};
  for (const l of WALL_LETTERS) walls[l] = num(wallsIn[l], 100, 2000);
  const win = Array.isArray(j.windows) ? j.windows.map((w) => place(w, { width: [30, 500], sill: true })).filter((w): w is PhotoPlace => !!w && w !== 'none') : null;
  const radiator = place(j.radiator, { width: [20, 400] });
  return {
    walls, heightCm: num(j.heightCm, 180, 500),
    door: place(j.door, { width: [50, 300], door: true }),
    windows: win,
    water: place(j.water), stove: place(j.stove),
    radiator,
    notes: Array.isArray(j.notes) ? j.notes.map(String).slice(0, 10) : [],
  };
}

// ------------------------------------------------------------------ ins Projekt übernehmen

const isMeasure = (v: unknown): v is Measurement => !!v && typeof v === 'object' && 'valueMm' in v && 'status' in v && 'method' in v;

function collect(o: unknown, set: Set<unknown>) {
  if (!o || typeof o !== 'object') return;
  if (isMeasure(o)) { set.add(o); return; }
  for (const v of Object.values(o)) collect(v, set);
}
/** Neu entstandene Maße (nicht schon vorher im Raum) als KI-Schätzung markieren. */
function markEstimated<T>(o: T, before: Set<unknown>, mediaId?: string): T {
  if (!o || typeof o !== 'object') return o;
  if (isMeasure(o)) {
    if (before.has(o) || o.valueMm === null) return o;
    return { ...o, status: 'estimated', method: 'ai-estimate', confirmed: false, confirmedAt: undefined, uncertaintyMm: Math.max(100, Math.round(o.valueMm * 0.05)), source: 'KI-Schätzung aus Fotos', mediaId } as T;
  }
  if (Array.isArray(o)) return o.map((x) => markEstimated(x, before, mediaId)) as T;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, markEstimated(v, before, mediaId)])) as T;
}

/**
 * Fotoauswertung übernehmen: füllt die Raumfragen vor (Status „geschätzt“) und markiert sie als
 * erledigt; nur was fehlt, fragt der Assistent danach noch ab. Gemessene Referenzmaße bleiben bestätigt.
 */
export function applyPhotoSurvey(p: Project, ans: PhotoSurveyAnswer): Project {
  const s = ans.survey;
  const all = WALL_LETTERS.every((l) => ans.photographed.includes(l));
  let q = p;
  const filled: string[] = [];
  const run = (id: string, a: Answer) => {
    const qq = QUESTIONS.find((x) => x.id === id)!;
    const before = new Set<unknown>(); collect(q.room, before);
    q = qq.apply(q, a);
    q = { ...q, room: markEstimated<Room>(q.room, before, ans.mediaIds?.[0]) };
    filled.push(id);
  };
  const W = LETTER_TO_WALL;
  const pl = (x: PhotoPlace) => ({ wall: W[x.wall], offset: x.offsetCm ?? undefined });

  // Wände: Referenz (gemessen) geht vor Schätzung
  const ref = ans.reference ?? {};
  const len = (l: WallLetter) => s.walls[l] ?? null;
  const a = len('A') ?? len('C'); const b = len('B') ?? len('D');
  if (a && b) run('room.walls', { w1: a, w2: b, w3: len('C') ?? a, w4: len('D') ?? b });
  if (s.heightCm) run('room.height', s.heightCm);
  if (s.door === 'none' && all) run('room.door', null);
  else if (s.door && s.door !== 'none' && s.door.offsetCm !== null) run('room.door', { ...pl(s.door), width: s.door.widthCm ?? 90, inward: s.door.inward ?? true });
  if (s.windows) {
    const ok = s.windows.filter((w) => w.offsetCm !== null && w.widthCm);
    if (ok[0]) run('room.window', { ...pl(ok[0]), width: ok[0].widthCm, sill: ok[0].sillCm ?? 100 });
    else if (all && s.windows.length === 0) run('room.window', null);
    if (ok[1]) run('room.window2', { ...pl(ok[1]), width: ok[1].widthCm, sill: ok[1].sillCm ?? 100 });
    else if (ok[0] && all) run('room.window2', null);
  }
  if (s.water && s.water !== 'none') run('room.water', pl(s.water));
  if (s.stove && s.stove !== 'none') run('room.stove', pl(s.stove));
  if (s.radiator === 'none' && all) run('room.radiator', null);
  else if (s.radiator && s.radiator !== 'none' && s.radiator.offsetCm !== null && s.radiator.widthCm) run('room.radiator', { ...pl(s.radiator), width: s.radiator.widthCm });

  // Gemessene Wände bestätigt übernehmen (gegenüberliegende Wand übernimmt den Wert nur als Schätzung)
  const measured = (Object.entries(ref) as [WallLetter, number | undefined][]).filter(([, v]) => v && v >= 100 && v <= 2000);
  if (measured.length) {
    q = { ...q, room: { ...q.room, walls: q.room.walls.map((w) => {
      const m = measured.find(([l]) => W[l] === w.id);
      return m ? { ...w, lengthMm: manualMeasure(m[1]! * 10, { source: 'Selbst gemessen (Fotoerfassung)' }) } : w;
    }) } };
  }

  const done = [...new Set([...(q.interview?.done ?? []), ...filled])];
  const missingWalls = WALL_LETTERS.filter((l) => !ans.photographed.includes(l)).map((l) => `Von Wand ${l} gibt es kein Foto.`);
  return { ...q, interview: { ...q.interview, done, method: 'photos', fromPhotos: filled, photoNotes: [...missingWalls, ...s.notes] } };
}
