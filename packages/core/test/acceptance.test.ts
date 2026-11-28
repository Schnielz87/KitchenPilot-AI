/**
 * Abnahmetests laut Masterprompt §45 (soweit im gemeinsamen Kern automatisiert prüfbar).
 * Nummern = Testnummern aus dem Masterprompt.
 */
import { describe, expect, it } from 'vitest';
import * as ed from '@noble/ed25519';
import ExcelJS from 'exceljs';
import { utf8ToBytes } from '@noble/hashes/utils';
import {
  buildRoomGeometry, checkBudget, checkVariant, costLinesForVariant, executeTool, exportArchive, importArchive, isOrderReady,
  optimizeToBudget, planStandardVariants, planVariant, summarize, verifyDownload, sha256Hex, decide, conflictCopy,
  buildProviderOffer, KNOWN_PROVIDERS, classifyOffer, scoreOffers, topOffers, importProducts, runAdvisorTurn,
  type Product, type Variant,
} from '../src';
import { buildWorkbook } from '../src/export/xlsx';
import { exportPdf } from '../src/export/pdf';
import { confirmedRoom, estimated, M, project } from './fixtures';

const at = '2026-11-01T10:00:00.000Z';

function oven(id: string, brand: string, eur: number, tier: 1 | 2 | 3 = 2): Product {
  return { id, providerId: 'test', manufacturer: brand, name: `${brand} Backofen ${id}`, category: 'oven', qualityTier: tier,
    price: { grossCents: eur * 100, currency: 'EUR', source: 'Testdatei', fetchedAt: at, status: 'verified' }, dataSource: 'Testdatei', isDemo: true };
}

describe('Test 1 – Rekonstruktion aus bestätigten Maßen', () => {
  it('rechteckiger Raum schließt exakt, Fläche stimmt', () => {
    const g = buildRoomGeometry(confirmedRoom());
    expect(g.closed).toBe(true);
    expect(g.closureErrorMm).toBeLessThan(0.001);
    expect(g.areaMm2).toBeCloseTo(3600 * 3000, 0);
    expect(g.corners.map((c) => [Math.round(c.x), Math.round(c.y)])).toEqual([[0, 0], [3600, 0], [3600, 3000], [0, 3000]]);
  });
  it('widersprüchliche Maße werden erkannt', () => {
    const room = confirmedRoom();
    room.walls[2].lengthMm = M(3400); // gegenüberliegende Wand 20 cm kürzer
    const g = buildRoomGeometry(room);
    expect(g.closed).toBe(false);
    const v = planVariant({ room, wishes: project().wishes }, { strategy: 'value' }).variant!;
    expect(checkVariant({ room, products: [] }, v).findings.some((f) => f.code === 'room-open')).toBe(true);
  });
});

describe('Test 2 – Geschätzte Maße werden nicht als bestätigt dargestellt', () => {
  it('KI-Schätzung ist gelb und nicht bestellrelevant', () => {
    const m = estimated(3600);
    expect(m.status).toBe('estimated');
    expect(m.confirmed).toBe(false);
    expect(isOrderReady(m)).toBe(false);
  });
  it('Planung mit geschätzter Wand ist nicht bestellbereit', () => {
    const room = confirmedRoom();
    room.walls[0].lengthMm = estimated(3600);
    const p = project(room);
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const r = checkVariant(p, v);
    expect(r.orderReady).toBe(false);
    expect(r.findings.some((f) => f.code === 'measures-unconfirmed')).toBe(true);
  });
  it('KI kann Maße nicht bestätigen oder überschreiben', () => {
    const p = project();
    const r = executeTool(p, 'suggest_measurement', { target: 'wall:w1', valueMm: 4000, uncertaintyMm: 200, reason: 'Foto' });
    expect(r.ok).toBe(false);
  });
});

describe('Test 3 – Zu große Komponente wird erkannt', () => {
  it('Modul über das Wandende hinaus ist kritisch', () => {
    const p = project();
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const m = v.modules.find((x) => x.placement.kind === 'wall' && x.placement.wallId === 'w1')!;
    const big: Variant = { ...v, modules: [...v.modules.filter((x) => x.id !== m.id), { ...m, widthMm: 4000, placement: { kind: 'wall', wallId: 'w1', offsetMm: 0 } }] };
    const r = checkVariant(p, big);
    expect(r.findings.some((f) => f.code === 'too-large' && f.severity === 'critical')).toBe(true);
    expect(r.orderReady).toBe(false);
  });
});

describe('Test 4 – Kollidierende Türen verhindern die Freigabe', () => {
  it('Geschirrspüler-Tür stößt an gegenüberliegende Zeile', () => {
    const p = project();
    const base = planVariant(p, { strategy: 'value' }).variant!;
    const dw = base.modules.find((x) => x.type === 'dishwasher')!;
    // Gegenüber (900 mm Abstand) einen Unterschrank stellen: Wand w1 y=0..600, Schrank bei y=1100..1700
    const obstacle = { ...dw, id: 'blocker', type: 'base' as const, label: 'Unterschrank (frei)', appliances: undefined, front: { kind: 'none' as const },
      placement: { kind: 'free' as const, xMm: (dw.placement as { offsetMm: number }).offsetMm, yMm: 1100, rotationDeg: 0 } };
    const r = checkVariant(p, { ...base, modules: [...base.modules, obstacle] });
    expect(r.findings.some((f) => f.code === 'front-collision' && f.moduleIds?.includes(dw.id))).toBe(true);
    expect(r.technicallyValid).toBe(false);
    expect(r.orderReady).toBe(false);
  });
});

describe('Planer und Prüfmaschine', () => {
  it('erzeugt drei Standardvarianten ohne kritische Fehler', () => {
    const p = project();
    const { variants } = planStandardVariants(p);
    expect(variants.length).toBe(3);
    for (const v of variants) {
      const r = checkVariant(p, v);
      const crit = r.findings.filter((f) => f.severity === 'critical');
      expect(crit, `${v.name}: ${crit.map((f) => f.message).join(' | ')}`).toEqual([]);
      expect(r.orderReady, v.name).toBe(true);
    }
  });
  it('plant die Spüle am Wasseranschluss', () => {
    const p = project();
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const sink = v.modules.find((m) => m.type === 'base-sink')!;
    expect(sink.placement.kind === 'wall' && sink.placement.wallId).toBe('w1');
    const center = (sink.placement as { offsetMm: number }).offsetMm + sink.widthMm / 2;
    expect(Math.abs(center - 1500)).toBeLessThanOrEqual(400);
  });
  it('blockiert keine Fenster und Türen', () => {
    const p = project();
    for (const v of planStandardVariants(p).variants) {
      const r = checkVariant(p, v);
      expect(r.findings.filter((f) => ['window-blocked', 'door-blocked', 'door-swing'].includes(f.code))).toEqual([]);
    }
  });
});

describe('Test 5 – Budget 10.000 € wird korrekt berücksichtigt', () => {
  it('innerhalb nur bei vollständigen Kosten inkl. Reserve', () => {
    const p = project();
    p.settings.estimateServices = true;
    p.budget = { maxTotalCents: 1_000_000, includesServices: true, reservePercent: 10 };
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const lines = costLinesForVariant(p, v, { estimateServices: true });
    const s = summarize(lines);
    const b = checkBudget(p.budget, lines);
    const need = s.maxCents + Math.round(s.knownCents * 0.1);
    expect(b.worstCaseCents).toBe(need);
    expect(b.state).toBe(need <= 1_000_000 ? 'within' : 'over');
  });
  it('Überschreitung wird erkannt', () => {
    const p = project();
    p.budget = { maxTotalCents: 100_000, includesServices: true, reservePercent: 0 };
    const v = planVariant(p, { strategy: 'design' }).variant!;
    expect(checkBudget(p.budget, costLinesForVariant(p, v, { estimateServices: true })).state).toBe('over');
  });
});

describe('Test 6 – Pflicht-Backofen von Miele wird nicht ausgetauscht', () => {
  it('Optimierer behält Miele trotz günstigerer Alternative', () => {
    const p = project();
    p.settings.estimateServices = true;
    p.wishes.brandWishes = [{ category: 'oven', brand: 'Miele', strength: 'must' }];
    p.products = [oven('miele', 'Miele', 1800, 3), oven('cheap', 'Beko', 300, 1), oven('mid', 'Bosch', 600, 2)];
    const v0 = planVariant(p, { strategy: 'value' }).variant!;
    const v = { ...v0, applianceProducts: { oven: 'miele' } };
    p.budget = { maxTotalCents: 300_000, includesServices: true, reservePercent: 0 };
    const r = optimizeToBudget(p, v, { estimateServices: true });
    expect(r.variant.applianceProducts?.oven).toBe('miele');
    expect(r.applied.some((m) => m.category === 'oven')).toBe(false);
  });
  it('Sperre verhindert Austausch auch ohne Markenwunsch, KI-Werkzeug respektiert Sperre', () => {
    const p = project();
    p.products = [oven('miele', 'Miele', 1800), oven('cheap', 'Beko', 300)];
    p.locks = [{ target: 'appliance:oven' }];
    const v = { ...planVariant(p, { strategy: 'value' }).variant!, applianceProducts: { oven: 'miele' } };
    p.variants = [v];
    p.budget = { maxTotalCents: 100_000, includesServices: true, reservePercent: 0 };
    expect(optimizeToBudget(p, v, { estimateServices: true }).variant.applianceProducts?.oven).toBe('miele');
    expect(executeTool(p, 'replace_appliance', { category: 'oven', productId: 'cheap' }).ok).toBe(false);
  });
});

describe('Test 7 – Unbekannte Montagekosten ≠ 0 €', () => {
  it('Montage ist offen, Budgetprüfung "unbekannt"', () => {
    const p = project();
    p.budget = { maxTotalCents: 5_000_000, includesServices: true, reservePercent: 10 };
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const lines = costLinesForVariant(p, v, { estimateServices: false });
    const assembly = lines.find((l) => l.category === 'assembly')!;
    expect(assembly.unitCents).toBeNull();
    expect(assembly.status).toBe('open');
    expect(summarize(lines).complete).toBe(false);
    expect(checkBudget(p.budget, lines).state).toBe('unknown');
  });
});

describe('Test 8 – Produkte haben nachvollziehbare Datenquelle', () => {
  it('Import setzt Quelle und Zeitpunkt, ungültige Zeilen werden abgelehnt', () => {
    const r = importProducts([
      { name: 'Backofen X', category: 'oven', manufacturer: 'Bosch', priceEur: '549,00', url: 'https://example.com/x' },
      { name: '', category: 'oven' },
      { name: 'Y', category: 'raumschiff' },
      { name: 'Z', category: 'oven', url: 'javascript:alert(1)' },
    ], 'roller', 'Angebotsdatei ROLLER 2026-11-01', true, at);
    expect(r.products).toHaveLength(1);
    expect(r.errors).toHaveLength(3);
    expect(r.products[0].dataSource).toContain('ROLLER');
    expect(r.products[0].price).toMatchObject({ grossCents: 54900, source: 'Angebotsdatei ROLLER 2026-11-01', fetchedAt: at, status: 'verified' });
  });
});

describe('Test 15 – Händlerausfall führt nicht zu erfundenen Angeboten', () => {
  it('Anbieter ohne Daten: Angebotsanfrage, kein Preis, nicht in Top 3', () => {
    const p = project();
    const v = planVariant(p, { strategy: 'value' }).variant!;
    p.variants = [v];
    const offers = KNOWN_PROVIDERS.map((pr) => buildProviderOffer(p, v, pr, at));
    expect(offers.every((o) => o.lines.length === 0 && classifyOffer(o) === 'request-required')).toBe(true);
    const scores = scoreOffers(p, offers, p.variants, new Map([[v.id, checkVariant(p, v)]]));
    expect(topOffers(scores)).toEqual([]);
  });
  it('Alle Anbieter sind ehrlich als nicht live angebunden gekennzeichnet', () => {
    expect(KNOWN_PROVIDERS.every((p) => p.integration !== 'live-api')).toBe(true);
  });
});

describe('Test 11 – Kein unbemerkter Datenverlust bei parallelen Änderungen', () => {
  it('gleichzeitige Änderung → Konflikt, Konfliktkopie behält lokale Daten', () => {
    expect(decide({ revision: 3, dirty: true }, 4).action).toBe('conflict');
    expect(decide({ revision: 3, dirty: false }, 4).action).toBe('pull');
    expect(decide({ revision: 4, dirty: true }, 4).action).toBe('push');
    const p = project();
    p.name = 'Lokal';
    const c = conflictCopy(p, 'Handy');
    expect(c.id).not.toBe(p.id);
    expect(c.room).toEqual(p.room);
  });
});

describe('Test 12 – Projekte überstehen Export/Import (Update/Gerätewechsel)', () => {
  it('Archiv ist verlustfrei, beschädigte Dateien werden abgelehnt', () => {
    const p = project();
    p.variants = planStandardVariants(p).variants;
    const text = JSON.stringify(exportArchive(p, 'test', undefined, at));
    const r = importArchive(text);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.archive.project).toEqual(p);
    expect(importArchive('{kaputt').ok).toBe(false);
    expect(importArchive(JSON.stringify({ format: 'kitchenpilot-archive', project: { id: 1 } })).ok).toBe(false);
  });
});

describe('Test 13 – Excel enthält Summen, Formeln, Links', () => {
  it('17 Blätter, Formeln und Hyperlinks vorhanden', async () => {
    const p = project();
    p.products = [{ ...oven('o1', 'Bosch', 600), url: 'https://example.com/ofen' }];
    const v = { ...planVariant(p, { strategy: 'value' }).variant!, applianceProducts: { oven: 'o1' } };
    p.variants = [v];
    p.activeVariantId = v.id;
    p.budget.maxTotalCents = 1_000_000;
    const wb = await buildWorkbook(p);
    expect(wb.worksheets.map((w) => w.name)).toHaveLength(17);
    const buf = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buf as ArrayBuffer);
    const ek = back.getWorksheet('Einzelkosten')!;
    const formulas: string[] = [];
    const links: string[] = [];
    ek.eachRow((row) => row.eachCell((c) => {
      const val = c.value as { formula?: string; hyperlink?: string } | null;
      if (val && typeof val === 'object' && 'formula' in val && val.formula) formulas.push(val.formula);
      if (val && typeof val === 'object' && 'hyperlink' in val && val.hyperlink) links.push(val.hyperlink);
    }));
    expect(formulas.some((f) => /^E\d+\*F\d+$/.test(f))).toBe(true);
    expect(formulas.some((f) => f.startsWith('SUM(G2:G'))).toBe(true);
    expect(links).toContain('https://example.com/ofen');
    // Offene Positionen tragen "offen" statt 0
    let openText = 0;
    ek.eachRow((row, n) => { if (n > 1 && row.getCell(8).value === 'offen') { expect(row.getCell(7).value).toBe('offen'); openText++; } });
    expect(openText).toBeGreaterThan(0);
    expect((back.getWorksheet('Projektübersicht')!.getCell('B13').value as { formula: string }).formula).toContain('GRÜN');
  });
});

describe('PDF-Export', () => {
  it('erzeugt ein gültiges PDF', async () => {
    const p = project();
    p.variants = planStandardVariants(p).variants;
    const bytes = await exportPdf(p, new Date(at));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(3000);
  });
});

describe('Test 14 – Fehlgeschlagener KI-Aufruf beschädigt keine Projektdaten', () => {
  it('Fehler wird geworfen, Projekt unverändert', async () => {
    const p = project();
    const before = JSON.stringify(p);
    await expect(runAdvisorTurn(p, [], 'Plane mir eine Küche', async () => { throw new Error('Netzwerk weg'); })).rejects.toThrow();
    expect(JSON.stringify(p)).toBe(before);
  });
  it('Ändernde Werkzeuge erzeugen nur Vorschläge, unbekannte Werkzeuge werden abgelehnt', async () => {
    const p = project();
    const before = JSON.stringify(p);
    let n = 0;
    const res = await runAdvisorTurn(p, [], 'Budget 10000', async () => (n++ === 0
      ? { text: '', toolCalls: [{ id: 't1', name: 'set_budget', args: { maxEuro: 10000 } }, { id: 't2', name: 'delete_everything', args: {} }], usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0, model: 'x', stop: 'tool' as const }
      : { text: 'Vorschlag erstellt.', toolCalls: [], usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0, model: 'x', stop: 'end' as const }));
    expect(JSON.stringify(p)).toBe(before);
    expect(res.proposals).toHaveLength(1);
    expect(res.proposals[0].proposal.apply(p).budget.maxTotalCents).toBe(1_000_000);
    expect(res.messages.some((m) => m.role === 'tool' && m.isError && m.content.includes('Unbekanntes Werkzeug'))).toBe(true);
  });
  it('Ungültige Werkzeugargumente werden abgelehnt', () => {
    expect(executeTool(project(), 'set_budget', { maxEuro: -5 }).ok).toBe(false);
  });
});

describe('Test 16 – Manipulierte Update-Datei wird abgelehnt', () => {
  it('nur gültige Signatur + Prüfsumme wird akzeptiert', async () => {
    const priv = ed.utils.randomPrivateKey();
    const pub = Buffer.from(ed.getPublicKey(priv)).toString('hex');
    const file = utf8ToBytes('APK-INHALT');
    const sums = `${sha256Hex(file)}  KitchenPilot-AI.apk\n`;
    const sig = Buffer.from(ed.sign(utf8ToBytes(sums), priv)).toString('base64');
    expect(verifyDownload({ fileName: 'KitchenPilot-AI.apk', data: file, sumsText: sums, sigBase64: sig, publicKeyHex: pub }).ok).toBe(true);
    expect(verifyDownload({ fileName: 'KitchenPilot-AI.apk', data: utf8ToBytes('APK-MANIPULIERT'), sumsText: sums, sigBase64: sig, publicKeyHex: pub }).ok).toBe(false);
    const fakeSums = `${sha256Hex(utf8ToBytes('X'))}  KitchenPilot-AI.apk\n`;
    expect(verifyDownload({ fileName: 'KitchenPilot-AI.apk', data: utf8ToBytes('X'), sumsText: fakeSums, sigBase64: sig, publicKeyHex: pub }).ok).toBe(false);
    expect(verifyDownload({ fileName: 'KitchenPilot-AI.apk', data: file, sumsText: sums, sigBase64: null, publicKeyHex: pub }).ok).toBe(false);
  });
});
