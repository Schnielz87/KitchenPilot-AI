/**
 * Kosten-Engine (§20/§21). Grundsätze:
 *  - Unbekannte Kosten werden NIE mit 0 € angesetzt: unitCents = null, status = 'open'.
 *  - Richtwerte sind als 'estimated' gekennzeichnet, mit Bandbreite und Quelle.
 *  - Verifiziert ist nur, was aus einer Händlerquelle/einem Angebot mit Datum stammt.
 *  - Alle Preise brutto inkl. 19 % MwSt.
 */
import { layerOf } from './catalog';
import type { ApplianceCategory, Budget, CostCategory, CostLine, Module, Product, Project, Variant } from './model';

export const VAT = 19;

export const ESTIMATE_SOURCE = 'KitchenPilot-Richtwerttabelle (grobe Marktannahme, Stand 2026-11, kein Händlerpreis)';

type Range = [number, number]; // Euro
type Tiered = Record<1 | 2 | 3, Range>;

/** Grobe Richtwerte in Euro (brutto) je Stück bzw. je Bezugseinheit. Annahmen – siehe docs/ANNAHMEN-PREISE.md. */
export const ESTIMATES = {
  base600: { 1: [120, 220], 2: [250, 450], 3: [500, 900] } as Tiered,
  wall600: { 1: [80, 160], 2: [180, 320], 3: [350, 650] } as Tiered,
  tall600: { 1: [250, 450], 2: [500, 900], 3: [1000, 1800] } as Tiered,
  worktopPerM: { 1: [60, 120], 2: [120, 250], 3: [250, 600] } as Tiered,
  plinthPerM: { 1: [10, 25], 2: [20, 40], 3: [35, 80] } as Tiered,
  handle: { 1: [3, 8], 2: [8, 20], 3: [20, 60] } as Tiered,
  filler: { 1: [15, 35], 2: [30, 60], 3: [50, 120] } as Tiered,
  appliance: {
    oven: { 1: [300, 500], 2: [600, 1000], 3: [1200, 2500] },
    cooktop: { 1: [250, 450], 2: [500, 900], 3: [1000, 2200] },
    fridge: { 1: [450, 700], 2: [800, 1300], 3: [1500, 3000] },
    freezer: { 1: [400, 600], 2: [650, 1000], 3: [1100, 2000] },
    dishwasher: { 1: [350, 500], 2: [550, 850], 3: [900, 1500] },
    hood: { 1: [150, 300], 2: [350, 700], 3: [800, 1800] },
    microwave: { 1: [150, 250], 2: [300, 550], 3: [600, 1200] },
    sink: { 1: [80, 150], 2: [150, 350], 3: [400, 900] },
    tap: { 1: [50, 100], 2: [120, 250], 3: [300, 700] },
    coffee: { 1: [700, 1000], 2: [1100, 1800], 3: [2000, 3500] },
    steamer: { 1: [500, 800], 2: [900, 1500], 3: [1600, 3000] },
  } as Record<ApplianceCategory, Tiered>,
  services: {
    delivery: [80, 300] as Range,
    assemblyPerModule: [40, 90] as Range,
    survey: [0, 150] as Range,
    connection: [150, 450] as Range,
    removal: [200, 500] as Range,
    disposal: [100, 350] as Range,
    worktopCutouts: [40, 120] as Range,
  },
};

const cents = (eur: number) => Math.round(eur * 100);
const mid = (r: Range) => cents((r[0] + r[1]) / 2);

let seq = 0;
function line(p: Omit<CostLine, 'id' | 'vatPercent'> & { id?: string }): CostLine {
  return { vatPercent: VAT, ...p, id: p.id ?? `cl${++seq}` };
}

function est(category: CostCategory, label: string, qty: number, r: Range, extra: Partial<CostLine> = {}): CostLine {
  return line({ category, label, quantity: qty, unitCents: mid(r), rangeCents: [cents(r[0]), cents(r[1])], status: 'estimated', source: ESTIMATE_SOURCE, ...extra });
}

function fromProduct(category: CostCategory, p: Product, qty: number, extra: Partial<CostLine> = {}): CostLine {
  if (!p.price) {
    return line({ category, label: p.name, quantity: qty, unitCents: null, status: 'open', source: `${p.dataSource}: kein Preis bekannt`, productId: p.id, providerId: p.providerId, sku: p.sku, url: p.url, ...extra });
  }
  return line({
    category, label: [p.manufacturer, p.name].filter(Boolean).join(' '), quantity: qty, unitCents: p.price.grossCents,
    status: p.price.status === 'verified' ? 'confirmed' : 'estimated',
    source: `${p.price.source} (Stand ${p.price.fetchedAt.slice(0, 10)})${p.isDemo ? ' – DEMODATEN' : ''}`,
    productId: p.id, providerId: p.providerId, sku: p.sku, url: p.url, ...extra,
  });
}

function moduleCategory(m: Module): CostCategory {
  const l = layerOf(m);
  if (m.type === 'filler') return 'filler';
  return l === 'wall' ? 'wall' : l === 'tall' ? 'tall' : 'base';
}

const APPLIANCE_LABEL: Record<ApplianceCategory, string> = {
  oven: 'Backofen', cooktop: 'Kochfeld', fridge: 'Kühlschrank (Einbau)', freezer: 'Gefrierschrank', dishwasher: 'Geschirrspüler',
  hood: 'Dunstabzug', microwave: 'Mikrowelle', sink: 'Spüle', tap: 'Armatur', coffee: 'Kaffeevollautomat', steamer: 'Dampfgarer',
};

export interface CostOptions {
  /** Schätzwerte für Dienstleistungen statt "offen". */
  estimateServices: boolean;
  /** Möbel/Geräte ohne Produkt als Richtwert schätzen (sonst offen). */
  estimateGoods?: boolean;
}

/** Kostenaufstellung einer Variante (ohne Händlerbezug: Produkte, sonst Richtwerte). */
export function costLinesForVariant(project: Pick<Project, 'products' | 'room'>, variant: Variant, opts: CostOptions): CostLine[] {
  seq = 0;
  const tier = variant.tier ?? (variant.strategy === 'value' ? 1 : variant.strategy === 'design' ? 3 : 2);
  const estimateGoods = opts.estimateGoods ?? true;
  const products = new Map(project.products.map((p) => [p.id, p]));
  const lines: CostLine[] = [];
  const goods = (category: CostCategory, label: string, qty: number, r: Range, extra: Partial<CostLine> = {}) =>
    estimateGoods ? est(category, label, qty, r, extra) : line({ category, label, quantity: qty, unitCents: null, status: 'open', source: 'Kein Produkt gewählt', ...extra });

  let frontCount = 0;
  let floorWidth = 0;
  for (const m of variant.modules) {
    const cat = moduleCategory(m);
    const prod = m.productId ? products.get(m.productId) : undefined;
    const isAppliance = m.type === 'dishwasher' || m.type === 'hood';
    if (!isAppliance) {
      if (prod && !prod.category.match(/oven|cooktop|fridge|dishwasher|hood|sink/)) lines.push(fromProduct(cat, prod, 1, { moduleId: m.id }));
      else {
        const base = cat === 'wall' ? ESTIMATES.wall600[tier] : cat === 'tall' ? ESTIMATES.tall600[tier] : cat === 'filler' ? ESTIMATES.filler[tier] : ESTIMATES.base600[tier];
        const factor = cat === 'filler' ? 1 : Math.max(0.5, m.widthMm / 600) * (m.type === 'island' ? 1.6 : m.type === 'base-drawer' ? 1.3 : m.type === 'base-corner' ? 1.4 : 1);
        if (m.type === 'shelf') lines.push(goods('accessory', `Wandregal ${m.widthMm} mm`, 1, [40 * tier, 120 * tier], { moduleId: m.id }));
        else lines.push(goods(cat, `${m.label} ${m.widthMm} mm`, 1, [base[0] * factor, base[1] * factor], { moduleId: m.id }));
      }
    }
    if (m.front.kind === 'door' || m.front.kind === 'drawer') frontCount += m.front.count ?? 1;
    if (layerOf(m) !== 'wall' && m.placement.kind === 'wall') floorWidth += m.widthMm;
    if (m.type === 'island') floorWidth += m.widthMm;
  }

  // Geräte
  const cats = new Set<ApplianceCategory>();
  for (const m of variant.modules) for (const a of m.appliances ?? []) cats.add(a);
  if (cats.has('sink')) cats.add('tap');
  for (const c of cats) {
    const pid = variant.applianceProducts?.[c];
    const p = pid ? products.get(pid) : undefined;
    if (p) lines.push(fromProduct(c as CostCategory, p, 1));
    else lines.push(goods(c as CostCategory, `${APPLIANCE_LABEL[c]} (noch kein Gerät gewählt)`, 1, ESTIMATES.appliance[c][tier]));
  }

  // Arbeitsplatte, Sockel, Griffe
  const worktopM = Math.ceil(floorWidth / 100) / 10;
  if (worktopM > 0) {
    lines.push(goods('worktop', `Arbeitsplatte ${variant.worktop.material}`, worktopM, ESTIMATES.worktopPerM[tier], { productId: variant.worktop.productId }));
    lines.push(goods('plinth', 'Sockelleiste', worktopM, ESTIMATES.plinthPerM[tier]));
    lines.push(goods('accessory', 'Arbeitsplatten-Ausschnitte (Spüle/Kochfeld)', 1, ESTIMATES.services.worktopCutouts));
  }
  if (variant.style.handle !== 'handleless' && frontCount) lines.push(goods('handle', 'Griffe', frontCount, ESTIMATES.handle[tier]));
  else if (frontCount) lines.push(goods('hardware', 'Griffleisten/Push-to-open-Beschläge', frontCount, [8 * tier, 25 * tier]));
  lines.push(goods('hardware', 'Befestigungsmaterial, Aufhängeschienen, Kleinteile', 1, [40, 150]));
  lines.push(goods('light', 'Unterbau-Beleuchtung', 1, [60 * tier, 180 * tier]));

  // Dienstleistungen
  const s = ESTIMATES.services;
  const service = (category: CostCategory, label: string, qty: number, r: Range) =>
    opts.estimateServices ? est(category, label, qty, r) : line({ category, label, quantity: qty, unitCents: null, status: 'open', source: 'Noch kein Angebot – Kosten offen' });
  const moduleCount = variant.modules.filter((m) => m.type !== 'filler').length;
  lines.push(service('delivery', 'Lieferung', 1, s.delivery));
  lines.push(service('assembly', `Montage (${moduleCount} Elemente)`, moduleCount, s.assemblyPerModule));
  lines.push(service('survey', 'Aufmaß vor Ort', 1, s.survey));
  lines.push(service('connection', 'Anschlussarbeiten Wasser/Elektro (Fachbetrieb)', 1, s.connection));
  return lines;
}

/** Optionale Leistungen (Demontage/Entsorgung) – nur wenn gewünscht. */
export function optionalServiceLines(opts: CostOptions, removal: boolean): CostLine[] {
  if (!removal) return [];
  const s = ESTIMATES.services;
  const service = (category: CostCategory, label: string, r: Range) =>
    opts.estimateServices ? est(category, label, 1, r) : line({ category, label, quantity: 1, unitCents: null, status: 'open', source: 'Noch kein Angebot – Kosten offen' });
  return [service('removal', 'Demontage Altküche', s.removal), service('disposal', 'Entsorgung Altküche', s.disposal)];
}

export const SERVICE_CATEGORIES: CostCategory[] = ['delivery', 'assembly', 'survey', 'connection', 'removal', 'disposal'];

export function lineTotal(l: CostLine): number | null {
  return l.unitCents === null ? null : Math.round(l.unitCents * l.quantity);
}

export interface CostSummary {
  confirmedCents: number;
  estimatedCents: number;
  openCount: number;
  openLabels: string[];
  /** Summe aller bekannten Positionen (bestätigt + geschätzt). */
  knownCents: number;
  minCents: number;
  maxCents: number;
  vatCents: number;
  netCents: number;
  complete: boolean;
}

export function summarize(lines: CostLine[]): CostSummary {
  let confirmed = 0, estimated = 0, min = 0, max = 0;
  const open: string[] = [];
  for (const l of lines) {
    const t = lineTotal(l);
    if (t === null || l.status === 'open') { open.push(l.label); continue; }
    if (l.status === 'confirmed') { confirmed += t; min += t; max += t; }
    else {
      estimated += t;
      min += Math.round((l.rangeCents?.[0] ?? l.unitCents!) * l.quantity);
      max += Math.round((l.rangeCents?.[1] ?? l.unitCents!) * l.quantity);
    }
  }
  const known = confirmed + estimated;
  const net = Math.round(known / (1 + VAT / 100));
  return { confirmedCents: confirmed, estimatedCents: estimated, openCount: open.length, openLabels: open, knownCents: known, minCents: min, maxCents: max, vatCents: known - net, netCents: net, complete: open.length === 0 };
}

export type BudgetState = 'within' | 'over' | 'unknown' | 'no-budget';

export interface BudgetCheck {
  state: BudgetState;
  relevantCents: number;
  reserveCents: number;
  remainingCents: number | null;
  /** Mit Obergrenze der Schätzungen gerechnet. */
  worstCaseCents: number;
  message: string;
}

/**
 * "Im Budget" nur, wenn alle erforderlichen Kosten bekannt sind und Summe + Reserve ≤ Budget.
 * Für die Budgetprüfung zählt bei Schätzungen der obere Wert der Bandbreite.
 */
export function checkBudget(budget: Budget, lines: CostLine[]): BudgetCheck {
  const relevant = budget.includesServices ? lines : lines.filter((l) => !SERVICE_CATEGORIES.includes(l.category));
  const sum = summarize(relevant);
  if (budget.maxTotalCents === null) {
    return { state: 'no-budget', relevantCents: sum.knownCents, reserveCents: 0, remainingCents: null, worstCaseCents: sum.maxCents, message: 'Kein Budget festgelegt.' };
  }
  const reserve = Math.round(sum.knownCents * (budget.reservePercent / 100));
  const need = sum.maxCents + reserve;
  const remaining = budget.maxTotalCents - need;
  if (!sum.complete) {
    const over = sum.minCents > budget.maxTotalCents;
    return {
      state: over ? 'over' : 'unknown', relevantCents: sum.knownCents, reserveCents: reserve, remainingCents: null, worstCaseCents: need,
      message: over
        ? 'Budget bereits ohne die offenen Positionen überschritten.'
        : `Budgetprüfung nicht möglich: ${sum.openCount} Position(en) ohne Preis (${sum.openLabels.slice(0, 3).join(', ')}${sum.openCount > 3 ? ' …' : ''}).`,
    };
  }
  return {
    state: remaining >= 0 ? 'within' : 'over', relevantCents: sum.knownCents, reserveCents: reserve, remainingCents: remaining, worstCaseCents: need,
    message: remaining >= 0 ? 'Innerhalb des Budgets (inkl. Reserve, Schätzungen mit Höchstwert).' : `Budget um ${formatEuro(-remaining)} überschritten (inkl. Reserve).`,
  };
}

export function formatEuro(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'offen';
  return (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

export function euroToCents(eur: number): number {
  return Math.round(eur * 100);
}
