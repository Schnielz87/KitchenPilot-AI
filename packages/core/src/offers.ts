/**
 * Angebote, Klassifizierung (§18), Preis-Leistungs-Bewertung (§19), Fingerprint (§23.4).
 */
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { satisfiesMust } from './budget';
import { storageLitres } from './catalog';
import { checkBudget, costLinesForVariant, summarize, SERVICE_CATEGORIES, type CostOptions } from './costs';
import type { FitReport } from './fitcheck';
import { newId, nowIso } from './ids';
import type { ApplianceCategory, CostLine, Offer, OfferClass, Project, ScoringWeights, Variant } from './model';
import type { ProviderInfo } from './providers';

export const OFFER_CLASS_LABEL: Record<OfferClass, string> = {
  verified: 'Verifiziertes Angebot',
  'composed-verified': 'Zusammenstellung aus verifizierten Einzelpreisen',
  'partially-verified': 'Teilweise verifiziertes Angebot',
  estimate: 'Unverbindliche Kostenschätzung',
  incomplete: 'Unvollständiges Angebot',
  'request-required': 'Angebotsanfrage erforderlich',
};

export function classifyOffer(o: Pick<Offer, 'lines' | 'verifiedDocument'>): OfferClass {
  if (!o.lines.length) return 'request-required';
  const open = o.lines.some((l) => l.status === 'open' || l.unitCents === null);
  const confirmed = o.lines.filter((l) => l.status === 'confirmed').length;
  if (o.verifiedDocument && !open) return 'verified';
  if (open) return 'incomplete';
  if (confirmed === o.lines.length) return 'composed-verified';
  if (confirmed > 0) return 'partially-verified';
  return 'estimate';
}

/**
 * Baut für einen Anbieter ein Angebot aus seinen Produktdaten. Positionen ohne Händlerprodukt
 * bleiben offen (kein Richtwert!), damit kein Händlerpreis erfunden wird.
 */
export function buildProviderOffer(project: Project, variant: Variant, provider: ProviderInfo, at = nowIso()): Offer {
  const own = project.products.filter((p) => p.providerId === provider.id);
  if (!own.length) {
    return { id: newId('off'), providerId: provider.id, variantId: variant.id, title: `${provider.name}: Angebot anfragen`, lines: [], createdAt: at, notes: provider.integrationNote };
  }
  // Gerätewahl: gewähltes Produkt falls von diesem Anbieter, sonst günstigstes passendes des Anbieters
  const applianceProducts: Partial<Record<ApplianceCategory, string>> = {};
  const cats = new Set<ApplianceCategory>();
  for (const m of variant.modules) for (const a of m.appliances ?? []) cats.add(a);
  for (const c of cats) {
    const chosen = variant.applianceProducts?.[c];
    const chosenP = chosen ? own.find((p) => p.id === chosen) : undefined;
    const cand = chosenP ? [chosenP] : own.filter((p) => p.category === c && p.price && satisfiesMust(project, c, p)).sort((a, b) => a.price!.grossCents - b.price!.grossCents);
    if (cand[0]) applianceProducts[c] = cand[0].id;
  }
  const v2: Variant = { ...variant, applianceProducts };
  const base = costLinesForVariant({ ...project, products: own }, v2, { estimateServices: false, estimateGoods: false });
  const lines: CostLine[] = base.map((l) => ({ ...l, providerId: l.providerId ?? provider.id }));
  return { id: newId('off'), providerId: provider.id, variantId: variant.id, title: `${provider.name}: ${variant.name}`, lines, createdAt: at };
}

/** Eigene Schätzung (kein Händler). */
export function buildEstimateOffer(project: Project, variant: Variant, opts: CostOptions, at = nowIso()): Offer {
  return { id: newId('off'), providerId: 'estimate', variantId: variant.id, title: `Richtwert-Schätzung: ${variant.name}`, lines: costLinesForVariant(project, variant, opts), createdAt: at };
}

// ------------------------------------------------------------------ Bewertung

export interface ScorePart {
  criterion: keyof ScoringWeights;
  label: string;
  weight: number;
  points: number | null;
  reason: string;
}

export interface OfferScore {
  offerId: string;
  total: number | null;
  parts: ScorePart[];
  /** Anteil der Gewichtung, für den Daten vorlagen (0–1). */
  completeness: number;
  excluded: string | null;
  offerClass: OfferClass;
  totalCents: number | null;
}

const CRIT_LABEL: Record<keyof ScoringWeights, string> = {
  price: 'Gesamtpreis', function: 'Funktionalität & Raumnutzung', quality: 'Material- & Gerätequalität', wishes: 'Erfüllung der Wünsche', service: 'Lieferung, Montage & Service',
};

export function scoreOffers(project: Project, offers: Offer[], variants: Variant[], reports: Map<string, FitReport>): OfferScore[] {
  const w = project.settings.scoringWeights;
  const sums = new Map(offers.map((o) => [o.id, summarize(o.lines)]));
  const completeTotals = offers.map((o) => sums.get(o.id)!).filter((s) => s.complete && s.knownCents > 0).map((s) => s.knownCents);
  const minTotal = completeTotals.length ? Math.min(...completeTotals) : null;
  const litres = (v?: Variant) => (v ? v.modules.reduce((s, m) => s + storageLitres(m), 0) : 0);
  const maxLitres = Math.max(1, ...variants.map(litres));
  const products = new Map(project.products.map((p) => [p.id, p]));

  return offers.map((o) => {
    const v = variants.find((x) => x.id === o.variantId);
    const rep = v ? reports.get(v.id) : undefined;
    const sum = sums.get(o.id)!;
    const cls = classifyOffer(o);
    const parts: ScorePart[] = [];
    let excluded: string | null = null;
    if (cls === 'request-required') excluded = 'Keine Daten – Angebot muss angefragt werden.';
    if (rep && !rep.technicallyValid) excluded = `Technisch ungeeignet: ${rep.counts.critical} kritische(r) Fehler.`;
    if (v) {
      for (const bw of project.wishes.brandWishes.filter((b) => b.strength === 'must')) {
        const pid = o.lines.find((l) => l.category === bw.category && l.productId)?.productId ?? v.applianceProducts?.[bw.category];
        if (!satisfiesMust(project, bw.category, pid ? products.get(pid) : undefined)) { excluded = `Pflichtwunsch nicht erfüllt: ${bw.brand} (${bw.category}).`; break; }
      }
    }
    if (!excluded && project.budget.maxTotalCents !== null && checkBudget(project.budget, o.lines).state === 'over') excluded = 'Überschreitet das verbindliche Budget.';

    // Preis
    parts.push(sum.complete && minTotal !== null && sum.knownCents > 0
      ? { criterion: 'price', label: CRIT_LABEL.price, weight: w.price, points: round1(w.price * (minTotal / sum.knownCents)), reason: 'Relativ zum günstigsten vollständigen Angebot.' }
      : { criterion: 'price', label: CRIT_LABEL.price, weight: w.price, points: null, reason: sum.complete ? 'Kein Vergleichspreis.' : `${sum.openCount} Position(en) ohne Preis – nicht bewertbar.` });
    // Funktion
    if (v && rep) {
      const ratio = litres(v) / maxLitres;
      const penalty = Math.min(1, rep.counts.warning * 0.08);
      parts.push({ criterion: 'function', label: CRIT_LABEL.function, weight: w.function, points: round1(w.function * Math.max(0, ratio * (1 - penalty))), reason: `Stauraum ${Math.round(litres(v))} l, ${rep.counts.warning} Warnung(en).` });
    } else parts.push({ criterion: 'function', label: CRIT_LABEL.function, weight: w.function, points: null, reason: 'Keine geprüfte Variante.' });
    // Qualität: nur bekannte Qualitätsstufen
    const tiers = o.lines.map((l) => (l.productId ? products.get(l.productId)?.qualityTier : undefined)).filter((t): t is 1 | 2 | 3 => !!t);
    parts.push(tiers.length
      ? { criterion: 'quality', label: CRIT_LABEL.quality, weight: w.quality, points: round1(w.quality * (tiers.reduce((a, b) => a + b, 0) / tiers.length / 3)), reason: `${tiers.length} Produkt(e) mit Qualitätsangabe.` }
      : { criterion: 'quality', label: CRIT_LABEL.quality, weight: w.quality, points: null, reason: 'Keine Qualitätsangaben in den Produktdaten.' });
    // Wünsche
    const wishChecks: boolean[] = [];
    if (v) {
      const cats = new Set(v.modules.flatMap((m) => m.appliances ?? []));
      for (const a of project.wishes.appliances) wishChecks.push(cats.has(a));
      for (const bw of project.wishes.brandWishes) {
        const pid = v.applianceProducts?.[bw.category];
        const p = pid ? products.get(pid) : undefined;
        if (p) wishChecks.push((p.manufacturer ?? '').toLowerCase() === bw.brand.toLowerCase());
      }
      if (project.wishes.styles.length) wishChecks.push(project.wishes.styles.includes(v.style.style));
    }
    parts.push(wishChecks.length
      ? { criterion: 'wishes', label: CRIT_LABEL.wishes, weight: w.wishes, points: round1(w.wishes * (wishChecks.filter(Boolean).length / wishChecks.length)), reason: `${wishChecks.filter(Boolean).length} von ${wishChecks.length} Wünschen erfüllt.` }
      : { criterion: 'wishes', label: CRIT_LABEL.wishes, weight: w.wishes, points: null, reason: 'Keine prüfbaren Wünsche erfasst.' });
    // Service
    const serviceLines = o.lines.filter((l) => SERVICE_CATEGORIES.includes(l.category));
    const known = serviceLines.filter((l) => l.status !== 'open').length;
    const facts = serviceLines.length + (o.deliveryDays !== undefined ? 1 : 0);
    parts.push(facts && (known || o.deliveryDays !== undefined)
      ? { criterion: 'service', label: CRIT_LABEL.service, weight: w.service, points: round1(w.service * ((known + (o.deliveryDays !== undefined ? 1 : 0)) / (serviceLines.length + 1))), reason: `${known} von ${serviceLines.length} Leistungen mit Preis${o.deliveryDays !== undefined ? `, Lieferzeit ${o.deliveryDays} Tage` : ''}.` }
      : { criterion: 'service', label: CRIT_LABEL.service, weight: w.service, points: null, reason: 'Liefer- und Montagekonditionen unbekannt.' });

    const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
    const knownWeight = parts.filter((p) => p.points !== null).reduce((s, p) => s + p.weight, 0);
    const pts = parts.reduce((s, p) => s + (p.points ?? 0), 0);
    return {
      offerId: o.id, parts, offerClass: cls, excluded,
      completeness: totalWeight ? knownWeight / totalWeight : 0,
      // Auf die bewertbaren Kriterien normiert – fehlende Daten werden weder positiv noch negativ erfunden.
      total: knownWeight ? round1((pts / knownWeight) * 100) : null,
      totalCents: sum.complete ? sum.knownCents : null,
    };
  });
}

/** Die (bis zu) drei besten belastbaren Angebote. Weniger, wenn nicht genug Ergebnisse vorliegen. */
export function topOffers(scores: OfferScore[], n = 3): OfferScore[] {
  return scores
    .filter((s) => !s.excluded && s.total !== null && s.offerClass !== 'request-required')
    .sort((a, b) => (b.total! * (0.5 + b.completeness / 2)) - (a.total! * (0.5 + a.completeness / 2)))
    .slice(0, n);
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

// ------------------------------------------------------------------ Kitchen Fingerprint

export interface Fingerprint {
  hash: string;
  scope: string[];
  summary: { walls: number[]; modules: Record<string, number>; appliances: string[]; worktopMm: number };
}

export function fingerprint(project: Pick<Project, 'room'>, v: Variant): Fingerprint {
  const walls = project.room.walls.map((w) => w.lengthMm.valueMm ?? -1);
  const modules: Record<string, number> = {};
  for (const m of v.modules) { const k = `${m.type}:${m.widthMm}`; modules[k] = (modules[k] ?? 0) + 1; }
  const appliances = [...new Set(v.modules.flatMap((m) => m.appliances ?? []))].sort();
  const worktopMm = v.modules.filter((m) => m.elevationMm === 0 && !m.type.startsWith('tall')).reduce((s, m) => s + m.widthMm, 0);
  const scope = [...new Set(costLinesForVariant({ products: [], room: project.room }, v, { estimateServices: true }).map((l) => l.category))].sort();
  const summary = { walls, modules: Object.fromEntries(Object.entries(modules).sort()), appliances, worktopMm };
  const canonical = JSON.stringify({ summary, scope, material: v.worktop.material, front: v.style.frontMaterial });
  return { hash: bytesToHex(sha256(utf8ToBytes(canonical))), scope, summary };
}

/** Wie vergleichbar ist ein Angebot mit dem Planungsumfang? (Anteil abgedeckter Kategorien) */
export function comparability(fp: Fingerprint, offer: Offer): { ratio: number; missing: string[] } {
  const covered = new Set(offer.lines.map((l) => l.category));
  const missing = fp.scope.filter((c) => !covered.has(c as never));
  return { ratio: fp.scope.length ? (fp.scope.length - missing.length) / fp.scope.length : 0, missing };
}
