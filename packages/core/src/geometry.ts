/**
 * Deterministische Geometrie (unabhängig von der KI, reproduzierbar).
 * Raum = geschlossener Polygonzug. Wand i beginnt in Ecke i, verläuft in Richtung dir,
 * das Rauminnere liegt links (Umlauf gegen den Uhrzeigersinn), Innennormale = dir um +90° gedreht.
 */
import { isKnown, mm } from './measure';
import type { Module, Room, Wall } from './model';

export interface Vec { x: number; y: number }

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Vec, s: number): Vec => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const len = (a: Vec): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec): number => len(sub(a, b));

export interface WallFrame {
  wall: Wall;
  index: number;
  start: Vec;
  end: Vec;
  dir: Vec;    // Einheitsvektor entlang der Wand
  normal: Vec; // Einheitsvektor ins Rauminnere
  length: number;
}

export interface RoomGeometry {
  frames: WallFrame[];
  corners: Vec[];
  /** Schließfehler des Polygonzugs in mm (0 = Raum schließt exakt). */
  closureErrorMm: number;
  closed: boolean;
  areaMm2: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** Wände ohne bekannte Länge (Platzhalter 0). */
  unknownWalls: string[];
}

/** Toleranz für den Raumschluss: 1 % des Umfangs, mindestens 10 mm. */
export function closureTolerance(perimeterMm: number): number {
  return Math.max(10, perimeterMm * 0.01);
}

export function buildRoomGeometry(room: Room): RoomGeometry {
  const frames: WallFrame[] = [];
  const corners: Vec[] = [];
  let p = v(0, 0);
  let angle = 0; // Grad
  const unknownWalls: string[] = [];
  let perimeter = 0;
  room.walls.forEach((wall, index) => {
    const known = isKnown(wall.lengthMm);
    if (!known) unknownWalls.push(wall.id);
    const length = known ? mm(wall.lengthMm) : 0;
    perimeter += length;
    const rad = (angle * Math.PI) / 180;
    const dir = v(Math.cos(rad), Math.sin(rad));
    const normal = v(-dir.y, dir.x);
    const end = add(p, mul(dir, length));
    corners.push(p);
    frames.push({ wall, index, start: p, end, dir: clean(dir), normal: clean(normal), length });
    p = end;
    angle += wall.turnDeg;
  });
  const closureErrorMm = len(p);
  const closed = unknownWalls.length === 0 && closureErrorMm <= closureTolerance(perimeter);
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return {
    frames,
    corners,
    closureErrorMm,
    closed,
    areaMm2: Math.abs(polygonArea(corners)),
    bounds: { minX: Math.min(...xs, 0), minY: Math.min(...ys, 0), maxX: Math.max(...xs, 0), maxY: Math.max(...ys, 0) },
    unknownWalls,
  };
}

function clean(a: Vec): Vec {
  const r = (n: number) => (Math.abs(n) < 1e-12 ? 0 : Math.abs(Math.abs(n) - 1) < 1e-12 ? Math.sign(n) : n);
  return v(r(a.x), r(a.y));
}

export function polygonArea(pts: Vec[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** Orientiertes Rechteck: origin = hintere linke Ecke, u = Breitenrichtung, n = Tiefenrichtung (nach vorn). */
export interface OBB {
  origin: Vec;
  u: Vec;
  n: Vec;
  width: number;
  depth: number;
}

export function obbCorners(b: OBB): Vec[] {
  const a = b.origin;
  const bw = add(a, mul(b.u, b.width));
  const c = add(bw, mul(b.n, b.depth));
  const d = add(a, mul(b.n, b.depth));
  return [a, bw, c, d];
}

export function frameFor(geo: RoomGeometry, wallId: string): WallFrame | undefined {
  return geo.frames.find((f) => f.wall.id === wallId);
}

/** Grundfläche eines Moduls (Korpus). */
export function moduleFootprint(geo: RoomGeometry, m: Module): OBB | undefined {
  if (m.placement.kind === 'wall') {
    const f = frameFor(geo, m.placement.wallId);
    if (!f) return undefined;
    return { origin: add(f.start, mul(f.dir, m.placement.offsetMm)), u: f.dir, n: f.normal, width: m.widthMm, depth: m.depthMm };
  }
  const rad = (m.placement.rotationDeg * Math.PI) / 180;
  const u = clean(v(Math.cos(rad), Math.sin(rad)));
  return { origin: v(m.placement.xMm, m.placement.yMm), u, n: clean(v(-u.y, u.x)), width: m.widthMm, depth: m.depthMm };
}

/** Rechteck vor der Front eines Moduls (Öffnungs-/Bewegungsbereich). */
export function frontZone(fp: OBB, depth: number, widthOverride?: { from: number; width: number }): OBB {
  const from = widthOverride?.from ?? 0;
  const w = widthOverride?.width ?? fp.width;
  return { origin: add(add(fp.origin, mul(fp.n, fp.depth)), mul(fp.u, from)), u: fp.u, n: fp.n, width: w, depth };
}

/** Separating Axis Test für zwei orientierte Rechtecke. Berührung (≤ eps) zählt nicht als Überlappung. */
export function obbOverlap(a: OBB, b: OBB, eps = 0.5): boolean {
  const ca = obbCorners(a);
  const cb = obbCorners(b);
  for (const axis of [a.u, a.n, b.u, b.n]) {
    const pa = ca.map((p) => dot(p, axis));
    const pb = cb.map((p) => dot(p, axis));
    const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
    if (overlap <= eps) return false;
  }
  return true;
}

/** Überlappungsfläche (näherungsweise via Rasterung nicht nötig: für achsparallele Fälle exakt). */
export function intervalOverlap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function verticalOverlap(m1: { elevationMm: number; heightMm: number }, m2: { elevationMm: number; heightMm: number }): number {
  return intervalOverlap(m1.elevationMm, m1.elevationMm + m1.heightMm, m2.elevationMm, m2.elevationMm + m2.heightMm);
}

/** Liegt ein Punkt im Raumpolygon? (ray casting) */
export function pointInPolygon(p: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Liegt das Rechteck vollständig im Raum (mit Toleranz)? */
export function obbInsideRoom(b: OBB, geo: RoomGeometry, tolMm = 2): boolean {
  if (!geo.closed) return true; // ohne geschlossenen Raum keine Aussage
  const cs = obbCorners(b);
  const center = mul(cs.reduce((s, c) => add(s, c), v(0, 0)), 0.25);
  return cs.every((c) => {
    const inward = add(c, mul(sub(center, c), Math.min(1, tolMm / Math.max(1, dist(center, c)))));
    return pointInPolygon(inward, geo.corners);
  });
}

export function obbCenter(b: OBB): Vec {
  return add(add(b.origin, mul(b.u, b.width / 2)), mul(b.n, b.depth / 2));
}

/** Abstand zweier gegenüberliegender Fronten (für zweizeilige Küchen). */
export function frontGap(a: OBB, b: OBB): number | null {
  // Nur sinnvoll, wenn die Normalen entgegengesetzt sind.
  if (dot(a.n, b.n) > -0.99) return null;
  const aFront = add(a.origin, mul(a.n, a.depth));
  const bFront = add(b.origin, mul(b.n, b.depth));
  // Längsüberdeckung prüfen
  const a0 = dot(a.origin, a.u);
  const a1 = a0 + a.width;
  const bs = [dot(b.origin, a.u), dot(add(b.origin, mul(b.u, b.width)), a.u)];
  if (intervalOverlap(a0, a1, Math.min(...bs), Math.max(...bs)) <= 0) return null;
  return Math.abs(dot(sub(bFront, aFront), a.n));
}

/** Position eines Punktes auf einer Wand (Abstand vom Wandanfang). */
export function wallPoint(f: WallFrame, offsetMm: number, inwardMm = 0): Vec {
  return add(add(f.start, mul(f.dir, offsetMm)), mul(f.normal, inwardMm));
}
