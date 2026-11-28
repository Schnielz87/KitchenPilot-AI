/**
 * AI Improvement Engine (§11, deterministischer Teil), Smart Storage (§23.3), Kitchen Simulator (§23.2).
 * Vorschläge werden immer mit Preis- und Prüfauswirkung berechnet; die KI kann zusätzliche Ideen liefern.
 */
import { savingMoves, applyMove } from './budget';
import { layerOf, MODULE_DEFAULTS, MODULE_LABELS, storageLitres } from './catalog';
import { costLinesForVariant, summarize, type CostOptions } from './costs';
import { checkVariant } from './fitcheck';
import { buildRoomGeometry, dist, moduleFootprint, obbCenter, type Vec } from './geometry';
import { clone } from './ids';
import { isKnown, mm } from './measure';
import type { Module, Project, Variant } from './model';

export interface Improvement {
  id: string;
  title: string;
  reason: string;
  pros: string[];
  cons: string[];
  priceDeltaCents: number;
  technical: string;
  variant: Variant;
}

function evaluate(p: Project, before: Variant, after: Variant, opts: CostOptions) {
  const c0 = summarize(costLinesForVariant(p, before, opts)).knownCents;
  const c1 = summarize(costLinesForVariant(p, after, opts)).knownCents;
  const r0 = checkVariant(p, before);
  const r1 = checkVariant(p, after);
  const technical = r1.counts.critical > r0.counts.critical ? `Verschlechtert die Prüfung (${r1.counts.critical} kritisch).`
    : r1.counts.warning < r0.counts.warning ? `Behebt ${r0.counts.warning - r1.counts.warning} Warnung(en).`
    : 'Keine Verschlechterung in der technischen Prüfung.';
  return { delta: c1 - c0, technical, worse: r1.counts.critical > r0.counts.critical };
}

export function improvements(p: Project, v: Variant, opts: CostOptions): Improvement[] {
  const out: Improvement[] = [];
  const push = (id: string, title: string, reason: string, pros: string[], cons: string[], after: Variant) => {
    const e = evaluate(p, v, after, opts);
    if (e.worse) return;
    out.push({ id, title, reason, pros, cons, priceDeltaCents: e.delta, technical: e.technical, variant: after });
  };

  // 1) Türen → Auszüge
  const doors = v.modules.filter((m) => m.type === 'base' && !m.locked);
  if (doors.length) {
    const a = clone(v);
    for (const m of a.modules) if (m.type === 'base' && !m.locked) { m.type = 'base-drawer'; m.label = MODULE_LABELS['base-drawer']; m.front = { ...MODULE_DEFAULTS['base-drawer'].front }; }
    push('drawers', `${doors.length} Unterschrank/-schränke mit Auszügen statt Türen`, 'Auszüge machen den Stauraum bis hinten nutzbar – kein Bücken und Suchen.', ['Bessere Übersicht', 'Ergonomischer'], ['Höherer Preis je Schrank'], a);
  }
  // 2) Höhere Hängeschränke
  const roomH = isKnown(p.room.heightMm) ? mm(p.room.heightMm) : null;
  const walls = v.modules.filter((m) => m.type === 'wall' && m.heightMm < 900);
  if (roomH && walls.length && walls.every((m) => m.elevationMm + 900 <= roomH - 50)) {
    const a = clone(v);
    for (const m of a.modules) if (m.type === 'wall' && m.heightMm < 900) m.heightMm = 900;
    push('tall-walls', 'Hängeschränke 900 mm statt 720 mm hoch', 'Die Raumhöhe erlaubt höhere Oberschränke.', ['Rund 25 % mehr Stauraum oben'], ['Oberstes Fach nur mit Tritt erreichbar'], a);
  }
  // 3) Backofen auf Augenhöhe
  const underOven = v.modules.find((m) => m.type === 'base-oven');
  const tallFridge = v.modules.find((m) => m.type === 'tall-fridge');
  if (underOven && tallFridge && tallFridge.placement.kind === 'wall') {
    const a = clone(v);
    const fr = a.modules.find((m) => m.id === tallFridge.id)!;
    const neighbour = a.modules.find((m) => m.placement.kind === 'wall' && fr.placement.kind === 'wall' && m.placement.wallId === fr.placement.wallId && layerOf(m) === 'base' &&
      Math.abs(m.placement.offsetMm - (fr.placement.offsetMm - m.widthMm)) < 2 && m.widthMm === 600 && !m.appliances?.length);
    if (neighbour) {
      Object.assign(neighbour, { type: 'tall-oven', label: 'Hochschrank Backofen (Augenhöhe)', heightMm: fr.heightMm, depthMm: 600, front: { kind: 'appliance' }, appliances: ['oven'] });
      const ov = a.modules.find((m) => m.id === underOven.id)!;
      Object.assign(ov, { type: 'base-cooktop', label: 'Kochfeld-Unterschrank', appliances: ['cooktop'], front: { kind: 'drawer', count: 2 } });
      for (const w of a.modules.filter((m) => m.type === 'wall' && m.placement.kind === 'wall' && neighbour.placement.kind === 'wall' && m.placement.wallId === neighbour.placement.wallId && m.placement.offsetMm < neighbour.placement.offsetMm + 600 && m.placement.offsetMm + m.widthMm > neighbour.placement.offsetMm)) a.modules = a.modules.filter((x) => x.id !== w.id);
      push('high-oven', 'Backofen auf Augenhöhe im Hochschrank', 'Rückenschonend und sicherer als ein Backofen unter dem Kochfeld.', ['Kein Bücken', 'Schubladen unter dem Kochfeld'], ['Ein Unterschrank entfällt', 'Hochschrank kostet mehr'], a);
    }
  }
  // 4) Lücken mit Passleisten schließen
  const geo = buildRoomGeometry(p.room);
  const gaps: Module[] = [];
  for (const f of geo.frames) {
    const ms = v.modules.filter((m) => m.placement.kind === 'wall' && m.placement.wallId === f.wall.id && layerOf(m) !== 'wall')
      .sort((x, y) => (x.placement as { offsetMm: number }).offsetMm - (y.placement as { offsetMm: number }).offsetMm);
    let pos = 0;
    for (const m of ms) {
      const o = (m.placement as { offsetMm: number }).offsetMm;
      if (o - pos > 3 && o - pos < 150) gaps.push({ id: `${v.id}-fill-${f.wall.id}-${pos}`, type: 'filler', label: 'Passleiste', placement: { kind: 'wall', wallId: f.wall.id, offsetMm: pos }, widthMm: o - pos, depthMm: 600, heightMm: m.heightMm, elevationMm: 0, front: { kind: 'none' } });
      pos = o + m.widthMm;
    }
    if (ms.length && f.length - pos > 3 && f.length - pos < 150) gaps.push({ id: `${v.id}-fill-${f.wall.id}-end`, type: 'filler', label: 'Passleiste', placement: { kind: 'wall', wallId: f.wall.id, offsetMm: pos }, widthMm: f.length - pos, depthMm: 600, heightMm: ms[0].heightMm, elevationMm: 0, front: { kind: 'none' } });
  }
  if (gaps.length) push('fillers', `${gaps.length} Lücke(n) mit Passleisten schließen`, 'Offene Lücken sammeln Schmutz und wirken unfertig.', ['Sauberer Abschluss'], ['Geringe Mehrkosten'], { ...clone(v), modules: [...v.modules, ...gaps] });
  // 5) Günstigere Geräte (nur mit echten Produktdaten)
  for (const m of savingMoves(p, v, opts).filter((x) => x.kind === 'swap-appliance').slice(0, 3)) {
    push(m.id, `Günstigeres Gerät: ${m.description}`, 'Vergleichbare Kategorie zu geringerem Preis laut Produktdaten.', [`Ersparnis laut Daten`], [m.functionNote], applyMove(v, m));
  }
  return out;
}

// ------------------------------------------------------------ Smart Storage

export const STORAGE_GROUPS: { id: string; label: string; litresPerPerson: number; base: number; where: 'drawer' | 'wall' | 'tall' | 'any' }[] = [
  { id: 'dishes', label: 'Geschirr', litresPerPerson: 15, base: 20, where: 'wall' },
  { id: 'glasses', label: 'Gläser & Tassen', litresPerPerson: 8, base: 10, where: 'wall' },
  { id: 'pots', label: 'Töpfe & Pfannen', litresPerPerson: 10, base: 50, where: 'drawer' },
  { id: 'food', label: 'Vorräte', litresPerPerson: 30, base: 40, where: 'tall' },
  { id: 'appliances', label: 'Küchenmaschinen', litresPerPerson: 0, base: 60, where: 'any' },
  { id: 'cleaning', label: 'Reinigungsmittel & Müll', litresPerPerson: 5, base: 40, where: 'any' },
  { id: 'baking', label: 'Backutensilien', litresPerPerson: 3, base: 15, where: 'drawer' },
  { id: 'cutlery', label: 'Besteck & Kleinteile', litresPerPerson: 2, base: 8, where: 'drawer' },
];

export interface StorageResult { availableLitres: number; byKind: Record<'drawer' | 'door' | 'wall' | 'tall', number>; needLitres: number; groups: { label: string; need: number; suggestion: string }[]; assumption: string }

export function storageAnalysis(p: Project, v: Variant, selected: string[] = STORAGE_GROUPS.map((g) => g.id)): StorageResult {
  const persons = p.wishes.householdSize ?? 2;
  const byKind = { drawer: 0, door: 0, wall: 0, tall: 0 };
  for (const m of v.modules) {
    const l = storageLitres(m);
    const layer = layerOf(m);
    if (layer === 'wall') byKind.wall += l;
    else if (layer === 'tall') byKind.tall += l;
    else if (m.front.kind === 'drawer') byKind.drawer += l;
    else byKind.door += l;
  }
  const factor = p.wishes.storageNeed === 'high' ? 1.3 : p.wishes.storageNeed === 'low' ? 0.8 : 1;
  const groups = STORAGE_GROUPS.filter((g) => selected.includes(g.id)).map((g) => ({
    label: g.label, need: Math.round((g.base + g.litresPerPerson * persons) * factor),
    suggestion: g.where === 'drawer' ? 'Breite Auszüge in Herdnähe' : g.where === 'wall' ? 'Hängeschrank über/neben Spüle und Geschirrspüler' : g.where === 'tall' ? 'Vorratshochschrank mit Innenauszügen' : 'Unterschrank mit Tür bzw. Spülenunterschrank',
  }));
  const need = groups.reduce((s, g) => s + g.need, 0);
  return { availableLitres: Math.round(Object.values(byKind).reduce((a, b) => a + b, 0)), byKind: Object.fromEntries(Object.entries(byKind).map(([k, x]) => [k, Math.round(x)])) as StorageResult['byKind'], needLitres: need, groups,
    assumption: `Bedarf geschätzt für ${persons} Person(en) (Annahme, Richtwerte je Person). Nutzbares Volumen aus Korpus-Außenmaßen abzüglich Wandstärken – Herstellerinnenmaße können abweichen.` };
}

// ------------------------------------------------------------ Kitchen Simulator

export interface SimStep { from: string; to: string; mm: number }
export interface SimResult { steps: SimStep[]; totalMm: number; conflicts: string[]; missing: string[] }

/** Arbeitsablauf: Kühlschrank → Spüle → Arbeitsfläche → Kochfeld → Spüle → Geschirrspüler → Schrank. */
export function simulate(p: Project, v: Variant, persons = 1): SimResult {
  const geo = buildRoomGeometry(p.room);
  const station = (pred: (m: Module) => boolean): Vec | null => {
    const m = v.modules.find(pred);
    if (!m) return null;
    const fp = moduleFootprint(geo, m);
    if (!fp) return null;
    const c = obbCenter(fp);
    return { x: c.x + fp.n.x * (fp.depth / 2 + 350), y: c.y + fp.n.y * (fp.depth / 2 + 350) };
  };
  const has = (c: string) => (m: Module) => (m.appliances ?? []).includes(c as never);
  const pts: Record<string, Vec | null> = {
    'Kühlschrank': station(has('fridge')),
    'Spüle': station(has('sink')),
    'Arbeitsfläche': station((m) => layerOf(m) === 'base' && !m.appliances?.length && m.type !== 'filler' && m.type !== 'base-corner'),
    'Kochfeld': station(has('cooktop')),
    'Geschirrspüler': station(has('dishwasher')),
    'Geschirrschrank': station((m) => m.type === 'wall') ?? station((m) => m.type === 'base-drawer'),
  };
  const seq = ['Kühlschrank', 'Spüle', 'Arbeitsfläche', 'Kochfeld', 'Spüle', 'Geschirrspüler', 'Geschirrschrank'];
  const steps: SimStep[] = [];
  const missing = Object.entries(pts).filter(([, x]) => !x).map(([k]) => k);
  for (let i = 0; i + 1 < seq.length; i++) {
    const a = pts[seq[i]]; const b = pts[seq[i + 1]];
    if (a && b) steps.push({ from: seq[i], to: seq[i + 1], mm: Math.round(dist(a, b)) });
  }
  const conflicts: string[] = [];
  const rep = checkVariant(p, v);
  const narrow = rep.findings.filter((f) => f.code.startsWith('aisle'));
  if (persons > 1 && narrow.length) conflicts.push('Bei zwei Personen behindern sich die Laufwege in der engen Gasse.');
  if (persons > 1 && pts['Spüle'] && pts['Kochfeld'] && dist(pts['Spüle']!, pts['Kochfeld']!) < 900) conflicts.push('Spüle und Kochfeld liegen sehr nah beieinander – zwei Personen stehen sich im Weg.');
  if (pts['Geschirrspüler'] && pts['Spüle'] && dist(pts['Geschirrspüler']!, pts['Spüle']!) > 1300) conflicts.push('Geschirrspüler ist weit von der Spüle entfernt – längere Wege beim Einräumen.');
  return { steps, totalMm: steps.reduce((s, x) => s + x.mm, 0), conflicts, missing };
}
