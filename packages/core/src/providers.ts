/**
 * Händler-Architektur (§16). Jeder Anbieter hat einen Adapter. Ehrliche Kennzeichnung:
 * Keine offizielle Händler-API ist angebunden. Standard ist die automatische Webrecherche (research.ts):
 * KI-Websuche beschränkt auf die Händler-Domain, nur belegte Links, Preise „laut Händlerseite, Stand …“.
 * Ergänzend: Angebotsanfrage, Import von Händlerdateien, manuelle Erfassung.
 */
import { z } from 'zod';
import { newId, nowIso } from './ids';
import type { Product, ProductCategory } from './model';

export type IntegrationKind = 'live-api' | 'product-feed' | 'web-research' | 'manual' | 'request-only';

export interface ProviderInfo {
  id: string;
  name: string;
  website: string;
  kind: 'chain' | 'online' | 'diy' | 'studio';
  integration: IntegrationKind;
  integrationNote: string;
  /** Vom Nutzer hinzugefügt (z. B. regionales Küchenstudio). */
  custom?: boolean;
  email?: string;
  postalCodes?: string[];
}

const REQUEST_NOTE = 'Automatische Webrecherche auf der Händlerseite (KI-Websuche, Preise laut Seite mit Link und Datum); keine offizielle Händler-API. Alternativ: Angebotsanfrage oder Dateiimport.';

export const KNOWN_PROVIDERS: ProviderInfo[] = [
  { id: 'ikea', name: 'IKEA', website: 'https://www.ikea.com/de/de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'xxxlutz', name: 'XXXLutz', website: 'https://www.xxxlutz.de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'hoeffner', name: 'Höffner', website: 'https://www.hoeffner.de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'moemax', name: 'mömax', website: 'https://www.moemax.de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'roller', name: 'ROLLER', website: 'https://www.roller.de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'obi', name: 'OBI', website: 'https://www.obi.de/', kind: 'diy', integration: 'web-research', integrationNote: REQUEST_NOTE },
  { id: 'moebelmartin', name: 'Möbel Martin', website: 'https://www.moebel-martin.de/', kind: 'chain', integration: 'web-research', integrationNote: REQUEST_NOTE },
];

/** Auswahl der (bis zu) sieben passendsten Anbieter für ein Projekt. Keine Provision fließt ein. */
export function selectProviders(all: ProviderInfo[], opts: { excluded: string[]; preferred: string[]; postalCode?: string; max?: number }): ProviderInfo[] {
  const max = opts.max ?? 7;
  return all
    .filter((p) => !opts.excluded.includes(p.id))
    .map((p) => {
      let score = 0;
      if (opts.preferred.includes(p.id)) score += 100;
      if (p.integration === 'live-api') score += 30;
      else if (p.integration === 'product-feed') score += 20;
      else if (p.integration === 'web-research') score += 15;
      else if (p.integration === 'manual') score += 10;
      if (opts.postalCode && p.postalCodes?.some((z) => opts.postalCode!.startsWith(z))) score += 15;
      if (p.custom) score += 3;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
    .slice(0, max)
    .map((x) => x.p);
}

// ------------------------------------------------------------------ Produkt-Import (Feed/CSV/JSON)

const num = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : typeof v === 'string' ? Number(v.replace(',', '.')) : v), z.number().finite().optional());

export const ImportedProductSchema = z.object({
  name: z.string().min(1).max(300),
  category: z.string().min(1).max(40),
  manufacturer: z.string().max(120).optional(),
  sku: z.string().max(80).optional(),
  gtin: z.string().regex(/^\d{8,14}$/).optional().or(z.literal('').transform(() => undefined)),
  system: z.string().max(80).optional(),
  widthMm: num, heightMm: num, depthMm: num,
  priceEur: num,
  url: z.string().url().max(2000).refine((u) => /^https?:\/\//.test(u), 'Nur http(s)-Links').optional().or(z.literal('').transform(() => undefined)),
  energyClass: z.string().max(5).optional(),
  annualKwh: num,
  qualityTier: z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), z.union([z.literal(1), z.literal(2), z.literal(3)]).optional()),
  availability: z.enum(['in-stock', 'orderable', 'unavailable', 'unknown']).optional(),
  deliveryDays: num,
});

const CATEGORIES: ProductCategory[] = ['oven', 'cooktop', 'fridge', 'freezer', 'dishwasher', 'hood', 'microwave', 'sink', 'tap', 'coffee', 'steamer', 'cabinet', 'front', 'worktop', 'handle', 'plinth', 'filler', 'light', 'accessory', 'hardware'];

export interface ImportResult {
  products: Product[];
  errors: { row: number; message: string }[];
}

/**
 * Importiert Produktdaten eines Anbieters. `verified` nur, wenn die Datei direkt vom Händler stammt
 * (Nutzer bestätigt) – sonst gelten Preise als Schätzung.
 */
export function importProducts(rows: Record<string, unknown>[], providerId: string, source: string, verified: boolean, at = nowIso()): ImportResult {
  const products: Product[] = [];
  const errors: ImportResult['errors'] = [];
  rows.forEach((row, i) => {
    const r = ImportedProductSchema.safeParse(row);
    if (!r.success) { errors.push({ row: i + 1, message: r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') }); return; }
    const d = r.data;
    if (!CATEGORIES.includes(d.category as ProductCategory)) { errors.push({ row: i + 1, message: `Unbekannte Kategorie "${d.category}"` }); return; }
    products.push({
      id: newId('prd'), providerId, name: d.name, category: d.category as ProductCategory, manufacturer: d.manufacturer, sku: d.sku, gtin: d.gtin,
      system: d.system, widthMm: d.widthMm, heightMm: d.heightMm, depthMm: d.depthMm, url: d.url, energyClass: d.energyClass, annualKwh: d.annualKwh,
      qualityTier: d.qualityTier, availability: d.availability ?? 'unknown', deliveryDays: d.deliveryDays,
      price: d.priceEur !== undefined && d.priceEur > 0 ? { grossCents: Math.round(d.priceEur * 100), currency: 'EUR', source, fetchedAt: at, status: verified ? 'verified' : 'estimated' } : undefined,
      dataSource: source, lastCheckedAt: at, priceHistory: d.priceEur ? [{ at, grossCents: Math.round(d.priceEur * 100) }] : [],
    });
  });
  return { products, errors };
}

/** Einfacher CSV-Parser (Semikolon oder Komma, Anführungszeichen). */
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const split = (l: string) => {
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const head = split(lines[0]);
  return lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [head[i] ?? `col${i}`, v])));
}

/** Gleiche Produkte bei verschiedenen Händlern (§17). */
export type Equivalence = 'identical' | 'equivalent' | 'similar' | 'not-comparable';

export function compareProducts(a: Product, b: Product): Equivalence {
  if (a.category !== b.category) return 'not-comparable';
  if (a.gtin && b.gtin) return a.gtin === b.gtin ? 'identical' : sameSpecs(a, b) ? 'equivalent' : 'similar';
  if (a.manufacturer && b.manufacturer && a.sku && b.sku && a.manufacturer.toLowerCase() === b.manufacturer.toLowerCase() && a.sku === b.sku) return 'identical';
  if (sameSpecs(a, b)) return 'equivalent';
  const dimsKnown = a.widthMm && b.widthMm;
  if (dimsKnown && Math.abs(a.widthMm! - b.widthMm!) <= 20) return 'similar';
  return 'not-comparable';
}

function sameSpecs(a: Product, b: Product): boolean {
  const near = (x?: number, y?: number) => x !== undefined && y !== undefined && Math.abs(x - y) <= 5;
  return near(a.widthMm, b.widthMm) && near(a.heightMm, b.heightMm) && near(a.depthMm, b.depthMm) && (a.energyClass ?? '') === (b.energyClass ?? '');
}

/** Möbelkomponenten verschiedener Systeme nie automatisch kombinieren (§17). */
export function compatibleSystems(products: Product[]): { ok: boolean; systems: string[] } {
  const furniture = products.filter((p) => ['cabinet', 'front', 'hinge', 'plinth', 'filler', 'handle'].includes(p.category));
  const systems = [...new Set(furniture.map((p) => p.system).filter(Boolean) as string[])];
  const unknown = furniture.some((p) => !p.system);
  return { ok: systems.length <= 1 && !(unknown && systems.length > 0), systems };
}
