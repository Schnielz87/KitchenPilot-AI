/**
 * Kitchen Fit Check – deterministische, KI-unabhängige Passformprüfung (§15).
 * Kritische Befunde verhindern die Freigabe als bestellbereite Planung.
 */
import { NORM, layerOf } from './catalog';
import {
  buildRoomGeometry, dist, frameFor, frontGap, frontZone, intervalOverlap, moduleFootprint, obbCenter, obbInsideRoom, obbOverlap,
  verticalOverlap, wallPoint, type OBB, type RoomGeometry,
} from './geometry';
import { formatMm, isKnown, isOrderReady, mm, type Measurement } from './measure';
import type { Module, Product, Project, Room, Variant } from './model';

export type Severity = 'ok' | 'info' | 'warning' | 'critical' | 'missing';

export interface Finding {
  code: string;
  severity: Severity;
  message: string;
  moduleIds?: string[];
  suggestion?: string;
  /** Erfordert Fachbetrieb (Elektro/Sanitär/Bau). */
  professional?: boolean;
}

export interface FitReport {
  variantId: string;
  checkedAt: string;
  findings: Finding[];
  passed: string[];
  counts: Record<Severity, number>;
  /** Bestellbereit = keine kritischen Fehler und alle bestellrelevanten Maße bestätigt. */
  orderReady: boolean;
  /** Technisch plausibel = keine kritischen Fehler (fehlende Bestätigungen erlaubt). */
  technicallyValid: boolean;
}

interface Ctx {
  room: Room;
  geo: RoomGeometry;
  variant: Variant;
  products: Map<string, Product>;
  fps: Map<string, OBB>;
}

const appl = (m: Module, c: string) => (m.appliances ?? []).includes(c as never);

export function checkVariant(project: Pick<Project, 'room' | 'products'>, variant: Variant, at = new Date().toISOString()): FitReport {
  const room = project.room;
  const geo = buildRoomGeometry(room);
  const findings: Finding[] = [];
  const passed: string[] = [];
  const fps = new Map<string, OBB>();
  for (const m of variant.modules) {
    const fp = moduleFootprint(geo, m);
    if (fp) fps.set(m.id, fp);
    else findings.push({ code: 'placement', severity: 'critical', message: `${m.label}: Wand existiert nicht.`, moduleIds: [m.id] });
  }
  const ctx: Ctx = { room, geo, variant, products: new Map(project.products.map((p) => [p.id, p])), fps };

  const run = (name: string, fn: (c: Ctx) => Finding[]) => {
    const f = fn(ctx);
    if (f.some((x) => x.severity !== 'ok' && x.severity !== 'info')) findings.push(...f);
    else { passed.push(name); findings.push(...f.filter((x) => x.severity === 'info')); }
  };

  run('Raumgeometrie schließt', checkRoomClosure);
  run('Bestellrelevante Maße bestätigt', checkMeasuresConfirmed);
  run('Module passen auf die Wände', checkWallLength);
  run('Keine überlappenden Schränke', checkOverlaps);
  run('Module innerhalb des Raumes', checkInsideRoom);
  run('Fenster frei', checkWindows);
  run('Türen und Durchgänge frei', checkDoors);
  run('Heizkörper und Hindernisse frei', checkObstacles);
  run('Fronten und Geräte öffnen vollständig', checkFrontSwings);
  run('Bewegungsflächen ausreichend', checkAisles);
  run('Passleisten vorhanden', checkFillers);
  run('Anschlusspositionen passend', checkConnections);
  run('Gerätenischen passend', checkAppliances);
  run('Ergonomie und Arbeitsabläufe', checkErgonomics);
  run('Raumhöhe ausreichend', checkHeights);
  run('Montageelemente vollständig', checkAssembly);

  const counts: Record<Severity, number> = { ok: passed.length, info: 0, warning: 0, critical: 0, missing: 0 };
  for (const f of findings) counts[f.severity]++;
  const technicallyValid = counts.critical === 0;
  return { variantId: variant.id, checkedAt: at, findings, passed, counts, technicallyValid, orderReady: technicallyValid && counts.missing === 0 };
}

// ------------------------------------------------------------------ Einzelprüfungen

function checkRoomClosure({ geo }: Ctx): Finding[] {
  if (geo.unknownWalls.length) {
    return [{ code: 'room-unknown', severity: 'missing', message: `${geo.unknownWalls.length} Wandlänge(n) unbekannt.`, suggestion: 'Wandlängen messen und bestätigen.' }];
  }
  if (!geo.closed) {
    return [{ code: 'room-open', severity: 'critical', message: `Der Raum schließt nicht: Abweichung ${formatMm(geo.closureErrorMm)}. Mindestens ein Maß ist widersprüchlich.`, suggestion: 'Gegenüberliegende Wände nachmessen und Winkel prüfen.' }];
  }
  return [];
}

/** Alle Maße, von denen die Bestellung abhängt. */
export function orderRelevantMeasures(room: Room, variant?: Variant): { label: string; m: Measurement }[] {
  const out: { label: string; m: Measurement }[] = [];
  const usedWalls = new Set(variant ? variant.modules.filter((x) => x.placement.kind === 'wall').map((x) => (x.placement as { wallId: string }).wallId) : room.walls.map((w) => w.id));
  for (const w of room.walls) if (usedWalls.has(w.id)) out.push({ label: `Länge ${w.name}`, m: w.lengthMm });
  out.push({ label: 'Raumhöhe', m: room.heightMm });
  for (const o of room.openings.filter((o) => usedWalls.has(o.wallId))) {
    const n = o.kind === 'window' ? 'Fenster' : 'Tür';
    out.push({ label: `${n}: Abstand zur Ecke`, m: o.offsetMm }, { label: `${n}: Breite`, m: o.widthMm });
    if (o.kind === 'window') out.push({ label: 'Fenster: Brüstungshöhe', m: o.sillMm });
  }
  for (const ob of room.obstacles.filter((o) => o.wallId && usedWalls.has(o.wallId))) {
    out.push({ label: `${ob.label ?? ob.kind}: Position`, m: ob.offsetMm }, { label: `${ob.label ?? ob.kind}: Breite`, m: ob.widthMm });
  }
  return out;
}

function checkMeasuresConfirmed({ room, variant }: Ctx): Finding[] {
  const open = orderRelevantMeasures(room, variant).filter((x) => !isOrderReady(x.m));
  if (!open.length) return [];
  return [{
    code: 'measures-unconfirmed', severity: 'missing',
    message: `${open.length} bestellrelevante(s) Maß(e) nicht bestätigt: ${open.slice(0, 6).map((x) => x.label).join(', ')}${open.length > 6 ? ' …' : ''}`,
    suggestion: 'Maße mit Maßband/Laser nachmessen und bestätigen. Geschätzte oder sensorgestützte Werte genügen für eine Bestellung nicht.',
  }];
}

function checkWallLength({ variant, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const m of variant.modules) {
    if (m.placement.kind !== 'wall') continue;
    const f = frameFor(geo, m.placement.wallId);
    if (!f) continue;
    if (f.length === 0) continue;
    const end = m.placement.offsetMm + m.widthMm;
    if (m.placement.offsetMm < -0.5 || end > f.length + 0.5) {
      out.push({
        code: 'too-large', severity: 'critical', moduleIds: [m.id],
        message: `${m.label} (${formatMm(m.widthMm)}) passt nicht: endet bei ${formatMm(end)}, ${f.wall.name} ist nur ${formatMm(f.length)} lang.`,
        suggestion: 'Schmaleres Modul wählen oder verschieben.',
      });
    }
  }
  return out;
}

function checkOverlaps({ variant, fps }: Ctx): Finding[] {
  const out: Finding[] = [];
  const ms = variant.modules;
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i];
      const b = ms[j];
      if (a.type === 'hood' && (appl(b, 'cooktop'))) continue;
      if (b.type === 'hood' && (appl(a, 'cooktop'))) continue;
      const fa = fps.get(a.id);
      const fb = fps.get(b.id);
      if (!fa || !fb) continue;
      if (verticalOverlap(a, b) <= 1) continue;
      if (obbOverlap(fa, fb)) {
        out.push({ code: 'overlap', severity: 'critical', moduleIds: [a.id, b.id], message: `${a.label} und ${b.label} überlappen.`, suggestion: 'Module verschieben oder schmalere Breiten wählen.' });
      }
    }
  }
  return out;
}

function checkInsideRoom({ variant, fps, geo }: Ctx): Finding[] {
  if (!geo.closed) return [];
  const out: Finding[] = [];
  for (const m of variant.modules) {
    const fp = fps.get(m.id);
    if (fp && !obbInsideRoom(fp, geo)) out.push({ code: 'outside', severity: 'critical', moduleIds: [m.id], message: `${m.label} ragt aus dem Raum.` });
  }
  return out;
}

function onWall(m: Module, wallId: string): m is Module & { placement: { kind: 'wall'; wallId: string; offsetMm: number } } {
  return m.placement.kind === 'wall' && m.placement.wallId === wallId;
}

function checkWindows({ room, variant }: Ctx): Finding[] {
  const out: Finding[] = [];
  const worktopTop = variant.worktop.heightMm;
  for (const w of room.openings.filter((o) => o.kind === 'window')) {
    if (!isKnown(w.offsetMm) || !isKnown(w.widthMm)) {
      out.push({ code: 'window-unknown', severity: 'missing', message: 'Fensterposition/-breite unbekannt – Prüfung nicht möglich.' });
      continue;
    }
    const a0 = mm(w.offsetMm);
    const a1 = a0 + mm(w.widthMm);
    const sill = isKnown(w.sillMm) ? mm(w.sillMm) : null;
    for (const m of variant.modules.filter((x) => onWall(x, w.wallId))) {
      const p = m.placement as { offsetMm: number };
      if (intervalOverlap(a0, a1, p.offsetMm, p.offsetMm + m.widthMm) <= 0) continue;
      const layer = layerOf(m);
      if (layer === 'wall' || layer === 'tall' || m.type === 'hood') {
        out.push({ code: 'window-blocked', severity: 'critical', moduleIds: [m.id], message: `${m.label} verdeckt ein Fenster.`, suggestion: 'Modul seitlich verschieben oder entfernen.' });
      } else if (sill === null) {
        out.push({ code: 'window-sill-unknown', severity: 'missing', moduleIds: [m.id], message: 'Brüstungshöhe des Fensters unbekannt – Arbeitsplatte unter dem Fenster nicht prüfbar.' });
      } else if (sill < worktopTop + 10) {
        out.push({ code: 'window-sill', severity: 'critical', moduleIds: [m.id], message: `Arbeitsplatte (${formatMm(worktopTop)}) liegt über der Fensterbrüstung (${formatMm(sill)}).`, suggestion: 'Andere Wand nutzen oder Arbeitshöhe/Brüstung anpassen (Fachbetrieb).' });
      } else if (w.windowOpensInward && appl(m, 'sink') && sill < worktopTop + 250) {
        out.push({ code: 'window-tap', severity: 'warning', moduleIds: [m.id], message: 'Armatur unter nach innen öffnendem Fenster: Flügel kann anstoßen.', suggestion: 'Vorfenster-/umlegbare Armatur wählen.' });
      }
    }
  }
  return out;
}

function checkDoors({ room, variant, fps, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const d of room.openings.filter((o) => o.kind !== 'window')) {
    if (!isKnown(d.offsetMm) || !isKnown(d.widthMm)) {
      out.push({ code: 'door-unknown', severity: 'missing', message: 'Türposition/-breite unbekannt – Prüfung nicht möglich.' });
      continue;
    }
    const a0 = mm(d.offsetMm);
    const w = mm(d.widthMm);
    for (const m of variant.modules.filter((x) => onWall(x, d.wallId))) {
      const p = m.placement as { offsetMm: number };
      if (intervalOverlap(a0, a0 + w, p.offsetMm, p.offsetMm + m.widthMm) > 0) {
        out.push({ code: 'door-blocked', severity: 'critical', moduleIds: [m.id], message: `${m.label} steht in einer Tür-/Durchgangsöffnung.` });
      }
    }
    if (d.kind === 'door' && d.swingInward !== false) {
      const f = frameFor(geo, d.wallId);
      if (!f) continue;
      const swing: OBB = { origin: wallPoint(f, a0), u: f.dir, n: f.normal, width: w, depth: w };
      for (const m of variant.modules) {
        const fp = fps.get(m.id);
        if (!fp || m.elevationMm > 2000) continue;
        if (obbOverlap(fp, swing)) out.push({ code: 'door-swing', severity: 'critical', moduleIds: [m.id], message: `${m.label} liegt im Schwenkbereich der Zimmertür.`, suggestion: 'Modul verschieben oder Türanschlag ändern lassen.' });
      }
    }
  }
  return out;
}

function checkObstacles({ room, variant, fps, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const ob of room.obstacles) {
    if (!ob.wallId) continue;
    if (!isKnown(ob.offsetMm) || !isKnown(ob.widthMm)) {
      out.push({ code: 'obstacle-unknown', severity: 'missing', message: `${ob.label ?? ob.kind}: Position oder Breite unbekannt.` });
      continue;
    }
    const f = frameFor(geo, ob.wallId);
    if (!f) continue;
    const depth = mm(ob.depthMm, 100);
    const elev = mm(ob.elevationMm, 0);
    const h = mm(ob.heightMm, 600);
    const box: OBB = { origin: wallPoint(f, mm(ob.offsetMm)), u: f.dir, n: f.normal, width: mm(ob.widthMm), depth };
    for (const m of variant.modules) {
      const fp = fps.get(m.id);
      if (!fp) continue;
      if (verticalOverlap(m, { elevationMm: elev, heightMm: h }) <= 0) continue;
      // Heizkörper: auch der Bereich davor muss frei bleiben (Wärmeabgabe)
      const zone: OBB = ob.kind === 'radiator' ? { ...box, depth: depth + 150 } : box;
      if (obbOverlap(fp, zone)) {
        const what = ob.kind === 'radiator' ? 'blockiert einen Heizkörper' : `kollidiert mit ${ob.label ?? 'einem Hindernis'}`;
        out.push({
          code: ob.kind === 'radiator' ? 'radiator-blocked' : 'obstacle', severity: ob.removable ? 'warning' : 'critical', moduleIds: [m.id],
          message: `${m.label} ${what}.`, professional: ob.kind === 'radiator',
          suggestion: ob.kind === 'radiator' ? 'Heizkörper versetzen lassen (Fachbetrieb) oder Modul verschieben.' : undefined,
        });
      }
    }
  }
  return out;
}

/** Öffnungsbereich einer Front. */
function swingDepth(m: Module): number {
  if (m.type === 'dishwasher' || appl(m, 'dishwasher')) return NORM.dishwasherDoorReach;
  if (m.type === 'base-oven' || m.type === 'tall-oven') return NORM.ovenDoorReach;
  if (m.front.kind === 'drawer') return NORM.drawerReach;
  if (m.front.kind === 'door') return Math.min(m.widthMm / (m.front.count ?? 1), 600);
  if (m.front.kind === 'flap') return 400;
  return 0;
}

function checkFrontSwings({ variant, fps, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const m of variant.modules) {
    const fp = fps.get(m.id);
    if (!fp) continue;
    const d = m.type === 'tall-fridge' ? 500 : swingDepth(m);
    if (!d) continue;
    // Blindecke: nur der zugängliche Teil hat eine Front
    const zone = m.type === 'base-corner'
      ? frontZone(fp, Math.min(600, m.widthMm - NORM.worktopDepth - NORM.cornerFiller), { from: 0, width: m.widthMm - NORM.worktopDepth - NORM.cornerFiller })
      : frontZone(fp, d);
    // Schwenkbereich gegen andere Korpusse auf gleicher Höhe
    for (const o of variant.modules) {
      if (o.id === m.id) continue;
      const ofp = fps.get(o.id);
      if (!ofp || verticalOverlap(m, o) <= 1) continue;
      if (obbOverlap(zone, ofp)) {
        out.push({
          code: 'front-collision', severity: 'critical', moduleIds: [m.id, o.id],
          message: `${m.label}: Front/Tür kann nicht vollständig öffnen – stößt an ${o.label}.`,
          suggestion: m.type === 'dishwasher' ? 'Geschirrspüler weiter von der Ecke/gegenüberliegenden Zeile wegsetzen.' : 'Abstand vergrößern oder Passleiste einsetzen.',
        });
      }
    }
    if (geo.closed && !obbInsideRoom(zone, geo, 5)) {
      out.push({ code: 'front-wall', severity: 'critical', moduleIds: [m.id], message: `${m.label}: Öffnungsbereich stößt an eine Wand.` });
    }
  }
  // Ecksituation: Front direkt neben der Ecke ohne Passleiste (Griffe kollidieren)
  for (const m of variant.modules) {
    if (m.placement.kind !== 'wall' || layerOf(m) === 'wall') continue;
    const fp = fps.get(m.id);
    if (!fp) continue;
    for (const o of variant.modules) {
      if (o.id === m.id || o.placement.kind !== 'wall' || o.placement.wallId === m.placement.wallId || layerOf(o) === 'wall') continue;
      const ofp = fps.get(o.id);
      if (!ofp || o.type === 'filler') continue;
      const gap = cornerGap(fp, ofp);
      if (gap >= 0 && gap < NORM.minFillerForHandles - 0.5 && m.front.kind !== 'none' && o.type !== 'base-corner' && m.type !== 'base-corner') {
        out.push({ code: 'corner-handles', severity: 'warning', moduleIds: [m.id, o.id], message: `${m.label} und ${o.label} treffen in der Ecke ohne Passleiste aufeinander – Griffe/Fronten können kollidieren.`, suggestion: `Passleiste ≥ ${NORM.minFillerForHandles} mm vorsehen.` });
      }
    }
  }
  return dedupe(out);
}

function cornerGap(a: OBB, b: OBB): number {
  // Abstand der Korpusse über Ecke: kleinster Eckpunktabstand (grob)
  const ca = [a.origin, { x: a.origin.x + a.u.x * a.width, y: a.origin.y + a.u.y * a.width }];
  const cb = [b.origin, { x: b.origin.x + b.u.x * b.width, y: b.origin.y + b.u.y * b.width }];
  let best = Infinity;
  for (const p of ca) for (const q of cb) best = Math.min(best, dist(p, q));
  // Nur relevant, wenn die Module in einer Ecke zusammentreffen (Eckpunktabstand ≈ Tiefe)
  if (Math.abs(best - Math.max(a.depth, b.depth)) > 80) return -1;
  return Math.max(0, best - Math.max(a.depth, b.depth));
}

function checkAisles({ variant, fps }: Ctx): Finding[] {
  const out: Finding[] = [];
  const floor = variant.modules.filter((m) => layerOf(m) !== 'wall' && m.type !== 'filler');
  const seen = new Set<string>();
  for (const a of floor) {
    for (const b of floor) {
      if (a.id >= b.id) continue;
      const fa = fps.get(a.id);
      const fb = fps.get(b.id);
      if (!fa || !fb) continue;
      const gap = frontGap(fa, fb);
      if (gap === null) continue;
      const key = [a.placement.kind === 'wall' ? a.placement.wallId : a.id, b.placement.kind === 'wall' ? b.placement.wallId : b.id].join('|');
      if (seen.has(key + Math.round(gap))) continue;
      seen.add(key + Math.round(gap));
      const min = a.type === 'island' || b.type === 'island' ? NORM.islandAisle : NORM.minWorkAisle;
      if (gap < NORM.criticalAisle) out.push({ code: 'aisle-critical', severity: 'critical', moduleIds: [a.id, b.id], message: `Bewegungsfläche zwischen ${a.label} und ${b.label} nur ${formatMm(gap)} (mind. ${formatMm(NORM.criticalAisle)}).` });
      else if (gap < min) out.push({ code: 'aisle-narrow', severity: 'warning', moduleIds: [a.id, b.id], message: `Bewegungsfläche ${formatMm(gap)} – empfohlen sind ${formatMm(min)}.` });
    }
  }
  return dedupeBy(out, (f) => f.code + f.message.replace(/zwischen .* und .* nur/, ''));
}

function checkFillers({ variant, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const f of geo.frames) {
    const ms = variant.modules.filter((m) => onWall(m, f.wall.id) && layerOf(m) !== 'wall').sort((a, b) => (a.placement as { offsetMm: number }).offsetMm - (b.placement as { offsetMm: number }).offsetMm);
    if (!ms.length) continue;
    const last = ms[ms.length - 1];
    const endGap = f.length - ((last.placement as { offsetMm: number }).offsetMm + last.widthMm);
    const first = ms[0];
    const startGap = (first.placement as { offsetMm: number }).offsetMm;
    for (const [gap, where] of [[startGap, 'am Wandanfang'], [endGap, 'am Wandende']] as const) {
      if (gap > 3 && gap < 150) {
        out.push({ code: 'filler-missing', severity: 'warning', message: `${f.wall.name}: Lücke von ${formatMm(gap)} ${where} ohne Passleiste.`, suggestion: 'Passleiste einplanen.' });
      }
    }
    for (let i = 0; i + 1 < ms.length; i++) {
      const a = ms[i];
      const b = ms[i + 1];
      const gap = (b.placement as { offsetMm: number }).offsetMm - ((a.placement as { offsetMm: number }).offsetMm + a.widthMm);
      if (gap > 3 && gap < 150) out.push({ code: 'gap', severity: 'warning', moduleIds: [a.id, b.id], message: `${f.wall.name}: Lücke ${formatMm(gap)} zwischen ${a.label} und ${b.label}.`, suggestion: 'Passleiste oder breiteres Modul.' });
    }
  }
  return out;
}

function checkConnections({ room, variant, fps, geo }: Ctx): Finding[] {
  const out: Finding[] = [];
  const pos = (c: { wallId: string; offsetMm: Measurement }) => {
    const f = frameFor(geo, c.wallId);
    return f && isKnown(c.offsetMm) ? wallPoint(f, mm(c.offsetMm)) : null;
  };
  const sink = variant.modules.find((m) => appl(m, 'sink'));
  if (sink) {
    const water = room.connections.filter((c) => c.kind === 'water' || c.kind === 'drain');
    const fp = fps.get(sink.id)!;
    if (!water.length) out.push({ code: 'water-unknown', severity: 'missing', moduleIds: [sink.id], message: 'Kein Wasser-/Abwasseranschluss erfasst.', suggestion: 'Anschluss fotografieren oder Position eintragen.' });
    for (const w of water) {
      const p = pos(w);
      if (!p) { out.push({ code: 'water-pos', severity: 'missing', message: 'Position des Wasseranschlusses unbekannt.' }); continue; }
      const d = dist(p, obbCenter({ ...fp, depth: 0 }));
      if (d > NORM.sinkMaxDistanceToWaterMm) out.push({ code: 'water-far', severity: 'warning', professional: true, moduleIds: [sink.id], message: `Spüle ${formatMm(d)} vom ${w.kind === 'drain' ? 'Abwasser' : 'Wasser'}anschluss entfernt – Leitung muss verlegt werden.`, suggestion: 'Spüle näher an den Anschluss setzen oder Verlegung durch Sanitärfachbetrieb.' });
      if (w.visibility === 'assumed') out.push({ code: 'water-assumed', severity: 'info', message: 'Wasseranschluss nur vermutet – vor Ort prüfen.' });
    }
  }
  const cook = variant.modules.find((m) => appl(m, 'cooktop'));
  if (cook) {
    const stove = room.connections.filter((c) => c.kind === 'stove');
    if (!stove.length) out.push({ code: 'stove-unknown', severity: 'missing', moduleIds: [cook.id], message: 'Kein Herdanschluss (Starkstrom) erfasst.', suggestion: 'Herdanschlussdose fotografieren/eintragen.', professional: true });
    for (const s of stove) {
      const p = pos(s);
      if (!p) continue;
      const d = dist(p, obbCenter({ ...fps.get(cook.id)!, depth: 0 }));
      if (d > NORM.cooktopMaxDistanceToStoveMm) out.push({ code: 'stove-far', severity: 'warning', professional: true, moduleIds: [cook.id], message: `Kochfeld ${formatMm(d)} von der Herdanschlussdose entfernt – Elektroinstallation nötig.` });
    }
  }
  const dw = variant.modules.find((m) => appl(m, 'dishwasher'));
  if (dw && sink) {
    const d = dist(obbCenter(fps.get(dw.id)!), obbCenter(fps.get(sink.id)!));
    if (d > 1300) out.push({ code: 'dw-far', severity: 'warning', moduleIds: [dw.id, sink.id], message: `Geschirrspüler ${formatMm(d)} von der Spüle entfernt (Ablauf/Zulauf).` });
  }
  return out;
}

function checkAppliances({ variant, products }: Ctx): Finding[] {
  const out: Finding[] = [];
  for (const m of variant.modules) {
    if (!m.appliances?.length && !m.productId) continue;
    const p = m.productId ? products.get(m.productId) : undefined;
    if (!p) {
      if (m.appliances?.length) out.push({ code: 'appliance-open', severity: 'info', moduleIds: [m.id], message: `${m.label}: noch kein konkretes Gerät gewählt (Einbaumaße ungeprüft).` });
      continue;
    }
    const inst = p.installation;
    if (!inst) { out.push({ code: 'appliance-data', severity: 'missing', moduleIds: [m.id], message: `${p.name}: Einbaumaße fehlen in den Produktdaten.` }); continue; }
    const niche = { w: m.widthMm - 38, h: m.type.startsWith('tall') ? (m.type === 'tall-fridge' ? 1780 : 600) : m.heightMm - 100 };
    if (inst.nicheWidthMm && (niche.w < inst.nicheWidthMm[0] - 1 || niche.w > inst.nicheWidthMm[1] + 1)) {
      out.push({ code: 'niche-width', severity: 'critical', moduleIds: [m.id], message: `${p.name}: Nischenbreite ${formatMm(niche.w)} passt nicht (gefordert ${inst.nicheWidthMm[0]}–${inst.nicheWidthMm[1]} mm).` });
    }
    if (inst.nicheHeightMm && (niche.h < inst.nicheHeightMm[0] - 1 || niche.h > inst.nicheHeightMm[1] + 1)) {
      out.push({ code: 'niche-height', severity: 'critical', moduleIds: [m.id], message: `${p.name}: Nischenhöhe ${formatMm(niche.h)} passt nicht (gefordert ${inst.nicheHeightMm[0]}–${inst.nicheHeightMm[1]} mm).` });
    }
    if (inst.nicheDepthMinMm && m.depthMm < inst.nicheDepthMinMm) {
      out.push({ code: 'niche-depth', severity: 'critical', moduleIds: [m.id], message: `${p.name}: Einbautiefe ${formatMm(m.depthMm)} < ${formatMm(inst.nicheDepthMinMm)}.` });
    }
    if (inst.ventilationRequired && !m.ventilation) {
      out.push({ code: 'ventilation', severity: 'warning', moduleIds: [m.id], message: `${p.name}: Belüftungsquerschnitt laut Hersteller erforderlich, aber nicht vorgesehen.`, suggestion: 'Lüftungsgitter in Sockel/Kranz einplanen.' });
    }
    if (p.availability === 'unavailable') out.push({ code: 'unavailable', severity: 'warning', moduleIds: [m.id], message: `${p.name} ist laut letzter Abfrage nicht verfügbar.` });
  }
  return out;
}

function checkErgonomics({ variant, fps }: Ctx): Finding[] {
  const out: Finding[] = [];
  const find = (c: string) => variant.modules.find((m) => appl(m, c));
  const sink = find('sink');
  const cook = find('cooktop');
  const fridge = find('fridge');
  if (sink && cook && fridge) {
    const [s, c, f] = [sink, cook, fridge].map((m) => obbCenter(fps.get(m.id)!));
    const perimeter = dist(s, c) + dist(c, f) + dist(f, s);
    if (perimeter > 7900) out.push({ code: 'triangle-long', severity: 'warning', message: `Arbeitsdreieck ${formatMm(perimeter)} – lange Wege (empfohlen 3.600–7.900 mm).` });
    else if (perimeter < 3000) out.push({ code: 'triangle-short', severity: 'info', message: `Arbeitsdreieck ${formatMm(perimeter)} – sehr kompakt, Arbeitsfläche prüfen.` });
    else out.push({ code: 'triangle-ok', severity: 'info', message: `Arbeitsdreieck ${formatMm(perimeter)} – günstige Wege.` });
  }
  if (sink && cook && sink.placement.kind === 'wall' && cook.placement.kind === 'wall' && sink.placement.wallId === cook.placement.wallId) {
    const a = sink.placement.offsetMm;
    const b = cook.placement.offsetMm;
    const gap = a < b ? b - (a + sink.widthMm) : a - (b + cook.widthMm);
    if (gap < NORM.minWorkspaceSinkCooktop) out.push({ code: 'workspace', severity: 'warning', moduleIds: [sink.id, cook.id], message: `Nur ${formatMm(gap)} Arbeitsfläche zwischen Spüle und Kochfeld (empfohlen ≥ ${formatMm(NORM.minWorkspaceSinkCooktop)}).` });
  }
  if (cook && cook.placement.kind === 'wall') {
    const wallId = cook.placement.wallId;
    const co = cook.placement.offsetMm;
    for (const t of variant.modules.filter((m) => m.type.startsWith('tall') && onWall(m, wallId))) {
      const to = (t.placement as { offsetMm: number }).offsetMm;
      const gap = to >= co ? to - (co + cook.widthMm) : co - (to + t.widthMm);
      if (gap >= 0 && gap < NORM.minSideCooktopToTall) out.push({ code: 'cooktop-tall', severity: 'warning', moduleIds: [cook.id, t.id], message: `Kochfeld nur ${formatMm(gap)} neben ${t.label} (Hitze, Pfannenstiele).` });
    }
  }
  return out;
}

function checkHeights({ room, variant }: Ctx): Finding[] {
  const out: Finding[] = [];
  if (!isKnown(room.heightMm)) return [{ code: 'height-unknown', severity: 'missing', message: 'Raumhöhe unbekannt.' }];
  const h = mm(room.heightMm);
  for (const m of variant.modules) {
    if (m.elevationMm + m.heightMm > h - 5) out.push({ code: 'too-high', severity: 'critical', moduleIds: [m.id], message: `${m.label} ist zu hoch für den Raum (${formatMm(m.elevationMm + m.heightMm)} > ${formatMm(h)}).` });
  }
  for (const ob of room.obstacles.filter((o) => o.kind === 'sloped-ceiling')) {
    out.push({ code: 'slope', severity: 'warning', message: `Dachschräge ${ob.label ?? ''}: Hoch- und Hängeschränke vor Ort prüfen.` });
  }
  return out;
}

function checkAssembly({ variant }: Ctx): Finding[] {
  const out: Finding[] = [];
  const hasWallCabs = variant.modules.some((m) => layerOf(m) === 'wall' && m.type !== 'shelf');
  if (hasWallCabs) out.push({ code: 'wall-mount', severity: 'info', message: 'Hängeschränke: Tragfähigkeit der Wand und Aufhängeschiene vor Ort prüfen.' });
  return out;
}

function dedupe(fs: Finding[]): Finding[] {
  return dedupeBy(fs, (f) => f.code + (f.moduleIds ?? []).slice().sort().join(','));
}
function dedupeBy(fs: Finding[], key: (f: Finding) => string): Finding[] {
  const seen = new Set<string>();
  return fs.filter((f) => (seen.has(key(f)) ? false : (seen.add(key(f)), true)));
}
