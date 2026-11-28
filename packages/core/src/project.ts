import { newId, nowIso } from './ids';
import { manualMeasure, unknownMeasure, type Measurement } from './measure';
import { DEFAULT_WEIGHTS, SCHEMA_VERSION, type Project, type Room, type Wall } from './model';

export function emptyRoom(): Room {
  return { name: 'Küche', walls: [], heightMm: unknownMeasure(), openings: [], obstacles: [], connections: [], existing: [] };
}

/** Rechteckiger Raum aus Breite × Tiefe. Werte ohne Angabe bleiben unbekannt (rot). */
export function rectangularRoom(widthMm?: Measurement | number, depthMm?: Measurement | number, heightMm?: Measurement | number): Room {
  const toM = (x?: Measurement | number) => (x === undefined ? unknownMeasure() : typeof x === 'number' ? manualMeasure(x) : x);
  const w = toM(widthMm);
  const d = toM(depthMm);
  const walls: Wall[] = [
    { id: 'w1', name: 'Wand A', lengthMm: w, turnDeg: 90 },
    { id: 'w2', name: 'Wand B', lengthMm: d, turnDeg: 90 },
    { id: 'w3', name: 'Wand C', lengthMm: { ...w }, turnDeg: 90 },
    { id: 'w4', name: 'Wand D', lengthMm: { ...d }, turnDeg: 90 },
  ];
  return { ...emptyRoom(), walls, heightMm: toM(heightMm) };
}

export function createProject(name: string, room: Room = rectangularRoom()): Project {
  const at = nowIso();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('prj'),
    name,
    createdAt: at,
    updatedAt: at,
    revision: 0,
    room,
    wishes: { styles: [], colors: [], materials: [], appliances: [], brandWishes: [] },
    budget: { maxTotalCents: null, includesServices: true, reservePercent: 10 },
    locks: [],
    variants: [],
    products: [],
    offers: [],
    media: [],
    chat: [],
    tasks: [],
    comments: [],
    steps: { current: 'room', visited: ['room'] },
    settings: {
      estimateServices: false,
      electricityCentPerKwh: 35,
      waterCentPerM3: 450,
      scoringWeights: { ...DEFAULT_WEIGHTS },
      excludedProviders: [],
      preferredProviders: [],
    },
  };
}

/** Markiert eine Änderung (Revision/Zeitstempel). Gibt eine neue Projektinstanz zurück. */
export function touch(p: Project): Project {
  return { ...p, updatedAt: nowIso() };
}

export function activeVariant(p: Project) {
  return p.variants.find((v) => v.id === p.activeVariantId) ?? p.variants[0];
}
