/**
 * Budget-Optimierer & Smart Savings (§21, §23.5). Deterministisch:
 * Gesperrte Komponenten und verbindliche Markenwünsche werden nie angetastet.
 */
import { checkBudget, costLinesForVariant, summarize, type BudgetCheck, type CostOptions } from './costs';
import { clone } from './ids';
import type { ApplianceCategory, Product, Project, Variant } from './model';

export interface SavingMove {
  id: string;
  kind: 'swap-appliance' | 'lower-tier' | 'raise-tier' | 'upgrade-appliance';
  description: string;
  category?: ApplianceCategory;
  fromProductId?: string;
  toProductId?: string;
  fromTier?: number;
  toTier?: number;
  originalCents: number | null;
  alternativeCents: number | null;
  savingCents: number;
  qualityDelta: number;
  functionNote: string;
  technicalNote: string;
}

export function isLocked(project: Pick<Project, 'locks'>, target: string): boolean {
  return project.locks.some((l) => l.target === target);
}

function mustBrand(project: Pick<Project, 'wishes'>, c: ApplianceCategory): string | undefined {
  return project.wishes.brandWishes.find((b) => b.category === c && b.strength === 'must')?.brand;
}

/** Erfüllt ein Produkt die verbindlichen Wünsche? */
export function satisfiesMust(project: Pick<Project, 'wishes'>, c: ApplianceCategory, p: Product | undefined): boolean {
  const brand = mustBrand(project, c);
  if (!brand) return true;
  return !!p && (p.manufacturer ?? '').toLowerCase() === brand.toLowerCase();
}

function fitsSlot(variant: Variant, c: ApplianceCategory, p: Product): boolean {
  const m = variant.modules.find((x) => (x.appliances ?? []).includes(c));
  if (!m || !p.installation?.nicheWidthMm) return true;
  const w = m.widthMm - 38;
  return w >= p.installation.nicheWidthMm[0] - 1 && w <= p.installation.nicheWidthMm[1] + 1;
}

export function applianceAlternatives(project: Pick<Project, 'products' | 'wishes' | 'locks' | 'settings'>, variant: Variant, c: ApplianceCategory): Product[] {
  return project.products.filter((p) =>
    p.category === c && p.price && satisfiesMust(project, c, p) && fitsSlot(variant, c, p) &&
    !project.settings.excludedProviders.includes(p.providerId) && p.availability !== 'unavailable');
}

function priced(p?: Product): number | null {
  return p?.price?.grossCents ?? null;
}

/** Alle sinnvollen Einzeländerungen mit Ersparnis (>0) bzw. Mehrkosten (<0). */
export function savingMoves(project: Project, variant: Variant, opts: CostOptions): SavingMove[] {
  const moves: SavingMove[] = [];
  const cats = new Set<ApplianceCategory>();
  for (const m of variant.modules) for (const a of m.appliances ?? []) cats.add(a);
  const byId = new Map(project.products.map((p) => [p.id, p]));
  for (const c of cats) {
    if (isLocked(project, `appliance:${c}`)) continue;
    const curId = variant.applianceProducts?.[c];
    const cur = curId ? byId.get(curId) : undefined;
    const curPrice = priced(cur);
    for (const alt of applianceAlternatives(project, variant, c)) {
      if (alt.id === curId) continue;
      const altPrice = priced(alt)!;
      if (curPrice === null) continue; // ohne bekannten Ausgangspreis keine Ersparnis behaupten
      const saving = curPrice - altPrice;
      moves.push({
        id: `swap:${c}:${alt.id}`, kind: saving > 0 ? 'swap-appliance' : 'upgrade-appliance', category: c,
        description: `${cur?.name ?? c} → ${[alt.manufacturer, alt.name].filter(Boolean).join(' ')}`,
        fromProductId: curId, toProductId: alt.id, originalCents: curPrice, alternativeCents: altPrice, savingCents: saving,
        qualityDelta: (alt.qualityTier ?? 0) - (cur?.qualityTier ?? 0),
        functionNote: diffFeatures(cur, alt),
        technicalNote: alt.installation ? 'Einbaumaße laut Produktdaten passend.' : 'Einbaumaße nicht in den Produktdaten – vor Bestellung prüfen.',
      });
    }
  }
  if (!isLocked(project, 'tier')) {
    const tier = variant.tier ?? (variant.strategy === 'value' ? 1 : variant.strategy === 'design' ? 3 : 2);
    const base = summarize(costLinesForVariant(project, { ...variant, tier }, opts)).knownCents;
    for (const t of [1, 2, 3] as const) {
      if (t === tier) continue;
      const other = summarize(costLinesForVariant(project, { ...variant, tier: t }, opts)).knownCents;
      moves.push({
        id: `tier:${t}`, kind: t < tier ? 'lower-tier' : 'raise-tier', fromTier: tier, toTier: t,
        description: `Möbel- und Geräte-Qualitätsstufe ${tier} → ${t} (${['', 'Einstieg', 'Mittelklasse', 'Premium'][t]})`,
        originalCents: base, alternativeCents: other, savingCents: base - other, qualityDelta: t - tier,
        functionNote: t < tier ? 'Einfachere Fronten/Beschläge, kürzere Garantie möglich.' : 'Hochwertigere Fronten, Beschläge, Geräte.',
        technicalNote: 'Gilt nur für Positionen ohne gewähltes Produkt (Richtwerte).',
      });
    }
  }
  return moves.sort((a, b) => b.savingCents - a.savingCents);
}

function diffFeatures(a?: Product, b?: Product): string {
  const fa = new Set(a?.features ?? []);
  const fb = new Set(b?.features ?? []);
  const lost = [...fa].filter((x) => !fb.has(x));
  const gained = [...fb].filter((x) => !fa.has(x));
  const parts = [];
  if (lost.length) parts.push(`entfällt: ${lost.join(', ')}`);
  if (gained.length) parts.push(`zusätzlich: ${gained.join(', ')}`);
  if (a?.energyClass && b?.energyClass && a.energyClass !== b.energyClass) parts.push(`Energieklasse ${a.energyClass} → ${b.energyClass}`);
  return parts.join('; ') || (a?.features || b?.features ? 'Keine Unterschiede in den erfassten Merkmalen.' : 'Merkmale nicht in den Produktdaten erfasst.');
}

export function applyMove(variant: Variant, move: SavingMove): Variant {
  const v = clone(variant);
  if ((move.kind === 'swap-appliance' || move.kind === 'upgrade-appliance') && move.category && move.toProductId) {
    v.applianceProducts = { ...(v.applianceProducts ?? {}), [move.category]: move.toProductId };
  }
  if ((move.kind === 'lower-tier' || move.kind === 'raise-tier') && move.toTier) v.tier = move.toTier as 1 | 2 | 3;
  return v;
}

export interface OptimizeResult {
  variant: Variant;
  applied: SavingMove[];
  before: BudgetCheck;
  after: BudgetCheck;
  reached: boolean;
  message: string;
}

/** Greedy: wendet Einsparungen mit bestem Verhältnis Ersparnis/Qualitätsverlust an, bis das Budget passt. */
export function optimizeToBudget(project: Project, variant: Variant, opts: CostOptions, maxSteps = 12): OptimizeResult {
  const before = checkBudget(project.budget, costLinesForVariant(project, variant, opts));
  let cur = variant;
  const applied: SavingMove[] = [];
  let check = before;
  for (let i = 0; i < maxSteps && check.state === 'over'; i++) {
    const moves = savingMoves(project, cur, opts).filter((m) => m.savingCents > 0)
      .sort((a, b) => b.savingCents / (1 + Math.max(0, -a.qualityDelta)) - a.savingCents / (1 + Math.max(0, -b.qualityDelta)));
    const m = moves[0];
    if (!m) break;
    cur = applyMove(cur, m);
    applied.push(m);
    check = checkBudget(project.budget, costLinesForVariant(project, cur, opts));
  }
  const reached = check.state === 'within';
  return {
    variant: cur, applied, before, after: check, reached,
    message: before.state === 'within' ? 'Bereits innerhalb des Budgets.'
      : reached ? `Budget mit ${applied.length} Änderung(en) erreicht.`
      : check.state === 'unknown' ? check.message
      : 'Budget mit den verfügbaren Alternativen nicht erreichbar. Gesperrte Komponenten und Pflichtmarken wurden beibehalten.',
  };
}

/** Budgetregler: Was ermöglicht mehr Budget, was erfordert weniger? */
export function budgetSensitivity(project: Project, variant: Variant, opts: CostOptions, deltaCents: number): SavingMove[] {
  const moves = savingMoves(project, variant, opts);
  if (deltaCents >= 0) return moves.filter((m) => m.savingCents < 0 && -m.savingCents <= deltaCents).sort((a, b) => b.qualityDelta - a.qualityDelta);
  return moves.filter((m) => m.savingCents > 0).sort((a, b) => a.qualityDelta - b.qualityDelta || b.savingCents - a.savingCents);
}
