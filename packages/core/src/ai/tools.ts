/**
 * KI-Funktionsaufrufe (§5, §9). Die KI ändert Projektdaten NIE direkt:
 *  - Jeder Aufruf wird gegen ein Zod-Schema validiert.
 *  - Lesende Werkzeuge liefern Daten zurück.
 *  - Ändernde Werkzeuge erzeugen einen Vorschlag (Proposal) mit Vorschau; erst nach Bestätigung
 *    durch den Nutzer wird er angewendet. Jede Anwendung ist über die Historie rückgängig zu machen.
 *  - Die KI kann keine Maße bestätigen und keine Preise setzen.
 */
import { z } from 'zod';
import { optimizeToBudget } from '../budget';
import { costLinesForVariant, checkBudget, formatEuro, summarize } from '../costs';
import { checkVariant } from '../fitcheck';
import { clone, nowIso } from '../ids';
import { detectedMeasure, isKnown } from '../measure';
import type { ApplianceCategory, Project, Variant } from '../model';
import { planVariant } from '../planner';
import { activeVariant } from '../project';

const appliance = z.enum(['oven', 'cooktop', 'fridge', 'freezer', 'dishwasher', 'hood', 'microwave', 'sink', 'tap', 'coffee', 'steamer']);
const style = z.enum(['modern', 'minimal', 'scandi', 'country', 'industrial', 'mediterranean', 'classic', 'luxury', 'natural-wood', 'handleless']);

export interface ToolDef<S extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  description: string;
  schema: S;
  mutates: boolean;
  run: (p: Project, args: z.infer<S>) => ToolOutcome;
}

export interface Proposal {
  summary: string;
  details: string[];
  /** Ergebnisprojekt nach Anwendung. */
  apply: (p: Project) => Project;
}

export type ToolOutcome = { ok: true; result: unknown; proposal?: Proposal } | { ok: false; error: string };

const variantArg = z.string().optional().describe('ID der Variante; leer = aktive Variante');

function pickVariant(p: Project, id?: string): Variant | undefined {
  return id ? p.variants.find((v) => v.id === id) : activeVariant(p);
}

function replaceVariant(p: Project, v: Variant): Project {
  return { ...p, variants: p.variants.map((x) => (x.id === v.id ? v : x)) };
}

const fail = (error: string): ToolOutcome => ({ ok: false, error });

export const TOOLS: ToolDef[] = [
  {
    name: 'get_project_summary', mutates: false,
    description: 'Liefert eine kompakte Übersicht über Raum, Maßstatus, Wünsche, Budget und Varianten des aktuellen Projekts.',
    schema: z.object({}),
    run: (p) => ({ ok: true, result: projectSummary(p) }),
  },
  {
    name: 'create_variant', mutates: true,
    description: 'Erstellt eine neue Küchenvariante mit dem regelbasierten Planer. strategy: value (Preis-Leistung), storage (Stauraum), design.',
    schema: z.object({ strategy: z.enum(['value', 'storage', 'design']), layout: z.enum(['single', 'galley', 'L', 'U', 'island']).optional(), name: z.string().max(80).optional() }),
    run: (p, a) => {
      const r = planVariant(p, { strategy: a.strategy, layout: a.layout, name: a.name, id: `var_${a.strategy}_${Date.now().toString(36)}` });
      if (!r.variant) return fail(r.notes.join(' '));
      const v = r.variant;
      const rep = checkVariant(p, v);
      return {
        ok: true, result: { id: v.id, name: v.name, modules: v.modules.length, critical: rep.counts.critical },
        proposal: {
          summary: `Neue Variante „${v.name}“ (${v.modules.length} Elemente)`,
          details: [...r.notes, `Prüfung: ${rep.counts.critical} kritisch, ${rep.counts.warning} Warnungen`],
          apply: (q) => ({ ...q, variants: [...q.variants, v], activeVariantId: v.id }),
        },
      };
    },
  },
  {
    name: 'move_module', mutates: true,
    description: 'Verschiebt ein Modul entlang einer Wand (offsetMm ab Wandanfang) oder auf eine andere Wand.',
    schema: z.object({ variantId: variantArg, moduleId: z.string(), offsetMm: z.number().int().min(0).max(30000), wallId: z.string().optional() }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      const m = v?.modules.find((x) => x.id === a.moduleId);
      if (!v || !m) return fail('Variante oder Modul nicht gefunden.');
      if (m.locked) return fail('Modul ist gesperrt.');
      if (m.placement.kind !== 'wall') return fail('Nur wandgebundene Module können so verschoben werden.');
      const wallId = a.wallId ?? m.placement.wallId;
      if (!p.room.walls.some((w) => w.id === wallId)) return fail('Wand existiert nicht.');
      const nv = clone(v);
      const nm = nv.modules.find((x) => x.id === a.moduleId)!;
      nm.placement = { kind: 'wall', wallId, offsetMm: a.offsetMm };
      const rep = checkVariant(p, nv);
      return { ok: true, result: { critical: rep.counts.critical }, proposal: {
        summary: `${m.label} nach ${a.offsetMm} mm verschieben`, details: rep.findings.filter((f) => f.severity === 'critical').map((f) => f.message),
        apply: (q) => replaceVariant(q, nv) } };
    },
  },
  {
    name: 'remove_module', mutates: true,
    description: 'Entfernt ein Modul aus einer Variante.',
    schema: z.object({ variantId: variantArg, moduleId: z.string() }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      const m = v?.modules.find((x) => x.id === a.moduleId);
      if (!v || !m) return fail('Variante oder Modul nicht gefunden.');
      if (m.locked) return fail('Modul ist gesperrt.');
      const nv = { ...v, modules: v.modules.filter((x) => x.id !== a.moduleId) };
      return { ok: true, result: 'Vorschlag erstellt', proposal: { summary: `${m.label} entfernen`, details: [], apply: (q) => replaceVariant(q, nv) } };
    },
  },
  {
    name: 'replace_appliance', mutates: true,
    description: 'Setzt ein Produkt aus der Produktliste des Projekts als Gerät einer Kategorie ein. Nur vorhandene Produkt-IDs (search_products).',
    schema: z.object({ variantId: variantArg, category: appliance, productId: z.string() }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      if (!v) return fail('Variante nicht gefunden.');
      if (p.locks.some((l) => l.target === `appliance:${a.category}`)) return fail(`Gerät ${a.category} ist vom Nutzer gesperrt.`);
      const prod = p.products.find((x) => x.id === a.productId && x.category === a.category);
      if (!prod) return fail('Produkt nicht in der Produktliste oder falsche Kategorie. Keine Produkte erfinden.');
      const must = p.wishes.brandWishes.find((b) => b.category === a.category && b.strength === 'must');
      if (must && (prod.manufacturer ?? '').toLowerCase() !== must.brand.toLowerCase()) return fail(`Verbindlicher Markenwunsch ${must.brand} für ${a.category}.`);
      const nv = { ...v, applianceProducts: { ...(v.applianceProducts ?? {}), [a.category]: prod.id } };
      const before = summarize(costLinesForVariant(p, v, { estimateServices: p.settings.estimateServices })).knownCents;
      const after = summarize(costLinesForVariant(p, nv, { estimateServices: p.settings.estimateServices })).knownCents;
      return { ok: true, result: { deltaCents: after - before }, proposal: {
        summary: `${a.category}: ${[prod.manufacturer, prod.name].filter(Boolean).join(' ')} einsetzen`,
        details: [`Preisänderung (bekannte Positionen): ${formatEuro(after - before)}`],
        apply: (q) => replaceVariant(q, nv) } };
    },
  },
  {
    name: 'set_style', mutates: true,
    description: 'Ändert Stil, Frontfarbe, Frontmaterial, Griffe, Arbeitsplattenmaterial oder Wandfarbe einer Variante.',
    schema: z.object({
      variantId: variantArg, style: style.optional(), frontColor: z.string().max(60).optional(), frontMaterial: z.string().max(60).optional(),
      handle: z.enum(['handleless', 'bar', 'knob', 'recessed']).optional(), worktopMaterial: z.string().max(60).optional(), wallColor: z.string().max(60).optional(),
    }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      if (!v) return fail('Variante nicht gefunden.');
      const nv: Variant = { ...v, style: { ...v.style, ...(a.style && { style: a.style }), ...(a.frontColor && { frontColor: a.frontColor }), ...(a.frontMaterial && { frontMaterial: a.frontMaterial }), ...(a.handle && { handle: a.handle }), ...(a.wallColor && { wallColor: a.wallColor }) },
        worktop: { ...v.worktop, ...(a.worktopMaterial && { material: a.worktopMaterial }) } };
      return { ok: true, result: 'Vorschlag erstellt', proposal: { summary: 'Gestaltung ändern', details: Object.entries(a).filter(([k, x]) => k !== 'variantId' && x).map(([k, x]) => `${k}: ${x}`), apply: (q) => replaceVariant(q, nv) } };
    },
  },
  {
    name: 'set_budget', mutates: true,
    description: 'Setzt das verbindliche Gesamtbudget in Euro (brutto), ob es Lieferung/Montage einschließt und die Reserve in Prozent.',
    schema: z.object({ maxEuro: z.number().positive().max(1_000_000), includesServices: z.boolean().optional(), reservePercent: z.number().min(0).max(50).optional() }),
    run: (p, a) => ({ ok: true, result: 'Vorschlag erstellt', proposal: {
      summary: `Budget ${formatEuro(Math.round(a.maxEuro * 100))}${a.includesServices === false ? ' (ohne Lieferung/Montage)' : ' inkl. Lieferung & Montage'}`, details: [],
      apply: (q) => ({ ...q, budget: { maxTotalCents: Math.round(a.maxEuro * 100), includesServices: a.includesServices ?? q.budget.includesServices, reservePercent: a.reservePercent ?? q.budget.reservePercent } }) } }),
  },
  {
    name: 'update_wishes', mutates: true,
    description: 'Ergänzt persönliche Wünsche (Kitchen DNA): Stile, Farben, Materialien, Geräte, Markenwünsche (must = verbindlich, prefer = Präferenz), Haushalt, Körpergröße.',
    schema: z.object({
      styles: z.array(style).optional(), colors: z.array(z.string().max(40)).max(10).optional(), materials: z.array(z.string().max(40)).max(10).optional(),
      appliances: z.array(appliance).optional(), brandWishes: z.array(z.object({ category: appliance, brand: z.string().max(40), strength: z.enum(['must', 'prefer']) })).max(12).optional(),
      householdSize: z.number().int().min(1).max(20).optional(), bodyHeightCm: z.number().int().min(120).max(220).optional(),
      storageNeed: z.enum(['low', 'normal', 'high']).optional(), reuseExisting: z.boolean().optional(), postalCode: z.string().regex(/^\d{5}$/).optional(),
      layoutPreference: z.enum(['single', 'galley', 'L', 'U', 'island']).optional(),
    }),
    run: (p, a) => ({ ok: true, result: 'Vorschlag erstellt', proposal: {
      summary: 'Wünsche aktualisieren', details: Object.entries(a).map(([k, x]) => `${k}: ${JSON.stringify(x)}`),
      apply: (q) => {
        const w = { ...q.wishes, ...a } as Project['wishes'];
        if (a.brandWishes) {
          const rest = q.wishes.brandWishes.filter((b) => !a.brandWishes!.some((n: { category: string }) => n.category === b.category));
          w.brandWishes = [...rest, ...a.brandWishes];
        }
        return { ...q, wishes: w };
      } } }),
  },
  {
    name: 'lock_item', mutates: true,
    description: 'Sperrt eine Komponente gegen automatische Änderungen, z. B. "appliance:oven" oder "tier".',
    schema: z.object({ target: z.string().regex(/^(appliance:[a-z]+|tier|module:.+)$/), reason: z.string().max(200).optional() }),
    run: (p, a) => ({ ok: true, result: 'Vorschlag erstellt', proposal: { summary: `Sperren: ${a.target}`, details: a.reason ? [a.reason] : [], apply: (q) => ({ ...q, locks: [...q.locks.filter((l) => l.target !== a.target), { target: a.target, reason: a.reason }] }) } }),
  },
  {
    name: 'search_products', mutates: false,
    description: 'Durchsucht ausschließlich die Produktliste des Projekts (importierte/erfasste Händlerdaten). Liefert keine Internetdaten.',
    schema: z.object({ category: z.string().optional(), query: z.string().max(80).optional(), maxPriceEur: z.number().positive().optional() }),
    run: (p, a) => {
      const q = a.query?.toLowerCase();
      const res = p.products.filter((x) => (!a.category || x.category === a.category) && (!q || `${x.manufacturer} ${x.name}`.toLowerCase().includes(q)) &&
        (!a.maxPriceEur || (x.price && x.price.grossCents <= a.maxPriceEur * 100)))
        .slice(0, 25)
        .map((x) => ({ id: x.id, provider: x.providerId, manufacturer: x.manufacturer, name: x.name, category: x.category, price: x.price ? formatEuro(x.price.grossCents) : 'unbekannt', priceStatus: x.price?.status ?? 'unknown', source: x.dataSource, demo: !!x.isDemo }));
      return { ok: true, result: res.length ? res : 'Keine passenden Produkte in den Projektdaten. Produkte bitte importieren oder Angebot anfragen.' };
    },
  },
  {
    name: 'check_fit', mutates: false,
    description: 'Führt die technische Passformprüfung für eine Variante aus.',
    schema: z.object({ variantId: variantArg }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      if (!v) return fail('Variante nicht gefunden.');
      const r = checkVariant(p, v);
      return { ok: true, result: { orderReady: r.orderReady, counts: r.counts, findings: r.findings.filter((f) => f.severity !== 'info').map((f) => `${f.severity}: ${f.message}`) } };
    },
  },
  {
    name: 'calculate_costs', mutates: false,
    description: 'Berechnet die Kostenübersicht (bestätigt/geschätzt/offen) und den Budgetstatus einer Variante.',
    schema: z.object({ variantId: variantArg }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      if (!v) return fail('Variante nicht gefunden.');
      const lines = costLinesForVariant(p, v, { estimateServices: p.settings.estimateServices });
      const s = summarize(lines);
      const b = checkBudget(p.budget, lines);
      return { ok: true, result: { confirmed: formatEuro(s.confirmedCents), estimated: formatEuro(s.estimatedCents), range: `${formatEuro(s.minCents)}–${formatEuro(s.maxCents)}`, openPositions: s.openLabels, budget: b.message } };
    },
  },
  {
    name: 'optimize_budget', mutates: true,
    description: 'Versucht, die Variante ins Budget zu bringen (gesperrte Komponenten und Pflichtmarken bleiben erhalten).',
    schema: z.object({ variantId: variantArg }),
    run: (p, a) => {
      const v = pickVariant(p, a.variantId);
      if (!v) return fail('Variante nicht gefunden.');
      const r = optimizeToBudget(p, v, { estimateServices: p.settings.estimateServices });
      return { ok: true, result: { message: r.message, steps: r.applied.map((m) => m.description) }, proposal: r.applied.length ? {
        summary: `Budgetoptimierung: ${r.applied.length} Änderung(en)`, details: [...r.applied.map((m) => `${m.description}: −${formatEuro(m.savingCents)}`), r.message],
        apply: (q) => replaceVariant(q, r.variant) } : undefined };
    },
  },
  {
    name: 'suggest_measurement', mutates: true,
    description: 'Trägt eine KI-Schätzung für ein bisher UNBEKANNTES Maß ein (Status gelb, nie bestätigt). target: wall:<id> oder room:height.',
    schema: z.object({ target: z.string().regex(/^(wall:.+|room:height)$/), valueMm: z.number().int().min(100).max(30000), uncertaintyMm: z.number().int().min(10).max(2000), reason: z.string().max(300) }),
    run: (p, a) => {
      const m = detectedMeasure(a.valueMm, 'ai-estimate', { uncertaintyMm: a.uncertaintyMm, source: `KI-Schätzung: ${a.reason}` });
      if (a.target === 'room:height') {
        if (isKnown(p.room.heightMm)) return fail('Raumhöhe ist bereits bekannt – KI überschreibt keine Messwerte.');
        return { ok: true, result: 'Vorschlag erstellt', proposal: { summary: `Raumhöhe ≈ ${a.valueMm} mm (Schätzung, ±${a.uncertaintyMm} mm)`, details: [a.reason], apply: (q) => ({ ...q, room: { ...q.room, heightMm: m } }) } };
      }
      const id = a.target.slice(5);
      const w = p.room.walls.find((x) => x.id === id);
      if (!w) return fail('Wand nicht gefunden.');
      if (isKnown(w.lengthMm)) return fail('Wandlänge ist bereits bekannt – KI überschreibt keine Messwerte.');
      return { ok: true, result: 'Vorschlag erstellt', proposal: { summary: `${w.name} ≈ ${a.valueMm} mm (Schätzung, ±${a.uncertaintyMm} mm)`, details: [a.reason],
        apply: (q) => ({ ...q, room: { ...q.room, walls: q.room.walls.map((x) => (x.id === id ? { ...x, lengthMm: m } : x)) } }) } };
    },
  },
  {
    name: 'add_task', mutates: true,
    description: 'Fügt der Aufgabenliste des Nutzers einen konkreten nächsten Schritt hinzu.',
    schema: z.object({ title: z.string().min(3).max(200) }),
    run: (p, a) => ({ ok: true, result: 'Vorschlag erstellt', proposal: { summary: `Aufgabe: ${a.title}`, details: [], apply: (q) => ({ ...q, tasks: [...q.tasks, { id: `t${Date.now().toString(36)}`, title: a.title, done: false, source: 'advisor', createdAt: nowIso() }] }) } }),
  },
];

export function projectSummary(p: Project) {
  const v = activeVariant(p);
  return {
    name: p.name,
    walls: p.room.walls.map((w) => ({ id: w.id, name: w.name, lengthMm: w.lengthMm.valueMm, status: w.lengthMm.status })),
    roomHeight: { mm: p.room.heightMm.valueMm, status: p.room.heightMm.status },
    openings: p.room.openings.map((o) => ({ kind: o.kind, wallId: o.wallId, offsetMm: o.offsetMm.valueMm, widthMm: o.widthMm.valueMm })),
    connections: p.room.connections.map((c) => ({ kind: c.kind, wallId: c.wallId, offsetMm: c.offsetMm.valueMm, visibility: c.visibility })),
    obstacles: p.room.obstacles.map((o) => ({ kind: o.kind, wallId: o.wallId, offsetMm: o.offsetMm.valueMm, widthMm: o.widthMm.valueMm })),
    wishes: p.wishes,
    budget: { maxEuro: p.budget.maxTotalCents === null ? null : p.budget.maxTotalCents / 100, includesServices: p.budget.includesServices, reservePercent: p.budget.reservePercent },
    locks: p.locks,
    variants: p.variants.map((x) => ({ id: x.id, name: x.name, layout: x.layout, modules: x.modules.map((m) => ({ id: m.id, type: m.type, wallId: m.placement.kind === 'wall' ? m.placement.wallId : null, offsetMm: m.placement.kind === 'wall' ? m.placement.offsetMm : null, widthMm: m.widthMm })) })),
    activeVariantId: v?.id,
    productCount: p.products.length,
  };
}

export function findTool(name: string): ToolDef | undefined {
  return TOOLS.find((t) => t.name === name);
}

/** Validiert und führt einen Aufruf aus. Unbekannte Werkzeuge/ungültige Argumente werden abgelehnt. */
export function executeTool(p: Project, name: string, rawArgs: unknown): ToolOutcome {
  const t = findTool(name);
  if (!t) return fail(`Unbekanntes Werkzeug: ${name}`);
  const parsed = t.schema.safeParse(rawArgs ?? {});
  if (!parsed.success) return fail(`Ungültige Argumente: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  try {
    return t.run(p, parsed.data);
  } catch (e) {
    return fail(`Werkzeugfehler: ${(e as Error).message}`);
  }
}

// ------------------------------------------------------------ JSON-Schema (für die Provider)

export type JsonSchema = Record<string, unknown>;

export function toJsonSchema(s: z.ZodTypeAny): JsonSchema {
  const desc = s.description ? { description: s.description } : {};
  if (s instanceof z.ZodOptional || s instanceof z.ZodDefault) return { ...toJsonSchema(s._def.innerType), ...desc };
  if (s instanceof z.ZodEffects) return toJsonSchema(s._def.schema);
  if (s instanceof z.ZodObject) {
    const shape = s.shape as Record<string, z.ZodTypeAny>;
    const props: Record<string, JsonSchema> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(shape)) {
      props[k] = toJsonSchema(v);
      if (!(v instanceof z.ZodOptional) && !(v instanceof z.ZodDefault)) required.push(k);
    }
    return { type: 'object', properties: props, required, additionalProperties: false, ...desc };
  }
  if (s instanceof z.ZodString) return { type: 'string', ...desc };
  if (s instanceof z.ZodNumber) return { type: s.isInt ? 'integer' : 'number', ...desc };
  if (s instanceof z.ZodBoolean) return { type: 'boolean', ...desc };
  if (s instanceof z.ZodEnum) return { type: 'string', enum: s.options, ...desc };
  if (s instanceof z.ZodArray) return { type: 'array', items: toJsonSchema(s.element), ...desc };
  return { ...desc };
}

export function toolSpecs(): { name: string; description: string; parameters: JsonSchema }[] {
  return TOOLS.map((t) => ({ name: t.name, description: t.description + (t.mutates ? ' (erzeugt einen Vorschlag, den der Nutzer bestätigen muss)' : ''), parameters: toJsonSchema(t.schema) }));
}

export type { ApplianceCategory };
