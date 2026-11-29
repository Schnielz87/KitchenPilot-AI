/**
 * Planungsassistent: führt wie ein Küchenfachberater Frage für Frage durch die Planung.
 * Reihenfolge: 1. Ihr Raum (Ist-Zustand) → 2. Ihr Bedarf → 3. Gestaltung der neuen Küche → Vorschau.
 * Jede Frage weiß, ob sie relevant ist, welchen Wert sie vorbelegt und wie die Antwort ins Projekt geschrieben wird.
 * Eingaben in Zentimetern (wie Nutzer messen), intern Millimeter.
 */
import { manualMeasure, isKnown, unknownMeasure } from './measure';
import { newId } from './ids';
import { MODULE_DEFAULTS, MODULE_LABELS } from './catalog';
import type { ApplianceCategory, LayoutType, Module, Project, StyleId, Variant, Wishes } from './model';
import { planStandardVariants } from './planner';
import { rectangularRoom } from './project';
import { applyPhotoSurvey, type PhotoSurveyAnswer } from './photosurvey';

export type Phase = 'raum' | 'bedarf' | 'gestaltung';
export const PHASE_LABEL: Record<Phase, string> = { raum: 'Ihr Raum heute', bedarf: 'Ihr Bedarf', gestaltung: 'Ihre neue Küche' };

export interface Option { value: string; label: string; hint?: string; swatch?: string }
export interface Field { key: string; label: string; kind: 'wall' | 'cm' | 'yesno' | 'select'; hint?: string; min?: number; max?: number; optional?: boolean; options?: Option[] }

export type Answer = number | string | string[] | Record<string, unknown> | null;

export interface Question {
  id: string;
  phase: Phase;
  title: string;
  help?: string;
  kind: 'cm' | 'number' | 'choice' | 'multi' | 'form' | 'photos' | 'photocheck';
  unit?: string;
  min?: number;
  max?: number;
  options?: Option[];
  /** Felder eines Formulars – fest oder abhängig vom Projekt (z. B. je gewähltem Gerät). */
  fields?: Field[] | ((p: Project) => Field[]);
  /** Antwort „gibt es nicht / weiß ich nicht“ (Antwort = null). */
  noneLabel?: string;
  /** Wand, die in der Skizze hervorgehoben wird. */
  highlightWall?: string;
  relevant?: (p: Project) => boolean;
  value?: (p: Project) => Answer | undefined;
  apply: (p: Project, a: Answer) => Project;
}

export const WALLS: Option[] = [
  { value: 'w1', label: 'A', hint: 'Küchenwand' }, { value: 'w2', label: 'B', hint: 'rechts' },
  { value: 'w3', label: 'C', hint: 'gegenüber' }, { value: 'w4', label: 'D', hint: 'links' },
];

export const cm = (v: unknown) => manualMeasure(Math.round(Number(v) * 10));
const toCm = (mm: number | null | undefined) => (mm === null || mm === undefined ? undefined : Math.round(mm / 10));
const W = (p: Project, wishes: Partial<Wishes>): Project => ({ ...p, wishes: { ...p.wishes, ...wishes } });
const withInterview = (p: Project, x: Partial<NonNullable<Project['interview']>>): Project => ({ ...p, interview: { done: p.interview?.done ?? [], ...p.interview, ...x } });
export const isRect = (p: Project) => p.room.walls.length === 4 && p.room.walls.every((w) => Math.abs(w.turnDeg - 90) < 1);
const hasAppl = (p: Project, c: ApplianceCategory) => (p.wishes.appliances.length ? p.wishes.appliances : DEFAULT_APPL).includes(c);
const DEFAULT_APPL: ApplianceCategory[] = ['sink', 'dishwasher', 'cooktop', 'oven', 'fridge', 'hood'];
const BRANDS = ['Miele', 'Siemens', 'Bosch', 'Neff', 'AEG', 'Samsung', 'LG', 'Bauknecht', 'Beko', 'Gorenje', 'Liebherr'];
const SINK_BRANDS = ['Blanco', 'Franke', 'Grohe', 'Hansgrohe', 'Schock'];
const APPLIANCE_LABEL: Record<ApplianceCategory, string> = { oven: 'Backofen', cooktop: 'Kochfeld', fridge: 'Kühlschrank', freezer: 'Gefrierschrank', dishwasher: 'Geschirrspüler', hood: 'Dunstabzug', microwave: 'Mikrowelle', sink: 'Spüle', tap: 'Armatur', coffee: 'Kaffeevollautomat', steamer: 'Dampfgarer' };
/** Gerätekategorien, für die Markenwünsche abgefragt werden (Elektrogeräte; bei „each“ auch Spüle/Armatur). */
const brandCats = (p: Project): ApplianceCategory[] => {
  const apps = p.wishes.appliances.length ? p.wishes.appliances : DEFAULT_APPL;
  const electric = apps.filter((c) => c !== 'sink' && c !== 'tap');
  return p.wishes.brandMode === 'each' && apps.includes('sink') ? [...electric, 'sink', 'tap'] : electric;
};
const strengthOf = (p: Project): 'must' | 'prefer' => p.wishes.brandWishes[0]?.strength ?? 'prefer';

function setWall(p: Project, id: string, v: unknown): Project {
  return { ...p, room: { ...p.room, walls: p.room.walls.map((w) => (w.id === id ? { ...w, lengthMm: cm(v) } : w)) } };
}

/** Öffnung/Anschluss/Hindernis einer Art ersetzen (nicht anhäufen, wenn der Nutzer zurückgeht). */
function placeConnection(p: Project, kind: 'water' | 'stove', a: Answer): Project {
  const others = p.room.connections.filter((c) => !c.id.startsWith(`ia-${kind}`));
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { ...p, room: { ...p.room, connections: others } };
  const f = a as Record<string, unknown>;
  const list = [{ id: `ia-${kind}`, kind, wallId: String(f.wall), offsetMm: f.offset !== undefined && f.offset !== '' ? cm(f.offset) : unknownMeasure(), heightMm: unknownMeasure(), visibility: 'user' as const }];
  if (kind === 'water') list.push({ id: 'ia-water-drain', kind: 'drain' as never, wallId: String(f.wall), offsetMm: list[0].offsetMm, heightMm: unknownMeasure(), visibility: 'user' as const });
  return { ...p, room: { ...p.room, connections: [...others, ...list] } };
}

function readPlace(p: Project, id: string): Record<string, unknown> | undefined {
  const c = p.room.connections.find((x) => x.id === id);
  return c ? { wall: c.wallId, offset: toCm(c.offsetMm.valueMm) } : undefined;
}

function windowQuestion(id: string, openingId: string, title: string, noneLabel: string, relevant?: (p: Project) => boolean): Question {
  return {
    id, phase: 'raum', kind: 'form', title, noneLabel, relevant,
    help: 'Tippen Sie in der Skizze auf die Wand mit dem Fenster. Abstand von der rechten Ecke bis zur Fensterkante; die Brüstung ist die Höhe vom Boden bis zur Fensterbank.',
    fields: [
      { key: 'wall', label: 'Wand', kind: 'wall' },
      { key: 'offset', label: 'Abstand von der rechten Ecke', kind: 'cm', min: 0, max: 2000 },
      { key: 'width', label: 'Breite des Fensters', kind: 'cm', min: 30, max: 500 },
      { key: 'sill', label: 'Höhe der Fensterbank über dem Boden', kind: 'cm', min: 0, max: 250, hint: 'meist 90–110 cm' },
    ],
    value: (p) => { const d = p.room.openings.find((o) => o.id === openingId); return d ? { wall: d.wallId, offset: toCm(d.offsetMm.valueMm), width: toCm(d.widthMm.valueMm), sill: toCm(d.sillMm.valueMm) } : undefined; },
    apply: (p, a) => {
      const others = p.room.openings.filter((o) => o.id !== openingId && !(openingId === 'ia-window' && !a && o.id === 'ia-window2'));
      if (!a || typeof a !== 'object') return { ...p, room: { ...p.room, openings: others } };
      const f = a as Record<string, unknown>;
      return { ...p, room: { ...p.room, openings: [...others, { id: openingId, kind: 'window', wallId: String(f.wall), offsetMm: cm(f.offset), widthMm: cm(f.width), heightMm: manualMeasure(1200), sillMm: cm(f.sill) }] } };
    },
  };
}

export const QUESTIONS: Question[] = [
  // ------------------------------------------------------------------ 1. Ihr Raum
  {
    id: 'room.shape', phase: 'raum', kind: 'choice', title: 'Welche Form hat Ihr Küchenraum?',
    help: 'Die meisten Küchen sind rechteckig. Schräge Wände oder Vorsprünge können Sie später im Raum-Editor ergänzen.',
    options: [{ value: 'rect', label: 'Rechteckig', hint: 'vier gerade Wände' }, { value: 'other', label: 'Andere Form', hint: 'L-Raum, Vorsprünge, Schrägen' }],
    value: (p) => (p.room.walls.length === 0 ? undefined : isRect(p) ? 'rect' : 'other'),
    apply: (p, a) => (a === 'rect' && !isRect(p) ? { ...p, room: { ...rectangularRoom(), openings: [], connections: p.room.connections, obstacles: [], existing: p.room.existing, heightMm: p.room.heightMm } } : p),
  },
  {
    id: 'room.method', phase: 'raum', kind: 'choice', title: 'Wie möchten Sie Ihren Raum erfassen?',
    help: 'Mit Fotos geht es am schnellsten: Die KI erkennt Fenster, Tür, Anschlüsse und schätzt die Maße. Geschätzte Werte sind gelb markiert und werden vor einer Bestellung noch einmal nachgemessen.',
    relevant: isRect,
    options: [
      { value: 'photos', label: '📷 Mit Fotos', hint: 'jede Wand einmal fotografieren – die KI trägt alles ein (ChatGPT nötig)' },
      { value: 'manual', label: '✏️ Selbst eintragen', hint: 'Maße mit dem Zollstock messen und eingeben' },
    ],
    value: (p) => p.interview?.method,
    apply: (p, a) => withInterview(p, { method: a === 'photos' ? 'photos' : 'manual' }),
  },
  {
    id: 'room.photos', phase: 'raum', kind: 'photos', title: 'Fotografieren Sie Ihre Küche',
    help: 'Stellen Sie sich jeweils an die gegenüberliegende Wand und fotografieren Sie die Wand ganz – von Ecke zu Ecke, mit Boden und Decke.',
    noneLabel: 'Doch lieber selbst eintragen',
    relevant: (p) => isRect(p) && p.interview?.method === 'photos',
    apply: (p, a) => (a && typeof a === 'object' && !Array.isArray(a) ? applyPhotoSurvey(p, a as unknown as PhotoSurveyAnswer) : withInterview(p, { method: 'manual' })),
  },
  {
    id: 'room.photoCheck', phase: 'raum', kind: 'photocheck', title: 'Das habe ich auf Ihren Fotos erkannt',
    help: 'Bitte prüfen Sie kurz. Geschätzte Werte sind gelb (≈). Tippen Sie auf einen Eintrag, um ihn zu korrigieren.',
    relevant: (p) => (p.interview?.fromPhotos?.length ?? 0) > 0,
    apply: (p) => p,
  },
  {
    id: 'room.walls', phase: 'raum', kind: 'form', title: 'Wie lang sind die Wände?',
    help: 'Tippen Sie in der Skizze auf eine Wand und geben Sie ihre Länge ein (am Boden von Ecke zu Ecke). Wand A ist die Wand, an der Ihre Küche hauptsächlich stehen soll. Die gegenüberliegende Wand wird automatisch übernommen – nur ändern, wenn sie anders lang ist.',
    relevant: isRect,
    fields: [
      { key: 'w1', label: 'Wand A (Küchenwand)', kind: 'cm', min: 100, max: 2000 },
      { key: 'w2', label: 'Wand B (rechts von A)', kind: 'cm', min: 100, max: 2000 },
      { key: 'w3', label: 'Wand C (gegenüber von A)', kind: 'cm', min: 100, max: 2000, optional: true, hint: 'leer = gleich lang wie A' },
      { key: 'w4', label: 'Wand D (gegenüber von B)', kind: 'cm', min: 100, max: 2000, optional: true, hint: 'leer = gleich lang wie B' },
    ],
    value: (p) => { const v = Object.fromEntries(p.room.walls.map((w) => [w.id, toCm(w.lengthMm.valueMm)]).filter(([, x]) => x !== undefined)); return Object.keys(v).length ? v : undefined; },
    apply: (p, a) => {
      const f = (a ?? {}) as Record<string, unknown>;
      const has = (k: string) => f[k] !== undefined && f[k] !== '' && f[k] !== null;
      let q = p;
      if (has('w1')) q = setWall(q, 'w1', f.w1);
      if (has('w2')) q = setWall(q, 'w2', f.w2);
      q = setWall(q, 'w3', has('w3') ? f.w3 : f.w1);
      q = setWall(q, 'w4', has('w4') ? f.w4 : f.w2);
      return q;
    },
  },
  {
    id: 'room.height', phase: 'raum', kind: 'cm', unit: 'cm', min: 180, max: 500, title: 'Wie hoch ist der Raum?',
    help: 'Vom Boden bis zur Decke. Üblich sind etwa 250 cm.',
    value: (p) => toCm(p.room.heightMm.valueMm),
    apply: (p, a) => ({ ...p, room: { ...p.room, heightMm: cm(a) } }),
  },
  {
    id: 'room.door', phase: 'raum', kind: 'form', title: 'Wo ist die Tür zur Küche?',
    help: 'Wählen Sie die Wand. Den Abstand messen Sie von der rechten Ecke, wenn Sie vor dieser Wand stehen, bis zur Türkante.',
    noneLabel: 'Keine Tür (offener Durchgang/Wohnküche)',
    fields: [
      { key: 'wall', label: 'Wand', kind: 'wall' },
      { key: 'offset', label: 'Abstand von der rechten Ecke', kind: 'cm', min: 0, max: 2000 },
      { key: 'width', label: 'Breite der Tür', kind: 'cm', min: 50, max: 300, hint: 'meist 80–90 cm' },
      { key: 'inward', label: 'Öffnet die Tür in die Küche hinein?', kind: 'yesno' },
    ],
    value: (p) => { const d = p.room.openings.find((o) => o.id === 'ia-door'); return d ? { wall: d.wallId, offset: toCm(d.offsetMm.valueMm), width: toCm(d.widthMm.valueMm), inward: d.swingInward !== false } : undefined; },
    apply: (p, a) => {
      const others = p.room.openings.filter((o) => o.id !== 'ia-door');
      if (!a || typeof a !== 'object') return { ...p, room: { ...p.room, openings: others } };
      const f = a as Record<string, unknown>;
      return { ...p, room: { ...p.room, openings: [...others, { id: 'ia-door', kind: 'door', wallId: String(f.wall), offsetMm: cm(f.offset), widthMm: cm(f.width ?? 90), heightMm: manualMeasure(2000), sillMm: manualMeasure(0), swingInward: f.inward !== false, hinge: 'left' }] } };
    },
  },
  windowQuestion('room.window', 'ia-window', 'Gibt es ein Fenster?', 'Kein Fenster'),
  windowQuestion('room.window2', 'ia-window2', 'Gibt es ein weiteres Fenster?', 'Kein weiteres Fenster', (p) => p.room.openings.some((o) => o.id === 'ia-window')),
  {
    id: 'room.water', phase: 'raum', kind: 'form', title: 'Wo ist der Wasseranschluss für die Spüle?',
    help: 'Meist unter der jetzigen Spüle. Wenn möglich bleibt die Spüle dort – das spart Installationskosten.',
    noneLabel: 'Weiß ich nicht',
    fields: [{ key: 'wall', label: 'Wand', kind: 'wall' }, { key: 'offset', label: 'Abstand von der rechten Ecke', kind: 'cm', min: 0, max: 2000, optional: true }],
    value: (p) => readPlace(p, 'ia-water'), apply: (p, a) => placeConnection(p, 'water', a),
  },
  {
    id: 'room.stove', phase: 'raum', kind: 'form', title: 'Wo ist der Herdanschluss (Starkstromdose)?',
    help: 'Die Anschlussdose sitzt meist hinter dem jetzigen Herd.',
    noneLabel: 'Weiß ich nicht',
    fields: [{ key: 'wall', label: 'Wand', kind: 'wall' }, { key: 'offset', label: 'Abstand von der rechten Ecke', kind: 'cm', min: 0, max: 2000, optional: true }],
    value: (p) => readPlace(p, 'ia-stove'), apply: (p, a) => placeConnection(p, 'stove', a),
  },
  {
    id: 'room.radiator', phase: 'raum', kind: 'form', title: 'Gibt es einen Heizkörper an den Wänden?',
    help: 'Vor einem Heizkörper können keine Schränke stehen.',
    noneLabel: 'Kein Heizkörper',
    fields: [{ key: 'wall', label: 'Wand', kind: 'wall' }, { key: 'offset', label: 'Abstand von der rechten Ecke', kind: 'cm', min: 0, max: 2000 }, { key: 'width', label: 'Breite', kind: 'cm', min: 20, max: 400 }],
    value: (p) => { const o = p.room.obstacles.find((x) => x.id === 'ia-radiator'); return o ? { wall: o.wallId, offset: toCm(o.offsetMm.valueMm), width: toCm(o.widthMm.valueMm) } : undefined; },
    apply: (p, a) => {
      const others = p.room.obstacles.filter((o) => o.id !== 'ia-radiator');
      if (!a || typeof a !== 'object') return { ...p, room: { ...p.room, obstacles: others } };
      const f = a as Record<string, unknown>;
      return { ...p, room: { ...p.room, obstacles: [...others, { id: 'ia-radiator', kind: 'radiator', label: 'Heizkörper', wallId: String(f.wall), offsetMm: cm(f.offset), widthMm: cm(f.width), depthMm: manualMeasure(100), heightMm: manualMeasure(600), elevationMm: manualMeasure(150) }] } };
    },
  },
  {
    id: 'room.reuse', phase: 'raum', kind: 'multi', title: 'Möchten Sie vorhandene Geräte weiterverwenden?',
    help: 'Mehrfachauswahl möglich. Nichts auswählen, wenn alles neu sein soll.',
    options: [{ value: 'fridge', label: 'Kühlschrank' }, { value: 'dishwasher', label: 'Geschirrspüler' }, { value: 'oven', label: 'Backofen' }, { value: 'cooktop', label: 'Kochfeld' }, { value: 'hood', label: 'Dunstabzug' }],
    value: (p) => p.room.existing.filter((e) => e.reuse).map((e) => e.category),
    apply: (p, a) => ({ ...p, wishes: { ...p.wishes, reuseExisting: Array.isArray(a) && a.length > 0 }, room: { ...p.room, existing: (Array.isArray(a) ? a : []).map((c) => ({ id: `ia-ex-${c}`, label: `${c} (vorhanden)`, category: c as ApplianceCategory, reuse: true })) } }),
  },

  // ------------------------------------------------------------------ 2. Ihr Bedarf
  {
    id: 'needs.household', phase: 'bedarf', kind: 'choice', title: 'Wie viele Personen leben in Ihrem Haushalt?',
    options: ['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v === '5' ? '5 oder mehr' : v })),
    value: (p) => (p.wishes.householdSize ? String(Math.min(5, p.wishes.householdSize)) : undefined),
    apply: (p, a) => W(p, { householdSize: Number(a) }),
  },
  {
    id: 'needs.bodyHeight', phase: 'bedarf', kind: 'cm', unit: 'cm', min: 140, max: 210, title: 'Wie groß ist die Person, die am meisten kocht?',
    help: 'Daraus ergibt sich die rückenschonende Arbeitshöhe.', value: (p) => p.wishes.bodyHeightCm,
    apply: (p, a) => W(p, { bodyHeightCm: Math.round(Number(a)) }),
  },
  {
    id: 'needs.cooking', phase: 'bedarf', kind: 'choice', title: 'Wie oft kochen Sie?',
    options: [{ value: 'low', label: 'Selten', hint: 'eher aufwärmen' }, { value: 'normal', label: 'Regelmäßig', hint: 'ein paar Mal pro Woche' }, { value: 'high', label: 'Täglich und gern', hint: 'viel Stauraum und Arbeitsfläche' }],
    value: (p) => p.wishes.storageNeed,
    apply: (p, a) => W(p, { storageNeed: a as Wishes['storageNeed'], worktopNeed: a as Wishes['worktopNeed'], cookingHabits: { low: 'kocht selten', normal: 'kocht regelmäßig', high: 'kocht täglich und gern' }[String(a)] }),
  },
  {
    id: 'needs.appliances', phase: 'bedarf', kind: 'multi', title: 'Welche Geräte soll Ihre neue Küche haben?',
    options: [{ value: 'sink', label: 'Spüle' }, { value: 'dishwasher', label: 'Geschirrspüler' }, { value: 'cooktop', label: 'Kochfeld' }, { value: 'oven', label: 'Backofen' }, { value: 'fridge', label: 'Kühlschrank' }, { value: 'freezer', label: 'Gefrierschrank' }, { value: 'hood', label: 'Dunstabzug' }, { value: 'microwave', label: 'Mikrowelle' }, { value: 'coffee', label: 'Kaffeevollautomat' }],
    value: (p) => (p.wishes.appliances.length ? p.wishes.appliances : DEFAULT_APPL),
    apply: (p, a) => W(p, { appliances: (Array.isArray(a) ? a : []) as ApplianceCategory[] }),
  },
  {
    id: 'needs.highOven', phase: 'bedarf', kind: 'choice', title: 'Soll der Backofen auf Augenhöhe eingebaut werden?',
    help: 'Im Hochschrank: kein Bücken, sicherer. Unter dem Kochfeld: günstiger, braucht weniger Platz.',
    options: [{ value: 'yes', label: 'Ja, auf Augenhöhe' }, { value: 'no', label: 'Nein, unter dem Kochfeld' }],
    relevant: (p) => hasAppl(p, 'oven'), value: (p) => (p.wishes.highOven === undefined ? undefined : p.wishes.highOven ? 'yes' : 'no'),
    apply: (p, a) => W(p, { highOven: a === 'yes' }),
  },
  {
    id: 'needs.cooktop', phase: 'bedarf', kind: 'choice', title: 'Welches Kochfeld wünschen Sie?',
    options: [{ value: 'induction', label: 'Induktion', hint: 'schnell, sparsam, leicht zu reinigen' }, { value: 'ceramic', label: 'Glaskeramik' }, { value: 'gas', label: 'Gas', hint: 'Gasanschluss nötig' }],
    relevant: (p) => hasAppl(p, 'cooktop'), value: (p) => p.wishes.cooktopType,
    apply: (p, a) => W(p, { cooktopType: a as Wishes['cooktopType'] }),
  },
  {
    id: 'needs.hood', phase: 'bedarf', kind: 'choice', title: 'Wie soll der Dunst abgezogen werden?',
    options: [{ value: 'wall', label: 'Haube an der Wand' }, { value: 'downdraft', label: 'Kochfeldabzug', hint: 'im Kochfeld integriert, freie Sicht' }, { value: 'none', label: 'Kein Dunstabzug' }],
    relevant: (p) => hasAppl(p, 'cooktop'), value: (p) => p.wishes.hoodType,
    apply: (p, a) => {
      const apps = (p.wishes.appliances.length ? p.wishes.appliances : DEFAULT_APPL).filter((x) => x !== 'hood');
      return W(p, { hoodType: a as Wishes['hoodType'], appliances: a === 'none' ? apps : [...apps, 'hood'] });
    },
  },
  {
    id: 'needs.brandMode', phase: 'bedarf', kind: 'choice', title: 'Haben Sie Markenwünsche für die Geräte?',
    help: 'Zum Beispiel einen Backofen von Miele oder einen Kühlschrank von Liebherr.',
    options: [{ value: 'any', label: 'Egal – keine Vorliebe', hint: 'KitchenPilot wählt nach Preis-Leistung' }, { value: 'all', label: 'Eine Marke für alle Geräte' }, { value: 'each', label: 'Für einzelne Geräte festlegen' }],
    value: (p) => p.wishes.brandMode,
    apply: (p, a) => W(p, { brandMode: a as Wishes['brandMode'], ...(a === 'any' ? { brandWishes: [] } : {}) }),
  },
  {
    id: 'needs.brandAll', phase: 'bedarf', kind: 'choice', title: 'Welche Marke wünschen Sie?',
    relevant: (p) => p.wishes.brandMode === 'all',
    options: BRANDS.map((b) => ({ value: b, label: b })),
    value: (p) => p.wishes.brandWishes[0]?.brand,
    apply: (p, a) => W(p, { brandWishes: brandCats(p).map((c) => ({ category: c, brand: String(a), strength: strengthOf(p) })) }),
  },
  {
    id: 'needs.brandEach', phase: 'bedarf', kind: 'form', title: 'Welche Marke für welches Gerät?',
    help: 'Nur ausfüllen, wo Sie eine Vorliebe haben – sonst „egal“ lassen.',
    relevant: (p) => p.wishes.brandMode === 'each',
    fields: (p) => brandCats(p).map((c) => ({ key: c, label: APPLIANCE_LABEL[c], kind: 'select' as const, optional: true, options: [{ value: '', label: 'egal' }, ...(c === 'sink' || c === 'tap' ? SINK_BRANDS : BRANDS).map((b) => ({ value: b, label: b }))] })),
    value: (p) => Object.fromEntries(p.wishes.brandWishes.map((b) => [b.category, b.brand])),
    apply: (p, a) => W(p, { brandWishes: Object.entries((a ?? {}) as Record<string, unknown>).filter(([, b]) => typeof b === 'string' && b).map(([c, b]) => ({ category: c as ApplianceCategory, brand: String(b), strength: strengthOf(p) })) }),
  },
  {
    id: 'needs.brandStrength', phase: 'bedarf', kind: 'choice', title: 'Wie wichtig ist Ihnen die Marke?',
    relevant: (p) => (p.wishes.brandMode === 'all' || p.wishes.brandMode === 'each') && p.wishes.brandWishes.length > 0,
    options: [{ value: 'must', label: 'Unbedingt', hint: 'nur diese Marke – wird nie automatisch ausgetauscht' }, { value: 'prefer', label: 'Wäre schön', hint: 'andere Marken sind möglich, wenn es günstiger ist' }],
    value: (p) => p.wishes.brandWishes[0]?.strength,
    apply: (p, a) => W(p, { brandWishes: p.wishes.brandWishes.map((b) => ({ ...b, strength: a === 'must' ? 'must' : 'prefer' })) }),
  },
  {
    id: 'needs.layout', phase: 'bedarf', kind: 'choice', title: 'Haben Sie einen Wunsch für die Küchenform?',
    help: 'Bei „Vorschläge machen“ plant KitchenPilot passende Formen für Ihren Raum.',
    options: [{ value: '', label: 'Vorschläge machen' }, { value: 'single', label: 'Eine Zeile' }, { value: 'L', label: 'L-Form' }, { value: 'U', label: 'U-Form' }, { value: 'galley', label: 'Zwei Zeilen' }, { value: 'island', label: 'Mit Kochinsel' }],
    value: (p) => p.wishes.layoutPreference ?? (p.interview?.done.includes('needs.layout') ? '' : undefined),
    apply: (p, a) => W(p, { layoutPreference: (a || undefined) as LayoutType | undefined }),
  },
  {
    id: 'needs.budget', phase: 'bedarf', kind: 'number', unit: '€', min: 1000, max: 200000,
    title: 'Wie viel möchten Sie höchstens ausgeben (inklusive Lieferung und Montage)?',
    help: 'Ein grober Rahmen genügt. Sie können ihn später ändern.', noneLabel: 'Noch offen',
    value: (p) => (p.budget.maxTotalCents === null ? undefined : p.budget.maxTotalCents / 100),
    apply: (p, a) => ({ ...p, budget: { ...p.budget, maxTotalCents: a === null ? null : Math.round(Number(a) * 100), includesServices: true } }),
  },

  // ------------------------------------------------------------------ 3. Gestaltung
  {
    id: 'design.style', phase: 'gestaltung', kind: 'choice', title: 'Welcher Stil gefällt Ihnen?',
    options: [{ value: 'modern', label: 'Modern' }, { value: 'minimal', label: 'Minimalistisch' }, { value: 'scandi', label: 'Skandinavisch' }, { value: 'country', label: 'Landhaus' }, { value: 'industrial', label: 'Industrial' }, { value: 'natural-wood', label: 'Naturholz' }, { value: 'classic', label: 'Klassisch' }, { value: 'luxury', label: 'Luxus' }],
    value: (p) => p.wishes.styles[0], apply: (p, a) => W(p, { styles: [a as StyleId] }),
  },
  {
    id: 'design.color', phase: 'gestaltung', kind: 'choice', title: 'Welche Farbe sollen die Fronten haben?',
    options: [
      { value: 'Weiß', label: 'Weiß', swatch: '#f3f2ee' }, { value: 'Kaschmir', label: 'Kaschmir', swatch: '#d9ccb5' }, { value: 'Hellgrau', label: 'Hellgrau', swatch: '#c4c7ca' },
      { value: 'Anthrazit', label: 'Anthrazit', swatch: '#3a3d42' }, { value: 'Schwarz', label: 'Schwarz', swatch: '#24262a' }, { value: 'Salbeigrün', label: 'Salbeigrün', swatch: '#7d917a' },
      { value: 'Nachtblau', label: 'Nachtblau', swatch: '#34506e' }, { value: 'Eiche natur', label: 'Holz (Eiche)', swatch: '#b48a5a' }],
    value: (p) => p.wishes.colors[0], apply: (p, a) => W(p, { colors: [String(a)] }),
  },
  {
    id: 'design.finish', phase: 'gestaltung', kind: 'choice', title: 'Matt oder glänzend?',
    options: [{ value: 'matt', label: 'Matt', hint: 'edel, unempfindlich für Fingerabdrücke (je nach Material)' }, { value: 'gloss', label: 'Hochglanz', hint: 'wirkt großzügig, zeigt Fingerabdrücke' }, { value: 'wood', label: 'Holzoberfläche' }],
    value: (p) => p.wishes.frontFinish, apply: (p, a) => W(p, { frontFinish: a as Wishes['frontFinish'] }),
  },
  {
    id: 'design.handles', phase: 'gestaltung', kind: 'choice', title: 'Welche Griffe wünschen Sie?',
    options: [{ value: 'bar', label: 'Stangengriffe' }, { value: 'handleless', label: 'Grifflos', hint: 'Griffleiste oder Drücken zum Öffnen' }, { value: 'recessed', label: 'Griffmulde' }, { value: 'knob', label: 'Knöpfe', hint: 'passt zu Landhaus' }],
    value: (p) => p.wishes.handleStyle, apply: (p, a) => W(p, { handleStyle: a as Wishes['handleStyle'] }),
  },
  {
    id: 'design.opening', phase: 'gestaltung', kind: 'choice', title: 'Wie sollen Türen und Schubladen öffnen?',
    help: 'Den Türanschlag (links/rechts) legt KitchenPilot passend zur Ecke und zu den Geräten fest – Sie können ihn später je Schrank ändern.',
    options: [{ value: 'softclose', label: 'Mit Dämpfung (Soft-Close)', hint: 'Standard: schließt leise' }, { value: 'push', label: 'Durch Antippen (Push-to-open)', hint: 'ideal für grifflose Küchen' }, { value: 'flaps', label: 'Oberschränke mit Klappen nach oben', hint: 'Unterschränke mit Soft-Close' }],
    value: (p) => p.wishes.doorMechanism, apply: (p, a) => W(p, { doorMechanism: a as Wishes['doorMechanism'] }),
  },
  {
    id: 'design.drawers', phase: 'gestaltung', kind: 'choice', title: 'Schubladen oder Türen in den Unterschränken?',
    options: [{ value: 'many', label: 'Möglichst viele Schubladen', hint: 'bequemer, besserer Überblick, etwas teurer' }, { value: 'mixed', label: 'Gemischt' }, { value: 'doors', label: 'Überwiegend Türen', hint: 'günstiger' }],
    value: (p) => p.wishes.drawerPreference, apply: (p, a) => W(p, { drawerPreference: a as Wishes['drawerPreference'] }),
  },
  {
    id: 'design.wall', phase: 'gestaltung', kind: 'choice', title: 'Was soll oben an der Wand hängen?',
    options: [{ value: 'cabinets', label: 'Hängeschränke', hint: 'viel Stauraum' }, { value: 'shelves', label: 'Offene Regale', hint: 'luftig, Dekoration' }, { value: 'none', label: 'Nichts', hint: 'freie Wand, Fliesen oder Rückwand' }],
    value: (p) => p.wishes.wallCabinets, apply: (p, a) => W(p, { wallCabinets: a as Wishes['wallCabinets'] }),
  },
  {
    id: 'design.worktop', phase: 'gestaltung', kind: 'choice', title: 'Welche Arbeitsplatte gefällt Ihnen?',
    options: [{ value: 'Holz Eiche', label: 'Holz (Eiche)', swatch: '#b48a5a' }, { value: 'Stein-Optik hell', label: 'Stein-Optik hell', swatch: '#d8d4cc' }, { value: 'Stein-Optik dunkel', label: 'Stein-Optik dunkel', swatch: '#3b3b3d' }, { value: 'Beton-Optik', label: 'Beton-Optik', swatch: '#9aa0a6' }, { value: 'Weiß', label: 'Weiß', swatch: '#f3f2ee' }, { value: 'Schwarz', label: 'Schwarz', swatch: '#1f1f20' }],
    value: (p) => p.wishes.worktopStyle, apply: (p, a) => W(p, { worktopStyle: String(a), materials: [String(a)] }),
  },
];

// ------------------------------------------------------------------ Ablauf

export function relevantQuestions(p: Project): Question[] {
  return QUESTIONS.filter((q) => !q.relevant || q.relevant(p));
}

export function isDone(p: Project, id: string): boolean {
  return !!p.interview?.done.includes(id);
}

/** Nächste offene Frage (oder null, wenn alles beantwortet ist). */
export function nextQuestion(p: Project): Question | null {
  return relevantQuestions(p).find((q) => !isDone(p, q.id)) ?? null;
}

export function progress(p: Project): { done: number; total: number; phase: Phase | 'fertig'; percent: number } {
  const qs = relevantQuestions(p);
  const done = qs.filter((q) => isDone(p, q.id)).length;
  const next = nextQuestion(p);
  return { done, total: qs.length, phase: next?.phase ?? 'fertig', percent: qs.length ? Math.round((done / qs.length) * 100) : 100 };
}

/** Antwort übernehmen und Frage als erledigt markieren. */
export function answer(p: Project, id: string, a: Answer): Project {
  const q = QUESTIONS.find((x) => x.id === id);
  if (!q) throw new Error(`Unbekannte Frage ${id}`);
  const next = q.apply(p, a);
  const done = [...new Set([...(next.interview?.done ?? []), id])];
  // Selbst korrigiert → nicht mehr „aus Fotos geschätzt“ (außer bei der Fotoauswertung selbst)
  const fromPhotos = id === 'room.photos' ? next.interview?.fromPhotos : next.interview?.fromPhotos?.filter((x) => x !== id);
  return withInterview(next, { done, fromPhotos });
}

/** Einen Schritt zurück: die zuletzt beantwortete Frage wieder öffnen. */
export function previousQuestion(p: Project, currentId: string | null): Question | null {
  const qs = relevantQuestions(p);
  const idx = currentId ? qs.findIndex((q) => q.id === currentId) : qs.length;
  for (let i = idx - 1; i >= 0; i--) if (isDone(p, qs[i].id)) return qs[i];
  return null;
}

/** Fehlt noch etwas, um eine Vorschau zu planen? */
export function canPlan(p: Project): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  const known = p.room.walls.filter((w) => isKnown(w.lengthMm)).length;
  if (!p.room.walls.length || known < Math.min(2, p.room.walls.length)) missing.push('Raummaße');
  return { ok: !missing.length, missing };
}

// ------------------------------------------------------------------ Vorschau planen

/** Gestaltungs- und Ausstattungswünsche auf eine geplante Variante anwenden. */
export function applyDesignPreferences(v: Variant, w: Wishes): Variant {
  let modules: Module[] = v.modules.map((m) => ({ ...m }));
  // Schubladen/Türen
  if (w.drawerPreference === 'many') modules = modules.map((m) => (m.type === 'base' ? { ...m, type: 'base-drawer', label: MODULE_LABELS['base-drawer'], front: { ...MODULE_DEFAULTS['base-drawer'].front } } : m));
  if (w.drawerPreference === 'doors') modules = modules.map((m, i) => (m.type === 'base-drawer' && i % 3 !== 0 ? { ...m, type: 'base', label: MODULE_LABELS.base, front: { kind: 'door', hinge: i % 2 ? 'right' : 'left', count: m.widthMm > 600 ? 2 : 1 } } : m));
  // Oberschränke
  if (w.wallCabinets === 'none') modules = modules.filter((m) => m.type !== 'wall' && m.type !== 'wall-corner' && m.type !== 'shelf');
  if (w.wallCabinets === 'shelves') {
    const walls = modules.filter((m) => m.type === 'wall' && m.placement.kind === 'wall');
    const byWall = new Map<string, Module[]>();
    for (const m of walls) { const k = (m.placement as { wallId: string }).wallId; byWall.set(k, [...(byWall.get(k) ?? []), m]); }
    modules = modules.filter((m) => m.type !== 'wall');
    for (const [wallId, ms] of byWall) {
      // nur zusammenhängende Hängeschrank-Reihen zu je einem Regal zusammenfassen (nie über Fenster/Hauben hinweg)
      const sorted = [...ms].sort((a, b) => (a.placement as { offsetMm: number }).offsetMm - (b.placement as { offsetMm: number }).offsetMm);
      let run: Module[] = [];
      const flush = () => {
        if (!run.length) return;
        const start = (run[0].placement as { offsetMm: number }).offsetMm;
        const last = run[run.length - 1];
        const end = (last.placement as { offsetMm: number }).offsetMm + last.widthMm;
        if (end - start >= 400) modules.push({ id: newId('m'), type: 'shelf', label: MODULE_LABELS.shelf, placement: { kind: 'wall', wallId, offsetMm: start }, widthMm: end - start, depthMm: 250, heightMm: 30, elevationMm: run[0].elevationMm + 200, front: { kind: 'none' } });
        run = [];
      };
      for (const m of sorted) {
        const prev = run[run.length - 1];
        if (prev && (m.placement as { offsetMm: number }).offsetMm - ((prev.placement as { offsetMm: number }).offsetMm + prev.widthMm) > 5) flush();
        run.push(m);
      }
      flush();
    }
  }
  if (w.doorMechanism === 'flaps') modules = modules.map((m) => (m.type === 'wall' ? { ...m, front: { kind: 'flap' } } : m));
  // Dunstabzug
  if (w.hoodType === 'downdraft' || w.hoodType === 'none') {
    modules = modules.filter((m) => m.type !== 'hood');
    if (w.hoodType === 'downdraft') modules = modules.map((m) => ((m.appliances ?? []).includes('cooktop') && !(m.appliances ?? []).includes('hood') ? { ...m, appliances: [...(m.appliances ?? []), 'hood'], label: `${m.label} mit Kochfeldabzug` } : m));
  }
  const finish = w.frontFinish === 'gloss' ? 'Lack Hochglanz' : w.frontFinish === 'wood' ? 'Echtholz-Furnier' : w.frontFinish === 'matt' ? 'Lack matt' : v.style.frontMaterial;
  const handle = w.handleStyle ?? (w.doorMechanism === 'push' ? 'handleless' : v.style.handle);
  return {
    ...v, modules,
    style: { ...v.style, style: w.styles[0] ?? v.style.style, frontColor: w.colors[0] ? `${w.colors[0]}${w.frontFinish === 'gloss' ? ' Hochglanz' : w.frontFinish === 'matt' ? ' matt' : ''}` : v.style.frontColor, frontMaterial: finish, handle },
    worktop: { ...v.worktop, material: w.worktopStyle ?? v.worktop.material },
  };
}

/** Drei Vorschauvarianten aus den Antworten planen. */
export function planPreview(p: Project, stamp = Date.now().toString(36)): { project: Project; notes: string[] } {
  const r = planStandardVariants(p);
  const variants = r.variants.map((v) => {
    const d = applyDesignPreferences(v, p.wishes);
    return { ...d, id: `${v.id}_${stamp}`, modules: d.modules.map((m, i) => ({ ...m, id: `${d.id}_${stamp}_m${i}` })) };
  });
  const keep = p.variants.filter((v) => v.createdBy !== 'rules');
  const preferred = variants.find((v) => p.wishes.layoutPreference && v.layout === p.wishes.layoutPreference) ?? variants[0];
  return { project: { ...p, variants: [...keep, ...variants], activeVariantId: preferred?.id ?? p.activeVariantId }, notes: r.notes };
}
