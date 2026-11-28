/**
 * Excel-Export (§30): 17 Tabellenblätter, echte Formeln, Filter, Budgetampel, Diagrammdaten, Links.
 * Läuft im Browser und in Node (exceljs).
 */
import ExcelJS from 'exceljs';
import { checkBudget, costLinesForVariant, lineTotal, SERVICE_CATEGORIES } from '../costs';
import { checkVariant, orderRelevantMeasures } from '../fitcheck';
import { MEASURE_COLORS } from '../measure';
import type { CostLine, Project } from '../model';
import { classifyOffer, OFFER_CLASS_LABEL, scoreOffers } from '../offers';
import { operatingCosts } from '../operating';
import { activeVariant } from '../project';
import { KNOWN_PROVIDERS } from '../providers';
import { savingMoves } from '../budget';

const BRAND = 'FF1E3A5F';
const STATUS_FILL: Record<string, string> = { confirmed: 'FFD4EDDA', estimated: 'FFFFF3CD', open: 'FFF8D7DA', sensor: 'FFD6E4F0', unknown: 'FFF8D7DA' };

function header(ws: ExcelJS.Worksheet, cols: { header: string; key: string; width: number; fmt?: string }[]) {
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
  row.alignment = { vertical: 'middle' };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

function filter(ws: ExcelJS.Worksheet) {
  if (ws.rowCount > 1) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: ws.rowCount, column: ws.columnCount } };
}

const EUR = '#,##0.00 "€"';
const euro = (c: number | null) => (c === null ? null : c / 100);

export async function buildWorkbook(p: Project, at = new Date()): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KitchenPilot AI';
  wb.created = at;
  const v = activeVariant(p);
  const opts = { estimateServices: p.settings.estimateServices };
  const lines: CostLine[] = v ? costLinesForVariant(p, v, opts) : [];
  const products = new Map(p.products.map((x) => [x.id, x]));
  const stamp = at.toLocaleString('de-DE');

  // 1 Projektübersicht (Dashboard)
  const s1 = wb.addWorksheet('Projektübersicht', { properties: { tabColor: { argb: BRAND } } });
  s1.columns = [{ width: 38 }, { width: 28 }, { width: 50 }];
  s1.getCell('A1').value = `KitchenPilot AI – ${p.name}`;
  s1.getCell('A1').font = { bold: true, size: 16, color: { argb: BRAND } };
  s1.getCell('A2').value = `Erstellt ${stamp}. Preise brutto inkl. 19 % MwSt. Geschätzte Werte sind gelb, offene rot markiert.`;
  const overview: [string, ExcelJS.CellValue, string?][] = [
    ['Aktive Variante', v?.name ?? '–'],
    ['Budget (max.)', euro(p.budget.maxTotalCents), p.budget.includesServices ? 'inkl. Lieferung & Montage' : 'ohne Lieferung & Montage'],
    ['Reserve', p.budget.reservePercent / 100],
    ['Bestätigte Kosten', { formula: "SUMIFS(Einzelkosten!G:G,Einzelkosten!H:H,\"bestätigt\")" }],
    ['Geschätzte Kosten', { formula: "SUMIFS(Einzelkosten!G:G,Einzelkosten!H:H,\"geschätzt\")" }],
    ['Offene Positionen (Anzahl)', { formula: "COUNTIF(Einzelkosten!H:H,\"offen\")" }, 'Unbekannte Kosten werden nie mit 0 € angesetzt'],
    ['Summe bekannter Kosten', { formula: 'B7+B8' }],
    ['Inkl. Reserve', { formula: 'B10*(1+B6)' }],
    ['Budgetabweichung', { formula: 'IF(B5="","",B5-B11)' }],
    ['Budgetampel', { formula: 'IF(B5="","kein Budget",IF(B9>0,"GELB – offene Positionen",IF(B12>=0,"GRÜN – im Budget","ROT – überschritten")))' }],
  ];
  overview.forEach(([k, val, note], i) => {
    const r = s1.getRow(4 + i);
    r.getCell(1).value = k;
    r.getCell(2).value = val as ExcelJS.CellValue;
    if (note) r.getCell(3).value = note;
    r.getCell(1).font = { bold: true };
  });
  for (const c of ['B5', 'B7', 'B8', 'B10', 'B11', 'B12']) s1.getCell(c).numFmt = EUR;
  s1.getCell('B6').numFmt = '0%';
  s1.addConditionalFormatting({ ref: 'B13', rules: [
    { type: 'containsText', operator: 'containsText', text: 'GRÜN', priority: 1, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFC6EFCE' } } } },
    { type: 'containsText', operator: 'containsText', text: 'GELB', priority: 2, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFEB9C' } } } },
    { type: 'containsText', operator: 'containsText', text: 'ROT', priority: 3, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFC7CE' } } } },
  ] });
  if (p.demo) { s1.getCell('A3').value = 'ACHTUNG: Projekt enthält DEMODATEN.'; s1.getCell('A3').font = { bold: true, color: { argb: 'FFC00000' } }; }

  // 2 Raummaße
  const s2 = wb.addWorksheet('Raummaße');
  header(s2, [{ header: 'Maß', key: 'l', width: 34 }, { header: 'Wert (mm)', key: 'v', width: 12 }, { header: 'Status', key: 's', width: 32 }, { header: 'Methode', key: 'm', width: 16 }, { header: '± mm', key: 'u', width: 8 }, { header: 'Quelle', key: 'q', width: 40 }, { header: 'Datum', key: 'd', width: 20 }, { header: 'Bestellrelevant bestätigt', key: 'c', width: 14 }]);
  for (const { label, m } of orderRelevantMeasures(p.room)) {
    const r = s2.addRow({ l: label, v: m.valueMm, s: MEASURE_COLORS[m.status].label, m: m.method, u: m.uncertaintyMm ?? null, q: m.source ?? '', d: m.measuredAt ?? '', c: m.confirmed ? 'ja' : 'nein' });
    r.getCell('s').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS_FILL[m.status] } };
  }
  filter(s2);

  // 3 Anschlüsse
  const s3 = wb.addWorksheet('Anschlüsse');
  header(s3, [{ header: 'Art', key: 'k', width: 16 }, { header: 'Wand', key: 'w', width: 14 }, { header: 'Abstand Wandanfang (mm)', key: 'o', width: 22 }, { header: 'Höhe (mm)', key: 'h', width: 12 }, { header: 'Erfassung', key: 'v', width: 22 }, { header: 'Notiz', key: 'n', width: 40 }]);
  const visLabel = { visible: 'sichtbar/gesehen', user: 'vom Nutzer angegeben', assumed: 'vermutet – prüfen' };
  for (const c of p.room.connections) s3.addRow({ k: c.kind, w: p.room.walls.find((w) => w.id === c.wallId)?.name ?? c.wallId, o: c.offsetMm.valueMm, h: c.heightMm.valueMm, v: visLabel[c.visibility], n: c.note ?? '' });
  filter(s3);

  // 4 Küchenvarianten
  const s4 = wb.addWorksheet('Küchenvarianten');
  header(s4, [{ header: 'Variante', key: 'n', width: 44 }, { header: 'Form', key: 'l', width: 10 }, { header: 'Elemente', key: 'm', width: 10 }, { header: 'Kritisch', key: 'c', width: 10 }, { header: 'Warnungen', key: 'w', width: 11 }, { header: 'Bestellbereit', key: 'o', width: 12 }, { header: 'Stil', key: 's', width: 16 }, { header: 'Front', key: 'f', width: 20 }, { header: 'Arbeitsplatte', key: 'a', width: 26 }]);
  const reports = new Map(p.variants.map((x) => [x.id, checkVariant(p, x)]));
  for (const x of p.variants) {
    const r = reports.get(x.id)!;
    s4.addRow({ n: x.name, l: x.layout, m: x.modules.length, c: r.counts.critical, w: r.counts.warning, o: r.orderReady ? 'ja' : 'nein', s: x.style.style, f: `${x.style.frontColor} ${x.style.frontMaterial}`, a: x.worktop.material });
  }
  filter(s4);

  // 5 Anbietervergleich
  const s5 = wb.addWorksheet('Anbietervergleich');
  header(s5, [{ header: 'Anbieter', key: 'p', width: 22 }, { header: 'Angebot', key: 't', width: 44 }, { header: 'Einstufung', key: 'k', width: 40 }, { header: 'Bekannte Summe', key: 's', width: 16, fmt: EUR }, { header: 'Offene Positionen', key: 'o', width: 16 }, { header: 'Punkte (0–100)', key: 'pt', width: 14 }, { header: 'Datenvollständigkeit', key: 'dv', width: 18, fmt: '0%' }, { header: 'Ausschluss', key: 'x', width: 40 }]);
  const scores = scoreOffers(p, p.offers, p.variants, reports);
  for (const o of p.offers) {
    const sc = scores.find((s) => s.offerId === o.id)!;
    const known = o.lines.reduce((s, l) => s + (lineTotal(l) ?? 0), 0);
    s5.addRow({ p: KNOWN_PROVIDERS.find((x) => x.id === o.providerId)?.name ?? o.providerId, t: o.title, k: OFFER_CLASS_LABEL[classifyOffer(o)], s: known / 100, o: o.lines.filter((l) => l.status === 'open').length, pt: sc.total, dv: sc.completeness, x: sc.excluded ?? '' });
  }
  filter(s5);

  // 6 Stückliste
  const s6 = wb.addWorksheet('Küchenmöbel und Stückliste');
  header(s6, [{ header: 'Pos.', key: 'i', width: 6 }, { header: 'Element', key: 'l', width: 36 }, { header: 'Typ', key: 't', width: 16 }, { header: 'Breite', key: 'w', width: 9 }, { header: 'Tiefe', key: 'd', width: 9 }, { header: 'Höhe', key: 'h', width: 9 }, { header: 'Wand', key: 'wa', width: 12 }, { header: 'Position (mm)', key: 'o', width: 13 }, { header: 'Front', key: 'f', width: 14 }, { header: 'Produkt', key: 'p', width: 30 }]);
  v?.modules.forEach((m, i) => s6.addRow({ i: i + 1, l: m.label, t: m.type, w: m.widthMm, d: m.depthMm, h: m.heightMm, wa: m.placement.kind === 'wall' ? p.room.walls.find((w) => w.id === (m.placement as { wallId: string }).wallId)?.name : 'frei', o: m.placement.kind === 'wall' ? m.placement.offsetMm : null, f: `${m.front.kind}${m.front.count ? ` ×${m.front.count}` : ''}`, p: m.productId ? products.get(m.productId)?.name ?? '' : '' }));
  filter(s6);

  // 7 Elektrogeräte
  const s7 = wb.addWorksheet('Elektrogeräte');
  header(s7, [{ header: 'Kategorie', key: 'c', width: 16 }, { header: 'Hersteller', key: 'm', width: 16 }, { header: 'Gerät', key: 'n', width: 36 }, { header: 'Art.-Nr.', key: 's', width: 16 }, { header: 'EAN', key: 'g', width: 16 }, { header: 'Energieklasse', key: 'e', width: 12 }, { header: 'kWh/Jahr', key: 'k', width: 10 }, { header: 'Preis', key: 'p', width: 12, fmt: EUR }, { header: 'Preisstatus', key: 'ps', width: 12 }, { header: 'Quelle', key: 'q', width: 34 }]);
  const cats = [...new Set(v?.modules.flatMap((m) => m.appliances ?? []) ?? [])];
  for (const c of cats) {
    const pr = v?.applianceProducts?.[c] ? products.get(v.applianceProducts[c]!) : undefined;
    s7.addRow({ c, m: pr?.manufacturer ?? '', n: pr?.name ?? 'noch nicht gewählt', s: pr?.sku ?? '', g: pr?.gtin ?? '', e: pr?.energyClass ?? '', k: pr?.annualKwh ?? null, p: pr?.price ? pr.price.grossCents / 100 : null, ps: pr?.price?.status === 'verified' ? 'bestätigt' : pr?.price ? 'geschätzt' : 'offen', q: pr?.dataSource ?? '' });
  }
  filter(s7);

  // 8 Elektrogeräte-Alternativen
  const s8 = wb.addWorksheet('Elektrogeräte-Alternativen');
  header(s8, [{ header: 'Änderung', key: 'd', width: 60 }, { header: 'Ursprünglich', key: 'a', width: 14, fmt: EUR }, { header: 'Alternative', key: 'b', width: 14, fmt: EUR }, { header: 'Ersparnis', key: 's', width: 14, fmt: EUR }, { header: 'Qualität Δ', key: 'q', width: 10 }, { header: 'Funktion', key: 'f', width: 40 }, { header: 'Technik', key: 't', width: 40 }]);
  if (v) for (const m of savingMoves(p, v, opts)) {
    const r = s8.addRow({ d: m.description, a: euro(m.originalCents), b: euro(m.alternativeCents), q: m.qualityDelta, f: m.functionNote, t: m.technicalNote });
    r.getCell('s').value = { formula: `B${r.number}-C${r.number}` };
  }
  filter(s8);

  // 9 Einzelkosten
  const s9 = wb.addWorksheet('Einzelkosten');
  header(s9, [{ header: 'Kategorie', key: 'c', width: 14 }, { header: 'Position', key: 'l', width: 46 }, { header: 'Anbieter', key: 'p', width: 14 }, { header: 'Art.-Nr.', key: 's', width: 14 }, { header: 'Menge', key: 'q', width: 8 }, { header: 'Einzelpreis', key: 'u', width: 13, fmt: EUR }, { header: 'Gesamt', key: 't', width: 13, fmt: EUR }, { header: 'Status', key: 'st', width: 11 }, { header: 'Min', key: 'mi', width: 12, fmt: EUR }, { header: 'Max', key: 'ma', width: 12, fmt: EUR }, { header: 'Quelle', key: 'src', width: 50 }, { header: 'Link', key: 'url', width: 30 }]);
  const stLabel = { confirmed: 'bestätigt', estimated: 'geschätzt', open: 'offen' };
  for (const l of lines) {
    const r = s9.addRow({ c: l.category, l: l.label, p: l.providerId ?? '', s: l.sku ?? '', q: l.quantity, u: euro(l.unitCents), st: stLabel[l.status], mi: l.rangeCents ? (l.rangeCents[0] * l.quantity) / 100 : null, ma: l.rangeCents ? (l.rangeCents[1] * l.quantity) / 100 : null, src: l.source });
    r.getCell('t').value = l.unitCents === null ? 'offen' : { formula: `E${r.number}*F${r.number}` };
    if (l.url) r.getCell('url').value = { text: 'Produkt öffnen', hyperlink: l.url };
    r.getCell('st').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS_FILL[l.status] } };
  }
  const sumRow = s9.addRow({ l: 'SUMME bekannter Positionen' });
  sumRow.getCell('t').value = { formula: `SUM(G2:G${sumRow.number - 1})` };
  sumRow.font = { bold: true };
  const vatRow = s9.addRow({ l: 'davon MwSt. 19 %' });
  vatRow.getCell('t').value = { formula: `G${sumRow.number}-G${sumRow.number}/1.19` };
  filter(s9);

  // 10 Lieferung und Montage
  const s10 = wb.addWorksheet('Lieferung und Montage');
  header(s10, [{ header: 'Leistung', key: 'l', width: 46 }, { header: 'Status', key: 's', width: 12 }, { header: 'Betrag', key: 'b', width: 14, fmt: EUR }, { header: 'Hinweis', key: 'h', width: 50 }]);
  for (const l of lines.filter((x) => SERVICE_CATEGORIES.includes(x.category))) s10.addRow({ l: l.label, s: stLabel[l.status], b: lineTotal(l) === null ? 'offen' : lineTotal(l)! / 100, h: l.source });

  // 11 Budgetübersicht
  const s11 = wb.addWorksheet('Budgetübersicht');
  header(s11, [{ header: 'Kennzahl', key: 'k', width: 36 }, { header: 'Wert', key: 'v', width: 18, fmt: EUR }, { header: 'Erläuterung', key: 'e', width: 60 }]);
  const bc = v ? checkBudget(p.budget, lines) : null;
  s11.addRow({ k: 'Budget', v: euro(p.budget.maxTotalCents) });
  s11.addRow({ k: 'Relevante bekannte Kosten', v: bc ? bc.relevantCents / 100 : null });
  s11.addRow({ k: 'Reserve', v: bc ? bc.reserveCents / 100 : null, e: `${p.budget.reservePercent} %` });
  s11.addRow({ k: 'Höchstwert (Schätzungen oben) + Reserve', v: bc ? bc.worstCaseCents / 100 : null });
  const rem = s11.addRow({ k: 'Verbleibend', e: bc?.message ?? '' });
  rem.getCell('v').value = { formula: 'IF(B2="","",B2-B5)' };
  s11.addConditionalFormatting({ ref: 'B6', rules: [{ type: 'cellIs', operator: 'lessThan', formulae: ['0'], priority: 1, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFC7CE' } } } }, { type: 'cellIs', operator: 'greaterThan', formulae: ['-0.005'], priority: 2, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFC6EFCE' } } } }] });

  // 12 Preis-Leistungs-Bewertung
  const s12 = wb.addWorksheet('Preis-Leistungs-Bewertung');
  header(s12, [{ header: 'Angebot', key: 'o', width: 40 }, { header: 'Kriterium', key: 'c', width: 30 }, { header: 'Gewicht', key: 'w', width: 9 }, { header: 'Punkte', key: 'p', width: 9 }, { header: 'Begründung', key: 'r', width: 60 }]);
  for (const sc of scores) for (const part of sc.parts) s12.addRow({ o: p.offers.find((x) => x.id === sc.offerId)?.title, c: part.label, w: part.weight, p: part.points ?? 'keine Daten', r: part.reason });
  filter(s12);

  // 13 Produktlinks
  const s13 = wb.addWorksheet('Produktlinks');
  header(s13, [{ header: 'Produkt', key: 'n', width: 44 }, { header: 'Anbieter', key: 'p', width: 16 }, { header: 'Link', key: 'u', width: 50 }, { header: 'Letzte Preisabfrage', key: 'd', width: 20 }, { header: 'Demo', key: 'x', width: 8 }]);
  for (const pr of p.products) {
    const r = s13.addRow({ n: [pr.manufacturer, pr.name].filter(Boolean).join(' '), p: pr.providerId, d: pr.price?.fetchedAt?.slice(0, 16).replace('T', ' ') ?? '', x: pr.isDemo ? 'DEMO' : '' });
    if (pr.url) r.getCell('u').value = { text: pr.url, hyperlink: pr.url };
  }
  filter(s13);

  // 14 Offene Prüfpunkte
  const s14 = wb.addWorksheet('Offene Prüfpunkte');
  header(s14, [{ header: 'Variante', key: 'v', width: 34 }, { header: 'Schwere', key: 's', width: 12 }, { header: 'Befund', key: 'm', width: 70 }, { header: 'Lösungsvorschlag', key: 'l', width: 50 }, { header: 'Fachbetrieb', key: 'f', width: 12 }]);
  const sevLabel = { critical: 'kritisch', warning: 'Warnung', missing: 'fehlt', info: 'Hinweis', ok: 'ok' };
  for (const x of p.variants) for (const f of reports.get(x.id)!.findings) {
    if (f.severity === 'info') continue;
    const r = s14.addRow({ v: x.name, s: sevLabel[f.severity], m: f.message, l: f.suggestion ?? '', f: f.professional ? 'ja' : '' });
    r.getCell('s').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f.severity === 'critical' ? 'FFF8D7DA' : f.severity === 'missing' ? 'FFFFE5CC' : 'FFFFF3CD' } };
  }
  filter(s14);

  // 15 Betriebskosten
  const s15 = wb.addWorksheet('Betriebskosten');
  header(s15, [{ header: 'Gerät', key: 'l', width: 44 }, { header: 'kWh/Jahr', key: 'k', width: 10 }, { header: 'Wasser l/Jahr', key: 'w', width: 12 }, { header: 'pro Jahr', key: 'a', width: 12, fmt: EUR }, { header: '5 Jahre', key: 'y5', width: 12, fmt: EUR }, { header: '10 Jahre', key: 'y10', width: 12, fmt: EUR }, { header: '15 Jahre', key: 'y15', width: 12, fmt: EUR }, { header: 'Grundlage', key: 'b', width: 60 }]);
  if (v) for (const oc of operatingCosts(p, v)) {
    const r = s15.addRow({ l: oc.label, k: oc.annualKwh, w: oc.annualWaterL, a: euro(oc.annualCents), b: oc.basis });
    if (oc.annualCents !== null) { r.getCell('y5').value = { formula: `D${r.number}*5` }; r.getCell('y10').value = { formula: `D${r.number}*10` }; r.getCell('y15').value = { formula: `D${r.number}*15` }; }
  }

  // 16 Preisentwicklung
  const s16 = wb.addWorksheet('Preisentwicklung');
  header(s16, [{ header: 'Produkt', key: 'n', width: 44 }, { header: 'Zeitpunkt', key: 'd', width: 20 }, { header: 'Preis', key: 'p', width: 12, fmt: EUR }, { header: 'Wunschpreis', key: 'w', width: 12, fmt: EUR }]);
  for (const pr of p.products) for (const h of pr.priceHistory ?? []) s16.addRow({ n: pr.name, d: h.at.slice(0, 16).replace('T', ' '), p: h.grossCents / 100, w: euro(pr.targetPriceCents ?? null) });
  filter(s16);

  // 17 Projektzeitplan
  const s17 = wb.addWorksheet('Projektzeitplan');
  header(s17, [{ header: 'Schritt', key: 's', width: 46 }, { header: 'Dauer (Tage, Annahme)', key: 'd', width: 20 }, { header: 'Start (Tag)', key: 'st', width: 12 }, { header: 'Ende (Tag)', key: 'e', width: 12 }, { header: 'Status', key: 'x', width: 14 }]);
  const plan: [string, number, boolean][] = [
    ['Raum vermessen und Maße bestätigen', 3, orderRelevantMeasures(p.room).every((x) => x.m.confirmed)],
    ['Planung finalisieren und prüfen', 7, !!v && reports.get(v.id)!.orderReady],
    ['Angebote einholen und vergleichen', 14, p.offers.length > 0],
    ['Bestellung / Lieferzeit (Annahme)', 42, false],
    ['Demontage Altküche', 1, false],
    ['Maler-/Fliesen-/Elektro-/Sanitärvorarbeiten', 5, false],
    ['Montage und Anschluss', 3, false],
  ];
  plan.forEach(([s, d, done], i) => {
    const r = s17.addRow({ s, d, x: done ? 'erledigt' : 'offen' });
    r.getCell('st').value = i === 0 ? 0 : { formula: `D${r.number - 1}` };
    r.getCell('e').value = { formula: `C${r.number}+B${r.number}` };
  });
  return wb;
}

export async function exportXlsx(p: Project): Promise<Uint8Array> {
  const wb = await buildWorkbook(p);
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}
