/**
 * Regelbasierter Küchenplaner (deterministisch, ohne KI).
 * Erzeugt technisch plausible Varianten aus Raumgeometrie und Wünschen. Die KI darf Varianten
 * vorschlagen/verändern – geprüft wird immer durch fitcheck.ts.
 */
import { MODULE_DEFAULTS, MODULE_LABELS, NORM, STANDARD_BASE_WIDTHS, STANDARD_WALL_WIDTHS, recommendedWorktopHeight } from './catalog';
import { buildRoomGeometry, type RoomGeometry, type WallFrame } from './geometry';
import { nowIso } from './ids';
import { isKnown, mm } from './measure';
import type {
  ApplianceCategory, LayoutType, Module, ModuleType, Project, Room, StyleSelection, Variant, VariantStrategy, Wishes,
} from './model';

export interface Interval { a: number; b: number }

export interface PlanResult {
  variant: Variant | null;
  notes: string[];
}

const DEFAULT_APPLIANCES: ApplianceCategory[] = ['sink', 'dishwasher', 'cooktop', 'oven', 'fridge', 'hood'];

// ------------------------------------------------------------ freie Wandbereiche

function subtract(free: Interval[], block: Interval): Interval[] {
  const out: Interval[] = [];
  for (const f of free) {
    if (block.b <= f.a || block.a >= f.b) { out.push(f); continue; }
    if (block.a > f.a) out.push({ a: f.a, b: block.a });
    if (block.b < f.b) out.push({ a: block.b, b: f.b });
  }
  return out.filter((i) => i.b - i.a > 1);
}

export interface WallAvailability {
  wallId: string;
  length: number;
  base: Interval[];
  wall: Interval[];
  tall: Interval[];
}

export function wallAvailability(room: Room, geo: RoomGeometry, worktopHeight: number): WallAvailability[] {
  return geo.frames.map((f) => {
    let base: Interval[] = [{ a: 0, b: f.length }];
    let wall: Interval[] = [{ a: 0, b: f.length }];
    const wallBottom = worktopHeight + NORM.worktopToWallGap;
    for (const o of room.openings.filter((o) => o.wallId === f.wall.id)) {
      const off = mm(o.offsetMm, 0);
      const w = mm(o.widthMm, 0);
      if (o.kind === 'door' || o.kind === 'passage') {
        const blk = { a: off - 100, b: off + w + 100 };
        base = subtract(base, blk);
        wall = subtract(wall, blk);
      } else {
        const sill = mm(o.sillMm, 0);
        if (sill < worktopHeight + 20) base = subtract(base, { a: off - 20, b: off + w + 20 });
        wall = subtract(wall, { a: off - 50, b: off + w + 50 });
      }
    }
    for (const ob of room.obstacles.filter((o) => o.wallId === f.wall.id && !o.removable)) {
      const off = mm(ob.offsetMm, 0);
      const w = mm(ob.widthMm, 0);
      const elev = mm(ob.elevationMm, 0);
      const h = mm(ob.heightMm, 0);
      const blk = { a: off - 10, b: off + w + 10 };
      if (elev < worktopHeight) base = subtract(base, blk);
      if (elev + h > wallBottom) wall = subtract(wall, blk);
    }
    // Schwenkbereich nach innen öffnender Türen auf allen Wänden freihalten
    for (const d of room.openings.filter((o) => o.kind === 'door' && o.swingInward !== false)) {
      const df = geo.frames.find((x) => x.wall.id === d.wallId);
      if (!df) continue;
      const off = mm(d.offsetMm, 0);
      const w = mm(d.widthMm, 0);
      const pts = [0, w].flatMap((a) => [0, w].map((n) => ({
        x: df.start.x + df.dir.x * (off + a) + df.normal.x * n, y: df.start.y + df.dir.y * (off + a) + df.normal.y * n,
      })));
      const along = pts.map((q) => (q.x - f.start.x) * f.dir.x + (q.y - f.start.y) * f.dir.y);
      const inward = pts.map((q) => (q.x - f.start.x) * f.normal.x + (q.y - f.start.y) * f.normal.y);
      const blk = { a: Math.min(...along) - 20, b: Math.max(...along) + 20 };
      const minIn = Math.min(...inward);
      const maxIn = Math.max(...inward);
      if (maxIn > 1 && minIn < NORM.baseFrontDepth) base = subtract(base, blk);
      if (maxIn > 1 && minIn < NORM.wallDepth) wall = subtract(wall, blk);
    }
    const tall = base.flatMap((bi) => wall.map((wi) => ({ a: Math.max(bi.a, wi.a), b: Math.min(bi.b, wi.b) }))).filter((i) => i.b - i.a > 1);
    return { wallId: f.wall.id, length: f.length, base, wall, tall };
  });
}

// ------------------------------------------------------------ Breiten füllen (DP)

/** Zerlegt eine Länge in Standardbreiten. Rest (≥0) wird zur Passleiste. */
export function fillWidths(length: number, widths: number[], prefer: 'few' | 'many' = 'few'): { widths: number[]; rest: number } {
  const step = 10;
  const n = Math.floor(length / step);
  const best: (number[] | null)[] = new Array(n + 1).fill(null);
  best[0] = [];
  const ws = widths.map((w) => w / step);
  for (let i = 1; i <= n; i++) {
    for (const w of ws) {
      if (w <= i && best[i - w]) {
        const cand = [...best[i - w]!, w * step];
        const cur = best[i];
        if (!cur || (prefer === 'few' ? cand.length < cur.length : cand.length > cur.length) ||
            (cand.length === cur.length && score(cand) > score(cur))) best[i] = cand;
      }
    }
  }
  for (let i = n; i >= 0; i--) {
    if (best[i]) return { widths: best[i]!.sort((x, y) => y - x), rest: length - i * step };
  }
  return { widths: [], rest: length };
  function score(a: number[]) { return a.filter((w) => w === 600 || w === 800).length; }
}

// ------------------------------------------------------------ Layout-Auswahl

interface Leg { wallId: string; a: number; b: number; frame: WallFrame }

interface Run { layout: LayoutType; legs: Leg[]; island?: { wallId: string } }

function largest(intervals: Interval[]): Interval | undefined {
  return [...intervals].sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
}

function touchingEnd(iv: Interval[], length: number): Interval | undefined {
  return iv.find((i) => length - i.b < 5);
}
function touchingStart(iv: Interval[]): Interval | undefined {
  return iv.find((i) => i.a < 5);
}

export function candidateRuns(geo: RoomGeometry, avail: WallAvailability[]): Run[] {
  const runs: Run[] = [];
  const n = geo.frames.length;
  const fr = (i: number) => geo.frames[(i + n) % n];
  const av = (i: number) => avail[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const big = largest(av(i).base);
    if (big && big.b - big.a >= 1800) runs.push({ layout: 'single', legs: [{ wallId: fr(i).wall.id, ...big, frame: fr(i) }] });
    const isRight = (k: number) => Math.abs(fr(k).wall.turnDeg - 90) < 1;
    // L: Wand i endet in Ecke, Wand i+1 beginnt dort
    if (n >= 3 && isRight(i)) {
      const e = touchingEnd(av(i).base, fr(i).length);
      const s = touchingStart(av(i + 1).base);
      if (e && s && e.b - e.a >= 1200 && s.b - s.a >= 1200) {
        runs.push({ layout: 'L', legs: [{ wallId: fr(i).wall.id, ...e, frame: fr(i) }, { wallId: fr(i + 1).wall.id, ...s, frame: fr(i + 1) }] });
        // U: zusätzlich Wand i+2
        if (n >= 4 && isRight(i + 1)) {
          const s1 = av(i + 1).base.find((x) => x.a < 5 && fr(i + 1).length - x.b < 5);
          const s2 = touchingStart(av(i + 2).base);
          const width = fr(i + 1).length;
          if (s1 && s2 && s2.b - s2.a >= 1200 && width - 2 * NORM.worktopDepth >= NORM.minWorkAisle) {
            runs.push({ layout: 'U', legs: [
              { wallId: fr(i).wall.id, ...e, frame: fr(i) },
              { wallId: fr(i + 1).wall.id, ...s1, frame: fr(i + 1) },
              { wallId: fr(i + 2).wall.id, ...s2, frame: fr(i + 2) },
            ] });
          }
        }
      }
    }
    // Zweizeilig: gegenüberliegende Wände (Rechteck)
    if (n === 4 && i < 2) {
      const a1 = largest(av(i).base);
      const a2 = largest(av(i + 2).base);
      const gap = fr(i + 1).length - 2 * NORM.worktopDepth;
      if (a1 && a2 && a1.b - a1.a >= 1200 && a2.b - a2.a >= 1200 && gap >= NORM.minWorkAisle) {
        runs.push({ layout: 'galley', legs: [{ wallId: fr(i).wall.id, ...a1, frame: fr(i) }, { wallId: fr(i + 2).wall.id, ...a2, frame: fr(i + 2) }] });
      }
    }
    // Insel: Platz vor einer Zeile
    if (n === 4 && big && big.b - big.a >= 2400) {
      const depth = fr(i + 1).length;
      if (depth >= NORM.worktopDepth + NORM.minWorkAisle + 900 + NORM.islandAisle) {
        runs.push({ layout: 'island', legs: [{ wallId: fr(i).wall.id, ...big, frame: fr(i) }], island: { wallId: fr(i).wall.id } });
      }
    }
  }
  return runs;
}

function runLength(r: Run): number {
  return r.legs.reduce((s, l) => s + (l.b - l.a), 0);
}

function pickRun(runs: Run[], strategy: VariantStrategy, required: number, pref?: LayoutType, waterWalls: string[] = []): Run | undefined {
  const fits = runs.filter((r) => runLength(r) - (r.legs.length - 1) * NORM.cornerBaseWidth * 0.5 >= required);
  let pool = fits.length ? fits : runs;
  // Vorhandene Wasseranschlüsse weiterverwenden (keine unnötigen Verlegungen)
  const withWater = pool.filter((r) => r.legs.some((l) => waterWalls.includes(l.wallId)));
  if (withWater.length) pool = withWater;
  if (pref) {
    const p = pool.filter((r) => r.layout === pref);
    if (p.length) return p.sort((x, y) => runLength(y) - runLength(x))[0];
  }
  const order: Record<VariantStrategy, LayoutType[]> = {
    value: ['single', 'L', 'galley', 'U', 'island'],
    storage: ['U', 'L', 'galley', 'island', 'single'],
    design: ['island', 'L', 'single', 'galley', 'U'],
    custom: ['L', 'single', 'U', 'galley', 'island'],
  };
  for (const lt of order[strategy]) {
    const c = pool.filter((r) => r.layout === lt).sort((x, y) => strategy === 'value' ? runLength(x) - runLength(y) : runLength(y) - runLength(x));
    // value: kürzeste ausreichende Zeile (günstig), sonst längste
    if (c.length) return c[0];
  }
  return undefined;
}

// ------------------------------------------------------------ Platzierung

interface Slot { wallId: string; a: number; b: number; frame: WallFrame; used: Interval[] }

function freeIn(slot: Slot): Interval[] {
  let f: Interval[] = [{ a: slot.a, b: slot.b }];
  for (const u of slot.used) f = subtract(f, u);
  return f;
}

function canPlace(slot: Slot, a: number, w: number): boolean {
  if (a < slot.a - 0.5 || a + w > slot.b + 0.5) return false;
  return slot.used.every((u) => a + w <= u.a + 0.5 || a >= u.b - 0.5);
}

function allowedIn(iv: Interval[], a: number, w: number): boolean {
  return iv.some((i) => a >= i.a - 0.5 && a + w <= i.b + 0.5);
}

export interface PlanOptions {
  strategy: VariantStrategy;
  layout?: LayoutType;
  name?: string;
  id?: string;
}

export function planVariant(project: Pick<Project, 'room' | 'wishes'>, opts: PlanOptions): PlanResult {
  const notes: string[] = [];
  const { room, wishes } = project;
  const geo = buildRoomGeometry(room);
  if (geo.frames.length < 1 || geo.unknownWalls.length === geo.frames.length) {
    return { variant: null, notes: ['Keine Wandmaße vorhanden – bitte zuerst den Raum erfassen.'] };
  }
  if (geo.unknownWalls.length) notes.push(`${geo.unknownWalls.length} Wand/Wände ohne Maß werden nicht beplant.`);
  if (!geo.closed && geo.unknownWalls.length === 0) notes.push(`Raum schließt nicht (Abweichung ${Math.round(geo.closureErrorMm)} mm) – Maße prüfen.`);

  const strategy = opts.strategy;
  const worktopHeight = recommendedWorktopHeight(wishes.bodyHeightCm);
  const roomHeight = isKnown(room.heightMm) ? mm(room.heightMm) : 2500;
  if (!isKnown(room.heightMm)) notes.push('Raumhöhe unbekannt – Annahme 2.500 mm für die Planung, bitte bestätigen.');
  const tallHeight = Math.min(NORM.tallHeight, roomHeight - 50);
  const baseHeight = worktopHeight - NORM.worktopThickness;
  const wallElevation = worktopHeight + NORM.worktopToWallGap;
  const wallHeight = strategy === 'storage' && roomHeight - wallElevation >= 950 ? 900 : NORM.wallHeight;

  const wanted = wishes.appliances.length ? wishes.appliances : DEFAULT_APPLIANCES;
  const has = (c: ApplianceCategory) => wanted.includes(c);
  const tallOven = has('oven') && (wishes.highOven ?? (strategy !== 'value' || (wishes.bodyHeightCm ?? 0) >= 185 || !!wishes.accessibility));
  const cooktopW = strategy === 'design' ? 800 : 600;
  const sinkW = strategy === 'value' ? 600 : 800;

  const required = (has('sink') ? sinkW : 0) + (has('dishwasher') ? 600 : 0) + (has('cooktop') ? cooktopW + 600 : 0) +
    (has('fridge') ? 600 : 0) + (tallOven ? 600 : 0);

  const avail = wallAvailability(room, geo, worktopHeight);
  const runs = candidateRuns(geo, avail);
  const waterWalls = room.connections.filter((c) => c.kind === 'water' || c.kind === 'drain').map((c) => c.wallId);
  const run = pickRun(runs, strategy, required, opts.layout ?? wishes.layoutPreference, waterWalls);
  if (!run) return { variant: null, notes: [...notes, 'Keine ausreichend lange freie Wandfläche (mind. 1,8 m) gefunden.'] };

  const vid = opts.id ?? `var_${strategy}_${run.layout}`;
  let counter = 0;
  const modules: Module[] = [];
  const mk = (type: ModuleType, wallId: string, offset: number, width: number, extra: Partial<Module> = {}): Module => {
    const d = MODULE_DEFAULTS[type];
    const layer = d.layer;
    const m: Module = {
      id: `${vid}-m${++counter}`,
      type,
      label: MODULE_LABELS[type],
      placement: { kind: 'wall', wallId, offsetMm: Math.round(offset) },
      widthMm: Math.round(width),
      depthMm: d.depthMm,
      heightMm: layer === 'base' ? baseHeight : layer === 'tall' ? tallHeight : d.heightMm || wallHeight,
      elevationMm: layer === 'wall' ? wallElevation : 0,
      front: { ...d.front },
      appliances: d.appliance ? [d.appliance] : undefined,
      ...extra,
    };
    if (type === 'wall' || type === 'wall-corner') m.heightMm = wallHeight;
    if (type === 'hood') { m.elevationMm = worktopHeight + 650; m.heightMm = Math.min(500, roomHeight - m.elevationMm - 10); }
    modules.push(m);
    return m;
  };

  // Slots je Schenkel inkl. Eckreservierung
  const slots: Slot[] = run.legs.map((l) => ({ wallId: l.wallId, a: l.a, b: l.b, frame: l.frame, used: [] }));
  const isCornerRun = run.layout === 'L' || run.layout === 'U';
  if (isCornerRun) {
    for (let k = 0; k < slots.length - 1; k++) {
      const s = slots[k];
      const nxt = slots[k + 1];
      const corner = mk('base-corner', s.wallId, s.b - NORM.cornerBaseWidth, NORM.cornerBaseWidth);
      s.used.push({ a: corner.placement.kind === 'wall' ? corner.placement.offsetMm : 0, b: s.b });
      mk('filler', nxt.wallId, NORM.worktopDepth, NORM.cornerFiller, { label: 'Eckpassleiste' });
      nxt.used.push({ a: nxt.a, b: NORM.worktopDepth + NORM.cornerFiller });
    }
  }

  const availOf = (wallId: string) => avail.find((x) => x.wallId === wallId)!;

  // Ziel für Spüle: Wasseranschluss > Fenster > Mitte
  const runWalls = new Set(run.legs.map((l) => l.wallId));
  const water = room.connections.find((c) => (c.kind === 'water' || c.kind === 'drain') && runWalls.has(c.wallId));
  const win = room.openings.find((o) => o.kind === 'window' && runWalls.has(o.wallId));
  let sinkTarget: { wallId: string; pos: number };
  if (water) sinkTarget = { wallId: water.wallId, pos: mm(water.offsetMm, 0) };
  else if (win) sinkTarget = { wallId: win.wallId, pos: mm(win.offsetMm, 0) + mm(win.widthMm, 0) / 2 };
  else { const s0 = [...slots].sort((x, y) => (y.b - y.a) - (x.b - x.a))[0]; sinkTarget = { wallId: s0.wallId, pos: (s0.a + s0.b) / 2 }; }
  if (!water && has('sink')) notes.push('Kein Wasseranschluss an den beplanten Wänden erfasst – Spülenposition bitte prüfen (ggf. Fachbetrieb).');

  /** Sucht die beste Position (50-mm-Raster) für einen Block, bewertet durch `cost`. */
  const findSpot = (width: number, cost: (slot: Slot, a: number) => number, allow: (slot: Slot, a: number) => boolean) => {
    let best: { slot: Slot; a: number; c: number } | null = null;
    for (const s of slots) {
      for (const fi of freeIn(s)) {
        const cands = new Set<number>([fi.a, fi.b - width]);
        for (let a = Math.ceil(fi.a / 50) * 50; a + width <= fi.b; a += 50) cands.add(a);
        for (const a of cands) {
          if (!canPlace(s, a, width) || !allow(s, a)) continue;
          const c = cost(s, a);
          if (!best || c < best.c) best = { slot: s, a, c };
        }
      }
    }
    return best;
  };
  const occupy = (s: Slot, a: number, w: number) => s.used.push({ a, b: a + w });

  // 1) Spüle + Geschirrspüler
  let sinkPos: { slot: Slot; a: number } | null = null;
  if (has('sink')) {
    const blockW = sinkW + (has('dishwasher') ? 600 : 0);
    const spot = findSpot(blockW, (s, a) => {
      const centerDist = s.wallId === sinkTarget.wallId ? Math.abs(a + sinkW / 2 - sinkTarget.pos) : 5000 + Math.abs(a - s.a);
      return centerDist;
    }, () => true);
    if (spot) {
      // Geschirrspüler auf die Seite mit mehr Abstand zur Ecke
      const leftRoom = spot.a - spot.slot.a;
      const rightRoom = spot.slot.b - (spot.a + blockW);
      const dwLeft = has('dishwasher') && leftRoom > rightRoom;
      const sinkA = dwLeft ? spot.a + 600 : spot.a;
      mk('base-sink', spot.slot.wallId, sinkA, sinkW);
      if (has('dishwasher')) mk('dishwasher', spot.slot.wallId, dwLeft ? spot.a : spot.a + sinkW, 600);
      occupy(spot.slot, spot.a, blockW);
      sinkPos = { slot: spot.slot, a: sinkA };
    } else notes.push('Kein Platz für Spüle und Geschirrspüler gefunden.');
  }

  // 2) Kühlschrank (+ Backofen-Hochschrank) am Zeilenende – notfalls nur der Kühlschrank
  let tallOvenPlaced = false;
  const tryTall = (withFridge: boolean, withOven: boolean): boolean => {
    const width = (withFridge ? 600 : 0) + (withOven ? 600 : 0);
    if (!width) return false;
    const ends: { slot: Slot; a: number }[] = [];
    const first = slots[0];
    const last = slots[slots.length - 1];
    const ff = freeIn(first)[0];
    const lf = freeIn(last).slice(-1)[0];
    if (ff) ends.push({ slot: first, a: ff.a });
    if (lf) ends.push({ slot: last, a: lf.b - width });
    const e = ends
      .filter((x) => canPlace(x.slot, x.a, width) && allowedIn(availOf(x.slot.wallId).tall, x.a, width))
      .sort((x, y) => distToSink(y) - distToSink(x))[0];
    if (!e) return false;
    let a = e.a;
    if (withFridge) { mk('tall-fridge', e.slot.wallId, a, 600, { ventilation: true }); a += 600; }
    if (withOven) { mk('tall-oven', e.slot.wallId, a, 600, { label: 'Hochschrank Backofen (Augenhöhe)' }); tallOvenPlaced = true; }
    occupy(e.slot, e.a, width);
    return true;
  };
  if (has('fridge') || tallOven) {
    const ok = tryTall(has('fridge'), tallOven) || (tallOven && has('fridge') && tryTall(true, false));
    if (!ok) notes.push('Kein Platz für Hochschränke (Fenster/Öffnungen) – Kühlschrank als Unterbaugerät bzw. Backofen unter dem Kochfeld.');
    else if (tallOven && !tallOvenPlaced) notes.push('Backofen-Hochschrank passt nicht neben den Kühlschrank – Backofen unter dem Kochfeld geplant.');
  }
  function distToSink(e: { slot: Slot; a: number }) {
    if (!sinkPos) return 0;
    return e.slot === sinkPos.slot ? Math.abs(e.a - sinkPos.a) : 3000;
  }

  // 3) Kochfeld (ggf. mit Backofen darunter)
  const ovenUnder = has('oven') && !tallOvenPlaced;
  if (has('cooktop')) {
    const stove = room.connections.find((c) => c.kind === 'stove' && runWalls.has(c.wallId));
    const tallIntervals = modules.filter((m) => m.type.startsWith('tall') && m.placement.kind === 'wall')
      .map((m) => ({ wallId: (m.placement as { wallId: string }).wallId, a: (m.placement as { offsetMm: number }).offsetMm, b: (m.placement as { offsetMm: number }).offsetMm + m.widthMm }));
    const spot = findSpot(cooktopW, (s, a) => {
      let c = 0;
      if (stove) c += s.wallId === stove.wallId ? Math.abs(a + cooktopW / 2 - mm(stove.offsetMm, 0)) : 2000;
      if (sinkPos) {
        const d = s === sinkPos.slot ? Math.abs(a - sinkPos.a) : 1500;
        c += Math.abs(d - 1500) * 0.5;
      }
      return c;
    }, (s, a) => {
      // nicht unter Fenster (Haube), Abstand zu Spüle und Hochschrank
      if (!allowedIn(availOf(s.wallId).wall, a, cooktopW) && strategy !== 'design') return false;
      // Arbeitsfläche zwischen Spüle und Kochfeld (Platte über dem Geschirrspüler zählt mit)
      if (sinkPos && s === sinkPos.slot) {
        const sinkEnd = sinkPos.a + sinkW;
        const gap = a >= sinkEnd ? a - sinkEnd : sinkPos.a - (a + cooktopW);
        if (gap < NORM.minWorkspaceSinkCooktop) return false;
      }
      for (const t of tallIntervals) {
        if (t.wallId !== s.wallId) continue;
        const g = a >= t.b ? a - t.b : t.a - (a + cooktopW);
        if (g >= 0 && g < NORM.minSideCooktopToTall) return false;
      }
      return true;
    });
    if (spot) {
      const m = mk(ovenUnder ? 'base-oven' : 'base-cooktop', spot.slot.wallId, spot.a, cooktopW, {
        label: ovenUnder ? 'Herdumbau (Kochfeld + Backofen)' : 'Kochfeld-Unterschrank',
        appliances: ovenUnder ? ['cooktop', 'oven'] : ['cooktop'],
        front: ovenUnder ? { kind: 'appliance' } : { kind: 'drawer', count: 2 },
      });
      occupy(spot.slot, spot.a, cooktopW);
      if (has('hood') && allowedIn(availOf(spot.slot.wallId).wall, spot.a, cooktopW)) {
        mk('hood', spot.slot.wallId, spot.a, cooktopW, { label: 'Dunstabzugshaube' });
      } else if (has('hood')) {
        notes.push('Über dem Kochfeld ist keine Wandhaube möglich – Muldenlüfter/Kochfeldabzug prüfen.');
        m.appliances = [...(m.appliances ?? []), 'hood'];
        m.label += ' mit Kochfeldabzug';
      }
    } else notes.push('Kein geeigneter Platz für das Kochfeld (Abstände zu Spüle/Hochschrank) gefunden.');
  }

  // 4) Restflächen füllen
  const prefer = 'few' as const;
  for (const s of slots) {
    for (const fi of freeIn(s)) {
      const len = fi.b - fi.a;
      if (len < 150) { if (len >= 10) mk('filler', s.wallId, fi.a, len); continue; }
      const widths = strategy === 'design' ? [400, 450, 500, 600, 800, 900, 1000, 1200] : STANDARD_BASE_WIDTHS;
      const { widths: ws, rest } = fillWidths(len, widths, prefer);
      let a = fi.a;
      if (rest >= 10) { mk('filler', s.wallId, a, rest); a += rest; }
      ws.forEach((w, idx) => {
        const drawer = strategy !== 'value' || idx % 2 === 0;
        mk(drawer ? 'base-drawer' : 'base', s.wallId, a, w, drawer ? {} : { front: { kind: 'door', hinge: idx % 2 ? 'right' : 'left', count: w > 600 ? 2 : 1 } });
        a += w;
      });
    }
  }

  // 5) Hängeschränke
  const wallCabs = strategy !== 'design';
  for (let k = 0; k < slots.length; k++) {
    const s = slots[k];
    const av = availOf(s.wallId);
    let free: Interval[] = av.wall.map((i) => ({ a: Math.max(i.a, s.a), b: Math.min(i.b, s.b) })).filter((i) => i.b - i.a > 1);
    // in Ecken: Anschluss an Nachbarschenkel freilassen
    const cornerFree = NORM.wallDepth + NORM.cornerFiller;
    if (isCornerRun && k > 0) free = subtract(free, { a: 0, b: cornerFree });
    if (isCornerRun && k < slots.length - 1) free = subtract(free, { a: s.b - cornerFree, b: s.b + 1 });
    for (const m of modules) {
      if (m.placement.kind !== 'wall' || m.placement.wallId !== s.wallId) continue;
      if (m.type.startsWith('tall') || m.type === 'hood') free = subtract(free, { a: m.placement.offsetMm, b: m.placement.offsetMm + m.widthMm });
    }
    if (!wallCabs) {
      // Designvariante: offenes Regal statt Hängeschränken auf dem längsten Bereich
      const big = largest(free);
      if (big && big.b - big.a >= 900) mk('shelf', s.wallId, big.a + 100, Math.min(1800, big.b - big.a - 200), { elevationMm: wallElevation + 200 });
      continue;
    }
    for (const fi of free) {
      const len = fi.b - fi.a;
      if (len < 300) continue;
      const { widths: ws } = fillWidths(len, STANDARD_WALL_WIDTHS, prefer);
      const total = ws.reduce((x, y) => x + y, 0);
      // bündig an Ecke/Hochschrank: vom passenden Ende aus setzen
      let a = fi.b - total < 5 || s.b - fi.b < 5 ? fi.b - total : fi.a;
      for (const w of ws) { mk('wall', s.wallId, a, w); a += w; }
    }
  }

  // 6) Insel
  if (run.island) {
    const leg = run.legs[0];
    const width = Math.min(2400, Math.round((leg.b - leg.a) * 0.6 / 100) * 100);
    const start = leg.a + ((leg.b - leg.a) - width) / 2;
    const f = leg.frame;
    const back = NORM.worktopDepth + NORM.minWorkAisle; // Abstand zur Zeile
    const p0 = { x: f.start.x + f.dir.x * (start + width) + f.normal.x * (back + 900), y: f.start.y + f.dir.y * (start + width) + f.normal.y * (back + 900) };
    // Insel steht gedreht (Front zur Zeile): u = -dir, n = -normal
    const rot = (Math.atan2(-f.dir.y, -f.dir.x) * 180) / Math.PI;
    counter++;
    modules.push({
      id: `${vid}-m${counter}`, type: 'island', label: 'Kochinsel / Arbeitsinsel', widthMm: width, depthMm: 900, heightMm: baseHeight,
      elevationMm: 0, placement: { kind: 'free', xMm: Math.round(p0.x), yMm: Math.round(p0.y), rotationDeg: Math.round(rot) },
      front: { kind: 'drawer', count: 3 },
    });
  }

  if (has('microwave')) notes.push('Mikrowelle: Einbau im Hochschrank oder Oberschrank – bitte im Gerätekonfigurator wählen.');

  const variant: Variant = {
    id: vid,
    name: opts.name ?? defaultName(strategy, run.layout),
    strategy,
    layout: run.layout,
    modules,
    worktop: {
      material: strategy === 'design' ? 'Massivholz Eiche' : strategy === 'value' ? 'Schichtstoff Eiche-Dekor' : 'Schichtstoff Stein-Optik',
      thicknessMm: NORM.worktopThickness, heightMm: worktopHeight, depthMm: NORM.worktopDepth, overhangMm: 20,
    },
    style: styleFor(strategy, wishes),
    createdBy: 'rules',
    createdAt: nowIso(),
    notes: notes.join('\n') || undefined,
  };
  return { variant, notes };
}

function defaultName(s: VariantStrategy, l: LayoutType): string {
  const names: Record<VariantStrategy, string> = {
    value: 'Bestes Preis-Leistungs-Verhältnis', storage: 'Beste Raumnutzung & Stauraum', design: 'Bestes Design im Budget', custom: 'Eigene Variante',
  };
  const lt: Record<LayoutType, string> = {
    single: 'einzeilig', galley: 'zweizeilig', L: 'L-Küche', U: 'U-Küche', G: 'G-Küche', island: 'mit Insel', peninsula: 'mit Halbinsel', custom: 'frei',
  };
  return `${names[s]} (${lt[l]})`;
}

function styleFor(s: VariantStrategy, w: Wishes): StyleSelection {
  const style = w.styles[0] ?? (s === 'design' ? 'handleless' : 'modern');
  return {
    style,
    frontColor: w.colors[0] ?? (s === 'design' ? 'Anthrazit matt' : 'Weiß matt'),
    frontMaterial: w.materials[0] ?? (s === 'value' ? 'Melamin' : 'Lack'),
    handle: style === 'handleless' || s === 'design' ? 'handleless' : 'bar',
    worktopColor: s === 'design' ? 'Eiche natur' : 'Eiche hell',
    wallColor: 'Weiß',
    floor: 'Bestand',
  };
}

/** Erzeugt die drei Standardvarianten (sofern die Geometrie es zulässt). */
export function planStandardVariants(project: Pick<Project, 'room' | 'wishes'>): { variants: Variant[]; notes: string[] } {
  const out: Variant[] = [];
  const notes: string[] = [];
  for (const strategy of ['value', 'storage', 'design'] as VariantStrategy[]) {
    const r = planVariant(project, { strategy, id: `var_${strategy}` });
    if (r.variant) out.push(r.variant);
    notes.push(...r.notes.map((n) => `${strategy}: ${n}`));
  }
  return { variants: out, notes: [...new Set(notes)] };
}
